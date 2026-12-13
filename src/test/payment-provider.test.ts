import { describe, expect, it } from 'vitest';
import { assertProviderActivation, canActivateProvider } from '@/lib/payment-provider';

describe('Ativação de pagamentos', () => {
  it('não ativa um gateway sem chave privada configurada', () => {
    expect(canActivateProvider('mercado_pago', false)).toBe(false);
  });

  it('não ativa um gateway sem adaptador oficial validado', () => {
    expect(() => assertProviderActivation('mercado_pago', true)).toThrow('conclua a integração');
  });
});
