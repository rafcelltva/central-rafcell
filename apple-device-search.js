// Busca compartilhada de modelos iPhone no site e no painel.
(function(root){
  'use strict';
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  const compact=s=>norm(s).replace(/ /g,'');
  function query(value,force=false){
    let s=norm(value);
    const explicit=/^(?:APPLE(?: |$)|IPHONE(?: |$)|IPHONE(?=\d|X|SE|AIR|DUO))/.test(s);
    const partial=s.length>=3&&s.length<=6&&'IPHONE'.startsWith(s);
    const code=/^A\d{4}$/.test(s);
    if(!force&&!explicit&&!partial&&!code)return null;
    if(partial)return '';
    s=s.replace(/^APPLE(?: |$)/,'').replace(/^IPHONE\s*/,'').trim();
    s=s.replace(/^SE ([123])(?:A? GERACAO|A)?$/,(_,n)=>'SE '+({1:'2016',2:'2020',3:'2022'}[n]));
    if(s==='ORIGINAL'||s==='1ª GERACAO')return 'ORIGINAL';
    return compact(s);
  }
  function search(value,entries,force=false){
    const q=query(value,force);
    if(q===null||!Array.isArray(entries))return null;
    const rank=name=>{
      const n=norm(name).replace(/^IPHONE /,'');
      if(n==='DUO')return 18.5;if(n==='AIR')return 17.5;
      const se=n.match(/^SE (2016|2020|2022)$/);
      if(se)return ({2016:6,2020:11,2022:13})[se[1]];
      if(/^X(?: |$)/.test(n))return 10;if(/^XS/.test(n))return 10.2;if(/^XR/.test(n))return 10.1;
      return Number(n.match(/^(\d+)/)?.[1]||0);
    };
    return entries.filter(([name,codes])=>{
      const n=compact(name).replace(/^IPHONE/,'');
      return !q||n.startsWith(q)||(codes||[]).some(c=>compact(c)===q);
    }).sort((a,b)=>rank(b[0])-rank(a[0])||a[0].localeCompare(b[0],'pt-BR',{numeric:true}))
      .map(([label])=>({brand:'Apple',label}));
  }
  function resolve(value,entries){
    const q=query(value,true);
    if(!q||!Array.isArray(entries))return null;
    const hit=entries.find(([name,codes])=>compact(name).replace(/^IPHONE/,'')===q||
      (codes||[]).some(c=>compact(c)===q));
    return hit?hit[0]:null;
  }
  let entries=null,pending=null;
  function load(){
    if(entries)return Promise.resolve(entries);
    if(!pending)pending=fetch('/device-catalog.json',{cache:'no-cache'}).then(r=>{
      if(!r.ok)throw Error('catalog unavailable');return r.json();
    }).then(data=>{
      if(!Array.isArray(data.apple)||!data.apple.length)throw Error('catalog unavailable');
      entries=data.apple;
      if(typeof document!=='undefined')document.dispatchEvent(new Event('rafcell-device-catalog-ready'));
      return entries;
    }).catch(e=>{pending=null;throw e;});
    return pending;
  }
  root.RafcellAppleSearch={query,search,resolve,load,find:value=>search(value,entries)};
  if(typeof document!=='undefined')load().catch(()=>{});
})(globalThis);
