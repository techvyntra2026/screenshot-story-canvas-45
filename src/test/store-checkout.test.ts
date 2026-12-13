import { describe, expect, it } from 'vitest';
import { signStoreCheckoutBody, verifyStoreCheckoutSignature } from '@/lib/store-checkout.server';

describe('Assinatura da sessão da loja', () => {
  const body = JSON.stringify({ requestId: crypto.randomUUID(), currency: 'ARS' });
  const secret = 'segredo-de-teste';

  it('aceita somente a assinatura HMAC válida do corpo e timestamp', async () => {
    const timestamp = '1781456000';
    const signature = await signStoreCheckoutBody(body, timestamp, secret);
    await expect(verifyStoreCheckoutSignature({ rawBody: body, timestamp, signature, secret, nowSeconds: 1781456000 })).resolves.toBe(true);
    await expect(verifyStoreCheckoutSignature({ rawBody: `${body} `, timestamp, signature, secret, nowSeconds: 1781456000 })).resolves.toBe(false);
  });

  it('rejeita uma assinatura com mais de cinco minutos', async () => {
    const timestamp = '1781456000';
    const signature = await signStoreCheckoutBody(body, timestamp, secret);
    await expect(verifyStoreCheckoutSignature({ rawBody: body, timestamp, signature, secret, nowSeconds: 1781456301 })).resolves.toBe(false);
  });
});
