(() => {
  const app=document.getElementById('app');if(!app)return;
  const panel=document.createElement('section');panel.className='panel';
  const heading=document.createElement('h2');heading.textContent='Preços de baterias';panel.append(heading);
  const note=document.createElement('p');note.textContent='Consulte a Maxcell, o preço estimado com a troca e a referência pública de mercado quando disponível.';panel.append(note);
  const form=document.createElement('form'),label=document.createElement('label'),brand=document.createElement('select');
  label.textContent='Marca';
  for(const name of ['Samsung','Motorola','Apple','Xiaomi / Redmi','POCO','Realme','Nokia','LG','Asus','Honor','Huawei','Oppo','Vivo','Infinix','Tecno','Sony','Google','Hotwav','Blackview','Doogee','Multilaser / Multi','Positivo']){
    const o=document.createElement('option');o.value=name;o.textContent=name;brand.append(o);
  }
  label.append(brand);form.append(label);
  const ml=document.createElement('label');ml.textContent='Modelo';
  const model=document.createElement('input');model.required=true;model.maxLength=75;model.placeholder='Ex.: Moto G15';ml.append(model);form.append(ml);
  const button=document.createElement('button');button.type='submit';button.textContent='Consultar bateria';form.append(button);panel.append(form);
  const result=document.createElement('div');result.setAttribute('aria-live','polite');panel.append(result);app.append(panel);
  const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
  const line=t=>{const p=document.createElement('p');p.textContent=t;result.append(p);};
  form.onsubmit=async e=>{
    e.preventDefault();const token=sessionStorage.getItem('rafcellAdminToken');
    if(!token){result.textContent='Entre novamente no painel.';return;}
    button.disabled=true;result.textContent='Consultando fornecedor e mercado…';
    try{
      const r=await fetch('/api/battery-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,brand:brand.value,model:model.value.trim()}),signal:AbortSignal.timeout(25000)});
      const data=await r.json();result.replaceChildren();
      if(!r.ok){line(r.status===401?'Sessão expirada. Entre novamente.':'Consulta indisponível.');return;}
      if(data.state!=='ok'){line('Não foi possível confirmar uma bateria correspondente no fornecedor. Confira o modelo ou tente novamente.');return;}
      line('Consulta em '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(data.checkedAt))+' (São Paulo).');
      const tierNames={basico:'baixa',intermediario:'média',avancado:'alta'};
      line('Gama sugerida do aparelho '+(tierNames[data.deviceTier]||'a confirmar')+'.');
      line(data.pricing?.description||'Confirme a regra de preço com a equipe.');
      for(const o of data.options){
        const h=document.createElement('h3');h.textContent=o.tier;result.append(h);
        line('Custo da peça '+money(o.cost)+' · Código '+o.code+' · '+(o.available?'Em estoque':'Disponibilidade a confirmar')+(o.shared?' · Conferir compatibilidade':''));
        line(o.price?'Estimativa com troca '+money(o.price):'Confirme a gama antes de calcular o valor.');
        if(data.pricing&&o.price){
          const subtotal=Math.round((o.cost+data.pricing.serviceFee)*100)/100;
          line('Peça '+money(o.cost)+' + adicional com frete '+money(data.pricing.serviceFee)+' = '+money(subtotal)+'.'+(o.price>subtotal?' Aplicado o mínimo de '+money(o.price)+'.':''));
        }
        if(o.price&&o.reference&&o.price>o.reference)line('A estimativa supera a referência publicada em '+money(o.price-o.reference)+'. Revise antes de confirmar.');
        line(o.reference?'Referência inicial de mercado '+money(o.reference)+' · Linha da bateria não identificada pela referência.':'Sem referência de mercado verificada para este modelo.');
      }
      if(data.marketUrl){const a=document.createElement('a');a.href=data.marketUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir referência de mercado';result.append(a);}
      line('O preço de mercado é uma referência para comparação. Confirme o custo, a margem e a compatibilidade antes do serviço.');
    }catch{result.textContent='Não foi possível concluir a consulta. Tente novamente.';}
    finally{button.disabled=false;}
  };
})();
