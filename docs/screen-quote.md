# Estimativas de troca de tela

O formulário de orçamento consulta o catálogo público do fornecedor ao selecionar um modelo. O servidor confere marca e variante, lê o preço e a quantidade publicados e calcula até três opções. O navegador recebe apenas a estimativa do serviço e a indicação de disponibilidade. A consulta é repetida antes do envio quando uma opção foi escolhida.

O painel administrativo inclui uma consulta autenticada com custo, código, estimativa e referência de mercado quando existir uma oferta pública comparável. A referência é uma oferta de uma assistência, de outra região. Não representa uma média do mercado. Os valores e a disponibilidade precisam ser confirmados antes de fechar o serviço.

## Regras iniciais

- Até R$ 70 de custo, estimativa de R$ 180.
- Até R$ 250, duas vezes o custo mais R$ 50, arredondado para a próxima dezena.
- Acima de R$ 250, aumento gradual até R$ 900 para uma peça de R$ 480.
- Piso interno inicial de custo mais R$ 110. A referência de mercado compatível pode limitar a diferença a R$ 100. Quando isso violar o piso, o preço exige revisão.
- Peças caras têm acréscimo máximo de 100%. As regras ficam no servidor, em `screen-quote-worker.js`.
- As categorias são comerciais. Uma tela compatível não é apresentada como original do fabricante sem comprovação. CA, C/A e com aro indicam a presença do aro. A classificação específica do código M3155 segue a referência fornecida pela loja.
- Quando o fornecedor não identifica a linha, a opção aparece como compatível, com linha a confirmar.

## Limitações

O catálogo do fornecedor não apresentou uma API oficial documentada. A integração lê o resultado do formulário público de pesquisa. Mudanças no site, bloqueios, falhas de rede ou modelos ambíguos desativam a estimativa até a consulta voltar a funcionar. Não há uso de credenciais do fornecedor.

A comparação usa dados estruturados públicos do Conserto Mania quando o modelo e a categoria podem ser associados. Sem uma referência equivalente, o painel informa que não houve comparação. A consulta pública pode retornar uma estimativa mesmo sem referência de mercado. A disponibilidade de outro fornecedor deve ser confirmada pela equipe.

## Verificação

Execute `node scripts/test-screen-quote.mjs`. Após publicar, confira a consulta real pelo site e pelo painel, inclusive quando o fornecedor estiver fora do ar. Os testes locais usam respostas simuladas e não comprovam a conectividade do Cloudflare com os fornecedores.
