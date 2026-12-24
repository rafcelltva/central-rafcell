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
// Feriados nacionais, estaduais de SP e municipais de Taiúva.
function feriadoRafcell_(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return '';
  const y=Number(data.slice(0,4)), md=data.slice(5);
  const fixos={'01-01':'Ano Novo','04-21':'Tiradentes','05-01':'Dia do Trabalho','06-13':'Santo Antônio','07-09':'Feriado estadual de SP','09-07':'Independência','10-12':'Nossa Senhora Aparecida','11-02':'Finados','11-15':'Proclamação da República','11-20':'Consciência Negra','12-25':'Natal'};
  if (fixos[md]) return fixos[md];
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
  const sexta=new Date(Date.UTC(y,Math.floor(n/31)-1,n%31+1));
  sexta.setUTCDate(sexta.getUTCDate()-2);
  return data===sexta.toISOString().slice(0,10)?'Sexta-feira Santa':'';
}
function feriadosRafcell_(from,to) {
  const result={};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)) return result;
  const start=new Date(from+'T12:00:00Z'),end=new Date(to+'T12:00:00Z');
  if (isNaN(start.getTime())||isNaN(end.getTime())||end<start||end-start>45*86400000) return result;
  for(let t=start.getTime();t<=end.getTime();t+=86400000){const date=new Date(t).toISOString().slice(0,10),name=feriadoRafcell_(date);if(name)result[date]=name;}
  return result;
}

function duracaoServicoRafcell_(servico) {
  const key=String(servico||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const base={'troca de tela':60,'troca de bateria':45,'troca de conector':60,'reparo de placa':30,'microsoldagem':30,'reparo de software':60,'recuperacao de oxidados':30,'diagnostico tecnico':30};
  if(!key) return DURACAO;
  let custom={};
  try { custom=JSON.parse(PropertiesService.getScriptProperties().getProperty('RAFCELL_DURACOES')||'{}'); } catch(e) {}
  const minutes=Number(custom[key]||base[key]||30);
  const safe=Number.isInteger(minutes)&&minutes>=15&&minutes<=240&&minutes%15===0?minutes:base[key]||30;
  return safe+15;
}
function horariosDisponiveis(data,servico,excluir,duracaoMin) {
  const horarios=[];
  if(!dataValida(data)||feriadoRafcell_(data)) return horarios;
  const inicio=new Date(data+'T08:00:00-03:00');
  const dia=Number(Utilities.formatDate(inicio,FUSO,'u'));
  if(dia===7) return horarios;
  const fechamento=dia===6?16:18;
  const finalDia=new Date(data+'T'+fechamento+':00:00-03:00');
  const eventos=CalendarApp.getCalendarById(AGENDA).getEvents(inicio,finalDia).filter(e=>e.getTag('rafcellCancelled')!=='1'&&(!excluir||e.getId()!==excluir));
  const duracao=duracaoMin||duracaoServicoRafcell_(servico), agora=new Date();
  for(let t=inicio.getTime();t+duracao*60000<=finalDia.getTime();t+=15*60000){
    const a=new Date(t),b=new Date(t+duracao*60000);
    if(a>agora&&!eventos.some(e=>e.getStartTime()<b&&e.getEndTime()>a)) horarios.push(Utilities.formatDate(a,FUSO,'HH:mm'));
  }
  return horarios;
}
function horariosNovasReservas_(data, servico) {
  return horariosDisponiveis(data, servico).filter(hora => hora.endsWith(':00') || hora.endsWith(':30'));
}
function adminPinOk_(pin) {
  const saved = PropertiesService.getScriptProperties().getProperty('RAFCELL_ADMIN_PIN') || (typeof ADMIN_PIN !== 'undefined' ? String(ADMIN_PIN) : '');
  return !!saved && saved.length >= 4 && String(pin || '') === saved;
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
    const get = label => { const m=desc.match(new RegExp('^'+label+':[ \\t]*([^\\r\\n]*)','mi')); return m ? m[1].trim() : ''; };
    const status = ev.getTag('rafcellCancelled')==='1' ? 'Cancelado' : get('RafcellStatus') || (ev.getTitle().indexOf('Bloqueio Rafcell')===0 ? 'Bloqueado' : 'Reservado');
    return {id:ev.getId(),title:ev.getTitle(),start:Utilities.formatDate(ev.getStartTime(),FUSO,"yyyy-MM-dd'T'HH:mm:ss"),end:Utilities.formatDate(ev.getEndTime(),FUSO,"yyyy-MM-dd'T'HH:mm:ss"),date:Utilities.formatDate(ev.getStartTime(),FUSO,'yyyy-MM-dd'),hour:Utilities.formatDate(ev.getStartTime(),FUSO,'HH:mm'),name:get('Cliente') || ev.getTitle().replace(/^Rafcell - /,''),phone:get('Telefone'),email:get('Email'),device:get('Aparelho'),service:get('Servico'),issue:get('Defeito'),hasPhoto:!!get('FotoRafcell'),status:status,description:desc,cancelledAt:ev.getTag('rafcellCancelledAt')||'',cancelReason:ev.getTag('rafcellCancelReason')||'',cancelOrigin:ev.getTag('rafcellCancelOrigin')||'',moveRequest:ev.getTag('rafcellMoveRequest')||'',moveDate:ev.getTag('rafcellMoveDate')||'',moveHour:ev.getTag('rafcellMoveHour')||'',pickup:ev.getTag('rafcellPickup')==='1',pickupConfirmed:ev.getTag('rafcellPickupConfirmed')||'',pickupAddress:pickupAddressFromEvent_(ev)};
  }).filter(x => x.title.indexOf('Rafcell - ')===0 || x.title.indexOf('Bloqueio Rafcell')===0);
}
function adminHandleGet_(p) {
  if (!adminTokenOk_(p.token)) return {ok:false,mensagem:'Sessão expirada. Entre novamente.'};
  if (p.action === 'adminList') return {ok:true,eventos:adminEvents_(p.from,p.to),feriados:feriadosRafcell_(p.from,p.to)};
  return {ok:false,mensagem:'Ação administrativa inválida.'};
}
function adminHandlePost_(p) {
  if (p.action === 'adminLogin') {
    const props=PropertiesService.getScriptProperties();
    const now=Date.now(), until=Number(props.getProperty('ADMIN_LOCK_UNTIL')||0);
    if(until>now)return {ok:false,mensagem:'Acesso temporariamente bloqueado. Tente novamente em 15 minutos.'};
    if(until){props.deleteProperty('ADMIN_LOCK_UNTIL');props.deleteProperty('ADMIN_FAILS');}
    if (!adminPinOk_(p.pin)) {
      const fails=Number(props.getProperty('ADMIN_FAILS')||0)+1;
      props.setProperty('ADMIN_FAILS',String(fails));
      if(fails>=5)props.setProperty('ADMIN_LOCK_UNTIL',String(now+900000));
      return {ok:false,mensagem:'Senha incorreta ou não configurada.'};
    }
    props.deleteProperty('ADMIN_FAILS');
    const token=Utilities.getUuid()+Utilities.getUuid();
    CacheService.getScriptCache().put('rafcell_admin_'+token,'ok',ADMIN_SESSION_HOURS*3600);
    return {ok:true,token:token,expiresIn:ADMIN_SESSION_HOURS*3600};
  }
  if (!adminTokenOk_(p.token)) return {ok:false,mensagem:'Sessão expirada. Entre novamente.'};
  if(p.action==='adminDurationsGet'||p.action==='adminDurationsSave') {
    const nomes=['Troca de tela','Troca de bateria','Troca de conector','Reparo de placa','Microsoldagem','Reparo de software','Recuperação de oxidados','Diagnóstico técnico'];
    const props=PropertiesService.getScriptProperties();
    if(p.action==='adminDurationsSave') {
      const novos={};
      for(const nome of nomes){const n=Number((p.duracoes||{})[nome]);if(!Number.isInteger(n)||n<15||n>240||n%15!==0) return {ok:false,mensagem:'Use intervalos de 15 minutos, de 15 a 240.'};novos[nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()]=n;}
      props.setProperty('RAFCELL_DURACOES',JSON.stringify(novos));
    }
    const duracoes={};for(const nome of nomes)duracoes[nome]=duracaoServicoRafcell_(nome)-15;
    return {ok:true,duracoes,margem:15};
  }
  if(p.action==='adminPhoto')return readPhotoRafcell_(CalendarApp.getCalendarById(AGENDA),p.id);
  if(p.action==='adminPushStatus')return {ok:true,push:pushHealthRafcell_()};
  const cal=CalendarApp.getCalendarById(AGENDA);
  if(p.action==='adminList')return {ok:true,eventos:adminEvents_(p.from,p.to),feriados:feriadosRafcell_(p.from,p.to)};
  if(p.action==='adminManual')return criarManual_(p,cal);
  if(p.action==='adminCustomerLink'){
    const ev=cal.getEventById(String(p.id||''));
    if(!ev||!ev.getTitle().startsWith('Rafcell - ')||ev.getTag('rafcellCancelled')==='1')throw new Error('Agendamento indisponível.');
    return {ok:true,manageUrl:adminCustomerLink_(ev)};
  }
  if(p.action==='adminBlockDay')return bloquearDia_(p,cal);
  if(p.action==='adminReminderStatus')return {ok:true,active:PropertiesService.getScriptProperties().getProperty('RAFCELL_REMINDERS_ACTIVE')==='1'};
  if(p.action==='adminLogout'){CacheService.getScriptCache().remove('rafcell_admin_'+p.token);return {ok:true};}
  const ev=p.id?cal.getEventById(String(p.id)):null;
  if(ev&&ev.getTag('rafcellCancelled')==='1')throw new Error('Agendamento cancelado.');
  if(ev&&!/^(Rafcell - |Bloqueio Rafcell)/.test(ev.getTitle()))throw new Error('Evento não administrável.');
  if(p.action==='adminConfirmParts')return confirmarPecas_(ev,p);
  if (p.action==='adminCancel') {
    if (!ev) throw new Error('Agendamento não encontrado.');
    const addr=eventEmail_(ev), date=Utilities.formatDate(ev.getStartTime(),FUSO,'dd/MM/yyyy HH:mm');
    if(ev.getTag('rafcellCancelled')==='1')throw new Error('Já cancelado.');
    if(ev.getTitle().indexOf('Bloqueio Rafcell')===0){ev.deleteEvent();return {ok:true,mensagem:'Horário liberado.'};}
    ev.setTag('rafcellCancelReason',String(p.reason||'').slice(0,250));
    ev.setTag('rafcellCancelOrigin','Rafcell');
    ev.setTag('rafcellCancelled','1');ev.setTag('rafcellCancelledAt',new Date().toISOString());
    try{ev.removeAllReminders();ev.setColor(CalendarApp.EventColor.GRAY);}catch(err){Logger.log(err);}
    pushRafcell_('cancel',ev);
    const emailClienteEnviado=p.notifyEmail===true&&sendCustomer_(addr,'Agendamento cancelado','RAFCELL CELULARES\n\nAGENDAMENTO CANCELADO\n\nData e horário: '+date+'\nMotivo: '+String(p.reason||'').slice(0,250)+'\n\nPedimos desculpas pelo transtorno. Entre em contato para combinar outro horário.\n\nAgradecemos sua compreensão.');
    return {ok:true,mensagem:'Agendamento cancelado e horário liberado.',emailClienteEnviado};
  }
  if(p.action==='adminSetPickup'){
    if(!ev||!ev.getTitle().startsWith('Rafcell - ')||ev.getStartTime()<=new Date()||/^RafcellStatus: (?!Reservado\s*$)/mi.test(ev.getDescription()||''))throw new Error('Agendamento indisponível.');
    const pickup=p.pickup===true,address=pickupAddress_(p.address,false);
    ev.setDescription(pickupDescription_(ev.getDescription(),pickup?address:pickupAddress_({},false)));
    if(pickup)ev.setTag('rafcellPickup','1');else ev.deleteTag('rafcellPickup');
    ev.deleteTag('rafcellPickupConfirmed');
    ev.setLocation(pickup?'Retirada a confirmar com cliente':'Rafcell Celulares - Taiuva/SP');
    return {ok:true,mensagem:pickup?'Retirada configurada. Aguarde a confirmação do cliente.':'Atendimento na loja configurado.'};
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
    if (!dataValida(date)||!/^\d{2}:(00|15|30|45)$/.test(hour)) throw new Error('Data ou horário inválido.');
    const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+DURACAO*60000);
    if(!dataValida(date)||isNaN(start.getTime())||start<=new Date())throw new Error('Data ou horário inválido.');
    if (cal.getEvents(start,end).some(x=>x.getTag('rafcellCancelled')!=='1'&&x.getId()!==ev.getId()&&x.getStartTime()<end&&x.getEndTime()>start)) throw new Error('Esse horário já está ocupado.');
    if(feriadoRafcell_(date))throw new Error('Feriado. A agenda está fechada nesta data.');
    const dia=Number(Utilities.formatDate(start,FUSO,'u')),h=Number(hour.split(':')[0]);
    if(dia===7||h<8||h>=(dia===6?16:18))throw new Error('Fora do expediente.');
    const realEnd=new Date(start.getTime()+ev.getEndTime().getTime()-ev.getStartTime().getTime());
    const closeHour=Number(Utilities.formatDate(start,FUSO,'u'))===6?16:18;
    const close=new Date(date+'T'+closeHour+':00:00-03:00');
    if(realEnd>close||cal.getEvents(start,realEnd).some(x=>x.getId()!==ev.getId()&&x.getTag('rafcellCancelled')!=='1'&&x.getStartTime()<realEnd&&x.getEndTime()>start)) throw new Error('Intervalo indisponível.');
    ev.setTime(start,realEnd);ev.deleteTag('rafcellReminder');ev.deleteTag('rafcellMoveRequest');ev.deleteTag('rafcellMoveDate');ev.deleteTag('rafcellMoveHour');if(ev.getTag('rafcellPickup')==='1')ev.deleteTag('rafcellPickupConfirmed');
    pushRafcell_('move',ev);
    const emailClienteEnviado=p.notifyEmail===true&&sendCustomer_(eventEmail_(ev),'Agendamento remarcado','Seu atendimento na Rafcell foi remarcado para '+Utilities.formatDate(start,FUSO,'dd/MM/yyyy HH:mm')+'. Entre em contato para confirmar.');
    return {ok:true,emailClienteEnviado};
  }
  if (p.action==='adminBlock') {
    const date=String(p.date||''),hour=String(p.hour||''),reason=String(p.reason||'Bloqueio administrativo').slice(0,150);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:(00|15|30|45)$/.test(hour)) throw new Error('Data ou horário inválido.');
    const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+DURACAO*60000);
    if(!dataValida(date)||isNaN(start.getTime())||start<=new Date())throw new Error('Data ou horário inválido.');
    if (!horariosDisponiveis(date).includes(hour)) throw new Error('Esse horário já está ocupado.');
    cal.createEvent('Bloqueio Rafcell - '+reason,start,end,{description:'RafcellStatus: Bloqueado\nOrigem: Rafcell Admin'});
    return {ok:true};
  }
  return {ok:false,mensagem:'Ação administrativa inválida.'};
}
function doGet(e) {
  try {
    const p=e.parameter||{};
    if(p.action==='capabilities')return resposta({ok:true,customerEmail:true,issueRequired:true,optionalPhoto:!!PropertiesService.getScriptProperties().getProperty('RAFCELL_PHOTOS_FOLDER'),history:true,reminders:true,manualBooking:true,blockDay:true,customerManage:true,customerPickup:true,customerMoveSlots:true,adminCustomerLink:true});
    if (p.action && p.action.indexOf('admin')===0) return resposta({ok:false,mensagem:'Atualize o painel administrativo.'});
    if(p.action==='serviceDurations'){const nomes=['Troca de tela','Troca de bateria','Troca de conector','Reparo de placa','Microsoldagem','Reparo de software','Recuperação de oxidados','Diagnóstico técnico'];const duracoes={};for(const nome of nomes)duracoes[nome]=duracaoServicoRafcell_(nome)-15;return resposta({ok:true,duracoes,margem:15});}
    const data=String(p.data||'');
    return resposta({ok:true,horarios:horariosNovasReservas_(data,String(p.servico||''))});
  } catch(erro) { return resposta({ok:false,mensagem:erro.message||'Erro ao consultar agenda'}); }
}
function doPost(e) {
  const lock=LockService.getScriptLock();
  try {
    const raw=e.postData && e.postData.contents || '{}';
    const p=JSON.parse(raw);
    if(p.action==='pushAuthorize')return resposta({ok:consumePushToken_(p.token,p.purpose,p.digest)});
    lock.waitLock(10000);
    if (p.action && p.action.indexOf('admin')===0){try{const result=adminHandlePost_(p);return resposta(result);}catch(err){Logger.log(err);return resposta({ok:false,mensagem:err.message||'Erro administrativo.'});}}
    if(['customerStatus','customerCancel','customerMoveRequest','customerMoveSlots','customerPickupConfirm'].includes(p.action))return resposta(customerManage_(p));
    if(p.action==='partsRequest')return resposta(partsRequest_(p));
    if(!p.action&&isPartService_(p.servico))return resposta({ok:false,mensagem:'Atualize a página para solicitar a confirmação da peça.'});
    if(p.action)return resposta({ok:false,mensagem:'Ação inválida.'});
    const data=String(p.data||''),hora=String(p.hora||''),nome=String(p.nome||'').trim(),telefone=String(p.telefone||'').trim(),aparelho=String(p.aparelho||'').trim(),servico=String(p.servico||'').trim(),defeito=String(p.defeito||'').trim();
    if(!defeito)return resposta({ok:false,mensagem:'Informe o defeito relatado.'});
    if(!nome||nome.length>100||!/^(?:55)?[1-9][0-9]9[0-9]{8}$/.test(telefone.replace(/\D/g,''))||telefone.length>30||!aparelho||aparelho.length>100||!servico||servico.length>100||defeito.length>500||!dataValida(data)||!/^\d{2}:(00|15|30|45)$/.test(hora)) return resposta({ok:false,mensagem:'Dados inválidos'});
    if(!horariosNovasReservas_(data,servico).includes(hora)) return resposta({ok:false,mensagem:'Horário indisponível. Escolha outro.'});
    const inicio=new Date(data+'T'+hora+':00-03:00'),fim=new Date(inicio.getTime()+duracaoServicoRafcell_(servico)*60000),agenda=CalendarApp.getCalendarById(AGENDA);
    const customerEmail=String(p.email||'').trim();
    if(!validEmail_(customerEmail))return resposta({ok:false,mensagem:'E-mail inválido.'});
    const digits=telefone.replace(/\D/g,'').replace(/^55(?=\d{11}$)/,'');
    const now=new Date(),limit=new Date(now.getTime()+31*86400000);
    const active=agenda.getEvents(now,limit).filter(ev=>ev.getTitle().startsWith('Rafcell - ')&&ev.getTag('rafcellCancelled')!=='1'&&!/RafcellStatus: (Concluído|Não compareceu)/i.test(ev.getDescription()||''));
    const same=active.filter(ev=>{const m=(ev.getDescription()||'').match(/^Telefone:[ \t]*([^\r\n]*)/mi);return (m&&m[1].replace(/\D/g,'').replace(/^55(?=\d{11}$)/,'')===digits)||eventEmail_(ev).toLowerCase()===customerEmail.toLowerCase()});
    if(same.length>=3)return resposta({ok:false,mensagem:'Limite de três reservas futuras por contato. Fale com a Rafcell pelo WhatsApp.'});
    const descricao='Cliente: '+nome.replace(/[\r\n]/g,' ')+'\nTelefone: '+telefone.replace(/[\r\n]/g,' ')+'\nEmail: '+customerEmail+'\nAparelho: '+aparelho.replace(/[\r\n]/g,' ')+'\nServico: '+servico.replace(/[\r\n]/g,' ')+'\nDefeito: '+defeito.replace(/[\r\n]/g,' ')+'\nOrigem: Central Rafcell\nRafcellStatus: Reservado';
    let fotoId='';
    try{fotoId=savePhotoRafcell_(p.fotoRafcell);}catch(err){return resposta({ok:false,mensagem:'Não foi possível salvar a foto. Tente outra imagem ou remova-a para continuar.'});}
    let evento;
    try{evento=agenda.createEvent('Rafcell - '+nome,inicio,fim,{description:descricao+(fotoId?'\nFotoRafcell: '+fotoId:''),location:'Rafcell Celulares - Taiuva/SP'});}
    catch(err){if(fotoId){try{Drive.Files.update({trashed:true},fotoId);}catch(cleanup){Logger.log(cleanup);}}throw err;}
    try{evento.addPopupReminder(30);}catch(err){Logger.log(err);}
    const manageUrl=customerLink_(evento);
    lock.releaseLock();
    pushRafcell_('new',evento);
    let emailEnviado=false;
    try{MailApp.sendEmail({to:EMAIL,subject:'🔔 RAFCELL - Novo agendamento: '+nome,name:'Central Rafcell',body:'NOVO AGENDAMENTO CONFIRMADO\n\nData: '+Utilities.formatDate(inicio,FUSO,'dd/MM/yyyy')+'\nHorario: '+hora+'\n\n'+descricao+'\n\nhttps://calendar.google.com/'});emailEnviado=true;}catch(err){Logger.log(err);}
    const emailClienteEnviado=sendCustomer_(customerEmail,'Agendamento confirmado','Olá, '+nome.replace(/[\r\n]/g,' ')+'!\n\nSeu atendimento na Rafcell foi confirmado.\nData: '+Utilities.formatDate(inicio,FUSO,'dd/MM/yyyy')+'\nHorário: '+hora+'\nAparelho: '+aparelho+'\nServiço: '+servico+'\nEndereço: Coronel Cabral, Centro – Taiúva/SP.\n\nAgradecemos sua preferência!\n\nConsulte ou cancele seu agendamento pelo link privado:\n'+manageUrl);
    return resposta({ok:true,mensagem:'Agendamento registrado',data:data,hora:hora,emailEnviado:emailEnviado,emailClienteEnviado,manageUrl});
  }catch(erro){Logger.log(erro);return resposta({ok:false,mensagem:'Erro ao agendar. Consulte a Rafcell.'});}
  finally{if(lock.hasLock())lock.releaseLock();}
}
function validEmail_(s){return typeof s==='string'&&s.length<=120&&/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);}
function eventEmail_(ev){const m=(ev.getDescription()||'').match(/^Email:[ \t]*([^\r\n]*)/mi);return m?m[1].trim():'';}
function sendCustomer_(address,subject,body){
  if(!validEmail_(address))return false;
  try{MailApp.sendEmail({to:address,subject:'Rafcell - '+subject,name:'Rafcell Celulares',body:body+'\n\nRafcell Celulares – Taiúva/SP'});return true;}catch(e){Logger.log(e);return false;}
}

// Execute uma vez no editor, como proprietário do projeto.
function ativarLembretesRafcell() {
  const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='lembretesRafcell');
  if(!existing.length)ScriptApp.newTrigger('lembretesRafcell').timeBased().everyMinutes(15).create();
  PropertiesService.getScriptProperties().setProperty('RAFCELL_REMINDERS_ACTIVE','1');
}
function lembretesRafcell(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{
  const now=new Date(),end=new Date(now.getTime()+24*3600000),cal=CalendarApp.getCalendarById(AGENDA);
  for(const ev of cal.getEvents(now,end)){
   const start=ev.getStartTime(),key=String(start.getTime());
   if(start<=now||!ev.getTitle().startsWith('Rafcell - ')||ev.getTag('rafcellCancelled')==='1'||ev.getTag('rafcellReminder')===key)continue;
   const status=(ev.getDescription()||'').match(/^RafcellStatus:[ \t]*([^\r\n]*)/mi);
   if(status&&status[1].trim()!=='Reservado')continue;
   if(sendCustomer_(eventEmail_(ev),'Lembrete de atendimento','Lembramos seu atendimento na Rafcell em '+Utilities.formatDate(start,FUSO,'dd/MM/yyyy HH:mm')+'. Endereço: Coronel Cabral, Centro – Taiúva/SP.'))ev.setTag('rafcellReminder',key);
  }
 }finally{lock.releaseLock();}
}

function criarManual_(p,cal){
 const clean=(v,n)=>String(v||'').replace(/[\r\n]/g,' ').trim().slice(0,n);
 const name=clean(p.name,100),phone=clean(p.phone,30),email=clean(p.email,120),device=clean(p.device,100),service=clean(p.service,100),issue=clean(p.issue,500),date=String(p.date||''),hour=String(p.hour||'');
 if(!issue)throw new Error('Informe o defeito relatado pelo cliente.');
 if(!name||!device||!service||!/^(?:55)?[1-9][0-9]9[0-9]{8}$/.test(phone.replace(/\D/g,''))||(email&&!validEmail_(email)))throw new Error('Confira nome, WhatsApp, aparelho, serviço e e-mail.');
 if(!horariosDisponiveis(date,service).includes(hour))throw new Error('Horário indisponível.');
 const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+duracaoServicoRafcell_(service)*60000);
 let desc='Cliente: '+name+'\nTelefone: '+phone+'\nEmail: '+email+'\nAparelho: '+device+'\nServico: '+service+'\nDefeito: '+issue+'\nOrigem: Rafcell Admin\nRafcellStatus: Reservado';
 const pickup=p.pickup===true,address=pickupAddress_(p.pickupAddress,false);
 if(pickup)desc=pickupDescription_(desc,address);
 const ev=cal.createEvent('Rafcell - '+name,start,end,{description:desc,location:pickup?'Retirada a confirmar com cliente':'Rafcell Celulares - Taiuva/SP'});
 if(pickup)ev.setTag('rafcellPickup','1');
 try{ev.addPopupReminder(30);}catch(e){Logger.log(e);}
 const manageUrl=customerLink_(ev);
 pushRafcell_('new',ev);
 const mailBody=(pickup?['Olá, '+name+'!','','A Rafcell recebeu sua solicitação de retirada do aparelho.','Data prevista: '+Utilities.formatDate(start,FUSO,'dd/MM/yyyy HH:mm'),'Aparelho: '+device,'Serviço: '+service,'','Confirme o horário e informe o endereço pelo link individual:',manageUrl]:['Olá, '+name+'!','','Seu agendamento na Rafcell está confirmado.','','Data: '+Utilities.formatDate(start,FUSO,'dd/MM/yyyy HH:mm'),'Aparelho: '+device,'Serviço: '+service,'','Endereço: Coronel Cabral, Centro – Taiúva/SP.','','Consulte seu agendamento:',manageUrl]).join(String.fromCharCode(10));
 const sent=p.notifyEmail===true&&sendCustomer_(email,pickup?'Solicitação de retirada':'Agendamento confirmado',mailBody);
 return {ok:true,mensagem:'Agendamento manual registrado.',emailClienteEnviado:sent,manageUrl};
}
function bloquearDia_(p,cal){
 const date=String(p.date||'');if(!dataValida(date))throw new Error('Data fora do período de agendamento.');
 const start=new Date(date+'T00:00:00-03:00'),end=new Date(start.getTime()+86400000);
 if(cal.getEvents(start,end).some(ev=>ev.getTag('rafcellCancelled')!=='1'))throw new Error('Existem eventos nesta data. Remarque ou libere os horários antes de bloquear o dia.');
 const reason=String(p.reason||'Loja fechada').replace(/[\r\n]/g,' ').slice(0,150);
 cal.createEvent('Bloqueio Rafcell - Dia inteiro - '+reason,start,end,{description:'RafcellStatus: Bloqueado\nOrigem: Rafcell Admin'});
 return {ok:true,mensagem:'Dia inteiro bloqueado.'};
}

function customerLink_(ev){
 const key=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
 const hash=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,key));
 ev.setTag('rafcellCustomerHash',hash);
 return 'https://central-rafcell.rafcelltva.workers.dev/meu-agendamento.html#'+encodeURIComponent(ev.getId())+'.'+key;
}
// Endereço informado para retirada, mantido no evento da agenda.
const PICKUP_FIELDS_={rua:'Rua',numero:'Numero',bairro:'Bairro',cidade:'Cidade',uf:'UF',complemento:'Complemento',referencia:'Referencia'};
function pickupAddress_(value,required){
 const source=value&&typeof value==='object'?value:{},out={};
 const limits={rua:100,numero:20,bairro:80,cidade:80,uf:2,complemento:100,referencia:120};
 Object.keys(PICKUP_FIELDS_).forEach(k=>{out[k]=String(source[k]||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,limits[k]);});
 out.uf=out.uf.toUpperCase();
 if(required&&(!out.rua||!out.numero||!out.bairro||!out.cidade||!/^([A-Z]{2})$/.test(out.uf)))throw new Error('Informe rua, número, bairro, cidade e UF.');
 return out;
}
function pickupAddressFromEvent_(ev){
 const desc=ev.getDescription()||'',out={};
 Object.keys(PICKUP_FIELDS_).forEach(k=>{const label='Retirada'+PICKUP_FIELDS_[k],line=desc.split(/\r?\n/).find(x=>x.startsWith(label+':'));out[k]=line?line.slice(label.length+1).trim():'';});
 return pickupAddress_(out,false);
}
function pickupDescription_(desc,address){
 const labels=Object.values(PICKUP_FIELDS_).map(x=>'Retirada'+x);
 const lines=String(desc||'').split(/\r?\n/).filter(line=>!labels.some(label=>line.startsWith(label+':')));
 Object.keys(PICKUP_FIELDS_).forEach(k=>{if(address[k])lines.push('Retirada'+PICKUP_FIELDS_[k]+': '+address[k]);});
 return lines.join('\n');
}
function pickupLocation_(a){
 return [a.rua,a.numero,a.complemento,a.bairro,a.cidade,a.uf].filter(Boolean).join(', ');
}
// O link administrativo preserva os links individuais enviados anteriormente.
function adminCustomerKey_(ev,create){
 const props=PropertiesService.getScriptProperties();
 let secret=props.getProperty('RAFCELL_CUSTOMER_LINK_SECRET');
 if(!secret&&create){secret=Utilities.getUuid()+Utilities.getUuid();props.setProperty('RAFCELL_CUSTOMER_LINK_SECRET',secret);}
 if(!secret)return '';
 return Utilities.computeHmacSha256Signature('rafcell-customer:'+ev.getId(),secret,Utilities.Charset.UTF_8)
   .map(b=>(b&255).toString(16).padStart(2,'0')).join('');
}
function adminCustomerLink_(ev){
 const key=adminCustomerKey_(ev,true);
 return 'https://central-rafcell.rafcelltva.workers.dev/meu-agendamento.html#'+encodeURIComponent(ev.getId())+'.'+key;
}
function secureEqual_(a,b){
 if(!a||!b||a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
function customerManage_(p){
 const id=String(p.id||''),key=String(p.key||'');
 if(id.length>300||!/^[a-f0-9]{64}$/i.test(key))return {ok:false,mensagem:'Link inválido.'};
 const ev=CalendarApp.getCalendarById(AGENDA).getEventById(id);
 const hash=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,key));
 if(!ev||!ev.getTitle().startsWith('Rafcell - ')||(!secureEqual_(ev.getTag('rafcellCustomerHash'),hash)&&!secureEqual_(adminCustomerKey_(ev,false),key)))return {ok:false,mensagem:'Agendamento não encontrado ou link inválido.'};
 const get=label=>{const m=(ev.getDescription()||'').match(new RegExp('^'+label+':[ \\t]*([^\\r\\n]*)','mi'));return m?m[1].trim():''};
 const cancelled=ev.getTag('rafcellCancelled')==='1';
 let status=cancelled?'Cancelado':get('RafcellStatus')||'Reservado';
 const future=ev.getStartTime()>new Date(),date=Utilities.formatDate(ev.getStartTime(),FUSO,'dd/MM/yyyy'),hour=Utilities.formatDate(ev.getStartTime(),FUSO,'HH:mm');
 if(p.action!=='customerStatus'&&!cancelled&&(status!=='Reservado'||!future))return {ok:false,mensagem:'Este atendimento não pode mais ser alterado online. Fale com a Rafcell.'};
 if(p.action==='customerMoveSlots'){
  if(cancelled||!future||status!=='Reservado')return {ok:false,mensagem:'Este atendimento não pode ser alterado online.'};
  const requestedDate=String(p.date||'');
  if(!dataValida(requestedDate))return {ok:false,mensagem:'Escolha uma data válida.'};
  const minutes=(ev.getEndTime().getTime()-ev.getStartTime().getTime())/60000;
  return {ok:true,horarios:horariosDisponiveis(requestedDate,get('Servico'),ev.getId(),minutes)};
 }
 if(p.action==='customerPickupConfirm'){
  if(!future||cancelled||status!=='Reservado'||ev.getTag('rafcellPickup')!=='1')return {ok:false,mensagem:'Retirada indisponível para alteração online.'};
  if(p.confirmed!==true)return {ok:false,mensagem:'Confirme os dados da retirada.'};
  const address=pickupAddress_(p.address,true);
  ev.setDescription(pickupDescription_(ev.getDescription(),address));
  ev.setLocation(pickupLocation_(address));
  ev.setTag('rafcellPickupConfirmed',new Date().toISOString());
  pushRafcell_('pickup',ev);
 }
 if(p.action==='customerCancel'&&!cancelled){
  ev.setTag('rafcellCancelOrigin','Cliente');ev.setTag('rafcellCancelReason','Solicitação do cliente');ev.setTag('rafcellCancelled','1');ev.setTag('rafcellCancelledAt',new Date().toISOString());status='Cancelado';
  try{ev.removeAllReminders();ev.setColor(CalendarApp.EventColor.GRAY);}catch(e){Logger.log(e);}
  sendCustomer_(eventEmail_(ev),'Cancelamento confirmado','Seu agendamento de '+date+' às '+hour+' foi cancelado conforme solicitado.');
  pushRafcell_('cancel',ev);
  sendCustomer_(EMAIL,'Cancelamento pelo cliente',get('Cliente')+' cancelou o atendimento de '+date+' às '+hour+'. O horário está liberado.');
 }
 if(p.action==='customerMoveRequest'){
  if(cancelled||!future||status!=='Reservado')return {ok:false,mensagem:'Este atendimento não pode ser alterado online.'};
  const newDate=String(p.date||''),newHour=String(p.hour||'');
  const originalDate=Utilities.formatDate(ev.getStartTime(),FUSO,'yyyy-MM-dd');
  const minutes=(ev.getEndTime().getTime()-ev.getStartTime().getTime())/60000;
  if(!dataValida(newDate)||!/^\d{2}:(00|15|30|45)$/.test(newHour)||(newDate===originalDate&&newHour===hour))
   return {ok:false,mensagem:'Escolha uma nova data ou horário.'};
  if(!horariosDisponiveis(newDate,get('Servico'),ev.getId(),minutes).includes(newHour))
   return {ok:false,mensagem:'Esse horário não está mais disponível. Escolha outro.'};
  const changed=ev.getTag('rafcellMoveDate')!==newDate||ev.getTag('rafcellMoveHour')!==newHour;
  ev.setTag('rafcellMoveRequest',new Date().toISOString());
  ev.setTag('rafcellMoveDate',newDate);ev.setTag('rafcellMoveHour',newHour);
  if(changed){
   pushRafcell_('request',ev);
   sendCustomer_(EMAIL,'Solicitação de reagendamento',get('Cliente')+' solicitou mudar de '+date+' às '+hour+' para '+newDate+' às '+newHour+'. Consulte o painel.');
  }
 }
 return {ok:true,status,date,hour,name:get('Cliente'),service:get('Servico'),device:get('Aparelho'),canChange:status==='Reservado'&&future,moveRequested:!!ev.getTag('rafcellMoveRequest'),moveDate:ev.getTag('rafcellMoveDate')||'',moveHour:ev.getTag('rafcellMoveHour')||'',pickup:ev.getTag('rafcellPickup')==='1',pickupConfirmed:!!ev.getTag('rafcellPickupConfirmed'),pickupAddress:pickupAddressFromEvent_(ev)};
}

function digestRafcell_(raw){
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,raw,Utilities.Charset.UTF_8)
    .map(b=>(b&255).toString(16).padStart(2,'0')).join('');
}
function consumePushToken_(token,purpose,digest){
  if(typeof token!=='string'||!/^[0-9a-f-]{72}$/i.test(token)||!['health','notify'].includes(purpose))return false;
  if(purpose==='notify'&&(typeof digest!=='string'||!/^[0-9a-f]{64}$/.test(digest)))return false;
  const lock=LockService.getUserLock();
  if(!lock.tryLock(3000))return false;
  try{
    const cache=CacheService.getScriptCache(),key='rafcell_push_'+token;
    if(cache.get(key)!==(purpose==='notify'?'notify:'+digest:'health'))return false;
    cache.remove(key);
    return true;
  }finally{lock.releaseLock();}
}
function pushMessageRafcell_(kind,ev){
  const desc=ev.getDescription()||'';
  const field=label=>{
    const line=desc.split(/\r?\n/).find(s=>s.toLowerCase().startsWith(label.toLowerCase()+':'));
    return line?line.slice(line.indexOf(':')+1).trim():'';
  };
  const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
  const name=clean(field('Cliente')||ev.getTitle().replace(/^Rafcell - /,'')).slice(0,90);
  const service=clean(field('Servico')||field('Aparelho')).slice(0,90);
  const date=Utilities.formatDate(ev.getStartTime(),FUSO,'dd/MM HH:mm');
  const titles={new:'Novo agendamento',cancel:'Agendamento cancelado',move:'Agendamento remarcado',request:'Pedido de reagendamento',pickup:'Retirada confirmada pelo cliente'};
  const extra=kind==='cancel'?clean(ev.getTag('rafcellCancelReason')):clean(field('Defeito'));
  const proposed=kind==='request'&&ev.getTag('rafcellMoveDate')?'\nSolicitado: '+ev.getTag('rafcellMoveDate')+' '+(ev.getTag('rafcellMoveHour')||''):'';
  const body=[name,service,date].filter(Boolean).join(' • ')+proposed+(extra?'\n'+(kind==='cancel'?'Motivo: ':'Obs.: ')+extra:'');
  return {title:titles[kind]||'Atualização da agenda',body:body.slice(0,500)};
}
function pushRequestRafcell_(action,message){
  if(!['health','notify'].includes(action))return {ok:false,reason:'invalid_request'};
  const cache=CacheService.getScriptCache();
  let key='';
  try{
    const token=Utilities.getUuid()+Utilities.getUuid();
    key='rafcell_push_'+token;
    const payload=action==='notify'?JSON.stringify({message:message||null}):'{}';
    cache.put(key,action==='notify'?'notify:'+digestRafcell_(payload):'health',120);
    const r=UrlFetchApp.fetch('https://rafcell-push-teste.rafcelltva.workers.dev/api/push/'+action,{
      method:'post',contentType:'application/json',payload,
      headers:{Authorization:'Bearer '+token},muteHttpExceptions:true,followRedirects:false
    });
    const status=r.getResponseCode();
    if(status<200||status>=300)return {ok:false,reason:status===403?'unauthorized':status===503?'configuration':'http_error',status:status};
    const result=JSON.parse(r.getContentText());
    return result&&typeof result.ok==='boolean'?result:{ok:false,reason:'invalid_response'};
  }catch(e){return {ok:false,reason:'request_failed'};}
  finally{if(key)try{cache.remove(key);}catch(e){}}
}
function pushHealthRafcell_(){return pushRequestRafcell_('health');}
function pushRafcell_(kind,ev){
  try{
    const result=pushRequestRafcell_('notify',pushMessageRafcell_(kind,ev));
    if(!result.ok||!result.sent||result.failed)Logger.log('Push Rafcell: '+JSON.stringify({
      reason:result.reason||'',status:result.status||0,sent:result.sent||0,failed:result.failed||0
    }));
    return result;
  }catch(e){Logger.log('Falha ao preparar aviso Rafcell.');return {ok:false};}
}

// Verificação de conexão sem enviar notificações.
function verificarPushRafcell(){
  const result=pushHealthRafcell_();
  Logger.log(JSON.stringify({ok:result.ok,hasSubscribers:result.hasSubscribers===true,reason:result.reason||'',status:result.status||0}));
}


// Fotos privadas. O serviço Drive usa somente o escopo drive.file.
function autorizarFotosRafcell() {
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const props=PropertiesService.getScriptProperties();
    let id=props.getProperty('RAFCELL_PHOTOS_FOLDER');
    if(!id) {
      const folder=Drive.Files.create({name:'Rafcell - Fotos privadas dos atendimentos',mimeType:'application/vnd.google-apps.folder'},null,{fields:'id'});
      id=folder.id;
    }
    checkPhotoFolderRafcell_(id);
    props.setProperty('RAFCELL_PHOTOS_FOLDER',id);
    Logger.log('Pasta privada de fotos disponível.');
  } finally {lock.releaseLock();}
}
function checkPhotoFolderRafcell_(id) {
  if(!id)throw new Error('Fotos ainda não configuradas.');
  const folder=Drive.Files.get(id,{fields:'id,mimeType,trashed'});
  if(folder.trashed||folder.mimeType!=='application/vnd.google-apps.folder')throw new Error('Pasta inválida.');
  const permissions=Drive.Permissions.list(id,{fields:'permissions(type,role)'}).permissions||[];
  if(!permissions.length||permissions.some(p=>p.type!=='user'||p.role!=='owner'))throw new Error('A pasta de fotos precisa ser privada.');
  return id;
}
function photoFolderRafcell_() {
  return checkPhotoFolderRafcell_(PropertiesService.getScriptProperties().getProperty('RAFCELL_PHOTOS_FOLDER'));
}
function savePhotoRafcell_(data) {
  if(!data)return '';
  if(typeof data!=='string'||data.length>2000000||data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw new Error('Foto inválida.');
  const bytes=Utilities.base64Decode(data);
  if(bytes.length<4||(bytes[0]&255)!==255||(bytes[1]&255)!==216||(bytes[2]&255)!==255||(bytes[bytes.length-2]&255)!==255||(bytes[bytes.length-1]&255)!==217)throw new Error('Foto inválida.');
  const props=PropertiesService.getScriptProperties(),day=Utilities.formatDate(new Date(),FUSO,'yyyy-MM-dd'),countKey='RAFCELL_PHOTO_COUNT';
  const previous=JSON.parse(props.getProperty(countKey)||'{}');
  const count=previous.day===day?Number(previous.count||0):0;
  if(count>=100)throw new Error('Limite diário de fotos atingido.');
  const file=Drive.Files.create({name:'foto-'+Utilities.getUuid()+'.jpg',mimeType:'image/jpeg',parents:[photoFolderRafcell_()]},Utilities.newBlob(bytes,'image/jpeg','foto.jpg'),{fields:'id'});
  props.setProperty(countKey,JSON.stringify({day:day,count:count+1}));
  return file.id;
}
function readPhotoRafcell_(cal,eventId) {
  const id=String(eventId||'');if(!id||id.length>300)return {ok:false,mensagem:'Atendimento inválido.'};
  const event=cal.getEventById(id);
  if(!event||!event.getTitle().startsWith('Rafcell - '))return {ok:false,mensagem:'Atendimento não encontrado.'};
  const match=(event.getDescription()||'').match(/^FotoRafcell: ([A-Za-z0-9_-]+)$/m);
  if(!match)return {ok:false,mensagem:'Este atendimento não tem foto.'};
  const folder=photoFolderRafcell_(),file=Drive.Files.get(match[1],{fields:'id,mimeType,parents,trashed,size'});
  if(file.trashed||!(file.parents||[]).includes(folder)||file.mimeType!=='image/jpeg'||Number(file.size)>1500000)return {ok:false,mensagem:'Foto indisponível.'};
  const response=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+match[1]+'?alt=media',{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true});
  if(response.getResponseCode()!==200)return {ok:false,mensagem:'Foto indisponível.'};
  return {ok:true,base64:Utilities.base64Encode(response.getContent())};
}
