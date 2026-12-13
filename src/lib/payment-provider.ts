// Providers must implement official hosted/tokenized checkout and signed webhooks before activation.
export interface PaymentProvider {
  readonly id: string;
  readonly currency: 'ARS';
  createCheckout(input:{orderId:string;amountMinor:number;idempotencyKey:string;returnUrl:string;credentials:Record<string,string>}):Promise<{transactionId:string;checkoutUrl:string}>;
  getPaymentStatus(input:{transactionId:string;credentials:Record<string,string>}):Promise<{status:'approved'|'rejected'|'pending'}>;
  verifyWebhook(request:Request,credentials:Record<string,string>):Promise<{eventId:string;transactionId:string;status:'approved'|'rejected'|'pending'}>;
}
// Intentionally empty: no gateway has been selected or validated for the Argentina operation.
export const paymentProviders: Readonly<Record<string,PaymentProvider>> = {};

export function canActivateProvider(providerId: string, secretConfigured: boolean) {
  return secretConfigured && Boolean(paymentProviders[providerId]);
}

export function assertProviderActivation(providerId: string, secretConfigured: boolean) {
  if (!canActivateProvider(providerId, secretConfigured)) {
    throw new Error('Configure a chave privada e conclua a integração do gateway antes de ativar os pagamentos.');
  }
}

export function canActivateGateway(input: { adapterKey: string; credentialsConfigured: boolean; webhookVerified: boolean }) {
  return Boolean(paymentProviders[input.adapterKey]) && input.credentialsConfigured && input.webhookVerified;
}
