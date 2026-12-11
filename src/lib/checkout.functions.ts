import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { cartSchema, contactSchema, totalMinor } from './checkout';

export const getCheckout = createServerFn({method:'GET'}).handler(async () => {
  const key=process.env['SUPABASE_PUBLISHABLE_KEY']; const url=process.env['SUPABASE_URL'];
  if(!key || !url) throw new Error('No pudimos conectar con la tienda.');
  const client=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const headers=new Headers(init?.headers);if(key.startsWith('sb_') && headers.get('Authorization')===`Bearer ${key}`) headers.delete('Authorization');headers.set('apikey',key);return fetch(input,{...init,headers});}}});
  const [settings,shipping,products]=await Promise.all([client.from('checkout_settings').select('*').eq('id',true).single(),client.from('shipping_methods').select('*').eq('active',true).order('min_days'),client.from('products').select('*').eq('active',true).order('created_at',{ascending:false}).limit(100)]);
  if(settings.error||shipping.error||products.error) throw new Error('No pudimos cargar la tienda. Intentá nuevamente.');
  let bannerUrl: string|null=null;
  if(settings.data.banner_active && settings.data.banner_url){ const result=await client.storage.from('checkout-media').createSignedUrl(settings.data.banner_url,3600); bannerUrl=result.data?.signedUrl??null; }
  return {settings:settings.data,shipping:shipping.data,products:products.data,bannerUrl};
});
export const checkoutOptions = {queryKey:['checkout'],queryFn:()=>getCheckout(),staleTime:10_000,refetchInterval:30_000};
export const submitCheckout = createServerFn({method:'POST'}).inputValidator((input:unknown)=>z.object({contact:contactSchema,cart:cartSchema.min(1),shippingId:z.enum(['standard','express']),idempotencyKey:z.uuid()}).parse(input)).handler(async({data})=>{
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const [products,shipping]=await Promise.all([supabaseAdmin.from('products').select('id,price_minor').eq('active',true).in('id',data.cart.map(i=>i.id)),supabaseAdmin.from('shipping_methods').select('*').eq('id',data.shippingId).eq('active',true).single()]);
  if(products.error || shipping.error || shipping.data.price_minor===null) throw new Error('El carrito o el envío ya no están disponibles.');
  let subtotal=0; for(const item of data.cart){const product=products.data.find(p=>p.id===item.id); if(!product) throw new Error('Un producto ya no está disponible.');subtotal+=product.price_minor*item.quantity;}
  totalMinor(subtotal,shipping.data.price_minor);
  // Never collect card data or mark an order paid without a provider adapter and authenticated webhook.
  throw new Error('Los pagos todavía no están habilitados. No se realizó ningún cargo.');
});
export const trackOrder = createServerFn({method:'GET'}).inputValidator((input:unknown)=>z.object({token:z.uuid()}).parse(input)).handler(async({data})=>{
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const result=await supabaseAdmin.from('orders').select('id,number,payment_status,delivery_status,created_at,total_minor,order_history(status,created_at)').eq('tracking_token',data.token).maybeSingle();
  if(result.error) throw new Error('No pudimos consultar el pedido.'); return result.data;
});
