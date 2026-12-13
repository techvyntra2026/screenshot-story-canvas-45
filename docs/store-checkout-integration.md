# Integração direta: loja própria → checkout

## Fluxo

1. O cliente escolhe produtos, variações e quantidades e clica em **Comprar**.
2. O backend da loja busca cada produto no próprio catálogo e calcula o preço atual. Nunca aceite `unitPriceMinor` enviado pelo navegador.
3. O backend da loja chama `POST /api/public/checkout-sessions` no checkout, assinando o corpo com HMAC-SHA256.
4. O checkout salva uma cópia privada e temporária dos itens e devolve `checkoutUrl`.
5. O backend responde essa URL à loja, que redireciona o cliente. O navegador recebe apenas o ID opaco da sessão.
6. Ao finalizar, o checkout recalcula o total usando os valores privados da sessão, não parâmetros da URL.

## Endpoint

Publicado: `https://screenshot-story-canvas-45.lovable.app/api/public/checkout-sessions`

Headers:

- `Content-Type: application/json`
- `x-checkout-timestamp`: timestamp Unix atual, em segundos; validade de 5 minutos.
- `x-checkout-signature`: HMAC-SHA256 em hexadecimal de `"<timestamp>.<rawBody>"`, usando o segredo compartilhado `STORE_CHECKOUT_SHARED_SECRET`.

O segredo deve existir somente nas variáveis de ambiente dos dois backends. Nunca inclua esse valor no JavaScript da loja, no navegador ou em URLs.

## Corpo

```json
{
  "requestId": "UUID único gerado pelo backend da loja",
  "storeDomain": "https://www.sualoja.com.ar",
  "currency": "ARS",
  "expiresInMinutes": 30,
  "items": [
    {
      "productId": "ID original no catálogo da loja",
      "variationId": "ID da variação ou null",
      "name": "Nome atual do produto",
      "description": "Descrição atual",
      "imageUrl": "https://www.sualoja.com.ar/imagens/produto.jpg",
      "variationName": "Cor preta, tamanho M ou null",
      "unitPriceMinor": 129999,
      "quantity": 2
    }
  ]
}
```

`unitPriceMinor` usa centavos: `129999` representa ARS 1.299,99. São aceitos de 1 a 50 itens, quantidade de 1 a 99 por item e expiração entre 15 e 120 minutos.

`requestId` é idempotente: repetir exatamente a mesma requisição não duplica a sessão. Gere outro `requestId` para uma nova compra ou para alterar o carrinho.

## Resposta

```json
{
  "sessionId": "UUID privado da sessão",
  "checkoutUrl": "https://screenshot-story-canvas-45.lovable.app/?sessao=UUID",
  "expiresAt": "data e hora de expiração"
}
```

## Exemplo para backend Node.js

```js
import crypto from "node:crypto";

const rawBody = JSON.stringify({
  requestId: crypto.randomUUID(),
  storeDomain: "https://www.sualoja.com.ar",
  currency: "ARS",
  expiresInMinutes: 30,
  items: authoritativeItemsFromYourDatabase,
});

const timestamp = Math.floor(Date.now() / 1000).toString();
const signature = crypto
  .createHmac("sha256", process.env.STORE_CHECKOUT_SHARED_SECRET)
  .update(`${timestamp}.${rawBody}`)
  .digest("hex");

const response = await fetch("https://screenshot-story-canvas-45.lovable.app/api/public/checkout-sessions", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-checkout-timestamp": timestamp,
    "x-checkout-signature": signature,
  },
  body: rawBody,
});

const result = await response.json();
if (!response.ok) throw new Error(result.error);
// Responda result.checkoutUrl ao botão Comprar e redirecione o cliente.
```

## Regras obrigatórias no backend da loja

- O botão Comprar deve chamar o backend da loja, nunca o endpoint do checkout diretamente pelo navegador.
- IDs, nomes, descrições, imagens, preços e variações devem vir do catálogo persistido na loja.
- O backend deve verificar se cada variação pertence ao produto e se está disponível.
- A quantidade pode ser enviada pelo cliente, mas precisa ser limitada e validada no backend.
- Não registre o segredo, assinaturas ou credenciais em logs.
