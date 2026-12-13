# Arquitetura necessária para Configurações de Pagamento

## Diagnóstico atual

- O checkout calcula valores em centavos de ARS e valida novamente os preços no servidor.
- Existe apenas um registro de configuração de pagamento, sem suporte a vários gateways ou escolha de principal.
- Não há adaptador de gateway implementado, criação de pagamento, consulta de status ou webhook.
- A finalização está bloqueada de propósito e não coleta cartão nem aprova pagamentos.

## Estrutura proposta

### 1. Configurações de Pagamento

Cada gateway terá nome livre, identificador do adaptador, ambiente, situação e marcação de principal. O sistema permitirá vários gateways, com no máximo um principal ativo.

A URL de webhook será gerada pelo checkout para cada gateway. O painel mostrará essa URL para copiar no provedor; isso evita que uma URL externa seja confundida com o endpoint que precisa receber a notificação.

### 2. Credenciais protegidas

API Key, API Secret, Access Token e campos adicionais serão preenchidos como valores somente de escrita. O backend criptografará o conjunto com AES-256-GCM antes de salvar. O banco guardará apenas ciphertext, IV e versão da chave; a chave mestra ficará no gerenciador de segredos.

As funções de leitura nunca devolverão credenciais. O painel mostrará somente “configurada/não configurada” e permitirá substituir ou remover valores.

### 3. Adaptadores independentes

Cada provedor implementará o mesmo contrato:

- `createPayment`: cria cobrança oficial/tokenizada em ARS.
- `getPaymentStatus`: consulta a situação real na API.
- `verifyWebhook`: valida assinatura, timestamp e identificador da notificação.
- `mapStatus`: converte a resposta do provedor para pendente, aprovado ou rejeitado.

Um registro associa o identificador escolhido ao adaptador. Adicionar outro gateway exige um adaptador compatível com sua API, sem alterar as etapas do checkout.

### 4. Pagamentos e webhooks

A criação usará o total calculado no servidor e uma chave de idempotência. O webhook dedicado preservará o corpo original, validará a autenticidade antes de qualquer escrita e ignorará notificações repetidas. Somente confirmação autêntica poderá marcar um pagamento como aprovado.

### 5. Ativação segura

Uma integração desconhecida poderá ser cadastrada, mas não ativada. Para ativar e definir como principal serão necessários: adaptador registrado, credenciais completas, moeda ARS e validação do webhook. Nenhum gateway genérico será tratado como funcional apenas porque possui credenciais.

## O que ainda depende do provedor

O primeiro gateway e sua documentação oficial são necessários para implementar e testar criação, consulta e assinatura de webhook. Credenciais sozinhas não tornam provedores diferentes interoperáveis.
