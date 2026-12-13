import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { normalizeStoreDomain } from '@/lib/checkout';
import { verifyStoreCheckoutSignature } from '@/lib/store-checkout.server';

const httpsUrl = z.url().max(2000).refine(value => new URL(value).protocol === 'https:', 'A imagem deve usar HTTPS.');
const sessionSchema = z.object({
  requestId: z.uuid(),
  storeDomain: z.string().max(250).refine(value => { try { normalizeStoreDomain(value); return true; } catch { return false; } }, 'Informe um domínio público HTTPS válido.').transform(normalizeStoreDomain),
  currency: z.literal('ARS'),
  expiresInMinutes: z.number().int().min(15).max(120).default(30),
  items: z.array(z.object({
    productId: z.string().trim().min(1).max(200),
    variationId: z.string().trim().min(1).max(200).nullable().default(null),
    name: z.string().trim().min(1).max(200),
    description: z.string().max(5000).default(''),
    imageUrl: httpsUrl.nullable().default(null),
    variationName: z.string().trim().max(300).nullable().default(null),
    unitPriceMinor: z.number().int().nonnegative().safe(),
    quantity: z.number().int().min(1).max(99),
  })).min(1).max(50),
});

export const Route = createFileRoute('/api/public/checkout-sessions')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env['STORE_CHECKOUT_SHARED_SECRET'];
        if (!secret) return Response.json({ error: 'Integração da loja ainda não configurada.' }, { status: 503 });
        const rawBody = await request.text();
        if (rawBody.length > 100_000) return Response.json({ error: 'Conteúdo excede o limite permitido.' }, { status: 413 });
        const validSignature = await verifyStoreCheckoutSignature({ rawBody, timestamp: request.headers.get('x-checkout-timestamp'), signature: request.headers.get('x-checkout-signature'), secret });
        if (!validSignature) return Response.json({ error: 'Assinatura inválida ou expirada.' }, { status: 401 });
        let json: unknown;
        try { json = JSON.parse(rawBody); } catch { return Response.json({ error: 'JSON inválido.' }, { status: 400 }); }
        const parsed = sessionSchema.safeParse(json);
        if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
        const data = parsed.data;
        const expiresAt = new Date(Date.now() + data.expiresInMinutes * 60_000).toISOString();
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const result = await supabaseAdmin.rpc('create_store_checkout_session', { _request_id: data.requestId, _store_domain: data.storeDomain, _expires_at: expiresAt, _items: data.items });
        if (result.error || !result.data) {
          console.error('Falha ao criar sessão da loja', result.error);
          return Response.json({ error: 'Não foi possível criar a sessão.' }, { status: 500 });
        }
        const checkoutUrl = new URL('/', request.url);
        checkoutUrl.searchParams.set('sessao', result.data);
        return Response.json({ sessionId: result.data, checkoutUrl: checkoutUrl.toString(), expiresAt }, { status: 201 });
      },
    },
  },
});
