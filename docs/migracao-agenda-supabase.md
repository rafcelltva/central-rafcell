# Validação da migração da agenda

A estrutura `rafcell_migration.calendar_snapshot` guarda uma cópia de validação dos registros existentes. O esquema não está exposto pela API pública. As permissões de leitura e escrita são restritas ao servidor. Os dados de clientes e segredos nunca devem ser incluídos no repositório.

A agenda do Google continua sendo a fonte de produção. A cópia é pontual e não sincroniza alterações. O estado do painel deve ser conferido com os marcadores do Apps Script, pois o estado do evento do Google pode divergir do estado de atendimento.

## Antes de trocar a fonte de produção

1. Exportar e validar todos os campos e marcadores necessários, incluindo cancelamentos, retirada, solicitações de alteração e hashes de links individuais. Preservar os identificadores antigos.
2. Implementar e testar operações de reserva, bloqueio, alteração, cancelamento e consulta com validação de horários e prevenção de reservas simultâneas. Manter a autenticação administrativa protegida.
3. Validar links antigos, notificações push, lembretes e integração com o Google Calendar em ambiente de teste. Nenhum teste deve disparar mensagens reais.
4. Fazer reconciliação final com a agenda em uso, planejar a troca de fonte única e manter um procedimento de retorno.
5. Validar políticas de acesso e limites do plano gratuito. O uso comercial do plano Hobby da Vercel é restrito pelos termos da plataforma.

As migrações desta pasta documentam a estrutura aplicada no projeto de validação. Não contêm dados de clientes.
