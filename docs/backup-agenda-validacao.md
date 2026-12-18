# Backup da agenda em validação

Este código está em preparação. Não está instalado no Apps Script nem executa backups automáticos.

## Escopo

O script lê os eventos da agenda Rafcell e os marcadores conhecidos, incluindo retirada, cancelamento e solicitações. Gera um arquivo privado no Google Drive, verifica acesso e checksum e simula a leitura em memória. A instalação do acionador diário exige autorização do proprietário para acesso ao Drive. O Google pode enviar notificações de falha de acionadores.

Senhas, PINs, chaves e tokens não são exportados. Guardar esses segredos separadamente em cofre seguro. Os marcadores podem incluir verificadores de links de clientes e devem permanecer privados. O arquivo tem controle de acesso do Drive, sem criptografia adicional pelo aplicativo.

## Validação

Execute `node scripts/test-rafcell-backup.cjs` para testar com dados fictícios. A restauração real de eventos pode gerar novos identificadores e afetar links antigos. Testar primeiro em ambiente isolado e reconciliar identificadores antes de qualquer restauração.

O código depende da constante `AGENDA` do projeto de agendamento. Conferir a versão publicada e o rascunho antes de instalar. O script lê a janela de 1970 a 2100 e interrompe a cópia se encontrar eventos recorrentes que exijam revisão. Não há exclusão automática de backups antigos. Planejar retenção e verificar a primeira cópia após a autorização.

A agenda Google continua sendo a fonte de produção. O Supabase permanece como validação antiga sem sincronização.
