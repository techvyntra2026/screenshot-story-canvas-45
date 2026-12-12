import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/checkout/Brand';

export const Route = createFileRoute('/reset-password')({
  head: () => ({ meta: [{ title: 'Redefinir senha | Frávega' }, { name: 'description', content: 'Defina uma nova senha de acesso.' }, { property: 'og:title', content: 'Redefinir senha | Frávega' }, { property: 'og:description', content: 'Defina uma nova senha de acesso.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: Reset,
});
function Reset() {
  const navigate = useNavigate(); const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const password = String(new FormData(e.currentTarget).get('password')); if (password.length < 8) { toast.error('Use pelo menos 8 caracteres.'); return; } setLoading(true); const { error } = await supabase.auth.updateUser({ password }); setLoading(false); if (error) { toast.error('O link expirou. Solicite outro.'); return; } toast.success('Senha atualizada.'); void navigate({ to: '/admin' }); }
  return <main className="auth-page"><BrandLogo /><form className="auth-form" onSubmit={submit}><h1>Nova senha</h1><p>Escolha uma senha com pelo menos 8 caracteres.</p><div className="field"><label htmlFor="password">Senha</label><input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" /></div><Button className="continue-button" disabled={loading}>Salvar senha</Button></form></main>;
}
