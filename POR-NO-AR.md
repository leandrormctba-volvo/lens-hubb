# Lens Hubb: pôr no ar

Use sempre o seu **e-mail pessoal** nestas contas, não o da empresa. Elas guardam o seu negócio.

## Feito

- [x] Conta e projeto `lens-hubb-br` no Supabase, em São Paulo
- [x] Banco de dados e regras de segurança instalados
- [x] Regras conferidas no Supabase real: 26 de 26 (`supabase/testes/testar_no_supabase.sql`)
- [x] Endereço e chave pública em `assets/js/config.js`
- [x] Site real, em teste: https://leandrormctba-volvo.github.io/lens-hubb/real/ (contas, página do fotógrafo, aprovação, eventos, envio de fotos com marca d'água, busca e carrinho)
- [x] Primeira conta criada no site real e transformada em administrador; primeiro fotógrafo aprovado e primeira foto enviada
- [x] Marcação salva no site real e busca pelo número conferida como visitante
- [x] Galerias privadas com senha, seleção de fotos e tela para baixar o original da compra (a tela aparece quando existir compra paga)
- [ ] **Agora:** abrir a conta no Mercado Pago para ligar o pagamento

A senha do banco e a chave **Secret / service_role** ficam só com você. Não mande para ninguém nem cole no site.

## Depois

| Etapa | Quem faz |
|---|---|
| Testar uma galeria privada com fotos de verdade, num celular | Você |
| Criar a conta no Mercado Pago (CNPJ ou MEI, de preferência) e a aplicação com divisão de pagamentos | Você |
| Ligar Pix e cartão e testar com dinheiro de teste | Claude e você |
| Contratar o envio de e-mails (confirmação de conta e nova senha). O e-mail que vem no Supabase é só para testes | Você, com a ajuda do Claude |
| Registrar o domínio em https://registro.br | Você |
| Criar conta na hospedagem definitiva (sugestão: Cloudflare Pages) | Você |
| Termos de uso, política de privacidade e contrato com fotógrafos | Advogado |
| Primeiro evento real, com um fotógrafo conhecido | Você |

## Mercado Pago: o que fazer

Conferido na documentação oficial em 17/12/2026: [requisitos](https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/prerequisites), [criar a aplicação](https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/create-configuration) e [cobrança com comissão](https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace).

1. Crie a conta de **vendedor** da Lens Hubb e complete a verificação de identidade até o **nível 6** (eles chamam de KYC 6).
2. Em **Suas integrações**, clique em **Criar aplicação**. Escolha **Pagamentos online**, **Checkout Pro** e o modelo **Marketplace**.
3. Pare aí. O campo **Redirect URL** e as chaves entram depois, na etapa de ligar o pagamento. Não cole o Access Token nem o Client Secret no chat, no GitHub ou no site.

Como a divisão funciona: cada fotógrafo conecta a conta dele à Lens Hubb. A taxa do Mercado Pago sai da parte do fotógrafo, e depois a comissão da Lens Hubb. A autorização vale 6 meses e precisa ser renovada. Numa devolução, cada um devolve a sua parte; se o fotógrafo não tiver saldo, a Lens Hubb devolve pelo menos a dela.

Pergunte ao atendimento, porque essas páginas não dizem: se pode ser CPF, MEI ou CNPJ, se o Pix entra na divisão e quais são as taxas.

## Bom saber

- **O endereço atual é só para conferência.** O GitHub Pages não permite lojas, então o site de verdade vai para outra hospedagem, com o seu domínio.
- **Custo:** o plano grátis do Supabase serve para montar e testar. Ele tem pouco espaço para fotos e pausa quando fica sem uso, então o lançamento deve pedir um plano pago. Confira os valores no site deles antes de decidir.
- **Dois fotógrafos no carrinho viram dois pagamentos**, porque cada pagamento é dividido entre um fotógrafo e a Lens Hubb. Confirme essa regra com o Mercado Pago ao criar a conta.
- **Selfie:** o lançamento pode ser só com número e nome. O reconhecimento facial é um serviço pago e exige mais cuidado com a LGPD.

## O que as regras do banco garantem

Foram testadas com `supabase/testes/testar_regras.py` num banco temporário (128 testes), incluindo tentativas de fraude:

- Cada fotógrafo só vê e muda o que é dele, e só aparece no site depois de aprovado.
- O preço é calculado no servidor. O cliente não consegue mudar o valor nem marcar um pedido como pago.
- Só quem pagou baixa o arquivo original, e só o que comprou.
- O público busca por número ou nome, mas não consegue baixar a lista de participantes.
- Senha de galeria fica embaralhada, e a galeria trava por um tempo depois de 10 erros.
