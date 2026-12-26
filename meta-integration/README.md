# Instagram direto pela Meta

Integração experimental para a conta profissional da Rafcell. Sem configuração, os endpoints retornam 503. A publicação permanece desativada até a variável META_PUBLISH_ENABLED ser definida como true.

## Preparação

1. No painel Meta for Developers, configure um aplicativo Business com Instagram API with Instagram Login. Adicione a conta profissional da loja ao aplicativo e confirme a função de teste/acesso padrão para conta própria. Use o Instagram App ID e o Instagram App Secret dessa configuração. Confira exigências de revisão no painel.
2. Configure a URI de redirecionamento OAuth exata https://rafcell.com.br/api/meta/callback. Configure também os requisitos de privacidade e desautorização exigidos pelo painel antes de colocar o app em produção.
3. Crie um namespace Cloudflare KV dedicado. Adicione ao wrangler.jsonc o binding META_STATE com o ID real do namespace e publique o Worker com o fluxo normal. Não use namespace compartilhado com dados de clientes.
4. Configure variáveis não secretas META_APP_ID, META_REDIRECT_URI, META_ALLOWED_USERNAME (rafcellcelulares), META_GRAPH_VERSION (versão suportada, por exemplo v27.0), META_MEDIA_ORIGINS (origens HTTPS separadas por vírgula). Opcionalmente fixe META_ALLOWED_USER_ID após confirmar o ID da conta.
5. Configure como secrets do Worker META_APP_SECRET, META_VAULT_KEY e META_CONTROL_KEY. As duas últimas devem ser valores aleatórios independentes de pelo menos 32 caracteres. Nunca coloque segredos no Git, no navegador ou no chat. Preserve a chave do cofre ao atualizar o Worker.
6. Após configurar e implantar, abra https://rafcell.com.br/api/meta/connect e autorize a conta correta. O callback valida state e o usuário, e guarda o token criptografado no KV. Se usar outro domínio canônico, ajuste a URI e o endereço no painel Meta juntos.

## Operação

Os endpoints de controle exigem Authorization: Bearer com META_CONTROL_KEY. GET /api/meta/status confirma a conta; POST /api/meta/refresh renova um token válido com pelo menos 24 horas. Agende a renovação antes do vencimento e alerte em caso de falha. Uma autorização nova é necessária se o token expirar ou for revogado.

Após validar a conta, habilite explicitamente META_PUBLISH_ENABLED=true. POST /api/meta/publish recebe JSON com key único, type REELS, STORIES ou IMAGE, format image ou video, url HTTPS de uma origem permitida e caption opcional (exceto Stories). O arquivo deve estar publicamente acessível à Meta. A resposta cria um contêiner. Consulte POST /api/meta/finish com {"key":"identificador"} até receber published. Reels aceitam legenda e compartilham no feed. Stories precisam ter texto e música autorizada incorporados na mídia. A API não publica adesivos de localização ou música do catálogo. Facebook exige integração própria com a Página.

O chamador deve serializar publicações e chamadas de finish. KV tem consistência eventual e não oferece trava atômica. Não repita operações com resposta incerta. Confira a conta no Instagram antes de tentar novamente. Para múltiplos executores, adote um Durable Object ou outro armazenamento transacional para idempotência antes de habilitar a automação.

A rotina de criação de artes e o agendamento existentes ainda precisam ser ligados aos endpoints depois da autorização e do teste real. Não desative o canal atual antes de validar o novo. O segredo de controle deve permanecer somente no executor autorizado.

## Testes locais

Execute node --test meta-integration/meta-worker.test.mjs. Os testes simulam a API da Meta e o KV. Eles não substituem a validação com uma conta autorizada.
