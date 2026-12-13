const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function encryptionKey(secret: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

export type GatewayCredentials = Record<string, string>;

export async function encryptGatewayCredentials(credentials: GatewayCredentials, gatewayId: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`payment-gateway:${gatewayId}`) }, await encryptionKey(secret), encoder.encode(JSON.stringify(credentials)));
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv), keyVersion: 'v1' };
}

export async function decryptGatewayCredentials(ciphertext: string, iv: string, gatewayId: string, secret: string): Promise<GatewayCredentials> {
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv), additionalData: encoder.encode(`payment-gateway:${gatewayId}`) }, await encryptionKey(secret), fromBase64(ciphertext));
  const value: unknown = JSON.parse(decoder.decode(decrypted));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Credenciais inválidas.');
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}
