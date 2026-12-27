# Estimativas de troca de tela

O formulário de orçamento consulta o catálogo público do fornecedor ao selecionar um modelo. O servidor confere marca e variante, lê o preço e a quantidade publicados e agrupa as opções por qualidade, montagem, tecnologia e cor. O navegador recebe apenas a estimativa do serviço e a indicação de disponibilidade. A consulta é repetida antes do envio quando uma opção foi escolhida.

O painel administrativo inclui uma consulta autenticada com custo, código, estimativa e referência de mercado quando existir uma oferta pública comparável. A referência é uma oferta de uma assistência, de outra região. Não representa uma média do mercado. Os valores e a disponibilidade precisam ser confirmados antes de fechar o serviço.

## Frete e escolha do fornecedor

Na comparação de peças equivalentes, a loja usa o preço da peça mais o frete até Taiúva. A Maxcell tem frete de R$ 20 já previsto na tabela local. Para Zakka Cell e X3 Distribuidora, o servidor soma R$ 60 por peça à estimativa do serviço depois de calcular a margem. A regra vale para telas, baterias, subplacas e conectores. A consulta pública e a administrativa usam a mesma estimativa. Os valores de outras assistências e os serviços sem peça selecionada ficam fora do cálculo do frete.

## Preço da tela antes do frete dos parceiros

- Até R$ 70 de custo, estimativa de R$ 180.
- Até R$ 250, duas vezes o custo mais R$ 50, arredondado para a próxima dezena.
- Acima de R$ 250, aumento gradual até R$ 900 para uma peça de R$ 480.
- Piso interno inicial de custo mais R$ 110. A referência de mercado compatível pode limitar a diferença a R$ 100. Quando isso violar o piso, o preço exige revisão.
- Peças caras têm acréscimo máximo de 100%. As regras ficam no servidor, em `screen-quote-worker.js`.
- As categorias são comerciais. Uma tela compatível não é apresentada como original do fabricante sem comprovação. CA, C/A e com aro indicam a presença do aro. A classificação específica do código M3155 segue a referência fornecida pela loja.
- Quando o fornecedor não identifica a linha, a opção aparece como compatível, com linha a confirmar.

## Limitações

O catálogo do fornecedor não apresentou uma API oficial documentada. A integração lê o resultado do formulário público de pesquisa. Mudanças no site, bloqueios, falhas de rede ou modelos ambíguos desativam a estimativa até a consulta voltar a funcionar. Não há uso de credenciais do fornecedor.

O painel consulta preços de troca publicados pela Up&Help e pelo Conserto Mania. A diferença em reais e em percentual usa o preço do serviço externo como base. A comparação considera modelo, versão, qualidade, montagem e tecnologia. Quando faltam especificações, o painel identifica a referência como aproximada. A pesquisa manual usa apenas dados da peça e do aparelho. A consulta pública pode retornar uma estimativa mesmo sem referência de mercado. A disponibilidade de outro fornecedor deve ser confirmada pela equipe.

## Verificação

Execute `node --test tests/admin-market.test.mjs tests/admin-freight.test.mjs tests/screen-options.test.mjs tests/original-national.test.mjs tests/x3-fallback.test.mjs`. Após publicar, confira a consulta real pelo site e pelo painel, inclusive quando o fornecedor estiver fora do ar. Os testes locais usam respostas simuladas e não comprovam a conectividade do Cloudflare com os fornecedores.
