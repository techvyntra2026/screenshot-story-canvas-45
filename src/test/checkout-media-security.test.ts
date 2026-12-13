import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const policy = readFileSync('drizzle/migrations/0006_restrict_checkout_media_reads.sql', 'utf8');
const checkout = readFileSync('src/lib/checkout.functions.ts', 'utf8');

describe('Proteção das mídias do checkout', () => {
  it('permite leitura direta somente por administradores autenticados', () => {
    expect(policy).toContain('TO authenticated');
    expect(policy).toContain("public.has_role((SELECT auth.uid()), 'admin')");
    expect(policy).not.toMatch(/CREATE POLICY banner_read[\s\S]*?TO [^;]*anon/);
  });

  it('gera o link temporário do banner no cliente privilegiado do servidor', () => {
    expect(checkout).toContain("supabaseAdmin.storage.from('checkout-media').createSignedUrl");
    expect(checkout).not.toContain("client.storage.from('checkout-media').createSignedUrl");
  });
});
