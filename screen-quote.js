(() => {
  const el=id=>document.getElementById(id);
  const panel=el('screenQuote'), page=el('screenPrices');
  if(!panel||!page)return;
  const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
  let seq=0, chosen=null, noPreference=false, signature='', timer, controller, flexInfo=null, flexMode='standard', flexAck=false;
  const screen=()=>typeof service!=='undefined'&&service==='Troca de tela';
  const battery=()=>typeof service!=='undefined'&&service==='Troca de bateria';
  const charge=()=>typeof service!=='undefined'&&service==='Troca de conector';
  const eligible=()=>screen()||battery()||charge();
  const key=()=>String(service)+'|'+el('brand').value+'|'+el('model').value.trim();
  const visible=()=>!page.classList.contains('hidden');
  const alert=message=>{el('screenPriceAlert').textContent=message;};
  function clearChoice(){chosen=null;noPreference=false;signature='';flexInfo=null;flexMode='standard';flexAck=false;
    try{sessionStorage.removeItem('rafcellBatteryFlex');}catch{}
    comparison.open=false;
    if(screen())updateComparison();
    panel.replaceChildren();el('screenSelected').textContent='';}
  const flexExtra=()=>battery()&&flexMode==='transferencia'&&flexInfo?flexInfo.price:0;
  const total=o=>o.price+flexExtra();
  const rangeText=r=>r&&Number.isFinite(r.min)&&Number.isFinite(r.max)?money(r.min)+' a '+money(r.max):'';
  const quoteAmount=o=>o.pending?(o.referenceRange?'referência de '+rangeText(o.referenceRange)+', a confirmar':
    o.serviceRange?'serviço de '+rangeText(o.serviceRange)+', total a confirmar':
    Number.isFinite(o.startingPrice)?'a partir de '+money(o.startingPrice)+', total a confirmar':'a confirmar'):money(total(o));
  const historyText=()=>battery()&&!el('rafcell-iphone-guide').hidden?el('iphoneBatteryHistory')?.value||'':'';
  const healthText=()=>{
    const field=el('iphoneBatteryHealth');
    if(!battery()||el('rafcell-iphone-guide').hidden||!field||field.disabled||field.value===''||!field.validity.valid)return '';
    const n=Number(field.value);return Number.isInteger(n)&&n>=0&&n<=100?n+'%':'';
  };
  function rememberFlex(){
    try{
      if(flexMode==='transferencia')sessionStorage.setItem('rafcellBatteryFlex',JSON.stringify({key:key(),mode:flexMode}));
      else sessionStorage.removeItem('rafcellBatteryFlex');
    }catch{}
  }
  function renderFlex(target){
    if(!battery()||!flexInfo)return;
    const box=document.createElement('fieldset');box.className='battery-flex-options';
    const legend=document.createElement('legend');legend.textContent='Como deseja fazer a troca?';box.append(legend);
    const hint=document.createElement('p');hint.textContent='A equipe avaliará a compatibilidade e os avisos do iPhone antes do serviço.';box.append(hint);
    const warning=document.createElement('div');warning.className='battery-flex-warning';
    const warningText=document.createElement('p');warningText.textContent='Para a transferência do flex, a Rafcell solicita backup e que o iPhone seja formatado (apagado) antes da entrega. Salve seus dados no iCloud ou computador. Mesmo com transferência e software, o aviso pode permanecer. A equipe confirmará as possibilidades após avaliar o aparelho.';warning.append(warningText);
    const ackLabel=document.createElement('label'),ack=document.createElement('input');ack.type='checkbox';ack.checked=flexAck;
    ack.onchange=()=>{flexAck=ack.checked;};ackLabel.append(ack,document.createTextNode(' Entendi que preciso fazer backup e formatar (apagar) o iPhone antes de entregar.'));warning.append(ackLabel);
    const update=()=>{warning.hidden=flexMode!=='transferencia';summary();};
    for(const [value,title,description] of [
      ['standard','Troca comum','Valor normal. O iPhone pode exibir aviso sobre a bateria ou a saúde da bateria.'],
      ['transferencia','Transferência do flex · + '+money(flexInfo.price),'Serviço adicional para tentar preservar a identificação da bateria. A retirada do aviso não é garantida.']
    ]){
      const label=document.createElement('label');label.className='battery-flex-choice';
      const radio=document.createElement('input');radio.type='radio';radio.name='batteryFlexMode';radio.value=value;radio.checked=flexMode===value;
      radio.onchange=()=>{if(!radio.checked)return;flexMode=value;flexAck=false;ack.checked=false;rememberFlex();alert('');update();};
      const copy=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');
      strong.textContent=title;small.textContent=description;copy.append(strong,small);label.append(radio,copy);box.append(label);
    }
    box.append(warning);target.append(box);update();
  }
  function requireFlex(){
    if(!battery()||flexMode!=='transferencia')return true;
    if(flexInfo&&flexAck)return true;
    if(!visible())show(5);
    alert('Confira a orientação de backup e apagamento e marque a confirmação para a transferência do flex.');
    panel.querySelector('.battery-flex-warning input')?.focus();return false;
  }
  const selectionName=o=>screen()&&window.RafcellScreens&&o.frameStatus?
    [window.RafcellScreens.title(o),o.color].filter(Boolean).join(' · '):o.label||o.tier;
  function summary(){
    el('screenPriceDevice').textContent=el('brand').value+' · '+el('model').value.trim();
    const extra=flexExtra(), suffix=extra?' · transferência do flex + '+money(extra):'';
    el('screenSelected').textContent=chosen?'Opção escolhida: '+selectionName(chosen)+' · '+quoteAmount(chosen)+suffix+(chosen.shared?' · compatibilidade a confirmar':'')+(chosen.available?'':' · disponibilidade a confirmar'):(extra?'Transferência do flex · adicional estimado '+money(extra):'');
    el('screenContactEstimate').textContent=eligible()&&chosen&&signature===key()?
      'Estimativa escolhida: '+selectionName(chosen)+' · '+quoteAmount(chosen)+suffix+(chosen.shared?' · compatibilidade a confirmar':'')+' — sujeita à confirmação'+(chosen.available?'':' de disponibilidade')+'.':extra?'Transferência do flex · adicional estimado '+money(extra)+'.':'';
    el('screenContactLink').hidden=!eligible();
  }
  function busy(on){
    for(const id of ['screenQuoteRequest','screenQuoteBook'])el(id).disabled=on;
    panel.setAttribute('aria-busy',String(on));
  }
  function notice(message){panel.replaceChildren();const p=document.createElement('p');p.textContent=message;panel.append(p);}
  function lineIcon(tier) {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'25',height:'25','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
    const shape=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);};
    if(tier==='Super Premium'||tier==='Original informada') {
      shape('circle',{cx:12,cy:12,r:11,fill:'#15965a',stroke:'#5ce49a','stroke-width':1.5});
      shape('path',{d:'M6.7 12.2l3.5 3.6 7.2-7.6',fill:'none',stroke:'#fff','stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round'});
    } else {
      const caution=tier==='Premium',fill=caution?'#f6bf45':'#e34d5b',ink=caution?'#302000':'#fff';
      shape('path',{d:'M12 2.5 23 21.5H1z',fill,stroke:caution?'#ffdc80':'#ff8791','stroke-width':1,'stroke-linejoin':'round'});
      shape('path',{d:'M12 8v6',stroke:ink,'stroke-width':2.5,'stroke-linecap':'round'});
      shape('circle',{cx:12,cy:17.5,r:1.25,fill:ink});
    }
    return svg;
  }
  // Referências subjetivas da loja. Não são medições técnicas do fabricante.
  const lineInfo={
    'Super Premium':{range:'até 95%',use:'Prioriza a qualidade de imagem e toque.'},
    'Premium':{range:'até 85%',use:'Pode haver diferenças de brilho, cores e resposta ao toque.'},
    'Econômica':{range:'até 75%',use:'Pode ter diferenças maiores de brilho, cores e toque. Indicada para uso temporário ou tentativa de acesso aos dados, conforme avaliação.'}
  };
  const comparison=document.createElement('details');
  comparison.className='screen-comparison';
  comparison.hidden=true;
  const deviceStep=el('two'), contactStep=el('three');
  const deviceForm=el('model').closest('form'), contactForm=el('send');
  const comparisonImage='/service-assets/comparativo-telas-rafcell.webp';
  const comparisonStyle=document.createElement('style');
  comparisonStyle.textContent=`
    .screen-comparison{margin:14px 0;border:1px solid #397794;border-radius:14px;background:#102335;color:#eaf6ff}
    .screen-comparison[hidden]{display:none}
    .screen-comparison summary{display:flex;align-items:center;gap:10px;padding:10px 12px;color:#a9e4ff;font-weight:700;cursor:pointer;border-radius:13px;list-style:none}
    .screen-comparison summary::-webkit-details-marker{display:none}
    .screen-comparison summary::after{content:"";width:.45em;height:.45em;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin-inline-start:auto;flex:none}
    .screen-comparison[open] summary::after{transform:rotate(225deg)}
    .screen-comparison summary:focus-visible{outline:2px solid #8cdbff;outline-offset:2px}
    .screen-comparison summary img{width:72px;height:48px;flex:none;border-radius:6px}
    .screen-comparison[open] summary img{display:none}
    .screen-comparison>div{padding:0 14px 14px}
    .screen-comparison img{display:block;width:100%;height:auto;max-height:240px;object-fit:cover;border-radius:9px}
    .screen-comparison h2{margin:14px 0 10px;font-size:1.1rem}
    .screen-comparison dl{display:grid;gap:8px;margin:0}
    .screen-comparison dl>div{border:1px solid #426783;border-radius:9px;padding:9px 11px;background:#172d40}
    .screen-comparison dt{font-weight:700}
    .screen-comparison dd,.screen-comparison p{margin:4px 0 0;color:#bed5e5;line-height:1.45}
    .screen-comparison p{margin-top:12px;font-size:.9rem}
  `;
  document.head.append(comparisonStyle);
  const comparisonToggle=document.createElement('summary');
  const comparisonThumbnail=document.createElement('img');
  comparisonThumbnail.alt='';
  comparisonThumbnail.width=72;
  comparisonThumbnail.height=48;
  comparisonThumbnail.decoding='async';
  const comparisonLabel=document.createElement('span');
  comparisonLabel.textContent='Veja aqui a diferença das telas';
  comparisonToggle.append(comparisonThumbnail,comparisonLabel);
  const comparisonBody=document.createElement('div');
  const comparisonArt=document.createElement('img');
  comparisonArt.alt='';
  comparisonArt.width=900;
  comparisonArt.height=600;
  comparisonArt.decoding='async';
  const comparisonHeading=document.createElement('h2');
  const comparisonList=document.createElement('dl');
  const comparisonNote=document.createElement('p');
  comparisonNote.textContent='Brilho, cores e toque variam conforme a peça e o aparelho. A Rafcell verifica áudio, microfone e sensores conforme o modelo após a montagem.';
  comparisonBody.append(comparisonArt,comparisonHeading,comparisonList,comparisonNote);
  comparison.append(comparisonToggle,comparisonBody);
  panel.before(comparison);
  comparison.addEventListener('toggle',()=>{
    if(comparison.open&&!comparisonArt.hasAttribute('src'))comparisonArt.src=comparisonImage;
  });
  function placeComparison(){
    const anchor=!screen()?null:visible()?panel:
      !deviceStep.classList.contains('hidden')?deviceForm:
      !contactStep.classList.contains('hidden')?contactForm:null;
    comparison.hidden=!anchor;
    if(!anchor||comparison.nextElementSibling!==anchor){
      comparison.open=false;
      if(anchor)anchor.before(comparison);
    }
    if(anchor&&!comparisonThumbnail.hasAttribute('src'))comparisonThumbnail.src=comparisonImage;
  }
  function updateComparison(options=[]) {
    const lines=new Map();
    for(const option of options){
      const label=window.RafcellScreens?.line(option)||option.label||option.tier;
      if(!lines.has(label))lines.set(label,option.tier);
    }
    comparisonHeading.textContent=lines.size?'Opções para '+el('model').value.trim():'Linhas de tela da Rafcell';
    if(!lines.size)for(const tier of Object.keys(lineInfo))lines.set(tier,tier);
    comparisonList.replaceChildren();
    for(const [label,tier] of lines){
      const row=document.createElement('div');
      const title=document.createElement('dt');
      const description=document.createElement('dd');
      title.textContent=label;
      description.textContent=tier==='Original informada'
        ? (label==='Nacional'?'Linha nacional. Confirme a versão para o seu aparelho.':'Preserva as características da tela original do aparelho.')
        : lineInfo[tier]?.use||'Peça de reposição. A Rafcell confirma a tecnologia e as características da tela antes da troca.';
      row.append(title,description);
      comparisonList.append(row);
    }
  }
  function frameText(o) {
    return o.frameStatus==='with'?'Com aro':o.frameStatus==='without'?'Sem aro':'Aro a confirmar';
  }
  function qualityNote(tier, label, frameStatus) {
    const info=lineInfo[tier];
    const note=document.createElement('small');
    note.style.cssText='display:block;margin-top:5px;padding-top:7px;border-top:1px solid #42678388;line-height:1.45';
    note.textContent=charge()?(tier==='Original informada'?'A procedência, a compatibilidade e o frete da peça original precisam ser confirmados.':'Subplaca compatível. A equipe confirma a versão e a disponibilidade antes da troca.'):battery()?(tier==='Original informada'?'Linha descrita como original pelo fornecedor. Procedência e compatibilidade serão confirmadas pela equipe.':tier==='Premium'?'Linha identificada como premium pelo fornecedor. Capacidade e compatibilidade precisam ser confirmadas.':'Bateria compatível. Capacidade e procedência serão confirmadas pela equipe.'):tier==='Original informada'?(label?.startsWith('Nacional informada')?'Linha nacional. Confirme a versão para o seu aparelho.':''):info
      ? info.use+' Qualidade estimada em '+info.range+' da original.'
      : 'A qualidade desta linha precisa ser confirmada pela equipe.';
    if(screen()&&frameStatus==='without')note.textContent+=' A equipe vai avaliar se o aro atual pode ser reaproveitado. Uma troca do aro depende da sua aprovação.';
    return note;
  }
  const canSelectPart=option=>!!option.quoteId&&(option.pending===true||Number.isFinite(option.price)&&option.price>0);
  const hasAvailablePrice=option=>canSelectPart(option)&&option.available&&!option.pending&&option.price>0;
  function recommendedPart(options) {
    const tiers=battery()?['Original informada','Premium','Compatível']:['Original informada','Super Premium','Premium','Econômica','Compatível'];
    return options.filter(option=>tiers.includes(option.tier)&&hasAvailablePrice(option)).sort((a,b)=>
      tiers.indexOf(a.tier)-tiers.indexOf(b.tier)||a.price-b.price||Number(a.shared)-Number(b.shared))[0];
  }
  function addRecommendation(button,label='Melhor opção') {
    button.classList.add('is-recommended');
    const badge=document.createElement('span');
    badge.className='screen-recommended-badge';
    badge.textContent=label;
    button.append(badge);
  }
  function markSelected(choices,target){
    for(const choice of choices){
      const active=choice===target;
      choice.setAttribute('aria-pressed',String(active));
      if(choice.selectionBadge)choice.selectionBadge.hidden=!active;
    }
  }
  function addNoPreference(choices,label,recommendEvaluation) {
    const button=document.createElement('button');
    button.type='button';button.className='screen-choice';
    button.textContent=label;
    button.setAttribute('aria-pressed',String(noPreference));
    if(recommendEvaluation)addRecommendation(button,'Avaliação recomendada');
    choices.push(button);
    button.onclick=()=>{chosen=null;noPreference=true;markSelected(choices,button);alert('');summary();};
    panel.append(button);
  }
  function renderCharge(data) {
    panel.replaceChildren();
    const heading=document.createElement('h2');heading.textContent='Troca do conector de carga';panel.append(heading);
    const intro=document.createElement('p');
    intro.textContent='Para preservar a integridade do aparelho, priorizamos trocar apenas o conector e manter a subplaca, quando tecnicamente viável. Trilhas rompidas, corrosão ou dano elétrico podem exigir uma nova subplaca.';
    intro.style.cssText='padding:10px 12px;border-left:3px solid #49c88d;background:#16392f;border-radius:8px;color:#d6f6e5;line-height:1.45';
    panel.append(intro);
    const portNames={'usb-c':'USB-C (Type-C)','micro-usb':'Micro USB (V8)'};
    const port=document.createElement('p');
    port.textContent=portNames[data.portType]?'Tipo de conector de carga · '+portNames[data.portType]:
      'Tipo de conector de carga a confirmar na avaliação.';
    panel.append(port);
    const legend=document.createElement('p');legend.textContent='Estimativas por cenário. Cada valor já inclui o serviço e a peça indicada, quando o preço está disponível.';panel.append(legend);
    const parallel=data.options.filter(option=>option.kind==='subplaca-paralela');
    if(parallel.length&&!parallel.some(option=>option.available)){
      const availabilityNote=document.createElement('p');
      availabilityNote.textContent='Se a avaliação identificar oxidação ou dano que exija trocar a subplaca, a Rafcell consulta a peça correta e passa o valor atualizado para sua aprovação antes do serviço.';
      panel.append(availabilityNote);
    }
    if(data.options.some(o=>o.marking)){
      const versionNote=document.createElement('p');
      versionNote.textContent='A subplaca pode ter versões com marcações e preços diferentes. A equipe confere a peça instalada antes de confirmar o orçamento. Você não precisa abrir o aparelho.';
      versionNote.style.cssText='padding:10px 12px;border-left:3px solid #f3bd55;background:#352b19;border-radius:8px;color:#ffe2a8;line-height:1.45';
      panel.append(versionNote);
    }
    const same=(a,b)=>a&&b&&a.quoteId===b.quoteId&&a.tier===b.tier&&a.price===b.price;
    if(chosen&&!data.options.some(o=>same(o,chosen)))chosen=null;
    const buttons=[];
    const recommended=data.options.find(option=>option.kind==='conector'&&canSelectPart(option)&&
      (hasAvailablePrice(option)||Number.isFinite(option.startingPrice)));
    for(const o of data.options) {
      const b=document.createElement('button');b.type='button';b.className='screen-choice';
      b.setAttribute('aria-pressed',String(!!same(o,chosen)));
      const title=document.createElement('strong');title.textContent=o.label; b.append(title);
      if(o===recommended)addRecommendation(b);
      const amount=document.createElement('strong');
      amount.style.cssText='color:#a9e4ff;font-size:1.1rem;margin:3px 0';
      amount.textContent=Number.isFinite(o.price)?'Estimativa total · '+money(o.price):
        Number.isFinite(o.referencePrice)?'Referência · '+money(o.referencePrice)+' · versão ou estoque a confirmar':
        o.referenceRange?'Referência total · '+rangeText(o.referenceRange)+' · a confirmar':
        o.serviceRange?'Referência do serviço · '+rangeText(o.serviceRange)+' · total a confirmar':
        o.kind==='conector'&&Number.isFinite(o.startingPrice)?
          'A partir de '+money(o.startingPrice)+' · total a confirmar':
          'Total sob consulta';
      b.append(amount);
      const detail=document.createElement('small');
      detail.textContent=o.kind==='conector'?'Troca apenas o conector, se a subplaca estiver recuperável.':
        o.kind==='subplaca-paralela'?'Subplaca compatível. O desempenho de rede pode variar conforme a peça e a montagem.':
        'Peça anunciada como original. A procedência e a compatibilidade serão confirmadas pela equipe.';
      if(o.marking)detail.textContent+=' Marcação '+o.marking+' a confirmar na avaliação.';
      if(o.branches?.length)detail.textContent+=' Sem estoque em Bebedouro. A Maxcell indica estoque em '+o.branches.join(', ')+'. Confirme o prazo e o total com a Rafcell.';
      else if(o.stockStatus==='out-of-stock')detail.textContent+=' Sem estoque na Maxcell Bebedouro.';
      else if(o.stockStatus==='not-listed')detail.textContent+=' Peça não localizada no catálogo da Maxcell Bebedouro.';
      else if(!o.available)detail.textContent+=' Disponibilidade sob consulta.';
      else if(o.shared)detail.textContent+=' Compatibilidade a confirmar.';
      b.append(detail);buttons.push(b);
      if(o.quoteId){b.onclick=()=>{chosen={...o};noPreference=false;markSelected(buttons,b);alert('');summary();};}
      else b.disabled=true;
      panel.append(b);
    }
    addNoPreference(buttons,'Decidir após a avaliação',!recommended);
    const note=document.createElement('small');
    note.textContent='Se a subplaca precisar ser trocada, recomendamos a original nova, de procedência confirmada, para preservar as características de fábrica, especialmente em sítios e áreas de sinal fraco. A cobertura depende também da operadora e do local. A troca exige sua aprovação.';
    panel.append(note);summary();
  }
  function renderScreenLine(group,choices,recommended,same){
    const view=window.RafcellScreens;
    const {variants=[],...first}=group;
    const values=[first,...variants];
    let current=values.find(o=>same(o,chosen))||first;
    const section=document.createElement('div'),button=document.createElement('button'),picker=document.createElement('div');
    section.className='rc-offer';
    button.type='button';button.className='screen-choice';
    choices.push(button);
    section.append(button,picker);
    panel.append(section);
    function choose(o) {
      current=o;chosen={...o};noPreference=false;
      draw();
      markSelected(choices,button);alert('');summary();
    }
    function draw() {
      const o=current;
      button.replaceChildren();
      button.setAttribute('aria-pressed',String(!!same(o,chosen)));
      button.setAttribute('aria-label',[view.title(o),o.color,money(o.price)].filter(Boolean).join(' · '));
      const title=document.createElement('strong'),amount=document.createElement('span');
      title.className='rc-summary';amount.className='rc-price';
      amount.textContent=money(o.price);
      title.append(lineIcon(o.tier),document.createTextNode(view.line(o)),amount);
      const meta=document.createElement('span');
      meta.className='rc-spec';
      meta.textContent=[view.frame(o),view.spec(o),o.shared?'Compatibilidade a confirmar':''].filter(Boolean).join(' · ');
      button.append(title,meta);
      if(group===recommended)addRecommendation(button);
      const badge=document.createElement('span');
      badge.className='screen-selected-badge';badge.textContent='Selecionada';
      badge.hidden=!same(o,chosen);button.selectionBadge=badge;button.append(badge);
      const note=qualityNote(o.tier,o.label,o.frameStatus);
      note.className='rc-note';
      if(note.textContent)button.append(note);
      button.onclick=()=>choose(current);
      view.controls(picker,values,o,choose);
    }
    draw();
  }
  function render(data) {
    if(charge()){renderCharge(data);return;}
    if(screen())updateComparison(data.options);
    panel.replaceChildren();
    const heading=document.createElement('h2');heading.textContent=charge()?'Opções de subplaca':battery()?'Opções de bateria':'Opções de tela';panel.append(heading);
    const intro=document.createElement('p');intro.textContent='Valores estimados com a troca. Selecione uma opção ou siga sem preferência.';panel.append(intro);
    const same=(a,b)=>a&&b&&a.tier===b.tier&&a.label===b.label&&a.price===b.price&&a.available===b.available&&a.shared===b.shared&&a.frame===b.frame&&a.quoteId===b.quoteId;
    if(chosen&&!data.options.some(o=>same(o,chosen)||o.variants?.some(v=>same(v,chosen))))chosen=null;
    const recommended=recommendedPart(data.options);
    const choices=[];
    function selectedBadge(){
      const badge=document.createElement('span');
      badge.className='screen-selected-badge';badge.textContent='Selecionada';
      badge.setAttribute('aria-hidden','true');badge.hidden=true;return badge;
    }
    for(const o of data.options){
      if(screen()&&o.line&&window.RafcellScreens&&hasAvailablePrice(o)){
        renderScreenLine(o,choices,recommended,same);continue;
      }
      const b=document.createElement('button');b.type='button';b.className='screen-choice';
      b.setAttribute('aria-pressed',String(!!same(o,chosen)));
      const title=document.createElement('strong');
      title.style.display='flex';title.style.alignItems='center';title.style.gap='8px';title.style.flexWrap='wrap';
      title.append(lineIcon(o.tier),document.createTextNode(o.label||o.tier));
      b.selectionBadge=selectedBadge();b.selectionBadge.hidden=!same(o,chosen);
      title.append(b.selectionBadge);
      b.append(title);
      if(o===recommended)addRecommendation(b);
      const detail=document.createElement('small');
      detail.textContent=(screen()?frameText(o)+' · ':'')+(canSelectPart(o)&&!o.pending?money(o.price):
        Number.isFinite(o.referencePrice)?'Referência · '+money(o.referencePrice)+' · a confirmar':
        o.referenceRange?'Referência · '+rangeText(o.referenceRange)+' · a confirmar':
        o.serviceRange?'Referência do serviço · '+rangeText(o.serviceRange)+' · a confirmar':'Valor a confirmar')+
        (o.tier==='Compatível'?' · Linha a confirmar':'')+(o.tier==='Econômica'?' · Linha básica para uso pontual':'')+(o.shared?' · Versão ou compatibilidade a confirmar':'')+
        (o.available?'':' · Sob consulta · Disponibilidade a confirmar');
      b.append(detail,qualityNote(o.tier,o.label,o.frameStatus));choices.push(b);
      if(canSelectPart(o))b.onclick=()=>{chosen={...o};noPreference=false;markSelected(choices,b);alert('');summary();};
      else b.disabled=true;
      panel.append(b);
    }
    addNoPreference(choices,'Sem preferência',!recommended);
    renderFlex(panel);
    const note=document.createElement('small');note.textContent=charge()?'Valores estimados com a troca. A equipe confirma a causa da falha, a peça e o valor antes do serviço. O frete da peça pode variar.':battery()?'Os valores incluem a troca e são estimativas. A equipe confirma a peça, a disponibilidade e o valor antes do serviço. No iPhone, avisos sobre a bateria e a leitura de saúde podem variar conforme o modelo e a peça.':'Os percentuais são estimativas da Rafcell. Confirmamos a peça, a cor e o valor antes do serviço. Testamos áudio, microfone e sensores conforme o modelo.';panel.append(note);
    summary();
  }
  async function query() {
    if(!eligible()||!el('brand').value||!el('model').value.trim())return false;
    const k=key(), n=++seq;if(signature!==k){chosen=null;noPreference=false;signature=k;flexMode='standard';flexAck=false;flexInfo=null;rememberFlex();}
    if(controller)controller.abort();controller=new AbortController();
    const currentController=controller;
    // A consulta pode passar pela Maxcell e depois pela X3.
    const timeout=setTimeout(()=>currentController.abort(),40000);
    if(screen())updateComparison();
    busy(true);el('screenRetry').hidden=true;notice('Consultando valores e disponibilidade…');summary();
    try{
      const q=new URLSearchParams({brand:el('brand').value,model:el('model').value.trim()});
      const r=await fetch((charge()?'/api/charge-quote?':battery()?'/api/battery-quote?':'/api/screen-quote?')+q,{cache:'no-store',signal:controller.signal});
      const data=await r.json();if(n!==seq||key()!==k||!eligible())return false;
      flexInfo=battery()?data.batteryAddon||null:null;
      if(!r.ok||data.state!=='ok'||!data.options?.length){
        chosen=null;notice(data.state==='model-unverified'?'Não foi possível identificar o modelo com segurança. Volte e selecione a versão exata.':'Não há valor confirmado para este modelo agora. Você pode solicitar orçamento ou agendamento para avaliação.');
        renderFlex(panel);el('screenRetry').hidden=false;summary();return false;
      }
      render(data);return true;
    }catch{
      if(n===seq){chosen=null;flexInfo=null;notice('Não foi possível consultar os valores agora. Tente novamente ou solicite uma avaliação.');el('screenRetry').hidden=false;summary();}
      return false;
    }finally{clearTimeout(timeout);if(n===seq)busy(false);}
  }
  function onPage(){
    placeComparison();
    const heading=page.querySelector('h1');
    if(heading)heading.textContent=charge()?'Valores da troca do conector de carga':battery()?'Valores da troca de bateria':'Valores da troca de tela';
    page.setAttribute('aria-label',charge()?'Valores da troca do conector de carga':battery()?'Valores da troca de bateria':'Valores da troca de tela');
    panel.setAttribute('aria-label',charge()?'Estimativas da troca do conector de carga':battery()?'Estimativas de troca de bateria':'Estimativas de troca de tela');
    if(!eligible()||signature&&signature!==key())clearChoice();
    summary();
    if(eligible()&&visible()){
      busy(true);clearTimeout(timer);timer=setTimeout(query,100);
    }else {
      clearTimeout(timer);seq++;if(controller)controller.abort();busy(false);
    }
  }
  for(const id of ['brand','model'])for(const ev of ['input','change'])el(id).addEventListener(ev,()=>{if(signature!==key()){clearChoice();summary();}});
  el('modelResults').addEventListener('click',()=>setTimeout(()=>{if(signature!==key()){clearChoice();summary();}},0));
  const observer=new MutationObserver(onPage);
  for(const step of [deviceStep,page,contactStep])observer.observe(step,{attributes:true,attributeFilter:['class']});
  observer.observe(el('chosen'),{childList:true,subtree:true,characterData:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&eligible()&&visible())onPage();});
  el('screenRetry').onclick=()=>{alert('');query();};
  function changeMode(next){
    if($('mode').value!==next){request++;selected='';$('date').value='';$('slots').replaceChildren();$('availability').textContent='Escolha uma data.';}
    $('mode').value=next;mode();
  }
  el('screenQuoteRequest').onclick=()=>{if(!requireFlex())return;changeMode('quote');show(3);};
  el('screenQuoteBook').onclick=()=>{if(!requireFlex())return;changeMode('book');show(4);};
  el('screenContactLink').onclick=()=>show(5);
  const original=window.quoteMessage;
  if(typeof original==='function')window.quoteMessage=function(name){
    let message=original(name);
    if(!eligible())return message;
    const hist=historyText();
    if(hist)message+='\n🔋 *Bateria já trocada:* '+hist;
    const health=healthText();if(health)message+='\n🔋 *Saúde informada:* '+health;
    if(chosen&&signature===key())message+='\n'+(charge()?'🔌':battery()?'🔋':'🖥️')+' *Opção consultada:* '+selectionName(chosen)+
      '\n💰 *Estimativa:* '+quoteAmount(chosen)+(chosen.available?'':' (disponibilidade a confirmar)')+
      (chosen.shared?' (compatibilidade a confirmar)':'')+
      (screen()&&chosen.frameStatus==='without'?'\nO aro atual será avaliado para reaproveitamento. Se estiver danificado, a substituição será orçada para aprovação.':'')+'\nValor sujeito à confirmação da equipe.'
    if(flexExtra())message+='\n🔧 *Transferência do flex:* + '+money(flexExtra())+' (sujeita à avaliação; o aviso pode permanecer).\n📱 Cliente orientado a fazer backup e apagar o iPhone antes da entrega.';
    return message;
  };
  window.rafcellScreenIssue=issue=>{
    if(!eligible())return issue;
    const parts=[issue],hist=historyText();
    if(hist)parts.push('Bateria já trocada: '+hist);
    const health=healthText();if(health)parts.push('Saúde informada: '+health);
    if(chosen&&signature===key())parts.push((charge()?'Cenário do conector: ':battery()?'Opção de bateria: ':'Opção de tela: ')+selectionName(chosen)+'; estimativa '+quoteAmount(chosen)+
      (chosen.shared?'; compatibilidade a confirmar':'')+(chosen.available?'':'; disponibilidade a confirmar'));
    if(flexExtra())parts.push('Transferência do flex: + '+money(flexExtra())+'; backup e apagamento informados');
    return parts.join('\n');
  };
  window.rafcellRecheckScreen=async()=>{
    if(!eligible())return true;
    if(!requireFlex())return false;
    if(!chosen&&flexMode!=='transferencia')return true;
    if(signature!==key()||chosen&&!chosen.quoteId){show(5);alert('Confira novamente o modelo e a estimativa antes de continuar.');return false;}
    const before=chosen?{...chosen}:null, addon=flexInfo?{...flexInfo}:null, k=key();
    await query();
    const sameAddon=flexMode!=='transferencia'||addon&&flexInfo&&addon.id===flexInfo.id&&addon.price===flexInfo.price;
    const sameChoice=!before?!chosen:chosen&&['tier','label','price','available','frame','shared','quoteId'].every(x=>chosen[x]===before[x]);
    if(key()===k&&sameAddon&&sameChoice)return true;
    show(5);alert('A estimativa mudou ou não pôde ser confirmada. Confira as opções antes de continuar.');return false;
  };
  try{
    const saved=JSON.parse(sessionStorage.getItem('rafcellBatteryFlex')||'null');
    if(saved&&battery()&&saved.key===key()&&saved.mode==='transferencia'){
      flexMode='transferencia';signature=key();
    }
  }catch{}
  updateComparison();
  placeComparison();
  summary();
})();




