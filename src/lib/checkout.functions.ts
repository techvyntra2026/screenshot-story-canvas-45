import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { cartSchema, contactSchema, totalMinor } from "./checkout";
import { paymentProviders } from "./payment-provider";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolvePublicOrigin(request: Request) {
  const url = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost) {
    return `${forwardedProto || url.protocol.replace(":", "")}://${forwardedHost}`;
  }
  return url.origin;
}

export const getCheckout = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ sessionId: z.uuid().optional() }).parse(input))
  .handler(async ({ data: input }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw new Error("No pudimos conectar con la tienda.");
    const client = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (request, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(request, { ...init, headers });
        },
      },
    });
    const [settings, shipping, products] = await Promise.all([
      client.from("checkout_settings").select("*").eq("id", true).single(),
      client.from("shipping_methods").select("*").eq("active", true).order("min_days"),
      client
        .from("products")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    if (settings.error || shipping.error || products.error)
      throw new Error("No pudimos cargar la tienda. Intentá nuevamente.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let bannerUrl: string | null = null;
    if (settings.data.banner_active && settings.data.banner_url) {
      // prettier-ignore
      const result = await supabaseAdmin.storage.from('checkout-media').createSignedUrl(settings.data.banner_url, 3600);
      bannerUrl = result.data?.signedUrl ?? null;
    }

    let session = null;
    let sessionError: string | null = null;
    if (input.sessionId) {
      const result = await supabaseAdmin
        .from("checkout_sessions")
        .select("id,store_domain,status,expires_at,checkout_session_items(*)")
        .eq("id", input.sessionId)
        .maybeSingle();
      if (result.error) {
        console.error("Falha ao consultar sessão da loja", result.error);
        throw new Error("No pudimos consultar el carrito enviado por la tienda.");
      }
      if (
        result.data?.status === "open" &&
        Date.parse(result.data.expires_at) > Date.now() &&
        result.data.checkout_session_items.length > 0
      ) {
        session = {
          id: result.data.id,
          storeDomain: result.data.store_domain,
          items: result.data.checkout_session_items,
        };
      } else {
        sessionError =
          "La sesión de compra venció o ya no está disponible. Volvé a la tienda e iniciá la compra nuevamente.";
      }
    }

    const activeGateway = await supabaseAdmin
      .from("payment_gateway_configs")
      .select("adapter_key,credentials_ciphertext,credentials_iv")
      .eq("is_active", true)
      .eq("is_primary", true)
      .maybeSingle();
    const encryptionConfigured = Boolean(process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"]);
    const paymentAvailable = Boolean(
      encryptionConfigured &&
      activeGateway.data &&
      activeGateway.data.credentials_ciphertext &&
      activeGateway.data.credentials_iv &&
      paymentProviders[activeGateway.data.adapter_key],
    );

    return {
      settings: settings.data,
      shipping: shipping.data,
      products: products.data,
      bannerUrl,
      session,
      sessionError,
      paymentAvailable,
    };
  });

export const checkoutOptions = (sessionId?: string) => ({
  queryKey: ["checkout", sessionId ?? "catalog"],
  queryFn: () => getCheckout({ data: sessionId ? { sessionId } : {} }),
  staleTime: 10_000,
  refetchInterval: 30_000,
});

const submissionSchema = z
  .object({
    contact: contactSchema,
    cart: cartSchema,
    shippingId: z.enum(["standard", "express"]),
    idempotencyKey: z.uuid(),
    sessionId: z.uuid().optional(),
  })
  .refine((value) => value.sessionId || value.cart.length > 0, "El carrito está vacío.");

export const submitCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => submissionSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const { decryptGatewayCredentials } = await import("./payment-credentials.server");

    const existingOrder = await supabaseAdmin
      .from("orders")
      .select("id,number,tracking_token,payment_status,total_minor")
      .eq("idempotency_key", data.idempotencyKey)
      .maybeSingle();
    if (existingOrder.data) {
      return {
        orderId: existingOrder.data.id,
        orderNumber: existingOrder.data.number,
        trackingToken: existingOrder.data.tracking_token,
        paymentStatus: existingOrder.data.payment_status,
        totalMinor: existingOrder.data.total_minor,
        checkoutUrl: "",
        instructions: undefined as Record<string, string> | undefined,
        expiresAt: undefined as string | undefined,
      };
    }

    const gatewayResult = await supabaseAdmin
      .from("payment_gateway_configs")
      .select("id,adapter_key,credentials_ciphertext,credentials_iv")
      .eq("is_active", true)
      .eq("is_primary", true)
      .maybeSingle();

    const encryptionKey = process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"];
    const gateway = gatewayResult.data;
    const provider = gateway ? paymentProviders[gateway.adapter_key] : undefined;
    if (
      !gateway ||
      !provider ||
      !encryptionKey ||
      !gateway.credentials_ciphertext ||
      !gateway.credentials_iv
    ) {
      throw new Error("Los pagos todavía no están habilitados. No se realizó ningún cargo.");
    }

    const credentials = await decryptGatewayCredentials(
      gateway.credentials_ciphertext,
      gateway.credentials_iv,
      gateway.id,
      encryptionKey,
    );

    const shipping = await supabaseAdmin
      .from("shipping_methods")
      .select("*")
      .eq("id", data.shippingId)
      .eq("active", true)
      .single();
    if (shipping.error || shipping.data.price_minor === null)
      throw new Error("El envío ya no está disponible.");

    let subtotal = 0;
    const resolvedItems: Array<{
      productId: string;
      name: string;
      quantity: number;
      unitPriceMinor: number;
    }> = [];

    if (data.sessionId) {
      const session = await supabaseAdmin
        .from("checkout_sessions")
        .select(
          "status,expires_at,checkout_session_items(external_product_id,name,description,unit_price_minor,quantity)",
        )
        .eq("id", data.sessionId)
        .maybeSingle();
      if (
        session.error ||
        !session.data ||
        session.data.status !== "open" ||
        Date.parse(session.data.expires_at) <= Date.now() ||
        session.data.checkout_session_items.length === 0
      ) {
        throw new Error("La sesión de compra venció. Volvé a la tienda.");
      }

      for (const item of session.data.checkout_session_items) {
        subtotal += item.unit_price_minor * item.quantity;
        let productId: string | null = null;

        if (UUID_REGEX.test(item.external_product_id)) {
          const existingProduct = await supabaseAdmin
            .from("products")
            .select("id")
            .eq("id", item.external_product_id)
            .maybeSingle();
          if (existingProduct.data) productId = existingProduct.data.id;
        }

        if (!productId) {
          const cached = await supabaseAdmin
            .from("products")
            .select("id")
            .eq("active", false)
            .eq("name", item.name)
            .eq("price_minor", item.unit_price_minor)
            .limit(1)
            .maybeSingle();
          if (cached.data) {
            productId = cached.data.id;
          } else {
            const created = await supabaseAdmin
              .from("products")
              .insert({
                name: item.name,
                description: item.description,
                price_minor: item.unit_price_minor,
                active: false,
              })
              .select("id")
              .single();
            if (created.error) throw new Error("No pudimos registrar los productos del pedido.");
            productId = created.data.id;
          }
        }

        resolvedItems.push({
          productId,
          name: item.name,
          quantity: item.quantity,
          unitPriceMinor: item.unit_price_minor,
        });
      }
    } else {
      const products = await supabaseAdmin
        .from("products")
        .select("id,name,price_minor")
        .eq("active", true)
        .in(
          "id",
          data.cart.map((item) => item.id),
        );
      if (products.error) throw new Error("El carrito ya no está disponible.");
      for (const item of data.cart) {
        const product = products.data.find((p) => p.id === item.id);
        if (!product) throw new Error("Un producto ya no está disponible.");
        subtotal += product.price_minor * item.quantity;
        resolvedItems.push({
          productId: product.id,
          name: product.name,
          quantity: item.quantity,
          unitPriceMinor: product.price_minor,
        });
      }
    }

    const shippingMinor = shipping.data.price_minor;
    const total = totalMinor(subtotal, shippingMinor);

    const customerResult = await supabaseAdmin
      .from("customers")
      .insert({
        email: data.contact.email,
        first_name: data.contact.firstName,
        last_name: data.contact.lastName,
        phone: data.contact.phone || null,
      })
      .select("id")
      .single();
    if (customerResult.error) throw new Error("No pudimos registrar tus datos de contacto.");

    const addressResult = await supabaseAdmin
      .from("addresses")
      .insert({
        customer_id: customerResult.data.id,
        country: data.contact.country,
        street: data.contact.street,
        unit: data.contact.unit || null,
        postal_code: data.contact.postalCode,
        city: data.contact.city,
        province: data.contact.province,
      })
      .select("id")
      .single();
    if (addressResult.error) throw new Error("No pudimos registrar la dirección de entrega.");

    const orderResult = await supabaseAdmin
      .from("orders")
      .insert({
        customer_id: customerResult.data.id,
        address_id: addressResult.data.id,
        shipping_method_id: data.shippingId,
        subtotal_minor: subtotal,
        shipping_minor: shippingMinor,
        discount_minor: 0,
        total_minor: total,
        currency: "ARS",
        payment_status: "pending",
        delivery_status: "placed",
        idempotency_key: data.idempotencyKey,
      })
      .select("id,number,tracking_token")
      .single();
    if (orderResult.error) throw new Error("No pudimos crear el pedido.");

    const orderId = orderResult.data.id;

    await Promise.all([
      supabaseAdmin.from("order_items").insert(
        resolvedItems.map((item) => ({
          order_id: orderId,
          product_id: item.productId,
          name: item.name,
          quantity: item.quantity,
          unit_price_minor: item.unitPriceMinor,
        })),
      ),
      supabaseAdmin.from("order_history").insert({ order_id: orderId, status: "placed" }),
    ]);

    const paymentInsert = await supabaseAdmin
      .from("payments")
      .insert({
        order_id: orderId,
        provider: provider.id,
        status: "pending",
        amount_minor: total,
      })
      .select("id")
      .single();
    if (paymentInsert.error) throw new Error("No pudimos iniciar el registro del pago.");

    const request = getRequest();
    const origin = request ? resolvePublicOrigin(request) : "";
    const returnUrl = origin
      ? `${origin}/seguimiento/${orderResult.data.tracking_token}`
      : `/seguimiento/${orderResult.data.tracking_token}`;
    const postbackUrl = origin ? `${origin}/api/public/payments/webhooks/${gateway.id}` : undefined;
    const description = resolvedItems
      .map((item) => `${item.quantity}x ${item.name}`)
      .join(", ")
      .slice(0, 200);

    try {
      const created = await provider.createCheckout({
        orderId,
        amountMinor: total,
        idempotencyKey: data.idempotencyKey,
        returnUrl,
        postbackUrl,
        description,
        customer: {
          name: `${data.contact.firstName} ${data.contact.lastName}`.trim(),
          email: data.contact.email,
          document: data.contact.document,
          phone: data.contact.phone || undefined,
        },
        address: {
          street: data.contact.street,
          number: "S/N",
          complement: data.contact.unit || undefined,
          city: data.contact.city,
          state: data.contact.province,
          zipcode: data.contact.postalCode,
        },
        credentials,
      });

      const nextStatus = created.status ?? "pending";
      await Promise.all([
        supabaseAdmin
          .from("payments")
          .update({ provider_transaction_id: created.transactionId, status: nextStatus })
          .eq("id", paymentInsert.data.id),
        nextStatus !== "pending"
          ? supabaseAdmin.from("orders").update({ payment_status: nextStatus }).eq("id", orderId)
          : Promise.resolve(),
        data.sessionId
          ? supabaseAdmin
              .from("checkout_sessions")
              .update({ status: "consumed" })
              .eq("id", data.sessionId)
          : Promise.resolve(),
      ]);

      return {
        orderId,
        orderNumber: orderResult.data.number,
        trackingToken: orderResult.data.tracking_token,
        paymentStatus: nextStatus,
        totalMinor: total,
        checkoutUrl: created.checkoutUrl,
        instructions: created.instructions,
        expiresAt: created.expiresAt,
      };
    } catch (error) {
      await Promise.all([
        supabaseAdmin.from("payments").update({ status: "error" }).eq("id", paymentInsert.data.id),
        supabaseAdmin.from("orders").update({ payment_status: "error" }).eq("id", orderId),
      ]);
      console.error("Error al crear pago en gateway", error);
      throw new Error(
        error instanceof Error ? error.message : "No pudimos iniciar el pago con el proveedor.",
      );
    }
  });

export const trackOrder = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ token: z.uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin
      .from("orders")
      .select(
        "id,number,payment_status,delivery_status,created_at,total_minor,order_history(status,created_at),payments(id,provider,provider_transaction_id,status,amount_minor)",
      )
      .eq("tracking_token", data.token)
      .maybeSingle();
    if (result.error) throw new Error("No pudimos consultar el pedido.");
    if (!result.data) return null;

    const order = result.data;
    const latestPayment = order.payments?.[0];
    if (
      (order.payment_status === "pending" || order.payment_status === "processing") &&
      latestPayment?.provider_transaction_id
    ) {
      const provider = paymentProviders[latestPayment.provider];
      const encryptionKey = process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"];
      if (provider && encryptionKey) {
        try {
          const gateway = await supabaseAdmin
            .from("payment_gateway_configs")
            .select("id,credentials_ciphertext,credentials_iv")
            .eq("adapter_key", provider.id)
            .eq("is_active", true)
            .limit(1)
            .maybeSingle();
          if (gateway.data?.credentials_ciphertext && gateway.data.credentials_iv) {
            const { decryptGatewayCredentials } = await import("./payment-credentials.server");
            const credentials = await decryptGatewayCredentials(
              gateway.data.credentials_ciphertext,
              gateway.data.credentials_iv,
              gateway.data.id,
              encryptionKey,
            );
            const remote = await provider.getPaymentStatus({
              transactionId: latestPayment.provider_transaction_id,
              externalReference: order.id,
              credentials,
            });
            const amountMatches =
              remote.amountMinor === undefined || remote.amountMinor === latestPayment.amount_minor;
            if (
              remote.status !== order.payment_status &&
              (remote.status !== "approved" || amountMatches)
            ) {
              await Promise.all([
                supabaseAdmin
                  .from("payments")
                  .update({ status: remote.status })
                  .eq("id", latestPayment.id),
                supabaseAdmin
                  .from("orders")
                  .update({ payment_status: remote.status })
                  .eq("id", order.id),
              ]);
              return {
                id: order.id,
                number: order.number,
                payment_status: remote.status,
                delivery_status: order.delivery_status,
                created_at: order.created_at,
                total_minor: order.total_minor,
                order_history: order.order_history,
              };
            }
          }
        } catch {
          // Keep stored database status if remote reconciliation fails transiently.
        }
      }
    }

    return {
      id: order.id,
      number: order.number,
      payment_status: order.payment_status,
      delivery_status: order.delivery_status,
      created_at: order.created_at,
      total_minor: order.total_minor,
      order_history: order.order_history,
    };
  });
