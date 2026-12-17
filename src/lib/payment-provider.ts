const PARADISE_BASE_URL = "https://oferta-processamento.org.ua";

export type NormalizedPaymentStatus = "approved" | "rejected" | "pending";

export interface CreateCheckoutInput {
  orderId: string;
  amountMinor: number;
  idempotencyKey: string;
  returnUrl: string;
  postbackUrl?: string | undefined;
  description?: string | undefined;
  customer?:
    | {
        name: string;
        email: string;
        document: string;
        phone?: string | undefined;
      }
    | undefined;
  address?:
    | {
        street?: string | undefined;
        number?: string | undefined;
        complement?: string | undefined;
        neighborhood?: string | undefined;
        city?: string | undefined;
        state?: string | undefined;
        zipcode?: string | undefined;
      }
    | undefined;
  credentials: Record<string, string>;
}

export interface CreateCheckoutResult {
  transactionId: string;
  checkoutUrl: string;
  status?: NormalizedPaymentStatus | undefined;
  instructions?: Record<string, string> | undefined;
  expiresAt?: string | undefined;
  rawMethod?: string | undefined;
}

export interface PaymentStatusResult {
  status: NormalizedPaymentStatus;
  amountMinor?: number | undefined;
  transactionId?: string | undefined;
  externalReference?: string | undefined;
}

export interface VerifiedWebhookEvent {
  eventId: string;
  transactionId: string;
  status: NormalizedPaymentStatus;
  externalReference?: string | undefined;
  amountMinor?: number | undefined;
}

// Providers must implement official hosted/tokenized checkout and signed/verified webhooks before activation.
export interface PaymentProvider {
  readonly id: string;
  readonly currency: "ARS";
  createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult>;
  getPaymentStatus(input: {
    transactionId: string;
    externalReference?: string | undefined;
    credentials: Record<string, string>;
  }): Promise<PaymentStatusResult>;
  verifyWebhook(
    request: Request,
    credentials: Record<string, string>,
  ): Promise<VerifiedWebhookEvent>;
}

function getParadiseApiKey(credentials: Record<string, string>) {
  const apiKey = (credentials["apiKey"] || credentials["accessToken"] || "").trim();
  if (!apiKey) {
    throw new Error("Credencial da Paradise (API Key / Secret Key) não configurada.");
  }
  return apiKey;
}

function normalizeStringRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries: Array<[string, string]> = [];
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" && item.trim()) {
      entries.push([key, item.trim()]);
    } else if (typeof item === "number" && Number.isFinite(item)) {
      entries.push([key, String(item)]);
    }
  }
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function mapParadiseStatus(rawStatus: unknown): NormalizedPaymentStatus {
  const value = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  if (value === "approved" || value === "paid" || value === "payment.paid") {
    return "approved";
  }
  if (
    value === "failed" ||
    value === "rejected" ||
    value === "expired" ||
    value === "refunded" ||
    value === "chargeback" ||
    value === "canceled" ||
    value === "cancelled" ||
    value === "payment.failed" ||
    value === "payment.expired" ||
    value === "payment.refunded"
  ) {
    return "rejected";
  }
  return "pending";
}

function extractTransactionRecord(payload: unknown): Record<string, unknown> {
  if (Array.isArray(payload)) {
    const first = payload[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
      return first as Record<string, unknown>;
    }
    throw new Error("Transação não encontrada na Paradise.");
  }
  if (!payload || typeof payload !== "object") {
    throw new Error("Resposta inválida da Paradise.");
  }
  const obj = payload as Record<string, unknown>;
  if (
    obj["transaction"] &&
    typeof obj["transaction"] === "object" &&
    !Array.isArray(obj["transaction"])
  ) {
    return obj["transaction"] as Record<string, unknown>;
  }
  if (obj["data"] && typeof obj["data"] === "object" && !Array.isArray(obj["data"])) {
    return obj["data"] as Record<string, unknown>;
  }
  return obj;
}

async function queryParadiseTransaction(
  apiKey: string,
  params: { transactionId?: string | undefined; externalReference?: string | undefined },
): Promise<Record<string, unknown>> {
  const attempts: string[] = [];
  if (params.transactionId) {
    attempts.push(
      `${PARADISE_BASE_URL}/api/v1/query?action=get_transaction&id=${encodeURIComponent(params.transactionId)}`,
    );
  }
  if (params.externalReference) {
    attempts.push(
      `${PARADISE_BASE_URL}/api/v1/query?action=list_transactions&external_id=${encodeURIComponent(params.externalReference)}`,
    );
  }
  if (attempts.length === 0) {
    throw new Error("Identificador da transação ausente para consulta na Paradise.");
  }

  let lastError = "Não foi possível consultar a transação na Paradise.";
  for (const url of attempts) {
    const response = await fetch(url, {
      method: "GET",
      headers: { "X-API-Key": apiKey, Accept: "application/json" },
    });
    if (!response.ok) {
      lastError = `Consulta Paradise retornou HTTP ${response.status}.`;
      continue;
    }
    const json: unknown = await response.json();
    try {
      return extractTransactionRecord(json);
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

export async function testParadiseConnection(credentials: Record<string, string>) {
  const apiKey = getParadiseApiKey(credentials);
  const response = await fetch(`${PARADISE_BASE_URL}/api/v1/seller`, {
    method: "GET",
    headers: { "X-API-Key": apiKey, Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? "Chave secreta (X-API-Key) recusada pela Paradise."
        : `Falha ao validar credenciais na Paradise (HTTP ${response.status}).`,
    );
  }
  const data = (await response.json()) as Record<string, unknown>;
  return {
    name: typeof data["name"] === "string" ? data["name"] : null,
    companyName: typeof data["company_name"] === "string" ? data["company_name"] : null,
    email: typeof data["email"] === "string" ? data["email"] : null,
  };
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export const paradiseProvider: PaymentProvider = {
  id: "paradise",
  currency: "ARS",

  async createCheckout(input) {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new Error("Importe inválido para criar cobrança na Paradise.");
    }
    if (!input.customer?.name || !input.customer?.email || !input.customer?.document) {
      throw new Error("Nome, e-mail e DNI/CUIT são obrigatórios para processar o pagamento.");
    }

    const apiKey = getParadiseApiKey(input.credentials);
    const digitsDoc = input.customer.document.replace(/[^0-9A-Za-z]/g, "");
    const digitsPhone = input.customer.phone ? input.customer.phone.replace(/\D/g, "") : "";

    const payload: Record<string, unknown> = {
      amount: input.amountMinor,
      currency: "ARS",
      payment_method: "bank_transfer",
      description: input.description?.trim() || `Pedido ${input.orderId}`,
      reference: input.orderId,
      customer: {
        name: input.customer.name.trim(),
        email: input.customer.email.trim(),
        document: digitsDoc,
        ...(digitsPhone ? { phone: digitsPhone } : {}),
      },
    };

    if (input.postbackUrl) {
      payload["postback_url"] = input.postbackUrl;
    }
    if (input.credentials["productHash"]?.trim()) {
      payload["productHash"] = input.credentials["productHash"].trim();
    } else {
      payload["source"] = "api_externa";
    }
    if (input.address) {
      payload["address"] = {
        ...(input.address.street ? { street: input.address.street } : {}),
        ...(input.address.number ? { number: input.address.number } : {}),
        ...(input.address.complement ? { complement: input.address.complement } : {}),
        ...(input.address.neighborhood ? { neighborhood: input.address.neighborhood } : {}),
        ...(input.address.city ? { city: input.address.city } : {}),
        ...(input.address.state ? { state: input.address.state } : {}),
        ...(input.address.zipcode ? { zipcode: input.address.zipcode } : {}),
      };
    }

    const response = await fetch(`${PARADISE_BASE_URL}/api/v1/transaction`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const rawText = await response.text();
    let json: Record<string, unknown> = {};
    try {
      json = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      json = {};
    }

    if (!response.ok) {
      const apiMessage =
        (typeof json["message"] === "string" && json["message"]) ||
        (typeof json["error"] === "string" && json["error"]) ||
        `Erro da Paradise (HTTP ${response.status}).`;
      throw new Error(apiMessage);
    }

    let tx =
      json["transaction"] &&
      typeof json["transaction"] === "object" &&
      !Array.isArray(json["transaction"])
        ? (json["transaction"] as Record<string, unknown>)
        : json;

    // HTTP 202 means the charge was registered and is still being processed asynchronously; reconcile by reference.
    if (response.status === 202 && !tx["instructions"] && !tx["id"] && !tx["transaction_id"]) {
      try {
        tx = await queryParadiseTransaction(apiKey, { externalReference: input.orderId });
      } catch {
        // Keep initial response data when asynchronous processing has not settled yet.
      }
    }

    const rawId =
      tx["id"] ?? tx["transaction_id"] ?? json["transaction_id"] ?? json["id"] ?? input.orderId;
    const transactionId = String(rawId);
    const checkoutUrl =
      (typeof tx["checkout_url"] === "string" && tx["checkout_url"]) ||
      (typeof tx["payment_url"] === "string" && tx["payment_url"]) ||
      (typeof tx["url"] === "string" && tx["url"]) ||
      (typeof json["checkout_url"] === "string" && json["checkout_url"]) ||
      "";

    const instructions = normalizeStringRecord(tx["instructions"] ?? json["instructions"]);
    const expiresAt =
      (typeof tx["expires_at"] === "string" && tx["expires_at"]) ||
      (typeof instructions?.["expiresAt"] === "string" && instructions["expiresAt"]) ||
      (typeof json["expires_at"] === "string" && json["expires_at"]) ||
      undefined;
    const rawMethod =
      (typeof tx["method"] === "string" && tx["method"]) ||
      (typeof tx["payment_method"] === "string" && tx["payment_method"]) ||
      "bank_transfer";

    return {
      transactionId,
      checkoutUrl,
      status: mapParadiseStatus(tx["status"] ?? json["status"]),
      instructions,
      expiresAt,
      rawMethod,
    };
  },

  async getPaymentStatus(input) {
    const apiKey = getParadiseApiKey(input.credentials);
    const tx = await queryParadiseTransaction(apiKey, {
      transactionId: input.transactionId,
      externalReference: input.externalReference,
    });
    const rawAmount = tx["amount"];
    const amountMinor =
      typeof rawAmount === "number" && Number.isSafeInteger(rawAmount) ? rawAmount : undefined;
    const externalReference =
      typeof tx["external_id"] === "string"
        ? tx["external_id"]
        : typeof tx["store_reference"] === "string"
          ? tx["store_reference"]
          : typeof tx["reference"] === "string"
            ? tx["reference"]
            : undefined;
    const transactionId =
      tx["id"] !== undefined
        ? String(tx["id"])
        : tx["transaction_id"] !== undefined
          ? String(tx["transaction_id"])
          : input.transactionId;

    return {
      status: mapParadiseStatus(tx["status"]),
      amountMinor,
      transactionId,
      externalReference,
    };
  },

  async verifyWebhook(request, credentials) {
    getParadiseApiKey(credentials);
    const expectedWebhookSecret = credentials["webhookSecret"]?.trim();
    if (expectedWebhookSecret) {
      const providedSecret =
        request.headers.get("x-webhook-secret")?.trim() ||
        new URL(request.url).searchParams.get("token")?.trim() ||
        "";
      if (!providedSecret || !constantTimeEqual(providedSecret, expectedWebhookSecret)) {
        throw new Error("Token de webhook inválido.");
      }
    }

    const rawBody = await request.text();
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new Error("Payload de webhook inválido.");
    }

    const nestedTx =
      payload["transaction"] &&
      typeof payload["transaction"] === "object" &&
      !Array.isArray(payload["transaction"])
        ? (payload["transaction"] as Record<string, unknown>)
        : payload["data"] && typeof payload["data"] === "object" && !Array.isArray(payload["data"])
          ? (payload["data"] as Record<string, unknown>)
          : undefined;

    const rawTxId =
      payload["transaction_id"] ??
      nestedTx?.["id"] ??
      nestedTx?.["transaction_id"] ??
      payload["id"];
    const transactionId = rawTxId !== undefined && rawTxId !== null ? String(rawTxId).trim() : "";

    const externalReference =
      (typeof payload["external_id"] === "string" && payload["external_id"].trim()) ||
      (typeof payload["store_reference"] === "string" && payload["store_reference"].trim()) ||
      (typeof payload["reference"] === "string" && payload["reference"].trim()) ||
      (typeof nestedTx?.["reference"] === "string" && nestedTx["reference"].trim()) ||
      (typeof nestedTx?.["external_id"] === "string" && nestedTx["external_id"].trim()) ||
      undefined;

    if (!transactionId && !externalReference) {
      throw new Error("Notificação sem identificador de transação.");
    }

    // Reconcile server-to-server against Paradise Query API so unauthenticated POSTs cannot spoof approvals.
    const verified = await this.getPaymentStatus({
      transactionId,
      externalReference,
      credentials,
    });

    const resolvedTxId = verified.transactionId || transactionId;
    const resolvedRef = verified.externalReference || externalReference;
    const eventHint =
      (typeof payload["event"] === "string" && payload["event"]) ||
      (typeof payload["timestamp"] === "string" && payload["timestamp"]) ||
      verified.status;
    const eventId = `paradise:${resolvedTxId}:${verified.status}:${eventHint}`;

    return {
      eventId,
      transactionId: resolvedTxId,
      status: verified.status,
      externalReference: resolvedRef,
      amountMinor: verified.amountMinor,
    };
  },
};

export const paymentProviders: Readonly<Record<string, PaymentProvider>> = {
  paradise: paradiseProvider,
};

export function canActivateProvider(providerId: string, secretConfigured: boolean) {
  return secretConfigured && Boolean(paymentProviders[providerId]);
}

export function assertProviderActivation(providerId: string, secretConfigured: boolean) {
  if (!canActivateProvider(providerId, secretConfigured)) {
    throw new Error(
      "Configure a chave privada e conclua a integração do gateway antes de ativar os pagamentos.",
    );
  }
}

export function canActivateGateway(input: {
  adapterKey: string;
  credentialsConfigured: boolean;
  webhookVerified: boolean;
}) {
  return (
    Boolean(paymentProviders[input.adapterKey]) &&
    input.credentialsConfigured &&
    input.webhookVerified
  );
}
