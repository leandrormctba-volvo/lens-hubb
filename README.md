# Lens Hubb

Plataforma de venda de fotos de eventos. Cada fotógrafo cria a própria página, hospeda os eventos e vende as fotos. A Lens Hubb fica com uma comissão por venda.

**Site para conferência:** https://leandrormctba-volvo.github.io/lens-hubb/

**Site real, em teste:** https://leandrormctba-volvo.github.io/lens-hubb/real/ (código em `real/`, banco em `supabase/`)

> A versão de conferência é uma **demonstração**. Eventos, contas, vendas e pagamentos são fictícios e ficam salvos só no navegador de quem usa. Não use senhas reais.

## Quem entra e por onde

| Quem | Onde entra | Conta de teste | Senha |
|---|---|---|---|
| Dono da plataforma | rodapé, **Administração** | admin@exemplo.com | lenshubb2026 |
| Fotógrafo | **Entrar** | ana@exemplo.com | fotos2026 |
| Cliente | **Entrar** | mariana@exemplo.com | mariana123 |

Galeria privada de teste: Laura Andrade, senha `laura2026`.

## Roteiro para conferir

1. **Como fotógrafo novo:** abra *Venda suas fotos*, crie sua página e um evento. Envie fotos e escreva embaixo os números ou nomes de quem aparece.
2. **Como dono:** entre em *Administração*, abra *Fotógrafos* e aprove o cadastro. O evento passa a aparecer no site.
3. **Como cliente:** busque o evento, ache a foto pelo número, coloque no carrinho e simule o pagamento.
4. **De volta ao fotógrafo:** veja a venda em *Recebimentos*, com a comissão já descontada.

Faça tudo no mesmo navegador. Para recomeçar, use *Reiniciar demonstração*, no rodapé.

## O que é simulado

- Contas, fotos e vendas (ficam no navegador; em outro aparelho não aparecem)
- Pagamento por Pix e cartão, e a divisão do dinheiro
- Comparação da selfie com as fotos (a detecção do rosto é real)
- Avisos por WhatsApp e e-mail

O passo a passo para lançar está no painel da administração, em **Colocar no ar**.

## Arquivos

- `index.html`, `assets/css/style.css`: estrutura e visual
- `assets/js/data.js`: dados de exemplo
- `assets/js/app.js`: funcionamento do site e dos painéis
- `assets/img/`: logo em vetor (`lenshubb-icone.svg`) e em imagem (`lenshubb-logo.png`, `lenshubb-logo-horizontal.png`)
