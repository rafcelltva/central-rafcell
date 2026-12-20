(() => {
  const app=document.getElementById('app');if(!app)return;
  const panel=document.createElement('section');panel.className='panel';
  const h=document.createElement('h2');h.textContent='Preços de telas';panel.append(h);
  const note=document.createElement('p');note.textContent='Consulte o custo atual, a estimativa e a referência de mercado. A consulta não cria agendamento.';panel.append(note);
  const form=document.createElement('form');
  const brand=document.createElement('select');
  const brands=['Samsung','Motorola','Apple','Xiaomi / Redmi','POCO','Realme','Nokia','LG','Asus','Honor','Huawei','Oppo','Vivo','Infinix','Tecno','Sony','Google','Hotwav','Blackview','Doogee','Multilaser / Multi','Positivo'];
  for(const name of brands){const o=document.createElement('option');o.value=name;o.textContent=name;brand.append(o);}
  const label=document.createElement('label');label.textContent='Marca';label.append(brand);form.append(label);
  const ml=document.createElement('label');ml.textContent='Modelo';const model=document.createElement('input');model.required=true;model.maxLength=75;model.placeholder='Ex.: Galaxy A14 5G';ml.append(model);form.append(ml);
  const btn=document.createElement('button');btn.type='submit';btn.textContent='Consultar valores';form.append(btn);panel.append(form);
  const result=document.createElement('div');result.setAttribute('aria-live','polite');panel.append(result);app.append(panel);
  const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
  const line=t=>{const p=document.createElement('p');p.textContent=t;result.append(p);};
  form.onsubmit=async e=>{
    e.preventDefault();const token=sessionStorage.getItem('rafcellAdminToken');
    if(!token){result.textContent='Entre novamente no painel.';return;}
    btn.disabled=true;result.textContent='Consultando fornecedor e referência…';
    try{
      const r=await fetch('/api/screen-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,brand:brand.value,model:model.value.trim()}),signal:AbortSignal.timeout(22000)});
      const data=await r.json();result.replaceChildren();
      if(!r.ok){line(r.status===401?'Sessão expirada. Entre novamente.':'Consulta indisponível.');return;}
      if(data.state!=='ok'){line(data.state==='model-unverified'?'Modelo não identificado com segurança. Confira o nome ou código.':'Não foi possível confirmar opções no fornecedor agora.');return;}
      line('Consulta em '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(data.checkedAt))+' (São Paulo).');
      for(const o of data.options){
        const title=document.createElement('h3');title.textContent=(o.label||o.tier)+(o.frame?' com aro':'');result.append(title);
        line('Custo '+money(o.cost)+' · '+(o.available?'Em estoque':'Confirmar disponibilidade')+' · Código '+o.code+(o.shared?' · Confirmar compatibilidade entre modelos':''));
        line(o.price?'Estimativa com serviço '+money(o.price):'Preço exige revisão da margem.');
        line(o.reference?'Referência publicada '+money(o.reference)+(o.price?' · Diferença '+money(o.price-o.reference):''):'Sem referência equivalente verificada.');
      }
      if(data.marketUrl){const a=document.createElement('a');a.href=data.marketUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir referência de mercado';result.append(a);}
    }catch{result.textContent='Não foi possível concluir a consulta. Tente novamente.';}
    finally{btn.disabled=false;}
  };
})();
