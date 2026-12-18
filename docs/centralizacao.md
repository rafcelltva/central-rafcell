# Central da Rafcell

## Organização atual

- O site público e o painel são publicados no Cloudflare. O painel permanece em `/admin.html`.
- O Google Calendar é a fonte dos agendamentos. O Apps Script valida reservas, alterações, bloqueios e durações e chama o serviço de notificações.
- O painel usa um PIN administrativo compartilhado e sessões temporárias. Logins individuais exigem uma migração de autenticação planejada.
- O serviço de push e a consulta de avaliações têm endereços próprios. Verifique suas implantações antes de alterar esses endereços.

## Onde editar

`rafcell-config.js` reúne os endereços públicos usados pelo site, painel, consulta de avaliações e push. Esse arquivo é público. Guarde senhas, tokens e chaves privadas nas propriedades do servidor ou no gerenciador de segredos de cada serviço.

Os arquivos em `teste-visual*.html` são versões de teste preservadas por compatibilidade. Verifique se alguém usa esses links antes de retirar sua publicação. As páginas de serviços e regiões mantêm suas URLs.

## Validação e publicação

1. Execute `node scripts/check-central-config.mjs` no repositório.
2. Confira a configuração no ambiente de teste. Teste login, leitura da agenda e fluxo de reserva sem usar dados reais.
3. Verifique push, links individuais, retirada e avaliações em ambiente de teste.
4. Faça backup da agenda e das propriedades no local seguro de cada serviço. Não publique segredos no GitHub.
5. Publique os arquivos juntos, confira as URLs e mantenha um caminho de retorno.

Esta mudança centraliza apenas a configuração do navegador. A implantação do Apps Script, as propriedades e o serviço de push continuam separados. Para migrar a agenda ou adotar logins individuais, planeje a migração de dados e teste permissões e recuperação antes de trocar o serviço em produção.
