import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { cartSchema, contactSchema, totalMinor } from './checkout';

export const getCheckout = createServerFn({ method: 'GET' }).inputValidator((input: unknown) => z.object({ sessionId: z.uuid().optional() }).parse(input)).handler(async ({ data: input }) => {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']; const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error('No pudimos conectar con la tienda.');
  const client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (request, init) => { const headers = new Headers(init?.headers); if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization'); headers.set('apikey', key); return fetch(request, { ...init, headers }); } } });
  const [settings, shipping, products] = await Promise.all([client.from('checkout_settings').select('*').eq('id', true).single(), client.from('shipping_methods').select('*').eq('active', true).order('min_days'), client.from('products').select('*').eq('active', true).order('created_at', { ascending: false }).limit(100)]);
  if (settings.error || shipping.error || products.error) throw new Error('No pudimos cargar la tienda. Intentá nuevamente.');
  let bannerUrl: string | null = null;
  if (settings.data.banner_active && settings.data.banner_url) {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result = await supabaseAdmin.storage.from('checkout-media').createSignedUrl(settings.data.banner_url, 3600);
    bannerUrl = result.data?.signedUrl ?? null;
  }
  let session = null;
  let sessionError: string | null = null;
  if (input.sessionId) {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result = await supabaseAdmin.from('checkout_sessions').select('id,store_domain,status,expires_at,checkout_session_items(*)').eq('id', input.sessionId).maybeSingle();
    if (result.error) { console.error('Falha ao consultar sessão da loja', result.error); throw new Error('No pudimos consultar el carrito enviado por la tienda.'); }
    if (result.data?.status === 'open' && Date.parse(result.data.expires_at) > Date.now() && result.data.checkout_session_items.length > 0) {
      session = { id: result.data.id, storeDomain: result.data.store_domain, items: result.data.checkout_session_items };
    } else {
      sessionError = 'La sesión de compra venció o ya no está disponible. Volvé a la tienda e iniciá la compra nuevamente.';
    }
  }
  return { settings: settings.data, shipping: shipping.data, products: products.data, bannerUrl, session, sessionError };
});
export const checkoutOptions = (sessionId?: string) => ({ queryKey: ['checkout', sessionId ?? 'catalog'], queryFn: () => getCheckout({ data: sessionId ? { sessionId } : {} }), staleTime: 10_000, refetchInterval: 30_000 });

const submissionSchema = z.object({ contact: contactSchema, cart: cartSchema, shippingId: z.enum(['standard', 'express']), idempotencyKey: z.uuid(), sessionId: z.uuid().optional() }).refine(value => value.sessionId || value.cart.length > 0, 'El carrito está vacío.');
export const submitCheckout = createServerFn({ method: 'POST' }).inputValidator((input: unknown) => submissionSchema.parse(input)).handler(async ({ data }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const shipping = await supabaseAdmin.from('shipping_methods').select('*').eq('id', data.shippingId).eq('active', true).single();
  if (shipping.error || shipping.data.price_minor === null) throw new Error('El envío ya no está disponible.');
  let subtotal = 0;
  if (data.sessionId) {
    const session = await supabaseAdmin.from('checkout_sessions').select('status,expires_at,checkout_session_items(unit_price_minor,quantity)').eq('id', data.sessionId).maybeSingle();
    if (session.error || !session.data || session.data.status !== 'open' || Date.parse(session.data.expires_at) <= Date.now() || session.data.checkout_session_items.length === 0) throw new Error('La sesión de compra venció. Volvé a la tienda.');
    for (const item of session.data.checkout_session_items) subtotal += item.unit_price_minor * item.quantity;
  } else {
    const products = await supabaseAdmin.from('products').select('id,price_minor').eq('active', true).in('id', data.cart.map(item => item.id));
    if (products.error) throw new Error('El carrito ya no está disponible.');
    for (const item of data.cart) { const product = products.data.find(p => p.id === item.id); if (!product) throw new Error('Un producto ya no está disponible.'); subtotal += product.price_minor * item.quantity; }
  }
  totalMinor(subtotal, shipping.data.price_minor);
  // Never collect card data or mark an order paid without a provider adapter and authenticated webhook.
  throw new Error('Los pagos todavía no están habilitados. No se realizó ningún cargo.');
});
export const trackOrder = createServerFn({ method: 'GET' }).inputValidator((input: unknown) => z.object({ token: z.uuid() }).parse(input)).handler(async ({ data }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const result = await supabaseAdmin.from('orders').select('id,number,payment_status,delivery_status,created_at,total_minor,order_history(status,created_at)').eq('tracking_token', data.token).maybeSingle();
  if (result.error) throw new Error('No pudimos consultar el pedido.'); return result.data;
});
