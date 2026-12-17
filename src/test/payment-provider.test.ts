import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertProviderActivation,
  canActivateGateway,
  canActivateProvider,
  mapParadiseStatus,
  paradiseProvider,
  paymentProviders,
} from "@/lib/payment-provider";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Ativação de pagamentos", () => {
  it("não ativa um gateway sem chave privada configurada", () => {
    expect(canActivateProvider("mercado_pago", false)).toBe(false);
    expect(canActivateProvider("paradise", false)).toBe(false);
  });

  it("não ativa um gateway sem adaptador oficial validado", () => {
    expect(() => assertProviderActivation("mercado_pago", true)).toThrow("conclua a integração");
  });

  it("permite ativar o adaptador paradise somente com credenciais e webhook autenticado", () => {
    expect(
      canActivateGateway({
        adapterKey: "paradise",
        credentialsConfigured: true,
        webhookVerified: false,
      }),
    ).toBe(false);
    expect(
      canActivateGateway({
        adapterKey: "paradise",
        credentialsConfigured: true,
        webhookVerified: true,
      }),
    ).toBe(true);
    expect(
      canActivateGateway({
        adapterKey: "gateway_personalizado",
        credentialsConfigured: true,
        webhookVerified: true,
      }),
    ).toBe(false);
    expect(paymentProviders["paradise"]).toBe(paradiseProvider);
  });
});

describe("Adaptador Paradise (ARS)", () => {
  it("mapeia status padrão e eventos FX corretamente", () => {
    expect(mapParadiseStatus("approved")).toBe("approved");
    expect(mapParadiseStatus("payment.paid")).toBe("approved");
    expect(mapParadiseStatus("pending")).toBe("pending");
    expect(mapParadiseStatus("processing")).toBe("pending");
    expect(mapParadiseStatus("failed")).toBe("rejected");
    expect(mapParadiseStatus("payment.expired")).toBe("rejected");
    expect(mapParadiseStatus("refunded")).toBe("rejected");
  });

  it("cria cobrança ARS bank_transfer com X-API-Key e retorna instruções", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "success",
          transaction: {
            id: "fxt_12345",
            currency: "ARS",
            method: "bank_transfer",
            amount: 150000,
            status: "pending",
            instructions: {
              cbu: "0000003100010000000001",
              alias: "loja.ars.test",
              bankName: "Banco Prueba",
              beneficiary: "Comercio Test",
              reference: "order-1",
            },
            expires_at: "2026-12-20 18:00:00",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await paradiseProvider.createCheckout({
      orderId: "order-1",
      amountMinor: 150000,
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
      returnUrl: "https://checkout.example.com/seguimiento/tok",
      postbackUrl: "https://checkout.example.com/api/public/payments/webhooks/gw-1",
      description: "1x Auriculares",
      customer: {
        name: "Juan Perez",
        email: "juan@example.com",
        document: "30.123.456",
        phone: "+54 11 5555-1234",
      },
      credentials: { apiKey: "sk_test_key" },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://oferta-processamento.org.ua/api/v1/transaction");
    expect((init.headers as Record<string, string>)["X-API-Key"]).toBe("sk_test_key");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body["amount"]).toBe(150000);
    expect(body["currency"]).toBe("ARS");
    expect(body["payment_method"]).toBe("bank_transfer");
    expect(body["source"]).toBe("api_externa");
    expect(body["postback_url"]).toBe(
      "https://checkout.example.com/api/public/payments/webhooks/gw-1",
    );
    expect((body["customer"] as Record<string, string>)["document"]).toBe("30123456");

    expect(result.transactionId).toBe("fxt_12345");
    expect(result.status).toBe("pending");
    expect(result.instructions?.["cbu"]).toBe("0000003100010000000001");
    expect(result.expiresAt).toBe("2026-12-20 18:00:00");
  });

  it("reconcilia webhook diretamente na API da Paradise e ignora status falsificado no POST", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "fxt_12345",
          external_id: "order-1",
          status: "pending",
          amount: 150000,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const request = new Request("https://checkout.example.com/api/public/payments/webhooks/gw-1", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        transaction_id: "fxt_12345",
        external_id: "order-1",
        status: "approved",
        timestamp: "2026-12-17 15:00:00",
      }),
    });

    const verified = await paradiseProvider.verifyWebhook(request, { apiKey: "sk_test_key" });
    expect(verified.transactionId).toBe("fxt_12345");
    expect(verified.status).toBe("pending");
    expect(verified.amountMinor).toBe(150000);
  });

  it("rejeita webhook quando token configurado é inválido", async () => {
    const request = new Request(
      "https://checkout.example.com/api/public/payments/webhooks/gw-1?token=errado",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transaction_id: "fxt_12345", status: "approved" }),
      },
    );

    await expect(
      paradiseProvider.verifyWebhook(request, {
        apiKey: "sk_test_key",
        webhookSecret: "segredo-correto",
      }),
    ).rejects.toThrow("Token de webhook inválido");
  });
});
