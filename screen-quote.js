(() => {
  const el=id=>document.getElementById(id);
  const panel=el('screenQuote');if(!panel)return;
  const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
  let timer, seq=0, chosen=null, signature='', latest=null;
  const eligible=()=>typeof service!=='undefined'&&service==='Troca de tela'&&el('mode').value==='quote';
  const key=()=>el('brand').value+'|'+el('model').value.trim();
  function reset(){chosen=null;latest=null;signature='';seq++;panel.replaceChildren();}
  function notice(message){panel.replaceChildren();const p=document.createElement('p');p.textContent=message;panel.append(p);}
  async function query() {
    if(!eligible()||!el('brand').value||el('model').value.trim().length<3){reset();panel.hidden=true;return;}
    panel.hidden=false;const k=key(), request=++seq;
    if(signature!==k){chosen=null;latest=null;signature=k;}
    notice('Consultando valores e disponibilidade da peça…');
    try {
      const q=new URLSearchParams({brand:el('brand').value,model:el('model').value.trim()});
      const res=await fetch('/api/screen-quote?'+q,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      const data=await res.json();if(request!==seq||key()!==k||!eligible())return;
      latest=data;
      if(!res.ok||data.state!=='ok'||!data.options?.length) {
        chosen=null;notice(data.state==='model-unverified'?'Selecione um modelo da lista para consultar a estimativa. Você ainda pode pedir orçamento pelo WhatsApp.':'Não foi possível confirmar uma tela e seu valor agora. Você pode solicitar orçamento pelo WhatsApp.');return;
      }
      if(chosen&&!data.options.some(o=>o.tier===chosen.tier&&o.price===chosen.price&&o.available===chosen.available))chosen=null;
      panel.replaceChildren();
      const heading=document.createElement('h3');heading.textContent='Estimativa para troca de tela';panel.append(heading);
      const intro=document.createElement('p');intro.textContent='Selecione uma opção para enviar no pedido. Valores incluem serviço e podem mudar após avaliação.';panel.append(intro);
      for(const o of data.options) {
        const b=document.createElement('button');b.type='button';b.className='screen-choice';
        const selected=chosen&&chosen.tier===o.tier;b.setAttribute('aria-pressed',String(!!selected));
        const title=document.createElement('strong');title.textContent=(o.tier!=='Compatível'&&o.available&&o.price&&!data.options.slice(0,data.options.indexOf(o)).some(x=>x.available&&x.price&&x.tier!=='Compatível')?'Recomendada · ':'')+o.tier;
        const detail=document.createElement('small');detail.textContent=(o.frame?'Com aro · ':'')+(o.price?money(o.price):'Valor a confirmar')+(o.tier==='Compatível'?' · Linha a confirmar':'')+(o.available?'':' · Confirmar disponibilidade');
        b.append(title,detail);
        if(o.price){b.onclick=()=>{chosen={...o};for(const x of panel.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));};}
        else {b.disabled=true;}
        panel.append(b);
      }
      const note=document.createElement('small');note.textContent='Consulta realizada agora. A equipe confirma a peça e o valor antes do serviço.';panel.append(note);
    }catch{if(request===seq&&key()===k){chosen=null;notice('Consulta temporariamente indisponível. Solicite orçamento pelo WhatsApp.');}}
  }
  function schedule(){
    clearTimeout(timer);seq++;
    if(signature!==key()||!eligible()){reset();panel.hidden=true;}
    if(el('two').classList.contains('hidden'))return;
    timer=setTimeout(query,550);
  }
  for(const id of ['brand','model'])for(const ev of ['input','change'])el(id).addEventListener(ev,schedule);
  el('modelResults').addEventListener('click',()=>setTimeout(schedule,0));
  const observer=new MutationObserver(schedule);
  observer.observe(el('two'),{attributes:true,attributeFilter:['class']});
  observer.observe(el('chosen'),{childList:true,subtree:true,characterData:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&eligible()&&!el('two').classList.contains('hidden'))schedule();});
  const original=window.quoteMessage;
  if(typeof original==='function')window.quoteMessage=function(name){
    const message=original(name);
    if(!eligible()||!chosen||signature!==key())return message;
    return message+'\n🖥️ *Opção consultada:* '+chosen.tier+(chosen.frame?' com aro':'')+'\n💰 *Estimativa:* '+money(chosen.price)+(chosen.available?'':' (disponibilidade a confirmar)')+'\nValor sujeito à confirmação da equipe.';
  };
  window.rafcellRecheckScreen=async()=>{
    if(!eligible()||!chosen||signature!==key())return true;
    const before={...chosen}, k=key();
    await query();
    if(key()===k&&chosen&&chosen.tier===before.tier&&chosen.price===before.price&&chosen.available===before.available)return true;
    show(2);
    const msg=document.createElement('p');msg.setAttribute('role','alert');msg.textContent='A estimativa mudou ou não pôde ser confirmada. Confira as opções antes de enviar.';
    panel.prepend(msg);return false;
  };
})();
