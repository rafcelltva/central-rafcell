// Controles comuns ao orçamento público e à consulta interna.
(() => {
  const palette={
    'Preto':'#111318','Branco':'#ffffff','Prata':'#c6cfdb','Dourado':'#edc067','Azul':'#277aea',
    'Azul claro':'#8bd5ff','Azul escuro':'#163884','Azul marinho':'#162b50','Azul celeste':'#73cbe8',
    'Verde':'#32b673','Verde claro':'#9ded85','Verde escuro':'#156746','Verde menta':'#88e1bf',
    'Roxo':'#934ce4','Lilás':'#c39cf5','Lavanda':'#d5c5fa','Violeta':'#7332cd','Rosa':'#fc85b9',
    'Rosé':'#e1a597','Vermelho':'#f34d57','Amarelo':'#ffda44','Cinza':'#8c939b','Grafite':'#4b515f',
    'Creme':'#fff0d2','Bege':'#e7cca7','Laranja':'#ff9233','Bordô':'#921b45','Titânio':'#b5ab99','Coral':'#ff816f'
  };
  const frame=o=>o.frameStatus==='with'?'Com aro':o.frameStatus==='without'?'Sem aro':'Aro a confirmar';
  const spec=o=>[o.technology,o.size?'Aro '+o.size:''].filter(Boolean).join(' · ');
  function line(o) {
    if(o.label?.startsWith('Nacional informada'))return 'Nacional';
    if(o.tier==='Original informada')return 'Original';
    if(o.tier==='Compatível')return 'Econômica · compatível';
    return o.tier;
  }
  const title=o=>[line(o),spec(o),frame(o)].filter(Boolean).join(' · ');
  function controls(root,list,selected,select) {
    const restore=root.contains(document.activeElement)?document.activeElement.dataset.pick:null;
    root.replaceChildren();
    root.className='rc-pickers';
    function group(name,options,key,describe,swatches=false) {
      const choices=new Map();
      for(const option of options){
        const value=key(option);
        if(!choices.has(value))choices.set(value,[]);
        choices.get(value).push(option);
      }
      if(choices.size<2&&(!swatches||!selected.color))return;
      const row=document.createElement('div');
      row.setAttribute('role','group');
      row.setAttribute('aria-label',name);
      for(const [value,matches] of choices){
        const button=document.createElement('button');
        button.type='button';
        const label=describe(value);
        button.title=label;
        button.dataset.pick=name+':'+value;
        button.setAttribute('aria-label',label);
        button.setAttribute('aria-pressed',String(value===key(selected)));
        if(swatches&&palette[value]){
          button.className='rc-swatch';
          button.style.setProperty('--rc-color',palette[value]);
        }else button.textContent=label;
        button.addEventListener('click',()=>{
          const next=matches.includes(selected)?selected:
            matches.find(o=>o.color===selected.color&&spec(o)===spec(selected))||
            matches.find(o=>o.color===selected.color)||matches[0];
          select(next);
        });
        row.append(button);
      }
      root.append(row);
    }
    group('Montagem',list,frame,v=>v);
    const mounted=list.filter(o=>frame(o)===frame(selected));
    group('Tecnologia e tamanho',mounted,spec,v=>v||'Tipo a confirmar');
    group('Cores',mounted.filter(o=>spec(o)===spec(selected)),o=>o.color||'',v=>v||'Cor a confirmar',true);
    if(restore)Array.from(root.querySelectorAll('button')).find(b=>b.dataset.pick===restore)?.focus({preventScroll:true});
  }
  window.RafcellScreens={palette,frame,spec,line,title,controls};
})();
