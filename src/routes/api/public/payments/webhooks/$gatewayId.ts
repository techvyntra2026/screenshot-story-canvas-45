import { createFileRoute } from '@tanstack/react-router';
import { paymentProviders } from '@/lib/payment-provider';

export const Route = createFileRoute('/api/public/payments/webhooks/$gatewayId')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const config = await supabaseAdmin.from('payment_gateway_configs').select('id,adapter_key,credentials_ciphertext,credentials_iv,key_version').eq('id', params.gatewayId).maybeSingle();
        if (config.error || !config.data) return Response.json({ error: 'Integração não encontrada.' }, { status: 404 });
        const provider = paymentProviders[config.data.adapter_key];
        if (!provider) return Response.json({ error: 'Adaptador não implementado.' }, { status: 501 });
        const encryptionKey = process.env['PAYMENT_CREDENTIALS_ENCRYPTION_KEY'];
        if (!encryptionKey || !config.data.credentials_ciphertext || !config.data.credentials_iv) return Response.json({ error: 'Credenciais não configuradas.' }, { status: 503 });
        const { decryptGatewayCredentials } = await import('@/lib/payment-credentials.server');
        const credentials = await decryptGatewayCredentials(config.data.credentials_ciphertext, config.data.credentials_iv, config.data.id, encryptionKey);
        let event;
        try { event = await provider.verifyWebhook(request, credentials); }
        catch (error) { console.error('Webhook rejeitado', config.data.adapter_key, error instanceof Error ? error.message : 'erro'); return Response.json({ error: 'Assinatura inválida.' }, { status: 401 }); }
        const saved = await supabaseAdmin.from('payment_webhook_events').insert({ gateway_config_id: config.data.id, event_id: event.eventId });
        if (saved.error?.code === '23505') return Response.json({ ok: true, duplicate: true });
        if (saved.error) return Response.json({ error: 'Não foi possível registrar a notificação.' }, { status: 500 });
        const payment = await supabaseAdmin.from('payments').update({ status: event.status }).eq('provider', provider.id).eq('provider_transaction_id', event.transactionId).select('order_id').maybeSingle();
        if (payment.error) return Response.json({ error: 'Não foi possível atualizar o pagamento.' }, { status: 500 });
        if (payment.data) {
          const order = await supabaseAdmin.from('orders').update({ payment_status: event.status }).eq('id', payment.data.order_id);
          if (order.error) return Response.json({ error: 'Não foi possível atualizar o pedido.' }, { status: 500 });
        }
        await supabaseAdmin.from('payment_gateway_configs').update({ webhook_verified_at: new Date().toISOString() }).eq('id', config.data.id);
        return Response.json({ ok: true });
      },
    },
  },
});
