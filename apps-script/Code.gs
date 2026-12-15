const AGENDA = '12b97875cfc8b7cbb6831d86d4a2580c58d0f5ec56f3a62bda607a27ce48eaaa@group.calendar.google.com';
const EMAIL = 'rafcelltva@gmail.com';
const FUSO = 'America/Sao_Paulo';
const DURACAO = 30;
const ANTECEDENCIA = 30;
const ADMIN_SESSION_HOURS = 6;

function testarAgenda() {
  const agenda = CalendarApp.getCalendarById(AGENDA);
  Logger.log(agenda.getName());
}
function testarEmail() {
  MailApp.sendEmail(EMAIL, 'Rafcell - Teste de notificacao', 'Sistema de notificacoes da Rafcell funcionando!');
}
function resposta(dados) {
  return ContentService.createTextOutput(JSON.stringify(dados)).setMimeType(ContentService.MimeType.JSON);
}
function dataValida(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const d = new Date(data + 'T12:00:00-03:00');
  if (isNaN(d.getTime())) return false;
  const hoje = Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');
  const limite = Utilities.formatDate(new Date(Date.now() + ANTECEDENCIA * 86400000), FUSO, 'yyyy-MM-dd');
  return Utilities.formatDate(d, FUSO, 'yyyy-MM-dd') === data && data >= hoje && data <= limite;
}
function horariosDisponiveis(data) {
  const horarios = [];
  if (!dataValida(data)) return horarios;
  const inicio = new Date(data + 'T08:00:00-03:00');
  const dia = Number(Utilities.formatDate(inicio, FUSO, 'u'));
  if (dia === 7) return horarios;
  const fechamento = dia === 6 ? 16 : 18;
  const finalDia = new Date(data + 'T' + fechamento + ':00:00-03:00');
  const agenda = CalendarApp.getCalendarById(AGENDA);
  const eventos = agenda.getEvents(inicio, finalDia);
  const agora = new Date();
  for (let h = 8; h < fechamento; h++) for (let m of [0, 30]) {
    const hora = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    const a = new Date(data + 'T' + hora + ':00-03:00');
    const b = new Date(a.getTime() + DURACAO * 60000);
    const ocupado = eventos.some(evento => evento.getStartTime() < b && evento.getEndTime() > a);
    if (a > agora && !ocupado) horarios.push(hora);
  }
  return horarios;
}
function adminPinOk_(pin) {
  const saved = PropertiesService.getScriptProperties().getProperty('RAFCELL_ADMIN_PIN');
  return !!saved && String(pin || '') === saved;
}
function adminTokenOk_(token) {
  return !!token && CacheService.getScriptCache().get('rafcell_admin_' + token) === 'ok';
}
function adminEvents_(from, to) {
  const start = new Date(from + 'T00:00:00-03:00');
  const end = new Date(to + 'T23:59:59-03:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start || (end-start)>45*86400000) throw new Error('Intervalo inválido (máximo 45 dias).');
  const cal = CalendarApp.getCalendarById(AGENDA);
  return cal.getEvents(start,end).map(ev => {
    const desc = ev.getDescription() || '';
    const get = label => { const m=desc.match(new RegExp('^'+label+':\\s*(.*)$','mi')); return m ? m[1].trim() : ''; };
    const status = get('RafcellStatus') || (ev.getTitle().indexOf('Bloqueio Rafcell')===0 ? 'Bloqueado' : 'Reservado');
    return {id:ev.getId(),title:ev.getTitle(),start:Utilities.formatDate(ev.getStartTime(),FUSO,"yyyy-MM-dd'T'HH:mm:ss"),end:Utilities.formatDate(ev.getEndTime(),FUSO,"yyyy-MM-dd'T'HH:mm:ss"),date:Utilities.formatDate(ev.getStartTime(),FUSO,'yyyy-MM-dd'),hour:Utilities.formatDate(ev.getStartTime(),FUSO,'HH:mm'),name:get('Cliente') || ev.getTitle().replace(/^Rafcell - /,''),phone:get('Telefone'),device:get('Aparelho'),service:get('Servico'),issue:get('Defeito'),status:status,description:desc};
  }).filter(x => x.title.indexOf('Rafcell - ')===0 || x.title.indexOf('Bloqueio Rafcell')===0);
}
function adminHandleGet_(p) {
  if (!adminTokenOk_(p.token)) return {ok:false,mensagem:'Sessão expirada. Entre novamente.'};
  if (p.action === 'adminList') return {ok:true,eventos:adminEvents_(p.from,p.to)};
  return {ok:false,mensagem:'Ação administrativa inválida.'};
}
function adminHandlePost_(p) {
  if (p.action === 'adminLogin') {
    if (!adminPinOk_(p.pin)) return {ok:false,mensagem:'Código administrativo incorreto.'};
    const token=Utilities.getUuid()+Utilities.getUuid();
    CacheService.getScriptCache().put('rafcell_admin_'+token,'ok',ADMIN_SESSION_HOURS*3600);
    return {ok:true,token:token,expiresIn:ADMIN_SESSION_HOURS*3600};
  }
  if (!adminTokenOk_(p.token)) return {ok:false,mensagem:'Sessão expirada. Entre novamente.'};
  const cal=CalendarApp.getCalendarById(AGENDA);
  const ev=cal.getEventById(String(p.id||''));
  if (p.action==='adminCancel') {
    if (!ev) throw new Error('Agendamento não encontrado.');
    ev.deleteEvent(); return {ok:true,mensagem:'Agendamento cancelado e horário liberado.'};
  }
  if (p.action==='adminStatus') {
    if (!ev) throw new Error('Agendamento não encontrado.');
    const status=String(p.status||'');
    if (!['Concluído','Não compareceu'].includes(status)) throw new Error('Status inválido.');
    let d=ev.getDescription()||'';
    d=d.replace(/^RafcellStatus:.*\n?/mi,'');
    ev.setDescription(d+'\nRafcellStatus: '+status);
    return {ok:true};
  }
  if (p.action==='adminMove') {
    if (!ev) throw new Error('Agendamento não encontrado.');
    const date=String(p.date||''),hour=String(p.hour||'');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:(00|30)$/.test(hour)) throw new Error('Data ou horário inválido.');
    const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+DURACAO*60000);
    if (cal.getEvents(start,end).some(x=>x.getId()!==ev.getId()&&x.getStartTime()<end&&x.getEndTime()>start)) throw new Error('Esse horário já está ocupado.');
    ev.setTime(start,end);return {ok:true};
  }
  if (p.action==='adminBlock') {
    const date=String(p.date||''),hour=String(p.hour||''),reason=String(p.reason||'Bloqueio administrativo').slice(0,150);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:(00|30)$/.test(hour)) throw new Error('Data ou horário inválido.');
    const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+DURACAO*60000);
    if (cal.getEvents(start,end).length) throw new Error('Esse horário já está ocupado.');
    cal.createEvent('Bloqueio Rafcell - '+reason,start,end,{description:'RafcellStatus: Bloqueado\nOrigem: Rafcell Admin'});
    return {ok:true};
  }
  return {ok:false,mensagem:'Ação administrativa inválida.'};
}
function doGet(e) {
  try {
    const p=e.parameter||{};
    if (p.action && p.action.indexOf('admin')===0) return resposta(adminHandleGet_(p));
    const data=String(p.data||'');
    return resposta({ok:true,horarios:horariosDisponiveis(data)});
  } catch(erro) { return resposta({ok:false,mensagem:erro.message||'Erro ao consultar agenda'}); }
}
function doPost(e) {
  const lock=LockService.getScriptLock();
  try {
    const raw=e.postData && e.postData.contents || '{}';
    const p=JSON.parse(raw);
    if (p.action && p.action.indexOf('admin')===0) return resposta(adminHandlePost_(p));
    lock.waitLock(10000);
    const data=String(p.data||''),hora=String(p.hora||''),nome=String(p.nome||'').trim(),telefone=String(p.telefone||'').trim(),aparelho=String(p.aparelho||'').trim(),servico=String(p.servico||'').trim(),defeito=String(p.defeito||'').trim();
    if(!nome||nome.length>100||telefone.replace(/\D/g,'').length<10||telefone.length>30||!aparelho||aparelho.length>100||!servico||servico.length>100||defeito.length>500||!dataValida(data)||!/^\d{2}:(00|30)$/.test(hora)) return resposta({ok:false,mensagem:'Dados inválidos'});
    if(!horariosDisponiveis(data).includes(hora)) return resposta({ok:false,mensagem:'Horário indisponível. Escolha outro.'});
    const inicio=new Date(data+'T'+hora+':00-03:00'),fim=new Date(inicio.getTime()+DURACAO*60000),agenda=CalendarApp.getCalendarById(AGENDA);
    const descricao='Cliente: '+nome+'\nTelefone: '+telefone+'\nAparelho: '+aparelho+'\nServico: '+servico+'\nDefeito: '+defeito+'\nOrigem: Central Rafcell\nRafcellStatus: Reservado';
    const evento=agenda.createEvent('Rafcell - '+nome,inicio,fim,{description:descricao,location:'Rafcell Celulares - Taiuva/SP'});
    try{evento.addPopupReminder(30);}catch(err){Logger.log(err);}
    lock.releaseLock();
    let emailEnviado=false;
    try{MailApp.sendEmail({to:EMAIL,subject:'🔔 RAFCELL - Novo agendamento: '+nome,name:'Central Rafcell',body:'NOVO AGENDAMENTO CONFIRMADO\n\nData: '+Utilities.formatDate(inicio,FUSO,'dd/MM/yyyy')+'\nHorario: '+hora+'\n\n'+descricao+'\n\nhttps://calendar.google.com/'});emailEnviado=true;}catch(err){Logger.log(err);}
    return resposta({ok:true,mensagem:'Agendamento registrado',data:data,hora:hora,emailEnviado:emailEnviado});
  }catch(erro){Logger.log(erro);return resposta({ok:false,mensagem:'Erro ao agendar. Consulte a Rafcell.'});}
  finally{if(lock.hasLock())lock.releaseLock();}
}