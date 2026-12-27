import {readFile,writeFile,rename} from 'node:fs/promises';
const endpoint='https://zakkacell.com/wp-json/wc/store/v1/products';
const fields='id,name,prices,is_in_stock,is_purchasable,type,has_options,permalink,images,categories';
async function page(n) {
  const url=new URL(endpoint);
  url.search=new URLSearchParams({per_page:'100',page:String(n),_fields:fields}).toString();
  for(let attempt=0;attempt<4;attempt++) {
    try {
      const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json','User-Agent':'RafcellCatalogSync/1.0'}});
      if(!r.ok)throw Error('HTTP '+r.status);
      const items=await r.json();
      if(!Array.isArray(items))throw Error('Resposta inválida');
      return {items,total:Number(r.headers.get('X-WP-Total')),pages:Number(r.headers.get('X-WP-TotalPages'))};
    }catch(error){if(attempt===3)throw error;await new Promise(resolve=>setTimeout(resolve,(attempt+1)*2000));}
  }
}
const first=await page(1);
if(!Number.isInteger(first.pages)||first.pages<1||first.pages>200||!first.total)throw Error('Paginação inválida');
const all=[...first.items];
for(let n=2;n<=first.pages;n++){const result=await page(n);all.push(...result.items);}
if(new Set(all.map(p=>p.id)).size<first.total)throw Error('Catálogo incompleto');
const products=all.filter(p=>p.type==='simple'&&/FRONTAL|DISPLAY|TELA|BATERIA|CONECTOR|SUB ?PLACA|PLACA.*CARGA/i.test(p.name)).map(p=>({
  id:p.id,name:p.name,type:p.type,permalink:p.permalink,
  prices:{currency_code:p.prices.currency_code,currency_minor_unit:p.prices.currency_minor_unit,price:p.prices.price},
  is_in_stock:p.is_in_stock,is_purchasable:p.is_purchasable,has_options:p.has_options,
  categories:(p.categories||[]).map(c=>({name:c.name})),images:(p.images||[]).slice(0,1).map(i=>({src:i.src}))
})).sort((a,b)=>a.id-b.id);
if(products.length<100)throw Error('Catálogo de peças incompleto');
const file='zakka-catalog.json';
await writeFile(file+'.tmp',JSON.stringify({updatedAt:new Date().toISOString(),products}));
await rename(file+'.tmp',file);
console.log('Catálogo atualizado:',products.length,'peças');
