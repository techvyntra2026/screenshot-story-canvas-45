import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, Lock, ShieldCheck, ShoppingBag, Plus, Truck, CreditCard, Mail, MapPin, Headphones } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/checkout/Brand';
import { checkoutOptions } from '@/lib/checkout.functions';
import { contactSchema, emptyContact, money, parseCart, provinces, totalMinor, type Contact } from '@/lib/checkout';

export const Route = createFileRoute('/')({
  validateSearch: z.object({ carrito: z.string().max(3000).optional(), sessao: z.uuid().optional() }),
  loader: ({ context, location }) => context.queryClient.ensureQueryData(checkoutOptions(new URLSearchParams(location.searchStr).get('sessao') ?? undefined)),
  head: () => ({ meta: [{ title: 'Finalizar compra | Frávega' }, { name: 'description', content: 'Completá tu compra de forma rápida y segura en pesos argentinos.' }, { property: 'og:title', content: 'Finalizar compra | Frávega' }, { property: 'og:description', content: 'Completá tu compra de forma rápida y segura en pesos argentinos.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: Checkout,
});

type Errors = Partial<Record<keyof Contact, string>>;
function Checkout() {
  const { carrito = '', sessao } = Route.useSearch();
  const { data } = useSuspenseQuery(checkoutOptions(sessao));
  const [step, setStep] = useState(1);
  const [contact, setContact] = useState<Contact>(emptyContact);
  const [errors, setErrors] = useState<Errors>({});
  const [shippingId, setShippingId] = useState('');
  useEffect(() => { const saved = sessionStorage.getItem('checkout-contact'); if (saved) { const parsed = contactSchema.partial().safeParse(JSON.parse(saved)); if (parsed.success) setContact(c => { const next = { ...c }; for (const [k, v] of Object.entries(parsed.data)) if (typeof v === 'string') (next as Record<string, string>)[k] = v; return next; }); } }, []);
  useEffect(() => { sessionStorage.setItem('checkout-contact', JSON.stringify(contact)); }, [contact]);
  const items = useMemo(() => {
    if (data.session) return data.session.items.map(item => ({ key: item.id, name: item.name, description: item.description, image_url: item.image_url, variationName: item.variation_name, priceMinor: item.unit_price_minor, quantity: item.quantity }));
    return parseCart(carrito).flatMap(i => { const product = data.products.find(p => p.id === i.id); return product ? [{ key: product.id, name: product.name, description: product.description, image_url: product.image_url, variationName: null, priceMinor: product.price_minor, quantity: i.quantity }] : []; });
  }, [carrito, data.products, data.session]);
  const shipping = data.shipping.find(s => s.id === shippingId);
  const subtotal = items.reduce((s, i) => s + i.priceMinor * i.quantity, 0);
  const shippingPrice = shipping?.price_minor ?? 0;
  const total = totalMinor(subtotal, shippingPrice);
  const set = (key: keyof Contact, value: string) => { setContact(c => ({ ...c, [key]: value })); if (errors[key]) setErrors(e => ({ ...e, [key]: undefined })); };
  function continueToShipping() { const result = contactSchema.safeParse(contact); if (!result.success) { const next: Errors = {}; for (const issue of result.error.issues) next[issue.path[0] as keyof Contact] ??= issue.message; setErrors(next); return; } setStep(2); scrollTo({ top: 0, behavior: 'smooth' }); }
  const field = (key: keyof Contact, label: string, props: { full?: boolean; optional?: boolean; type?: string; autoComplete?: string; mobileFull?: boolean } = {}) => <div className={`field ${props.full ? 'field-full' : ''} ${props.mobileFull ? 'mobile-full' : ''}`}><label htmlFor={key}>{label} {props.optional && <span>(opcional)</span>}</label><input id={key} type={props.type ?? 'text'} value={contact[key]} autoComplete={props.autoComplete} aria-invalid={!!errors[key]} onChange={e => set(key, e.target.value)} />{errors[key] && <p className="field-error">{errors[key]}</p>}</div>;
  const back = data.session?.storeDomain || data.settings.store_domain || undefined;
  return <div className="min-h-screen">
    <header className="checkout-header"><BrandLogo /><div className="header-security"><Lock />Compra 100% segura</div></header>
    {data.bannerUrl && <div className={`banner-wrap banner-${data.settings.banner_size}`}><img src={data.bannerUrl} alt="Promoción" /></div>}
    <main className="checkout-main"><section className="checkout-column">
      {back ? <a className="back-link" href={back}><ArrowLeft size={14} />Volver a la tienda</a> : <span />}
      <Progress step={step} />
      <div key={step} className="step-enter">
      {step === 1 && <><p className="eyebrow"><span className="eyebrow-dot" />Paso 1 de 3</p><h1 className="checkout-title">Información de contacto</h1><p className="checkout-subtitle">Completá tus datos para recibir tu pedido.</p>
        <div className="form-section"><div className="section-heading"><h2><Mail />Contacto</h2><small>* Campos obligatorios</small></div>{field('email', 'Correo electrónico *', { full: true, type: 'email', autoComplete: 'email' })}</div>
        <div className="form-section"><div className="section-heading"><h2><MapPin />Entrega</h2></div><div className="field-grid">
          <div className="field field-full"><label htmlFor="country">País / Región *</label><select id="country" value={contact.country} onChange={e => set('country', e.target.value)}><option>Argentina</option></select></div>
          {field('firstName', 'Nombre *', { autoComplete: 'given-name' })}{field('lastName', 'Apellido *', { autoComplete: 'family-name' })}{field('street', 'Dirección *', { full: true, autoComplete: 'street-address' })}{field('unit', 'Departamento, piso, unidad, etc.', { full: true, optional: true })}{field('postalCode', 'Código postal *', { autoComplete: 'postal-code' })}{field('city', 'Ciudad *', { autoComplete: 'address-level2' })}
          <div className="field mobile-full"><label htmlFor="province">Provincia *</label><select id="province" value={contact.province} aria-invalid={!!errors.province} onChange={e => set('province', e.target.value)}><option value="">Seleccioná</option>{provinces.map(p => <option key={p}>{p}</option>)}</select>{errors.province && <p className="field-error">{errors.province}</p>}</div>
          {field('phone', 'Teléfono', { optional: true, type: 'tel', autoComplete: 'tel', mobileFull: true })}
        </div></div><Button className="continue-button" onClick={continueToShipping}>CONTINUAR CON EL ENVÍO <ArrowRight /></Button></>}
      {step === 2 && <><p className="eyebrow"><span className="eyebrow-dot" />Paso 2 de 3</p><h1 className="checkout-title">Forma de envío</h1><Review contact={contact} onEdit={() => setStep(1)} />
        <div className="form-section">{data.shipping.length === 0 ? <p className="empty-message">No hay formas de envío disponibles en este momento.</p> : data.shipping.map(s => <label key={s.id} className={`shipping-card ${shippingId === s.id ? 'selected' : ''}`}><input type="radio" name="shipping" checked={shippingId === s.id} onChange={() => setShippingId(s.id)} /><div><strong>{s.name}</strong><small>{s.min_days} a {s.max_days} días hábiles</small></div><span>{s.price_minor === 0 ? 'GRATIS' : money(s.price_minor ?? 0)}</span></label>)}</div>
        <Button className="continue-button" disabled={!shipping} onClick={() => setStep(3)}>CONTINUAR AL PAGO <ArrowRight /></Button><Button variant="link" onClick={() => setStep(1)}><ArrowLeft />Volver</Button></>}
      {step === 3 && <><p className="eyebrow"><span className="eyebrow-dot" />Paso 3 de 3</p><h1 className="checkout-title">Finalizar pago</h1><Review contact={contact} onEdit={() => setStep(1)} shipping={shipping ? `${shipping.name} · ${shipping.price_minor === 0 ? 'GRATIS' : money(shipping.price_minor ?? 0)}` : ''} onShipping={() => setStep(2)} />
        <div className="payment-unavailable"><CreditCard /><h3>Pagar con tarjeta de crédito</h3><p>Todas las transacciones son seguras y están encriptadas. El medio de pago todavía no está habilitado, por lo que no solicitamos datos de tarjeta ni realizamos cargos.</p></div>
        <Button className="continue-button" disabled>FINALIZAR PEDIDO <Lock /></Button><Button variant="link" onClick={() => setStep(2)}><ArrowLeft />Volver</Button></>}
      </div><p className="privacy-note"><ShieldCheck />Tus datos están protegidos.</p>
    </section>
    <aside className="order-summary"><div className="summary-heading"><h2>Resumen del pedido</h2><span className="count-badge">{items.reduce((s, i) => s + i.quantity, 0)} productos</span></div>
      {items.length === 0 ? <div className="summary-empty"><div className="bag-illustration"><ShoppingBag /><span className="bag-plus"><Plus /></span></div><h3>{data.sessionError ? 'La sesión no está disponible' : 'Tu carrito está vacío'}</h3><p>{data.sessionError ?? 'Agregá productos desde la tienda para continuar con tu compra.'}</p>{back && <a href={back}>Ir a la tienda <ArrowRight size={13} /></a>}</div> : items.map(i => <div className="order-product" key={i.key}><div className="product-thumb">{i.image_url ? <img src={i.image_url} alt="" /> : <ShoppingBag />}</div><div><h3>{i.name}</h3>{i.description && <p className="product-description">{i.description}</p>}<small>{i.variationName ? `${i.variationName} · ` : ''}Cantidad: {i.quantity}</small></div><strong>{money(i.priceMinor * i.quantity)}</strong></div>)}
      <div className="summary-lines"><div className="summary-line">Subtotal<strong>{money(subtotal)}</strong></div><div className="summary-line">Envío<strong>{shipping ? (shippingPrice === 0 ? 'GRATIS' : money(shippingPrice)) : 'A calcular'}</strong></div></div>
      <div className="summary-total"><div>Total<small>Impuestos incluidos</small></div><div className="total-value"><span>ARS</span>{money(total)}</div></div>
      <div className="summary-safe"><ShieldCheck /><div><h3>Compra protegida</h3><p>Tus datos personales se usan solo para procesar este pedido.</p></div></div>
    </aside></main>
    <div className="trust-strip"><div><Lock />Pago seguro</div><div><Truck />Envíos a todo el país</div><div><Headphones />Atención personalizada</div></div>
    <footer className="checkout-footer"><span>© {new Date().getFullYear()} Frávega. Todos los derechos reservados.</span><div className="footer-links"><span>Términos y condiciones</span><span>Política de privacidad</span></div></footer>
  </div>;
}
function Progress({ step }: { step: number }) { return <nav className="checkout-progress" aria-label="Progreso">{['Contacto', 'Envío', 'Pago'].map((s, i) => <div key={s} style={{ display: 'contents' }}>{i > 0 && <span className={`progress-line ${step > i ? 'complete' : ''}`} />}<div className={`progress-step ${step === i + 1 ? 'current' : step > i + 1 ? 'complete' : ''}`}><span className="step-number">{step > i + 1 ? '✓' : i + 1}</span>{s}</div></div>)}</nav>; }
function Review({ contact, onEdit, shipping, onShipping }: { contact: Contact; onEdit: () => void; shipping?: string; onShipping?: () => void }) { return <div className="address-review"><div className="review-row"><div><small>Contacto</small>{contact.email}</div><Button variant="link" onClick={onEdit}>Editar</Button></div><div className="review-row"><div><small>Enviar a</small>{contact.street}{contact.unit && `, ${contact.unit}`}, {contact.city}, {contact.postalCode}, {contact.province}, {contact.country}</div><Button variant="link" onClick={onEdit}>Editar</Button></div>{shipping && <div className="review-row"><div><small>Envío</small>{shipping}</div><Button variant="link" onClick={onShipping}>Cambiar</Button></div>}</div>; }
