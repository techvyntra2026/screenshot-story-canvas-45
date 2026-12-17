import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  CreditCard,
  Headphones,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/checkout/Brand";
import { checkoutOptions, submitCheckout, trackOrder } from "@/lib/checkout.functions";
import {
  contactSchema,
  emptyContact,
  money,
  parseCart,
  provinces,
  totalMinor,
  type Contact,
} from "@/lib/checkout";

export const Route = createFileRoute("/")({
  validateSearch: z.object({
    carrito: z.string().max(3000).optional(),
    sessao: z.uuid().optional(),
  }),
  loader: ({ context, location }) =>
    context.queryClient.ensureQueryData(
      checkoutOptions(new URLSearchParams(location.searchStr).get("sessao") ?? undefined),
    ),
  head: () => ({
    meta: [
      { title: "Finalizar compra | Frávega" },
      {
        name: "description",
        content: "Completá tu compra de forma rápida y segura en pesos argentinos.",
      },
      { property: "og:title", content: "Finalizar compra | Frávega" },
      {
        property: "og:description",
        content: "Completá tu compra de forma rápida y segura en pesos argentinos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Checkout,
});

type Errors = Partial<Record<keyof Contact, string>>;
type SubmittedOrder = Awaited<ReturnType<typeof submitCheckout>>;

const instructionLabels: Record<string, string> = {
  cbu: "CBU",
  cvu: "CVU",
  alias: "Alias",
  bankName: "Banco",
  bank_name: "Banco",
  beneficiary: "Titular / Beneficiario",
  accountHolder: "Titular",
  account_holder: "Titular",
  accountNumber: "Número de cuenta",
  account_number: "Número de cuenta",
  cuit: "CUIT",
  reference: "Referencia",
  clabe: "Clave bancaria",
  expiresAt: "Vencimiento",
  expires_at: "Vencimiento",
};

function formatInstructionLabel(key: string) {
  return (
    instructionLabels[key] ?? key.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function Checkout() {
  const { carrito = "", sessao } = Route.useSearch();
  const { data } = useSuspenseQuery(checkoutOptions(sessao));
  const [step, setStep] = useState(1);
  const [contact, setContact] = useState<Contact>(emptyContact);
  const [errors, setErrors] = useState<Errors>({});
  const [shippingId, setShippingId] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedOrder | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem("checkout-contact");
    if (saved) {
      const parsed = contactSchema.partial().safeParse(JSON.parse(saved));
      if (parsed.success) {
        setContact((c) => {
          const next = { ...c };
          for (const [k, v] of Object.entries(parsed.data)) {
            if (typeof v === "string") (next as Record<string, string>)[k] = v;
          }
          return next;
        });
      }
    }
  }, []);

  useEffect(() => {
    if (!submitted) {
      sessionStorage.setItem("checkout-contact", JSON.stringify(contact));
    }
  }, [contact, submitted]);

  const parsedCart = useMemo(() => parseCart(carrito), [carrito]);
  const items = useMemo(() => {
    if (data.session) {
      return data.session.items.map((item) => ({
        key: item.id,
        name: item.name,
        description: item.description,
        image_url: item.image_url,
        variationName: item.variation_name,
        priceMinor: item.unit_price_minor,
        quantity: item.quantity,
      }));
    }
    return parsedCart.flatMap((i) => {
      const product = data.products.find((p) => p.id === i.id);
      return product
        ? [
            {
              key: product.id,
              name: product.name,
              description: product.description,
              image_url: product.image_url,
              variationName: null,
              priceMinor: product.price_minor,
              quantity: i.quantity,
            },
          ]
        : [];
    });
  }, [data.products, data.session, parsedCart]);

  const liveOrder = useQuery({
    queryKey: ["tracking", submitted?.trackingToken],
    queryFn: () => trackOrder({ data: { token: submitted!.trackingToken } }),
    enabled: Boolean(submitted?.trackingToken),
    refetchInterval: (query) => {
      const status = query.state.data?.payment_status ?? submitted?.paymentStatus;
      return status === "pending" || status === "processing" ? 5000 : false;
    },
  });

  const shipping = data.shipping.find((s) => s.id === shippingId);
  const subtotal = items.reduce((s, i) => s + i.priceMinor * i.quantity, 0);
  const shippingPrice = shipping?.price_minor ?? 0;
  const total = totalMinor(subtotal, shippingPrice);

  const set = (key: keyof Contact, value: string) => {
    setContact((c) => ({ ...c, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function continueToShipping() {
    const result = contactSchema.safeParse(contact);
    if (!result.success) {
      const next: Errors = {};
      for (const issue of result.error.issues)
        next[issue.path[0] as keyof Contact] ??= issue.message;
      setErrors(next);
      return;
    }
    setStep(2);
    scrollTo({ top: 0, behavior: "smooth" });
  }

  async function finalizeOrder() {
    if (!shipping || items.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitCheckout({
        data: {
          contact,
          cart: data.session ? [] : parsedCart,
          shippingId: shipping.id as "standard" | "express",
          idempotencyKey,
          sessionId: sessao,
        },
      });
      sessionStorage.removeItem("checkout-contact");
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setSubmitted(result);
      scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "No pudimos iniciar el pago. Intentá nuevamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyValue(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiado.`);
    } catch {
      toast.error("No pudimos copiar el dato.");
    }
  }

  const field = (
    key: keyof Contact,
    label: string,
    props: {
      full?: boolean;
      optional?: boolean;
      type?: string;
      autoComplete?: string;
      mobileFull?: boolean;
    } = {},
  ) => (
    <div
      className={`field ${props.full ? "field-full" : ""} ${props.mobileFull ? "mobile-full" : ""}`}
    >
      <label htmlFor={key}>
        {label} {props.optional && <span>(opcional)</span>}
      </label>
      <input
        id={key}
        type={props.type ?? "text"}
        value={contact[key]}
        autoComplete={props.autoComplete}
        aria-invalid={!!errors[key]}
        onChange={(e) => set(key, e.target.value)}
      />
      {errors[key] && <p className="field-error">{errors[key]}</p>}
    </div>
  );

  const back = data.session?.storeDomain || data.settings.store_domain || undefined;
  const currentPaymentStatus =
    liveOrder.data?.payment_status ?? submitted?.paymentStatus ?? "pending";
  const instructionEntries = submitted?.instructions ? Object.entries(submitted.instructions) : [];

  return (
    <div className="min-h-screen">
      <header className="checkout-header">
        <BrandLogo />
        <div className="header-security">
          <Lock />
          Compra 100% segura
        </div>
      </header>
      {data.bannerUrl && (
        <div className={`banner-wrap banner-${data.settings.banner_size}`}>
          <img src={data.bannerUrl} alt="Promoción" />
        </div>
      )}
      <main className="checkout-main">
        <section className="checkout-column">
          {back ? (
            <a className="back-link" href={back}>
              <ArrowLeft size={14} />
              Volver a la tienda
            </a>
          ) : (
            <span />
          )}

          {submitted ? (
            <div className="step-enter" style={{ marginTop: "28px" }}>
              <p className="eyebrow">
                <span className="eyebrow-dot" />
                Pedido #{submitted.orderNumber}
              </p>
              <h1 className="checkout-title">
                {currentPaymentStatus === "approved"
                  ? "¡Pago confirmado!"
                  : "Completá la transferencia"}
              </h1>
              <p className="checkout-subtitle">
                {currentPaymentStatus === "approved"
                  ? "Recibimos la confirmación de tu pago. Ya estamos preparando tu pedido."
                  : "Realizá la transferencia por el importe exacto. La confirmación se actualiza automáticamente."}
              </p>

              <div className="address-review" style={{ marginTop: "24px" }}>
                <div className="review-row">
                  <div>
                    <small>Estado del pago</small>
                    <strong>
                      {currentPaymentStatus === "approved"
                        ? "Aprobado"
                        : currentPaymentStatus === "rejected"
                          ? "Rechazado o vencido"
                          : "Pendiente de confirmación"}
                    </strong>
                  </div>
                  {currentPaymentStatus === "approved" ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <Landmark size={20} />
                  )}
                </div>
                <div className="review-row">
                  <div>
                    <small>Total a transferir</small>
                    <strong>{money(submitted.totalMinor)}</strong>
                  </div>
                </div>
                {submitted.expiresAt && (
                  <div className="review-row">
                    <div>
                      <small>Vencimiento</small>
                      {submitted.expiresAt}
                    </div>
                  </div>
                )}
              </div>

              {currentPaymentStatus !== "approved" && instructionEntries.length > 0 && (
                <div className="address-review" style={{ marginTop: "18px" }}>
                  {instructionEntries.map(([key, value]) => {
                    const label = formatInstructionLabel(key);
                    return (
                      <div className="review-row" key={key}>
                        <div>
                          <small>{label}</small>
                          <span>{value}</span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => copyValue(label, value)}
                        >
                          <Copy size={13} /> Copiar
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}

              <Link
                to="/seguimiento/$token"
                params={{ token: submitted.trackingToken }}
                style={{ textDecoration: "none" }}
              >
                <Button className="continue-button" type="button">
                  VER SEGUIMIENTO DEL PEDIDO <ArrowRight />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <Progress step={step} />
              <div key={step} className="step-enter">
                {step === 1 && (
                  <>
                    <p className="eyebrow">
                      <span className="eyebrow-dot" />
                      Paso 1 de 3
                    </p>
                    <h1 className="checkout-title">Información de contacto</h1>
                    <p className="checkout-subtitle">Completá tus datos para recibir tu pedido.</p>
                    <div className="form-section">
                      <div className="section-heading">
                        <h2>
                          <Mail />
                          Contacto
                        </h2>
                        <small>* Campos obligatorios</small>
                      </div>
                      <div className="field-grid">
                        {field("email", "Correo electrónico *", {
                          full: true,
                          type: "email",
                          autoComplete: "email",
                        })}
                        {field("document", "DNI o CUIT *", { full: true })}
                      </div>
                    </div>
                    <div className="form-section">
                      <div className="section-heading">
                        <h2>
                          <MapPin />
                          Entrega
                        </h2>
                      </div>
                      <div className="field-grid">
                        <div className="field field-full">
                          <label htmlFor="country">País / Región *</label>
                          <select
                            id="country"
                            value={contact.country}
                            onChange={(e) => set("country", e.target.value)}
                          >
                            <option>Argentina</option>
                          </select>
                        </div>
                        {field("firstName", "Nombre *", { autoComplete: "given-name" })}
                        {field("lastName", "Apellido *", { autoComplete: "family-name" })}
                        {field("street", "Dirección *", {
                          full: true,
                          autoComplete: "street-address",
                        })}
                        {field("unit", "Departamento, piso, unidad, etc.", {
                          full: true,
                          optional: true,
                        })}
                        {field("postalCode", "Código postal *", { autoComplete: "postal-code" })}
                        {field("city", "Ciudad *", { autoComplete: "address-level2" })}
                        <div className="field mobile-full">
                          <label htmlFor="province">Provincia *</label>
                          <select
                            id="province"
                            value={contact.province}
                            aria-invalid={!!errors.province}
                            onChange={(e) => set("province", e.target.value)}
                          >
                            <option value="">Seleccioná</option>
                            {provinces.map((p) => (
                              <option key={p}>{p}</option>
                            ))}
                          </select>
                          {errors.province && <p className="field-error">{errors.province}</p>}
                        </div>
                        {field("phone", "Teléfono", {
                          optional: true,
                          type: "tel",
                          autoComplete: "tel",
                          mobileFull: true,
                        })}
                      </div>
                    </div>
                    <Button className="continue-button" onClick={continueToShipping}>
                      CONTINUAR CON EL ENVÍO <ArrowRight />
                    </Button>
                  </>
                )}
                {step === 2 && (
                  <>
                    <p className="eyebrow">
                      <span className="eyebrow-dot" />
                      Paso 2 de 3
                    </p>
                    <h1 className="checkout-title">Forma de envío</h1>
                    <Review contact={contact} onEdit={() => setStep(1)} />
                    <div className="form-section">
                      {data.shipping.length === 0 ? (
                        <p className="empty-message">
                          No hay formas de envío disponibles en este momento.
                        </p>
                      ) : (
                        data.shipping.map((s) => (
                          <label
                            key={s.id}
                            className={`shipping-card ${shippingId === s.id ? "selected" : ""}`}
                          >
                            <input
                              type="radio"
                              name="shipping"
                              checked={shippingId === s.id}
                              onChange={() => setShippingId(s.id)}
                            />
                            <div>
                              <strong>{s.name}</strong>
                              <small>
                                {s.min_days} a {s.max_days} días hábiles
                              </small>
                            </div>
                            <span>
                              {s.price_minor === 0 ? "GRATIS" : money(s.price_minor ?? 0)}
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                    <Button
                      className="continue-button"
                      disabled={!shipping}
                      onClick={() => setStep(3)}
                    >
                      CONTINUAR AL PAGO <ArrowRight />
                    </Button>
                    <Button variant="link" onClick={() => setStep(1)}>
                      <ArrowLeft />
                      Volver
                    </Button>
                  </>
                )}
                {step === 3 && (
                  <>
                    <p className="eyebrow">
                      <span className="eyebrow-dot" />
                      Paso 3 de 3
                    </p>
                    <h1 className="checkout-title">Finalizar pago</h1>
                    <Review
                      contact={contact}
                      onEdit={() => setStep(1)}
                      shipping={
                        shipping
                          ? `${shipping.name} · ${shipping.price_minor === 0 ? "GRATIS" : money(shipping.price_minor ?? 0)}`
                          : ""
                      }
                      onShipping={() => setStep(2)}
                    />
                    {data.paymentAvailable ? (
                      <div className="payment-unavailable">
                        <Landmark />
                        <h3>Transferencia bancaria (ARS)</h3>
                        <p>
                          Al confirmar el pedido generaremos los datos bancarios (CBU / Alias) para
                          transferir el total en pesos argentinos. Tu pedido se confirma
                          automáticamente al acreditarse el pago.
                        </p>
                      </div>
                    ) : (
                      <div className="payment-unavailable">
                        <CreditCard />
                        <h3>Medio de pago no habilitado</h3>
                        <p>
                          Todas las transacciones son seguras y están encriptadas. El medio de pago
                          todavía no está habilitado, por lo que no solicitamos datos de tarjeta ni
                          realizamos cargos.
                        </p>
                      </div>
                    )}
                    {submitError && (
                      <p className="field-error" style={{ marginTop: "14px" }}>
                        {submitError}
                      </p>
                    )}
                    <Button
                      className="continue-button"
                      disabled={!data.paymentAvailable || items.length === 0 || submitting}
                      onClick={finalizeOrder}
                    >
                      {submitting ? "GENERANDO PAGO…" : "FINALIZAR PEDIDO"} <Lock />
                    </Button>
                    <Button variant="link" disabled={submitting} onClick={() => setStep(2)}>
                      <ArrowLeft />
                      Volver
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
          <p className="privacy-note">
            <ShieldCheck />
            Tus datos están protegidos.
          </p>
        </section>
        <aside className="order-summary">
          <div className="summary-heading">
            <h2>Resumen del pedido</h2>
            <span className="count-badge">
              {items.reduce((s, i) => s + i.quantity, 0)} productos
            </span>
          </div>
          {items.length === 0 ? (
            <div className="summary-empty">
              <div className="bag-illustration">
                <ShoppingBag />
                <span className="bag-plus">
                  <Plus />
                </span>
              </div>
              <h3>
                {data.sessionError ? "La sesión no está disponible" : "Tu carrito está vacío"}
              </h3>
              <p>
                {data.sessionError ??
                  "Agregá productos desde la tienda para continuar con tu compra."}
              </p>
              {back && (
                <a href={back}>
                  Ir a la tienda <ArrowRight size={13} />
                </a>
              )}
            </div>
          ) : (
            items.map((i) => (
              <div className="order-product" key={i.key}>
                <div className="product-thumb">
                  {i.image_url ? <img src={i.image_url} alt="" /> : <ShoppingBag />}
                </div>
                <div>
                  <h3>{i.name}</h3>
                  {i.description && <p className="product-description">{i.description}</p>}
                  <small>
                    {i.variationName ? `${i.variationName} · ` : ""}Cantidad: {i.quantity}
                  </small>
                </div>
                <strong>{money(i.priceMinor * i.quantity)}</strong>
              </div>
            ))
          )}
          <div className="summary-lines">
            <div className="summary-line">
              Subtotal<strong>{money(subtotal)}</strong>
            </div>
            <div className="summary-line">
              Envío
              <strong>
                {shipping ? (shippingPrice === 0 ? "GRATIS" : money(shippingPrice)) : "A calcular"}
              </strong>
            </div>
          </div>
          <div className="summary-total">
            <div>
              Total<small>Impuestos incluidos</small>
            </div>
            <div className="total-value">
              <span>ARS</span>
              {money(total)}
            </div>
          </div>
          <div className="summary-safe">
            <ShieldCheck />
            <div>
              <h3>Compra protegida</h3>
              <p>Tus datos personales se usan solo para procesar este pedido.</p>
            </div>
          </div>
        </aside>
      </main>
      <div className="trust-strip">
        <div>
          <Lock />
          Pago seguro
        </div>
        <div>
          <Truck />
          Envíos a todo el país
        </div>
        <div>
          <Headphones />
          Atención personalizada
        </div>
      </div>
      <footer className="checkout-footer">
        <span>© {new Date().getFullYear()} Frávega. Todos los derechos reservados.</span>
        <div className="footer-links">
          <span>Términos y condiciones</span>
          <span>Política de privacidad</span>
        </div>
      </footer>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <nav className="checkout-progress" aria-label="Progreso">
      {["Contacto", "Envío", "Pago"].map((s, i) => (
        <div key={s} style={{ display: "contents" }}>
          {i > 0 && <span className={`progress-line ${step > i ? "complete" : ""}`} />}
          <div
            className={`progress-step ${step === i + 1 ? "current" : step > i + 1 ? "complete" : ""}`}
          >
            <span className="step-number">{step > i + 1 ? "✓" : i + 1}</span>
            {s}
          </div>
        </div>
      ))}
    </nav>
  );
}

function Review({
  contact,
  onEdit,
  shipping,
  onShipping,
}: {
  contact: Contact;
  onEdit: () => void;
  shipping?: string;
  onShipping?: () => void;
}) {
  return (
    <div className="address-review">
      <div className="review-row">
        <div>
          <small>Contacto</small>
          {contact.email} · DNI/CUIT {contact.document}
        </div>
        <Button variant="link" onClick={onEdit}>
          Editar
        </Button>
      </div>
      <div className="review-row">
        <div>
          <small>Enviar a</small>
          {contact.street}
          {contact.unit && `, ${contact.unit}`}, {contact.city}, {contact.postalCode},{" "}
          {contact.province}, {contact.country}
        </div>
        <Button variant="link" onClick={onEdit}>
          Editar
        </Button>
      </div>
      {shipping && (
        <div className="review-row">
          <div>
            <small>Envío</small>
            {shipping}
          </div>
          <Button variant="link" onClick={onShipping}>
            Cambiar
          </Button>
        </div>
      )}
    </div>
  );
}
