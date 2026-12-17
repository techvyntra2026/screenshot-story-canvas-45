import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, LayoutDashboard, Package, Settings, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/checkout/Brand";
import {
  adminOptions,
  savePaymentGateway,
  saveProduct,
  saveSettings,
  saveShipping,
  sendGatewayWebhookTest,
  testPaymentGateway,
  type AdminData,
} from "@/lib/admin.functions";
import { decimalToMinor, money } from "@/lib/checkout";
import { canActivateGateway, paymentProviders } from "@/lib/payment-provider";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Painel administrativo | Frávega" },
      {
        name: "description",
        content: "Gestão de produtos, integrações, pedidos, fretes e checkout.",
      },
      { property: "og:title", content: "Painel administrativo | Frávega" },
      {
        property: "og:description",
        content: "Gestão de produtos, integrações, pedidos, fretes e checkout.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

type Section = "overview" | "products" | "integrations" | "shipping" | "settings";
type GatewayConfig = AdminData["gateways"][number];

function Admin() {
  const { data, isLoading, error } = useQuery(adminOptions);
  if (isLoading) return <p className="no-access">Carregando…</p>;
  if (error) return <p className="no-access">Não foi possível carregar o painel.</p>;
  if (!data?.authorized)
    return (
      <div className="no-access">
        <h1>Acesso não autorizado</h1>
        <p>Esta conta não tem permissão administrativa confirmada.</p>
      </div>
    );
  return <Dashboard data={data} />;
}

function Dashboard({ data }: { data: AdminData }) {
  const [section, setSection] = useState<Section>("overview");
  const sections = [
    { id: "overview" as const, label: "Visão geral", icon: LayoutDashboard },
    { id: "products" as const, label: "Produtos", icon: Package },
    { id: "integrations" as const, label: "Configurações de Pagamento", icon: CreditCard },
    { id: "shipping" as const, label: "Frete", icon: Truck },
    { id: "settings" as const, label: "Domínio da loja", icon: Settings },
  ];
  const s = data.statistics as Record<string, number>;
  return (
    <main className="admin-page">
      <BrandLogo />
      <nav className="admin-section-nav" aria-label="Seções do painel">
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            className={section === item.id ? "active" : ""}
            onClick={() => setSection(item.id)}
          >
            <item.icon />
            {item.label}
          </button>
        ))}
      </nav>
      {section === "overview" && (
        <>
          <div className="admin-page-heading">
            <div>
              <h1>Visão geral</h1>
              <p>Dados reais do banco.</p>
            </div>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span className="metric-label">Pedidos</span>
              <strong>{s["orders"] ?? 0}</strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">Vendas aprovadas</span>
              <strong>{money(s["sales_minor"] ?? 0)}</strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">Produtos ativos</span>
              <strong>{data.products.filter((p) => p.active).length}</strong>
            </div>
          </div>
          <div className="config-notice">
            <Package />
            <div>
              <h3>Origem do catálogo</h3>
              <p>
                A loja própria envia produtos e preços por sessões assinadas. O cadastro manual na
                seção Produtos é apenas uma alternativa.
              </p>
            </div>
          </div>
        </>
      )}
      {section === "products" && <ProductsPanel products={data.products} />}
      {section === "integrations" && <PaymentSettings gateways={data.gateways} />}
      {section === "shipping" && (
        <>
          <div className="admin-page-heading">
            <div>
              <h1>Configurações de frete</h1>
              <p>Defina preços e prazos exibidos no checkout.</p>
            </div>
          </div>
          {data.shipping.map((m) => (
            <ShippingForm key={m.id} method={m} />
          ))}
        </>
      )}
      {section === "settings" && <DomainSettings data={data} />}
    </main>
  );
}

function ProductsPanel({ products }: { products: AdminData["products"] }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await saveProduct({
        data: { name, description, price_minor: decimalToMinor(price), active: true },
      });
      toast.success("Produto cadastrado.");
      setName("");
      setDescription("");
      setPrice("");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      await qc.invalidateQueries({ queryKey: ["checkout"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar o produto.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Produtos e valores</h1>
          <p>Estes são os produtos reais disponíveis para o carrinho do checkout.</p>
        </div>
      </div>
      <div className="config-notice">
        <Package />
        <div>
          <h3>Integração direta da loja própria</h3>
          <p>
            O backend da loja envia os dados de cada compra com preço validado; não é necessário
            recadastrar esses produtos. O formulário abaixo serve apenas para o carrinho manual.
          </p>
        </div>
      </div>
      <section className="admin-setting-item admin-form">
        <div className="setting-title">
          <div>
            <h2>Adicionar produto</h2>
            <p>Use valores em pesos argentinos, sem conversão de reais.</p>
          </div>
        </div>
        <div className="field">
          <label htmlFor="product-name">Nome</label>
          <input
            id="product-name"
            value={name}
            maxLength={150}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="product-description">Descrição</label>
          <textarea
            id="product-description"
            value={description}
            maxLength={1000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="product-price">Preço (ARS)</label>
          <input
            id="product-price"
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <Button className="admin-save" disabled={saving || !name.trim() || !price} onClick={save}>
          {saving ? "Salvando…" : "Cadastrar produto"}
        </Button>
      </section>
      <section className="admin-setting-item">
        <div className="setting-title">
          <h2>Catálogo atual ({products.length})</h2>
        </div>
        {products.length === 0 ? (
          <p className="admin-empty">Nenhum produto cadastrado ou importado.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Preço</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{money(p.price_minor)}</td>
                    <td>
                      <span className="status-badge">{p.active ? "Ativo" : "Inativo"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function PaymentSettings({ gateways }: { gateways: AdminData["gateways"] }) {
  const [editing, setEditing] = useState<string | null>(null);
  if (editing !== null)
    return (
      <GatewayForm
        key={editing}
        config={gateways.find((gateway) => gateway.id === editing)}
        onDone={() => setEditing(null)}
      />
    );
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Configurações de Pagamento</h1>
          <p>Conecte diferentes gateways por adaptadores independentes.</p>
        </div>
        <Button onClick={() => setEditing("new")}>Novo gateway</Button>
      </div>
      <div className="config-notice">
        <CreditCard />
        <div>
          <h3>Credenciais protegidas</h3>
          <p>
            API Key, API Secret, Access Token e campos adicionais são criptografados no backend. Os
            valores nunca retornam ao navegador.
          </p>
        </div>
      </div>
      {gateways.length === 0 ? (
        <p className="admin-empty">Nenhum gateway configurado.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Adaptador</th>
                <th>Ambiente</th>
                <th>Situação</th>
                <th>Webhook</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {gateways.map((gateway) => (
                <tr key={gateway.id}>
                  <td>
                    {gateway.name}
                    {gateway.is_primary && (
                      <span className="status-badge approved gateway-primary">Principal</span>
                    )}
                  </td>
                  <td>{gateway.adapter_key}</td>
                  <td>{gateway.environment === "production" ? "Produção" : "Teste"}</td>
                  <td>
                    <span className={`status-badge ${gateway.is_active ? "approved" : ""}`}>
                      {gateway.is_active ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td>{gateway.webhook_verified_at ? "Autenticado" : "Pendente"}</td>
                  <td>
                    <Button variant="outline" onClick={() => setEditing(gateway.id)}>
                      Configurar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function GatewayForm({
  config,
  onDone,
}: {
  config: GatewayConfig | undefined;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(config?.name ?? "");
  const [adapterKey, setAdapterKey] = useState(config?.adapter_key ?? "");
  const [environment, setEnvironment] = useState<"sandbox" | "production">(
    config?.environment === "production" ? "production" : "sandbox",
  );
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [additionalText, setAdditionalText] = useState("");
  const [active, setActive] = useState(config?.is_active ?? false);
  const [primary, setPrimary] = useState(config?.is_primary ?? false);
  const [saving, setSaving] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const webhookPath = config ? `/api/public/payments/webhooks/${config.id}` : "";
  const webhookUrl = config ? `${origin}${webhookPath}` : "";
  const activationAvailable = canActivateGateway({
    adapterKey,
    credentialsConfigured: (config?.configured_fields.length ?? 0) > 0,
    webhookVerified: Boolean(config?.webhook_verified_at),
  });
  function credentialsChanged() {
    setActive(false);
    setPrimary(false);
  }
  async function testConnection() {
    if (!config) return;
    setTestingApi(true);
    try {
      const res = await testPaymentGateway({ data: { id: config.id } });
      const who = res.seller?.name || res.seller?.companyName || res.seller?.email;
      toast.success(
        who ? `Conexão validada na Paradise (${who}).` : "Conexão com o gateway validada.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao validar conexão.");
    } finally {
      setTestingApi(false);
    }
  }
  async function testWebhook() {
    if (!config) return;
    setTestingWebhook(true);
    try {
      const res = await sendGatewayWebhookTest({ data: { id: config.id } });
      await qc.invalidateQueries({ queryKey: ["admin"] });
      if (res.webhookVerified) {
        toast.success(
          `Webhook autenticado com sucesso (transação ${res.transactionId}). Agora você pode ativar o gateway.`,
        );
      } else {
        toast.info(
          `Cobrança de teste ${res.transactionId} criada na Paradise. Aguardando o recebimento do webhook na URL configurada.`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível testar o webhook.");
    } finally {
      setTestingWebhook(false);
    }
  }
  async function copyWebhook() {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard.writeText(webhookUrl);
      toast.success("URL de webhook copiada.");
    } catch {
      toast.error("Não foi possível copiar a URL.");
    }
  }
  async function save() {
    const additional: Record<string, string> = {};
    try {
      if (additionalText.trim()) {
        const parsed: unknown = JSON.parse(additionalText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
          throw new Error("Formato inválido.");
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value !== "string")
            throw new Error("Todos os valores adicionais devem ser texto.");
          additional[key] = value;
        }
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Informe credenciais adicionais em JSON válido.",
      );
      return;
    }
    setSaving(true);
    try {
      await savePaymentGateway({
        data: {
          id: config?.id ?? null,
          name,
          adapterKey,
          environment,
          active,
          primary,
          credentials: { apiKey, apiSecret, accessToken, additional },
        },
      });
      toast.success("Gateway salvo com credenciais protegidas.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o gateway.");
    } finally {
      setSaving(false);
    }
  }
  const credentialField = (
    id: string,
    label: string,
    value: string,
    setValue: (value: string) => void,
  ) => (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {config?.configured_fields.includes(id) && <span> — configurada</span>}
      </label>
      <input
        id={id}
        type="password"
        value={value}
        autoComplete="new-password"
        placeholder={config ? "Deixe em branco para manter" : ""}
        onChange={(event) => {
          setValue(event.target.value);
          credentialsChanged();
        }}
      />
    </div>
  );
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>{config ? `Configurar ${config.name}` : "Novo gateway"}</h1>
          <p>Credenciais somente de escrita e webhook individual.</p>
        </div>
        <Button variant="outline" onClick={onDone}>
          Voltar
        </Button>
      </div>
      <section className="admin-setting-item admin-form">
        <div className="field">
          <label htmlFor="gateway-name">Nome do gateway</label>
          <input
            id="gateway-name"
            value={name}
            maxLength={100}
            placeholder="Paradise ARS"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="adapter-key">Identificador do adaptador</label>
          <input
            id="adapter-key"
            value={adapterKey}
            maxLength={100}
            placeholder="paradise"
            onChange={(event) => {
              setAdapterKey(event.target.value);
              credentialsChanged();
            }}
          />
          <p className="field-help">
            Adaptadores disponíveis: {Object.keys(paymentProviders).join(", ") || "nenhum"}. Para
            Paradise, informe <code>paradise</code>.
          </p>
        </div>
        <div className="field">
          <label htmlFor="gateway-environment">Ambiente</label>
          <select
            id="gateway-environment"
            value={environment}
            onChange={(event) => {
              setEnvironment(event.target.value as "sandbox" | "production");
              credentialsChanged();
            }}
          >
            <option value="sandbox">Teste (sandbox)</option>
            <option value="production">Produção</option>
          </select>
        </div>
        {credentialField("apiKey", "API Key / Secret Key (Paradise X-API-Key)", apiKey, setApiKey)}
        {credentialField("apiSecret", "API Secret (opcional)", apiSecret, setApiSecret)}
        {credentialField("accessToken", "Access Token (opcional)", accessToken, setAccessToken)}
        <div className="field">
          <label htmlFor="additional-credentials">Outras credenciais (JSON)</label>
          <textarea
            id="additional-credentials"
            value={additionalText}
            placeholder={'{"store_id":"9139"}'}
            onChange={(event) => {
              setAdditionalText(event.target.value);
              credentialsChanged();
            }}
          />
          <p className="field-help">
            Campos já configurados: {config?.configured_fields.join(", ") || "nenhum"}.
          </p>
        </div>
        <div className="field">
          <label htmlFor="webhook-url">URL de Webhook</label>
          <div style={{ display: "flex", gap: "8px" }}>
            <input
              id="webhook-url"
              readOnly
              value={config ? webhookUrl : "Salve o gateway para gerar a URL"}
            />
            {config && (
              <Button type="button" variant="outline" onClick={copyWebhook}>
                Copiar
              </Button>
            )}
          </div>
          <p className="field-help">
            Esta URL é enviada automaticamente como <code>postback_url</code> e também pode ser
            copiada para o painel da Paradise.
          </p>
        </div>
        {config &&
          (config.configured_fields.length ?? 0) > 0 &&
          Boolean(paymentProviders[adapterKey]) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "16px" }}>
              <Button
                type="button"
                variant="outline"
                disabled={testingApi}
                onClick={testConnection}
              >
                {testingApi ? "Validando API…" : "Testar credenciais na API"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={testingWebhook}
                onClick={testWebhook}
              >
                {testingWebhook ? "Testando webhook…" : "Gerar cobrança de teste p/ webhook"}
              </Button>
            </div>
          )}
        <label className="activation-check">
          <input
            type="checkbox"
            checked={active}
            disabled={!active && !activationAvailable}
            onChange={(event) => {
              setActive(event.target.checked);
              if (!event.target.checked) setPrimary(false);
            }}
          />{" "}
          Ativar integração
        </label>
        <label className="activation-check">
          <input
            type="checkbox"
            checked={primary}
            disabled={!active || !activationAvailable}
            onChange={(event) => setPrimary(event.target.checked)}
          />{" "}
          Usar como gateway principal
        </label>
        {!activationAvailable && (
          <p className="field-help">
            A ativação será liberada somente com adaptador registrado, credenciais e webhook
            autenticado.
          </p>
        )}
        <Button
          className="admin-save"
          disabled={saving || !name.trim() || !adapterKey.trim()}
          onClick={save}
        >
          {saving ? "Salvando…" : "Salvar gateway"}
        </Button>
      </section>
    </>
  );
}

function DomainSettings({ data }: { data: AdminData }) {
  const qc = useQueryClient();
  const [domain, setDomain] = useState(data.settings.store_domain);
  async function saveDomain() {
    try {
      await saveSettings({
        data: {
          brand_name: data.settings.brand_name,
          store_domain: domain,
          banner_url: data.settings.banner_url,
          banner_active: data.settings.banner_active,
          banner_size: data.settings.banner_size as "small" | "medium" | "large",
        },
      });
      toast.success("Domínio salvo.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      await qc.invalidateQueries({ queryKey: ["checkout"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar.");
    }
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Domínio da loja</h1>
          <p>Endereço usado no botão “Volver a la tienda”.</p>
        </div>
      </div>
      <section className="admin-setting-item admin-form">
        <div className="field">
          <input
            aria-label="Domínio da loja"
            value={domain}
            placeholder="https://www.sualoja.com.ar"
            onChange={(e) => setDomain(e.target.value)}
          />
        </div>
        <p className="field-help">
          O domínio define o retorno à loja; os produtos chegam ao checkout pela sessão assinada no
          backend.
        </p>
        <Button className="admin-save" onClick={saveDomain}>
          Salvar domínio
        </Button>
      </section>
    </>
  );
}

function ShippingForm({ method }: { method: AdminData["shipping"][number] }) {
  const qc = useQueryClient();
  const [price, setPrice] = useState(
    method.price_minor === null ? "" : (method.price_minor / 100).toFixed(2),
  );
  const [min, setMin] = useState(method.min_days);
  const [max, setMax] = useState(method.max_days);
  const [active, setActive] = useState(method.active);
  async function save() {
    try {
      await saveShipping({
        data: {
          id: method.id as "standard" | "express",
          name: method.name,
          active,
          price_minor: price === "" ? null : decimalToMinor(price),
          min_days: min,
          max_days: max,
        },
      });
      toast.success("Frete salvo.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      await qc.invalidateQueries({ queryKey: ["checkout"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar.");
    }
  }
  return (
    <section className="admin-setting-item admin-form">
      <div className="setting-title">
        <h2>{method.name}</h2>
        <label>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{" "}
          Ativo
        </label>
      </div>
      <div className="setting-fields">
        <div className="field">
          <label>Preço (ARS)</label>
          <input value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="field">
          <label>Prazo mínimo</label>
          <input type="number" value={min} onChange={(e) => setMin(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Prazo máximo</label>
          <input type="number" value={max} onChange={(e) => setMax(Number(e.target.value))} />
        </div>
      </div>
      <Button className="admin-save" onClick={save}>
        Salvar
      </Button>
    </section>
  );
}
