# Lens Hubb: pôr no ar

Use sempre o seu **e-mail pessoal** nestas contas, não o da empresa. Elas guardam o seu negócio.

## Agora: criar o banco de dados (cerca de 10 minutos)

1. Abra **https://supabase.com**, clique em **Start your project** e crie a conta.
2. Clique em **New project**:
   - Nome: `lens-hubb`
   - Senha do banco: clique em **Generate a password** e guarde num lugar seguro. Não mande para ninguém.
   - Região: **South America (São Paulo)**
3. Espere o projeto ficar pronto. No menu da esquerda, abra **SQL Editor**.
4. Abra o arquivo [supabase/migrations/0001_base.sql](supabase/migrations/0001_base.sql), copie tudo, cole no SQL Editor e clique em **Run**. Deve aparecer *Success*. Rode uma vez só.
5. Abra **Project Settings** e depois **API Keys**. Copie e mande para o Claude:
   - o endereço do projeto (**Project URL**, termina em `.supabase.co`)
   - a chave pública (**Publishable key**, ou **anon public**)

| Pode mandar | Nunca mande nem cole no site |
|---|---|
| Project URL | Senha do banco |
| Publishable key / anon public | **Secret key** / **service_role** |

A chave pública foi feita para ficar visível no site. Quem protege os dados são as regras do passo 4.

## Depois

| Etapa | Quem faz |
|---|---|
| Ligar logins, eventos, fotos e painéis ao banco | Claude |
| Gerar a marca d'água e liberar o original só depois do pagamento | Claude |
| Criar a conta no Mercado Pago (CNPJ ou MEI, de preferência) e a aplicação com divisão de pagamentos | Você |
| Ligar Pix e cartão e testar com dinheiro de teste | Claude e você |
| Registrar o domínio em https://registro.br | Você |
| Criar conta na hospedagem definitiva (sugestão: Cloudflare Pages) | Você |
| Termos de uso, política de privacidade e contrato com fotógrafos | Advogado |
| Primeiro evento real, com um fotógrafo conhecido | Você |

## Bom saber

- **O endereço atual é só para conferência.** O GitHub Pages não permite lojas, então o site de verdade vai para outra hospedagem, com o seu domínio.
- **Custo:** o plano grátis do Supabase serve para montar e testar. Ele tem pouco espaço para fotos e pausa quando fica sem uso, então o lançamento deve pedir um plano pago. Confira os valores no site deles antes de decidir.
- **Dois fotógrafos no carrinho viram dois pagamentos**, porque cada pagamento é dividido entre um fotógrafo e a Lens Hubb. Confirme essa regra com o Mercado Pago ao criar a conta.
- **Selfie:** o lançamento pode ser só com número e nome. O reconhecimento facial é um serviço pago e exige mais cuidado com a LGPD.

## O que as regras do banco garantem

Foram testadas com `supabase/testes/testar_regras.py` num banco temporário, incluindo tentativas de fraude:

- Cada fotógrafo só vê e muda o que é dele, e só aparece no site depois de aprovado.
- O preço é calculado no servidor. O cliente não consegue mudar o valor nem marcar um pedido como pago.
- Só quem pagou baixa o arquivo original, e só o que comprou.
- O público busca por número ou nome, mas não consegue baixar a lista de participantes.
- Senha de galeria fica embaralhada, e a galeria trava por um tempo depois de 10 erros.
