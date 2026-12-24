# Central da Rafcell

## Organização atual

- O site público e o painel são publicados no Cloudflare. O painel permanece em `/admin.html`.
- O Google Calendar é a fonte dos agendamentos. O Apps Script valida reservas, alterações, bloqueios e durações e chama o serviço de notificações.
- O painel usa um PIN administrativo compartilhado e sessões temporárias. Logins individuais exigem uma migração de autenticação planejada.
- O serviço de push e a consulta de avaliações têm endereços próprios. Verifique suas implantações antes de alterar esses endereços.

## Onde editar

`rafcell-config.js` reúne os endereços públicos usados pelo site, painel, consulta de avaliações e push. Esse arquivo é público. Guarde senhas, tokens e chaves privadas nas propriedades do servidor ou no gerenciador de segredos de cada serviço.

Os arquivos em `teste-visual*.html` são versões de teste preservadas para links antigos. O arquivo `_headers` aplica `noindex, follow` somente a essas versões. As páginas de serviços e regiões mantêm suas URLs. Antes de excluir versões antigas, confirme se ainda há links em uso.

## Validação e publicação

1. Execute `node scripts/check-central-config.mjs` no repositório.
2. Confira a configuração no ambiente de teste. Teste login, leitura da agenda e fluxo de reserva sem usar dados reais.
3. Verifique push, links individuais, retirada e avaliações em ambiente de teste.
4. Faça backup da agenda e das propriedades no local seguro de cada serviço. Não publique segredos no GitHub.
5. Publique os arquivos juntos, confira as URLs e mantenha um caminho de retorno.

Esta mudança centraliza apenas a configuração do navegador. A implantação do Apps Script, as propriedades e o serviço de push continuam separados. Para migrar a agenda ou adotar logins individuais, planeje a migração de dados e teste permissões e recuperação antes de trocar o serviço em produção.

## Mapa das fontes oficiais

| Informação | Fonte oficial em produção | Onde consultar ou editar |
| --- | --- | --- |
| Site, páginas e textos | Repositório GitHub, publicação Cloudflare Workers | Arquivos do site e `sitemap.xml` |
| Endereços públicos das integrações | Configuração versionada no GitHub | `rafcell-config.js` |
| Agendamentos e bloqueios | Agenda Google da Rafcell | Google Calendar e Apps Script da agenda |
| Estado, retirada e pedidos de alteração | Descrição e marcadores dos eventos da agenda | Apps Script da agenda |
| Disponibilidade, durações e feriados | Regras do Apps Script e propriedades do script | `apps-script/Code.gs` e propriedades da implantação |
| Acesso administrativo | PIN e sessões do Apps Script | Propriedades privadas e cache do script |
| Notificações push | Serviço Cloudflare da Rafcell | Worker de push e armazenamento próprio |
| Avaliações públicas | Perfil da Empresa no Google | Integração de avaliações configurada em `rafcell-config.js` |
| Indexação e desempenho | Google Search Console | Propriedade verificada no Search Console |

O Supabase é uma **área de validação**. Os esquemas privados `rafcell_migration` e `rafcell_agenda` contêm cópias de teste de 18/12/2026. O site não lê nem grava nessas tabelas. Não há sincronização automática. As cópias não substituem a agenda oficial e não são backup completo. O código de validação está na ramificação `supabase-agenda-validacao-20261218`. A Vercel não é usada na produção.

## Padrão para manutenção

- Manter um único registro oficial por agendamento na Agenda Google. Preservar o identificador do evento e seus marcadores ao editar ou restaurar.
- Usar `America/Sao_Paulo` para horários locais e datas ISO `AAAA-MM-DD` nas integrações. Novas reservas públicas começam a cada 30 minutos e só são oferecidas quando o período completo do serviço, incluindo a margem, está livre. Remarcações e bloqueios mantêm a grade de 15 minutos. Conferir o expediente real antes de mudar regras.
- O cancelamento usa o marcador `rafcellCancelled` e a data `rafcellCancelledAt`. Os demais estados usam `RafcellStatus` na descrição. Preservar os marcadores de retirada, solicitação de alteração e links individuais.
- Concluídos e não comparecidos ficam fora da lista padrão e continuam na contagem. Cancelados com data registrada aparecem na lista padrão por até cinco dias. Registros antigos sem data permanecem no histórico consultável.
- Registrar mudanças de configuração no GitHub. Guardar senhas, chaves, hashes de acesso e dados de clientes somente nos serviços privados apropriados. Não copiar esses valores para arquivos públicos.
- Antes de alterar a fonte de produção, exportar de forma protegida os eventos e seus marcadores, conferir contagens e testar a restauração. As propriedades privadas e a configuração do push precisam de cópias protegidas próprias. A existência de backup automático e testes periódicos de restauração ainda precisa ser confirmada.

## Agenda e recuperação

O Google Calendar continua sendo a fonte da agenda em produção. O projeto Supabase `rafcell-agenda` contém cópias de validação e não recebe sincronização automática. Evite gravar nos dois sistemas sem um plano de migração e retorno.

O código de backup está em uma ramificação de validação. A ativação exige autorização de acesso ao Drive, revisão da versão publicada do Apps Script e teste de recuperação. A rotina ainda não está instalada. Guarde segredos apenas no gerenciador apropriado.
