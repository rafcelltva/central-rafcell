# Núcleo privado da agenda

A migração cria o esquema privado `rafcell_agenda`, copia os registros revisados da área de validação e oferece funções de reserva, remarcação, cancelamento e conclusão. A restrição de intervalos impede reservas sobrepostas. A migração complementar valida feriados e expediente e inclui a regra de exibição de concluídos e cancelados. Os esquemas não são acessíveis pelos papéis públicos.

Os testes transacionais usam dados fictícios e revertem todas as alterações. Foram verificados idempotência, conflito de horário, remarcação, cancelamento e conclusão.

## Limites desta etapa

O painel e o site ainda usam o Google Calendar e o Apps Script. Não há sincronização automática com o Supabase. Os marcadores legados de retirada, pedidos de alteração, hashes de links e demais propriedades precisam ser recuperados e validados antes da troca. A integração autenticada com o painel, as notificações e o calendário ainda precisa ser concluída. As regras privadas de feriados e expediente ainda não estão ligadas ao site.

O horário de fechamento do núcleo segue o código atual da agenda, às 18h nos dias úteis e às 16h aos sábados. Confirmar a divergência com o horário comercial divulgado antes da publicação.

Manter o site atual em funcionamento até testar a integração completa e reconciliar os registros. Preservar as URLs públicas e preparar retorno à fonte anterior.
