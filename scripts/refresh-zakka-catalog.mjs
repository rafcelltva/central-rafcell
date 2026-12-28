import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const endpoint='https://zakkacell.com/wp-json/wc/store/v1/products';
const fields='id,name,prices,is_in_stock,is_purchasable,type,has_options,permalink,images,categories,parent,variation,description';
const partName=/FRONTAL|DISPLAY|TELA|BATERIA|CONECTOR|SUB ?PLACA|PLACA.*CARGA/i;
async function page(n,variation=false) {
  const url=new URL(endpoint);
  url.search=new URLSearchParams({per_page:'100',page:String(n),_fields:fields,...(variation?{type:'variation'}:{})}).toString();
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
async function allPages(variation=false) {
  const first=await page(1,variation);
  if(!Number.isInteger(first.pages)||first.pages<1||first.pages>200||!first.total)throw Error('Paginação inválida');
  const all=[...first.items];
  for(let n=2;n<=first.pages;n++)all.push(...(await page(n,variation)).items);
  if(new Set(all.map(p=>p.id)).size<first.total)throw Error('Catálogo incompleto');
  return all;
}
export function compactCatalog(parents,variations) {
  const byParent=new Map();
  for(const v of variations) {
    if(!v.is_in_stock||!v.is_purchasable||!Number(v.prices?.price))continue;
    const key=String(v.parent);
    if(!byParent.has(key))byParent.set(key,[]);
    byParent.get(key).push(v);
  }
  const products=[];
  const compact=(p,id,price,labels=[])=>({
    id,name:p.name,type:'simple',permalink:p.permalink,
    ...(/CONECTOR|SUB ?PLACA|PLACA.*CARGA/i.test(p.name)&&p.description?
      {chargeInfo:String(p.description).replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ').trim().slice(0,300)}:{}),
    prices:{currency_code:price.currency_code,currency_minor_unit:price.currency_minor_unit,price:price.price},
    is_in_stock:true,is_purchasable:true,has_options:false,
    categories:(p.categories||[]).map(c=>({name:c.name})),
    images:(p.images||[]).slice(0,1).map(i=>({src:i.src})),
    ...(labels.length?{variantLabels:[...new Set(labels)].sort()}: {})
  });
  for(const p of parents) {
    if(!partName.test(p.name)||!p.is_in_stock||!p.is_purchasable)continue;
    if(p.type==='simple'&&!p.has_options&&Number(p.prices?.price)>0)products.push(compact(p,p.id,p.prices));
    if(p.type!=='variable')continue;
    const groups=new Map();
    for(const v of byParent.get(String(p.id))||[]) {
      if(v.prices.currency_code!=='BRL')continue;
      const key=[v.prices.currency_code,v.prices.currency_minor_unit,v.prices.price].join(':');
      if(!groups.has(key))groups.set(key,{price:v.prices,labels:[]});
      if(typeof v.variation==='string'&&v.variation.trim())groups.get(key).labels.push(v.variation.trim().slice(0,80));
    }
    for(const [key,g] of groups)products.push(compact(p,p.id+'-v'+g.price.price,g.price,g.labels));
  }
  return products.sort((a,b)=>String(a.id).localeCompare(String(b.id),'en',{numeric:true}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  let parents,variations;
  if(process.argv[2]==='--local') {
    const readPages=async(dir)=>{const a=[];for(let n=1;;n++){try{a.push(...JSON.parse(await readFile(join(dir,'page-'+n+'.json'),'utf8')));}catch(e){if(e.code==='ENOENT')break;throw e;}}return a;};
    parents=await readPages(process.argv[3]);variations=await readPages(process.argv[4]);
  }else{
    parents=await allPages();variations=await allPages(true);
  }
  const products=compactCatalog(parents,variations);
  if(products.length<100)throw Error('Catálogo de peças incompleto');
  const file='zakka-catalog.json';
  await writeFile(file+'.tmp',JSON.stringify({updatedAt:new Date().toISOString(),products}));
  await rename(file+'.tmp',file);
  console.log('Catálogo atualizado:',products.length,'opções');
}
