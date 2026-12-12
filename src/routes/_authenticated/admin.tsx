import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/checkout/Brand';
import { adminOptions, saveSettings, saveShipping, type AdminData } from '@/lib/admin.functions';
import { decimalToMinor, money } from '@/lib/checkout';

export const Route = createFileRoute('/_authenticated/admin')({
  head: () => ({ meta: [{ title: 'Painel administrativo | Frávega' }, { name: 'description', content: 'Gestão de pedidos, fretes e checkout.' }, { property: 'og:title', content: 'Painel administrativo | Frávega' }, { property: 'og:description', content: 'Gestão de pedidos, fretes e checkout.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: Admin,
});

function Admin() {
  const { data, isLoading, error } = useQuery(adminOptions);
  if (isLoading) return <p className="no-access">Carregando…</p>;
  if (error) return <p className="no-access">Não foi possível carregar o painel.</p>;
  if (!data?.authorized) return <div className="no-access"><h1>Acesso não autorizado</h1><p>Esta conta não tem permissão administrativa confirmada.</p></div>;
  return <Dashboard data={data} />;
}

function Dashboard({ data }: { data: AdminData }) {
  const qc = useQueryClient();
  const [domain, setDomain] = useState(data.settings.store_domain);
  const s = data.statistics as Record<string, number>;
  async function saveDomain() { try { await saveSettings({ data: { brand_name: data.settings.brand_name, store_domain: domain, banner_url: data.settings.banner_url, banner_active: data.settings.banner_active, banner_size: data.settings.banner_size as 'small' | 'medium' | 'large' } }); toast.success('Domínio salvo.'); void qc.invalidateQueries(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } }
  return <main className="admin-page"><BrandLogo /><div className="admin-page-heading"><div><h1>Visão geral</h1><p>Dados reais do banco.</p></div></div>
    <div className="metrics-grid"><div className="metric-card"><span className="metric-label">Pedidos</span><strong>{s['orders'] ?? 0}</strong></div><div className="metric-card"><span className="metric-label">Vendas aprovadas</span><strong>{money(s['sales_minor'] ?? 0)}</strong></div><div className="metric-card"><span className="metric-label">Pendentes</span><strong>{s['pending'] ?? 0}</strong></div></div>
    <section className="admin-setting-item admin-form"><div className="setting-title"><div><h2>Domínio da loja</h2><p>Endereço usado no botão “Volver a la tienda”.</p></div></div><div className="field"><input value={domain} placeholder="https://www.sualoja.com.ar" onChange={e => setDomain(e.target.value)} /></div><Button className="admin-save" onClick={saveDomain}>Salvar domínio</Button></section>
    {data.shipping.map(m => <ShippingForm key={m.id} method={m} />)}
  </main>;
}

function ShippingForm({ method }: { method: AdminData['shipping'][number] }) {
  const qc = useQueryClient();
  const [price, setPrice] = useState(method.price_minor === null ? '' : (method.price_minor / 100).toFixed(2));
  const [min, setMin] = useState(method.min_days); const [max, setMax] = useState(method.max_days); const [active, setActive] = useState(method.active);
  async function save() { try { await saveShipping({ data: { id: method.id as 'standard' | 'express', name: method.name, active, price_minor: price === '' ? null : decimalToMinor(price), min_days: min, max_days: max } }); toast.success('Frete salvo.'); void qc.invalidateQueries(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } }
  return <section className="admin-setting-item admin-form"><div className="setting-title"><h2>{method.name}</h2><label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Ativo</label></div><div className="setting-fields"><div className="field"><label>Preço (ARS)</label><input value={price} onChange={e => setPrice(e.target.value)} /></div><div className="field"><label>Prazo mínimo</label><input type="number" value={min} onChange={e => setMin(Number(e.target.value))} /></div><div className="field"><label>Prazo máximo</label><input type="number" value={max} onChange={e => setMax(Number(e.target.value))} /></div></div><Button className="admin-save" onClick={save}>Salvar</Button></section>;
}
