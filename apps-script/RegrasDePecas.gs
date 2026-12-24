// Pedidos de tela e bateria dependem da chegada da peça. Horário local de São Paulo.
function isPartService_(s) {
  return ['troca de tela','troca de bateria'].includes(String(s||'').trim().toLowerCase());
}
function partPlan_(date,hour,urgent,now) {
  const today=Utilities.formatDate(now,FUSO,'yyyy-MM-dd');
  const clock=Utilities.formatDate(now,FUSO,'HH:mm:ss');
  if(date!==today)return {ok:true,urgent:false,fee:0};
  if(hour<'12:00')return {ok:false,mensagem:'A peça regular chega a partir do meio-dia. Escolha outro horário.'};
  if(clock>'11:00:00') {
    if(!urgent)return {ok:false,mensagem:'Para hoje, selecione atendimento de urgência.'};
    return {ok:true,urgent:true,fee:clock>'12:00:00'?30:0};
  }
  return {ok:true,urgent:false,fee:0};
}
function partsRequest_(p) {
  const fail=m=>({ok:false,mensagem:m});
  const clean=(v,n)=>String(v||'').replace(/[\r\n]/g,' ').trim().slice(0,n);
  const name=clean(p.nome,100),phone=clean(p.telefone,30),email=clean(p.email,120);
  const device=clean(p.aparelho,100),service=clean(p.servico,100),issue=clean(p.defeito,500);
  const date=String(p.data||''),hour=String(p.hora||''),now=new Date();
  if(!isPartService_(service)||!name||!device||!issue||!/^(?:55)?[1-9][0-9]9[0-9]{8}$/.test(phone.replace(/\D/g,''))||!validEmail_(email)||!dataValida(date)||!/^\d{2}:(00|15|30|45)$/.test(hour))return fail('Confira os dados e o defeito relatado.');
  const plan=partPlan_(date,hour,p.urgencia===true,now);
  if(!plan.ok)return fail(plan.mensagem);
  if(Number(p.freteUrgencia||0)!==plan.fee)return fail('A condição do frete mudou. Atualize a página e confira o valor antes de solicitar.');
  if(plan.fee&&p.aceiteFrete!==true)return fail('Confirme o frete de urgência de R$ 30.');
  if(!horariosNovasReservas_(date,service).includes(hour))return fail('Horário indisponível. Escolha outro.');
  const cal=CalendarApp.getCalendarById(AGENDA),digits=phone.replace(/\D/g,'').replace(/^55(?=\d{11}$)/,'');
  const active=cal.getEvents(now,new Date(now.getTime()+31*86400000)).filter(ev=>ev.getTitle().startsWith('Rafcell - ')&&ev.getTag('rafcellCancelled')!=='1'&&!/RafcellStatus: (Concluído|Não compareceu)/i.test(ev.getDescription()||''));
  if(active.filter(ev=>{const m=(ev.getDescription()||'').match(/^Telefone:[ \t]*([^\r\n]*)/mi);return (m&&m[1].replace(/\D/g,'').replace(/^55(?=\d{11}$)/,'')===digits)||eventEmail_(ev).toLowerCase()===email.toLowerCase();}).length>=3)return fail('Limite de três reservas futuras por contato. Fale com a Rafcell.');
  const start=new Date(date+'T'+hour+':00-03:00'),end=new Date(start.getTime()+duracaoServicoRafcell_(service)*60000);
  const desc=['Cliente: '+name,'Telefone: '+phone,'Email: '+email,'Aparelho: '+device,'Servico: '+service,'Defeito: '+issue,'Origem: Central Rafcell','Atendimento: '+(plan.urgent?'Urgência no mesmo dia':'Normal'),'Frete de urgencia: '+plan.fee,'Aceite do frete: '+(plan.fee?'Sim':'Dispensado'),'Solicitado em: '+Utilities.formatDate(now,FUSO,'dd/MM/yyyy HH:mm'),'RafcellStatus: Aguardando peça'].join('\n');
  let photo='';
  try{photo=savePhotoRafcell_(p.fotoRafcell);}catch(e){return fail('Não foi possível salvar a foto. Escolha outra imagem ou remova-a.');}
  let ev;
  try{ev=cal.createEvent('Rafcell - '+name,start,end,{description:desc+(photo?'\nFotoRafcell: '+photo:''),location:'Rafcell Celulares - Taiuva/SP'});}
  catch(e){if(photo){try{Drive.Files.update({trashed:true},photo);}catch(cleanup){Logger.log(cleanup);}}throw e;}
  try{pushRequestRafcell_('notify',{title:'Solicitação de peça',body:service+' • '+Utilities.formatDate(start,FUSO,'dd/MM HH:mm')+' • aguardando confirmação'});}catch(e){Logger.log(e);}
  return {ok:true,pendente:true,freteUrgencia:plan.fee};
}
function confirmarPecas_(ev,p) {
  if(!ev||ev.getTag('rafcellCancelled')==='1'||!ev.getTitle().startsWith('Rafcell - ')||ev.getStartTime()<=new Date())return {ok:false,mensagem:'Solicitação indisponível.'};
  let desc=ev.getDescription()||'';
  if(!/^RafcellStatus: Aguardando peça\s*$/mi.test(desc))return {ok:false,mensagem:'Esta solicitação já foi alterada.'};
  const fee=Number((desc.match(/^Frete de urgencia: (\d+)/mi)||[])[1]||0);
  if(p.partsConfirmed!==true||(fee>0&&p.feeAccepted!==true))return {ok:false,mensagem:'Confirme a peça e o aceite do frete, quando houver.'};
  desc=desc.replace(/^RafcellStatus:.*$/mi,'RafcellStatus: Reservado');
  ev.setDescription(desc);
  try{ev.addPopupReminder(30);}catch(e){Logger.log(e);}
  let sent=false;
  if(p.notifyEmail===true){
    const link=customerLink_(ev),date=Utilities.formatDate(ev.getStartTime(),FUSO,'dd/MM/yyyy HH:mm');
    sent=sendCustomer_(eventEmail_(ev),'Agendamento confirmado','Seu atendimento na Rafcell foi confirmado.\nData e horário: '+date+'\nEndereço: Coronel Cabral, Centro, Taiúva/SP.'+(fee?'\nFrete de urgência da peça: R$ 30,00.':'')+'\n\nConsulte seu agendamento: '+link);
  }
  return {ok:true,mensagem:'Peça e horário confirmados.',emailClienteEnviado:sent};
}
