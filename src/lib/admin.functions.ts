import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { shippingSchema, normalizeStoreDomain } from "./checkout";
import { canActivateGateway, paymentProviders, testParadiseConnection } from "./payment-provider";

export const getAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error || !admin) return { authorized: false as const };
    const [orders, shipping, settings, statistics, products, gateways] = await Promise.all([
      context.supabase
        .from("orders")
        .select("*,customers(*),addresses(*),order_items(*),payments(*),order_history(*)")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase.from("shipping_methods").select("*").order("min_days"),
      context.supabase.from("checkout_settings").select("*").single(),
      context.supabase.rpc("admin_statistics"),
      context.supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase
        .from("payment_gateway_configs")
        .select(
          "id,name,adapter_key,environment,is_active,is_primary,configured_fields,webhook_verified_at,created_at,updated_at",
        )
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    if (
      orders.error ||
      shipping.error ||
      settings.error ||
      statistics.error ||
      products.error ||
      gateways.error
    )
      throw new Error("Não foi possível carregar as informações.");
    return {
      authorized: true as const,
      orders: orders.data,
      shipping: shipping.data,
      settings: settings.data,
      statistics: statistics.data,
      products: products.data,
      gateways: gateways.data,
    };
  });

export const saveShipping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shippingSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    const result = await context.supabase
      .from("shipping_methods")
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (result.error) throw new Error("Não foi possível salvar o frete.");
    return { ok: true };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        brand_name: z.string().trim().min(1).max(60),
        store_domain: z.string().max(250).transform(normalizeStoreDomain),
        banner_url: z.string().max(500).nullable(),
        banner_active: z.boolean(),
        banner_size: z.enum(["small", "medium", "large"]),
      })
      .refine(
        (value) => !value.banner_active || !!value.banner_url,
        "Envie uma imagem antes de ativar.",
      )
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    const result = await context.supabase
      .from("checkout_settings")
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq("id", true);
    if (result.error) throw new Error("Não foi possível salvar as configurações.");
    return { ok: true };
  });

export const updateDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.uuid(),
        status: z.enum([
          "placed",
          "preparing",
          "shipped",
          "in_transit",
          "out_for_delivery",
          "delivered",
        ]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("update_delivery", {
      _order_id: data.id,
      _status: data.status,
    });
    if (result.error) throw new Error("Não foi possível atualizar o pedido.");
    return { ok: true };
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(150),
        description: z.string().max(1000),
        price_minor: z.number().int().nonnegative().safe(),
        active: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    const result = await context.supabase.from("products").insert(data);
    if (result.error) throw new Error("Não foi possível cadastrar o produto.");
    return { ok: true };
  });

const gatewaySchema = z
  .object({
    id: z.uuid().nullable().default(null),
    name: z.string().trim().min(1).max(100),
    adapterKey: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z][a-z0-9_]+$/, "Use letras minúsculas, números e underscore."),
    environment: z.enum(["sandbox", "production"]),
    active: z.boolean(),
    primary: z.boolean(),
    credentials: z.object({
      apiKey: z.string().max(2000).default(""),
      apiSecret: z.string().max(2000).default(""),
      accessToken: z.string().max(4000).default(""),
      additional: z.record(z.string().trim().min(1).max(100), z.string().max(4000)).default({}),
    }),
  })
  .refine(
    (value) => !value.primary || value.active,
    "Ative a integração antes de defini-la como principal.",
  );

type GatewayRow = Database["public"]["Tables"]["payment_gateway_configs"]["Row"];
export const savePaymentGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => gatewaySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    let existing: GatewayRow | null = null;
    if (data.id) {
      const result = await context.supabase
        .from("payment_gateway_configs")
        .select("*")
        .eq("id", data.id)
        .maybeSingle();
      if (result.error || !result.data) throw new Error("Integração não encontrada.");
      existing = result.data;
    }
    if (
      Object.keys(data.credentials.additional).some((key) =>
        ["apiKey", "apiSecret", "accessToken"].includes(key),
      )
    )
      throw new Error("Use os campos específicos para as credenciais principais.");
    const provided: Record<string, string> = {};
    for (const [key, value] of Object.entries({
      apiKey: data.credentials.apiKey,
      apiSecret: data.credentials.apiSecret,
      accessToken: data.credentials.accessToken,
      ...data.credentials.additional,
    }))
      if (value) provided[key] = value;
    const connectionChanged =
      Object.keys(provided).length > 0 ||
      (existing !== null &&
        (existing.adapter_key !== data.adapterKey || existing.environment !== data.environment));
    const id = existing?.id ?? crypto.randomUUID();
    let encrypted: { ciphertext: string | null; iv: string | null; keyVersion: string | null } =
      existing
        ? {
            ciphertext: existing.credentials_ciphertext,
            iv: existing.credentials_iv,
            keyVersion: existing.key_version,
          }
        : { ciphertext: null, iv: null, keyVersion: null };
    let configuredFields = existing?.configured_fields ?? [];
    if (Object.keys(provided).length > 0) {
      const encryptionKey = process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"];
      if (!encryptionKey)
        throw new Error("O gerenciador de criptografia ainda não está configurado.");
      const { decryptGatewayCredentials, encryptGatewayCredentials } =
        await import("./payment-credentials.server");
      let current: Record<string, string> = {};
      if (existing?.credentials_ciphertext && existing.credentials_iv)
        current = await decryptGatewayCredentials(
          existing.credentials_ciphertext,
          existing.credentials_iv,
          existing.id,
          encryptionKey,
        );
      const merged = { ...current, ...provided };
      encrypted = await encryptGatewayCredentials(merged, id, encryptionKey);
      configuredFields = Object.keys(merged).sort();
    }
    const active = connectionChanged ? false : data.active;
    const primary = connectionChanged ? false : data.primary;
    const webhookVerified = !connectionChanged && Boolean(existing?.webhook_verified_at);
    if (
      (active || primary) &&
      !canActivateGateway({
        adapterKey: data.adapterKey,
        credentialsConfigured: configuredFields.length > 0,
        webhookVerified,
      })
    )
      throw new Error("A ativação exige adaptador registrado, credenciais e webhook autenticado.");
    if (primary && !existing?.is_primary) {
      const cleared = await context.supabase
        .from("payment_gateway_configs")
        .update({ is_primary: false, updated_at: new Date().toISOString() })
        .eq("is_primary", true);
      if (cleared.error) throw new Error("Não foi possível alterar o gateway principal.");
    }
    const result = await context.supabase
      .from("payment_gateway_configs")
      .upsert({
        id,
        name: data.name,
        adapter_key: data.adapterKey,
        environment: data.environment,
        is_active: active,
        is_primary: primary,
        credentials_ciphertext: encrypted.ciphertext,
        credentials_iv: encrypted.iv,
        key_version: encrypted.keyVersion,
        configured_fields: configuredFields,
        webhook_verified_at: webhookVerified ? (existing?.webhook_verified_at ?? null) : null,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (result.error)
      throw new Error("Não foi possível salvar o gateway. Verifique se o nome já está cadastrado.");
    return {
      ok: true as const,
      id: result.data.id,
      webhookPath: `/api/public/payments/webhooks/${result.data.id}`,
    };
  });

export const testPaymentGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    const gateway = await context.supabase
      .from("payment_gateway_configs")
      .select("id,adapter_key,credentials_ciphertext,credentials_iv")
      .eq("id", data.id)
      .maybeSingle();
    if (gateway.error || !gateway.data) throw new Error("Integração não encontrada.");
    if (!paymentProviders[gateway.data.adapter_key])
      throw new Error("Adaptador ainda não implementado.");
    const encryptionKey = process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"];
    if (!encryptionKey || !gateway.data.credentials_ciphertext || !gateway.data.credentials_iv) {
      throw new Error("Configure e salve as credenciais antes de testar a conexão.");
    }
    const { decryptGatewayCredentials } = await import("./payment-credentials.server");
    const credentials = await decryptGatewayCredentials(
      gateway.data.credentials_ciphertext,
      gateway.data.credentials_iv,
      gateway.data.id,
      encryptionKey,
    );
    if (gateway.data.adapter_key === "paradise") {
      const seller = await testParadiseConnection(credentials);
      return { ok: true as const, seller };
    }
    return { ok: true as const, seller: null };
  });

export const sendGatewayWebhookTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acesso não autorizado.");
    const gateway = await context.supabase
      .from("payment_gateway_configs")
      .select("id,adapter_key,credentials_ciphertext,credentials_iv")
      .eq("id", data.id)
      .maybeSingle();
    if (gateway.error || !gateway.data) throw new Error("Integração não encontrada.");
    const provider = paymentProviders[gateway.data.adapter_key];
    if (!provider) throw new Error("Adaptador ainda não implementado.");
    const encryptionKey = process.env["PAYMENT_CREDENTIALS_ENCRYPTION_KEY"];
    if (!encryptionKey || !gateway.data.credentials_ciphertext || !gateway.data.credentials_iv) {
      throw new Error("Configure e salve as credenciais antes de testar o webhook.");
    }
    const { decryptGatewayCredentials } = await import("./payment-credentials.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const credentials = await decryptGatewayCredentials(
      gateway.data.credentials_ciphertext,
      gateway.data.credentials_iv,
      gateway.data.id,
      encryptionKey,
    );
    const request = getRequest();
    const url = request ? new URL(request.url) : null;
    const forwardedProto = request?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const forwardedHost = request?.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const origin = forwardedHost
      ? `${forwardedProto || "https"}://${forwardedHost}`
      : url?.origin || "";
    if (!origin || origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1")) {
      throw new Error(
        "O teste de webhook precisa rodar na URL pública HTTPS publicada (ex.: Lovable) para a Paradise alcançar o endpoint.",
      );
    }

    const reference = `WEBHOOK-TEST-${crypto.randomUUID().slice(0, 8)}`;
    const created = await provider.createCheckout({
      orderId: reference,
      amountMinor: 100,
      idempotencyKey: crypto.randomUUID(),
      returnUrl: `${origin}/admin`,
      postbackUrl: `${origin}/api/public/payments/webhooks/${gateway.data.id}`,
      description: "Validacao tecnica de webhook",
      customer: {
        name: "Teste Integracao",
        email: "teste-integracao@example.com",
        document: "30123456",
      },
      credentials,
    });

    await new Promise((resolve) => setTimeout(resolve, 1500));
    const refreshed = await context.supabase
      .from("payment_gateway_configs")
      .select("webhook_verified_at")
      .eq("id", gateway.data.id)
      .maybeSingle();

    return {
      ok: true as const,
      transactionId: created.transactionId,
      webhookVerified: Boolean(refreshed.data?.webhook_verified_at),
    };
  });

export const adminOptions = {
  queryKey: ["admin"],
  queryFn: () => getAdminData(),
  staleTime: 10_000,
};
export type AdminData = Extract<Awaited<ReturnType<typeof getAdminData>>, { authorized: true }>;
