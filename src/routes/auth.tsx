import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/checkout/Brand';

export const Route = createFileRoute('/auth')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({ meta: [{ title: 'Acesso administrativo | Frávega' }, { name: 'description', content: 'Entre na área administrativa do checkout Frávega.' }, { property: 'og:title', content: 'Acesso administrativo | Frávega' }, { property: 'og:description', content: 'Entre na área administrativa do checkout Frávega.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget);
    const email = String(form.get('email')); const password = String(form.get('password'));
    if (password.length < 8) { toast.error('A senha precisa ter pelo menos 8 caracteres.'); return; }
    setLoading(true);
    const result = mode === 'in' ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
    setLoading(false);
    if (result.error) { toast.error(mode === 'in' ? 'E-mail ou senha inválidos.' : result.error.message); return; }
    if (mode === 'up' && !result.data.session) { toast.success('Confirme seu e-mail para liberar o acesso.'); setMode('in'); return; }
    void navigate({ to: '/admin', replace: true });
  }
  return <main className="auth-page"><BrandLogo /><form className="auth-form" onSubmit={submit}>
    <h1>{mode === 'in' ? 'Entrar no painel' : 'Criar acesso'}</h1>
    <p>Somente contas autorizadas e confirmadas acessam a administração.</p>
    <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" required autoComplete="email" /></div>
    <div className="field"><label htmlFor="password">Senha</label><input id="password" name="password" type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></div>
    <Button className="continue-button" disabled={loading}>{loading ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta'}</Button>
    <div className="auth-actions"><Button type="button" variant="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Criar conta' : 'Já tenho conta'}</Button>
    {mode === 'in' && <Button type="button" variant="link" onClick={async () => { const email = (document.getElementById('email') as HTMLInputElement).value; if (!email) { toast.error('Informe seu e-mail.'); return; } await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }); toast.success('Se a conta existir, enviaremos um link.'); }}>Esqueci a senha</Button>}</div>
  </form></main>;
}
