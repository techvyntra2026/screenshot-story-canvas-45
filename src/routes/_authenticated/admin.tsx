import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, LayoutDashboard, Package, Settings, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/checkout/Brand';
import { adminOptions, saveIntegration, saveProduct, saveSettings, saveShipping, type AdminData } from '@/lib/admin.functions';
import { decimalToMinor, money } from '@/lib/checkout';
import { canActivateProvider } from '@/lib/payment-provider';

export const Route = createFileRoute('/_authenticated/admin')({
  head: () => ({ meta: [{ title: 'Painel administrativo | Frávega' }, { name: 'description', content: 'Gestão de produtos, integrações, pedidos, fretes e checkout.' }, { property: 'og:title', content: 'Painel administrativo | Frávega' }, { property: 'og:description', content: 'Gestão de produtos, integrações, pedidos, fretes e checkout.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: Admin,
});

type Section = 'overview' | 'products' | 'integrations' | 'shipping' | 'settings';
type Provider = 'mercado_pago' | 'stripe' | 'payu' | 'dlocal';
const providerNames: Record<Provider, string> = { mercado_pago: 'Mercado Pago', stripe: 'Stripe', payu: 'PayU', dlocal: 'dLocal' };

function Admin() {
  const { data, isLoading, error } = useQuery(adminOptions);
  if (isLoading) return <p className="no-access">Carregando…</p>;
  if (error) return <p className="no-access">Não foi possível carregar o painel.</p>;
  if (!data?.authorized) return <div className="no-access"><h1>Acesso não autorizado</h1><p>Esta conta não tem permissão administrativa confirmada.</p></div>;
  return <Dashboard data={data} />;
}

function Dashboard({ data }: { data: AdminData }) {
  const [section, setSection] = useState<Section>('overview');
  const sections = [
    { id: 'overview' as const, label: 'Visão geral', icon: LayoutDashboard },
    { id: 'products' as const, label: 'Produtos', icon: Package },
    { id: 'integrations' as const, label: 'Integrações e chaves', icon: CreditCard },
    { id: 'shipping' as const, label: 'Frete', icon: Truck },
    { id: 'settings' as const, label: 'Domínio da loja', icon: Settings },
  ];
  const s = data.statistics as Record<string, number>;
  return <main className="admin-page"><BrandLogo />
    <nav className="admin-section-nav" aria-label="Seções do painel">{sections.map(item => <button key={item.id} type="button" className={section === item.id ? 'active' : ''} onClick={() => setSection(item.id)}><item.icon />{item.label}</button>)}</nav>
    {section === 'overview' && <><div className="admin-page-heading"><div><h1>Visão geral</h1><p>Dados reais do banco.</p></div></div><div className="metrics-grid"><div className="metric-card"><span className="metric-label">Pedidos</span><strong>{s['orders'] ?? 0}</strong></div><div className="metric-card"><span className="metric-label">Vendas aprovadas</span><strong>{money(s['sales_minor'] ?? 0)}</strong></div><div className="metric-card"><span className="metric-label">Produtos ativos</span><strong>{data.products.filter(p => p.active).length}</strong></div></div><div className="config-notice"><Package /><div><h3>Origem do catálogo</h3><p>O domínio sozinho não importa produtos. Conecte a plataforma da loja ou cadastre produtos reais na seção Produtos.</p></div></div></>}
    {section === 'products' && <ProductsPanel products={data.products} />}
    {section === 'integrations' && <IntegrationPanel integration={data.integrations} />}
    {section === 'shipping' && <><div className="admin-page-heading"><div><h1>Configurações de frete</h1><p>Defina preços e prazos exibidos no checkout.</p></div></div>{data.shipping.map(m => <ShippingForm key={m.id} method={m} />)}</>}
    {section === 'settings' && <DomainSettings data={data} />}
  </main>;
}

function ProductsPanel({ products }: { products: AdminData['products'] }) {
  const qc = useQueryClient();
  const [name, setName] = useState(''); const [description, setDescription] = useState(''); const [price, setPrice] = useState(''); const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try { await saveProduct({ data: { name, description, price_minor: decimalToMinor(price), active: true } }); toast.success('Produto cadastrado.'); setName(''); setDescription(''); setPrice(''); await qc.invalidateQueries({ queryKey: ['admin'] }); await qc.invalidateQueries({ queryKey: ['checkout'] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar o produto.'); }
    finally { setSaving(false); }
  }
  return <><div className="admin-page-heading"><div><h1>Produtos e valores</h1><p>Estes são os produtos reais disponíveis para o carrinho do checkout.</p></div></div>
    <div className="config-notice"><Package /><div><h3>Importação da loja existente</h3><p>Para importar automaticamente, é necessário conectar a API da plataforma. Informar apenas o domínio não disponibiliza o catálogo.</p></div></div>
    <section className="admin-setting-item admin-form"><div className="setting-title"><div><h2>Adicionar produto</h2><p>Use valores em pesos argentinos, sem conversão de reais.</p></div></div><div className="field"><label htmlFor="product-name">Nome</label><input id="product-name" value={name} maxLength={150} onChange={e => setName(e.target.value)} /></div><div className="field"><label htmlFor="product-description">Descrição</label><textarea id="product-description" value={description} maxLength={1000} onChange={e => setDescription(e.target.value)} /></div><div className="field"><label htmlFor="product-price">Preço (ARS)</label><input id="product-price" inputMode="decimal" placeholder="0,00" value={price} onChange={e => setPrice(e.target.value)} /></div><Button className="admin-save" disabled={saving || !name.trim() || !price} onClick={save}>{saving ? 'Salvando…' : 'Cadastrar produto'}</Button></section>
    <section className="admin-setting-item"><div className="setting-title"><h2>Catálogo atual ({products.length})</h2></div>{products.length === 0 ? <p className="admin-empty">Nenhum produto cadastrado ou importado.</p> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Produto</th><th>Preço</th><th>Situação</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td>{p.name}</td><td>{money(p.price_minor)}</td><td><span className="status-badge">{p.active ? 'Ativo' : 'Inativo'}</span></td></tr>)}</tbody></table></div>}</section>
  </>;
}

function IntegrationPanel({ integration }: { integration: AdminData['integrations'] }) {
  const qc = useQueryClient();
  const initialProvider = integration.provider && integration.provider in providerNames ? integration.provider as Provider : '';
  const [provider, setProvider] = useState<Provider | ''>(initialProvider);
  const [publicKey, setPublicKey] = useState(integration.public_key ?? '');
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>(integration.environment === 'production' ? 'production' : 'sandbox');
  const [active, setActive] = useState(integration.active);
  const [saving, setSaving] = useState(false);
  const activationAvailable = provider !== '' && canActivateProvider(provider, integration.secret_configured);
  async function save() {
    if (!provider) { toast.error('Selecione o gateway.'); return; }
    setSaving(true);
    try { await saveIntegration({ data: { provider, publicKey: publicKey.trim() || null, environment, active } }); toast.success('Integração salva. Pagamentos continuam desativados até a validação completa.'); await qc.invalidateQueries({ queryKey: ['admin'] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar a integração.'); }
    finally { setSaving(false); }
  }
  return <><div className="admin-page-heading"><div><h1>Integrações e chaves</h1><p>Configure a identificação pública e acompanhe a situação do gateway.</p></div></div>
    <div className="config-notice"><CreditCard /><div><h3>Chave privada protegida</h3><p>A chave secreta ou access token não deve ser digitada nesta tela nem salva no banco. Ela será solicitada em um formulário seguro da plataforma após a escolha do gateway.</p></div></div>
    <section className="admin-setting-item admin-form"><div className="setting-title"><div><h2>Gateway de pagamento</h2><p>Pagamentos somente são ativados com checkout oficial e confirmação autenticada.</p></div></div>
      <div className="field"><label htmlFor="gateway">Gateway</label><select id="gateway" value={provider} onChange={e => { setProvider(e.target.value as Provider | ''); setActive(false); }}><option value="">Selecione</option>{Object.entries(providerNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>
      <div className="field"><label htmlFor="environment">Ambiente</label><select id="environment" value={environment} onChange={e => setEnvironment(e.target.value as 'sandbox' | 'production')}><option value="sandbox">Teste (sandbox)</option><option value="production">Produção</option></select></div>
      <div className="field"><label htmlFor="public-key">Chave pública (quando exigida pelo gateway)</label><input id="public-key" value={publicKey} maxLength={500} autoComplete="off" onChange={e => setPublicKey(e.target.value)} /></div>
      <div className="secret-status"><div><strong>Chave privada / access token</strong><span className={`status-badge ${integration.secret_configured ? 'approved' : ''}`}>{integration.secret_configured ? 'Configurada' : 'Não configurada'}</span></div><p>O valor secreto nunca aparece no painel ou no navegador.</p></div>
      <label className="activation-check"><input type="checkbox" checked={active && activationAvailable} disabled={!activationAvailable} onChange={e => setActive(e.target.checked)} /> Ativar pagamentos após validação completa</label>
      {!activationAvailable && <p className="field-help">A ativação será liberada depois que a chave privada e a integração oficial estiverem configuradas.</p>}
      <Button className="admin-save" disabled={saving} onClick={save}>{saving ? 'Salvando…' : 'Salvar integração'}</Button>
    </section>
  </>;
}

function DomainSettings({ data }: { data: AdminData }) {
  const qc = useQueryClient(); const [domain, setDomain] = useState(data.settings.store_domain);
  async function saveDomain() { try { await saveSettings({ data: { brand_name: data.settings.brand_name, store_domain: domain, banner_url: data.settings.banner_url, banner_active: data.settings.banner_active, banner_size: data.settings.banner_size as 'small' | 'medium' | 'large' } }); toast.success('Domínio salvo.'); await qc.invalidateQueries({ queryKey: ['admin'] }); await qc.invalidateQueries({ queryKey: ['checkout'] }); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } }
  return <><div className="admin-page-heading"><div><h1>Domínio da loja</h1><p>Endereço usado no botão “Volver a la tienda”.</p></div></div><section className="admin-setting-item admin-form"><div className="field"><input aria-label="Domínio da loja" value={domain} placeholder="https://www.sualoja.com.ar" onChange={e => setDomain(e.target.value)} /></div><p className="field-help">O domínio define o retorno à loja; a importação de produtos exige conexão com a plataforma.</p><Button className="admin-save" onClick={saveDomain}>Salvar domínio</Button></section></>;
}

function ShippingForm({ method }: { method: AdminData['shipping'][number] }) {
  const qc = useQueryClient();
  const [price, setPrice] = useState(method.price_minor === null ? '' : (method.price_minor / 100).toFixed(2));
  const [min, setMin] = useState(method.min_days); const [max, setMax] = useState(method.max_days); const [active, setActive] = useState(method.active);
  async function save() { try { await saveShipping({ data: { id: method.id as 'standard' | 'express', name: method.name, active, price_minor: price === '' ? null : decimalToMinor(price), min_days: min, max_days: max } }); toast.success('Frete salvo.'); await qc.invalidateQueries({ queryKey: ['admin'] }); await qc.invalidateQueries({ queryKey: ['checkout'] }); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } }
  return <section className="admin-setting-item admin-form"><div className="setting-title"><h2>{method.name}</h2><label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Ativo</label></div><div className="setting-fields"><div className="field"><label>Preço (ARS)</label><input value={price} onChange={e => setPrice(e.target.value)} /></div><div className="field"><label>Prazo mínimo</label><input type="number" value={min} onChange={e => setMin(Number(e.target.value))} /></div><div className="field"><label>Prazo máximo</label><input type="number" value={max} onChange={e => setMax(Number(e.target.value))} /></div></div><Button className="admin-save" onClick={save}>Salvar</Button></section>;
}
