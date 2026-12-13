import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { shippingSchema, normalizeStoreDomain } from './checkout';
import { assertProviderActivation } from './payment-provider';

export const getAdminData=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data:admin,error}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
  if(error || !admin) return {authorized:false as const};
  const [orders,shipping,settings,integrations,statistics,products]=await Promise.all([context.supabase.from('orders').select('*,customers(*),addresses(*),order_items(*),payments(*),order_history(*)').order('created_at',{ascending:false}).limit(100),context.supabase.from('shipping_methods').select('*').order('min_days'),context.supabase.from('checkout_settings').select('*').single(),context.supabase.from('payment_integrations').select('*').single(),context.supabase.rpc('admin_statistics'),context.supabase.from('products').select('*').order('created_at',{ascending:false}).limit(100)]);
  if(orders.error||shipping.error||settings.error||integrations.error||statistics.error||products.error) throw new Error('Não foi possível carregar as informações.');
  return {authorized:true as const,orders:orders.data,shipping:shipping.data,settings:settings.data,integrations:integrations.data,statistics:statistics.data,products:products.data};
});
export const saveShipping=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>shippingSchema.parse(input)).handler(async({data,context})=>{
  const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin) throw new Error('Acesso não autorizado.');
  const result=await context.supabase.from('shipping_methods').update({...data,updated_at:new Date().toISOString()}).eq('id',data.id); if(result.error) throw new Error('Não foi possível salvar o frete.');return {ok:true};
});
export const saveSettings=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({brand_name:z.string().trim().min(1).max(60),store_domain:z.string().max(250).transform(normalizeStoreDomain),banner_url:z.string().max(500).nullable(),banner_active:z.boolean(),banner_size:z.enum(['small','medium','large'])}).refine(v=>!v.banner_active || !!v.banner_url,'Envie uma imagem antes de ativar.').parse(input)).handler(async({data,context})=>{
  const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin) throw new Error('Acesso não autorizado.');
  const result=await context.supabase.from('checkout_settings').update({...data,updated_at:new Date().toISOString()}).eq('id',true);if(result.error) throw new Error('Não foi possível salvar as configurações.');return {ok:true};
});
export const updateDelivery=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({id:z.uuid(),status:z.enum(['placed','preparing','shipped','in_transit','out_for_delivery','delivered'])}).parse(input)).handler(async({data,context})=>{const result=await context.supabase.rpc('update_delivery',{_order_id:data.id,_status:data.status});if(result.error) throw new Error('Não foi possível atualizar o pedido.');return {ok:true};});
export const saveProduct=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({name:z.string().trim().min(1).max(150),description:z.string().max(1000),price_minor:z.number().int().nonnegative().safe(),active:z.boolean()}).parse(input)).handler(async({data,context})=>{
  const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin) throw new Error('Acesso não autorizado.');const result=await context.supabase.from('products').insert(data);if(result.error) throw new Error('Não foi possível cadastrar o produto.');return {ok:true};
});
export const saveIntegration=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({provider:z.enum(['mercado_pago','stripe','payu','dlocal']),publicKey:z.string().trim().max(500).nullable(),environment:z.enum(['sandbox','production']),active:z.boolean()}).parse(input)).handler(async({data,context})=>{
  const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin) throw new Error('Acesso não autorizado.');
  const current=await context.supabase.from('payment_integrations').select('secret_configured').eq('id',true).single();
  if(current.error) throw new Error('Não foi possível verificar a integração.');
  if(data.active) assertProviderActivation(data.provider,current.data.secret_configured);
  const result=await context.supabase.from('payment_integrations').update({provider:data.provider,public_key:data.publicKey,environment:data.environment,active:data.active,updated_at:new Date().toISOString()}).eq('id',true);
  if(result.error) throw new Error('Não foi possível salvar a integração.');return {ok:true};
});
export const adminOptions={queryKey:['admin'],queryFn:()=>getAdminData(),staleTime:10_000};
export type AdminData=Extract<Awaited<ReturnType<typeof getAdminData>>,{authorized:true}>;
