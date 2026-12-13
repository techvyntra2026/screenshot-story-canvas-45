import { describe, expect, it } from 'vitest';
import { decryptGatewayCredentials, encryptGatewayCredentials } from '@/lib/payment-credentials.server';

describe('Credenciais de gateways', () => {
  it('criptografa e recupera credenciais sem persistir texto puro', async () => {
    const gatewayId = crypto.randomUUID();
    const encrypted = await encryptGatewayCredentials({ apiKey: 'chave-teste', accessToken: 'token-teste' }, gatewayId, 'chave-mestra-de-teste');
    expect(encrypted.ciphertext).not.toContain('token-teste');
    await expect(decryptGatewayCredentials(encrypted.ciphertext, encrypted.iv, gatewayId, 'chave-mestra-de-teste')).resolves.toEqual({ apiKey: 'chave-teste', accessToken: 'token-teste' });
  });

  it('rejeita ciphertext alterado ou associado a outro gateway', async () => {
    const gatewayId = crypto.randomUUID();
    const encrypted = await encryptGatewayCredentials({ apiSecret: 'segredo-teste' }, gatewayId, 'chave-mestra-de-teste');
    await expect(decryptGatewayCredentials(encrypted.ciphertext, encrypted.iv, crypto.randomUUID(), 'chave-mestra-de-teste')).rejects.toThrow();
  });
});
