import zakkaCatalog from './zakka-catalog.json' with {type:'json'};
import "./apple-device-search.js";
// Server-side only. Supplier prices and margin calculations never go to public responses.
const SUPPLIER = 'https://consultaestoque.app.br/pesquisabebedouro';
const BARRETOS = 'https://consultaestoque.app.br/pesquisabarretos';
const MARKET = 'https://www.consertomania.com.br/conserto-delivery/precos/';
const BRANDS = {
  samsung: ['samsung', /\b(SAMSUNG|SAMS|SAM|GALAXY)\b/],
  motorola: ['motorola', /\b(MOTO|MOTOROLA)\b/],
  apple: ['apple', /\bIPHONE\b/],
  'xiaomi / redmi': ['redmi', /\b(XIAOMI|REDMI|MI)\b/],
  poco: ['poco', /\bPOCO\b/], realme: ['realme', /\bREALME\b/],
  nokia: ['nokia', /\bNOKIA\b/], lg: ['lg', /\bLG\b/],
  asus: ['asus', /\b(ASUS|ZENFONE)\b/], honor: ['honor', /\bHONOR\b/],
  huawei: ['huawei', /\bHUAWEI\b/], oppo: ['oppo', /\bOPPO\b/],
  vivo: ['vivo', /\bVIVO\b/], infinix: ['infinix', /\bINFINIX\b/],
  tecno: ['tecno', /\bTECNO\b/], sony: ['sony', /\bSONY\b/],
  google: ['google', /\b(GOOGLE|PIXEL)\b/],
  blackview: ['blackview', /\bBLACKVIEW\b/], doogee: ['doogee', /\bDOOGEE\b/],
  hotwav: ['hotwav', /\bHOTWAV\b/],
  'multilaser / multi': ['multi', /\b(MULTILASER|MULTI)\b/], positivo: ['positivo', /\bPOSITIVO\b/]
};
const stripModelQuotes=value=>String(value||'').replace(/["'“”‘’`´]/g,'').trim();
const norm = s => stripModelQuotes(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()
  .replace(/\b([AEGMS])\s*\(\s*(\d{1,3}[IS]?)\s*\)/g,'$1$2')
  .replace(/\b([AEGMS])(?:\s+|\s*-\s*)(\d{1,3}[IS]?)\b/g,'$1$2')
  .replace(/([EG]\d{1,3})(?=[EG]\d{1,3}(?:[EG]\d|\b))/g,'$1 ')
  .replace(/\b(XT\d{4})\s*-\s*(\d{1,2}[A-Z]?)\b/g,'$1$2')
  .replace(/\+/g,' PLUS ').replace(/\b([A-Z]{1,2}\d{2})(PLUS|FE|ULTRA|PRO)\b/g,'$1 $2')
  .replace(/[^A-Z0-9]+/g,' ').trim().replace(/\s+/g,' ');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const slug = s => norm(s).toLowerCase().replace(/ /g,'-');
const baseModel = s => norm(s).replace(/^(?:(?:GALAXY|SAMSUNG|MOTOROLA|MOTO|APPLE|XIAOMI|REDMI|POCO) )+/,'').trim();
// Algumas frontais do G35 5G são cadastradas pelo fornecedor apenas como G35.
const matchModel = (brand, model) => brand==='motorola' && /^(G34|G35) 5G$/.test(baseModel(model)) ? baseModel(model).replace(/ 5G$/,'') : baseModel(model);
// Apenas nomes comerciais confirmados podem dispensar o sufixo no catálogo do fornecedor.
const verified5GNames=new Set(['motorola:G35','samsung:A56','samsung:A54']);
const explicit4GLabels=new Set(['A06','A13','A14','A15','A16','A17','A22','A23','A32','A52'].map(n=>'samsung:'+n));
const networkModel = model => baseModel(model).match(/^(.*) (4G|5G)$/);
const networkStem = model => networkModel(model)?.[1] || null;
const verifiedModelCodes={motorola:{
  G10:['XT2127-1','XT2127-2'],'G10 POWER':['XT2127-4'],G20:['XT2128','XT2128-1']
}};
function modelCodes(brand,name,codes) {
  return [...new Set([...codes,...(verifiedModelCodes[brand]?.[baseModel(name)]||[])])];
}
function catalogModelLabel(brand,name) {
  if(brand==='apple')return appleDeviceLabel(name)||name;
  const model=baseModel(name);
  if(explicit4GLabels.has(brand+':'+model))return name+' 4G';
  return brand==='motorola'&&/^[EG]\d{1,3}(?: |$)/.test(model)?displayModel(brand,model):name;
}
function supplierMatch(brand, model, description, codes=[]) {
  const network=networkModel(model), stem=network?.[1], d=norm(description);
  if(!stem)return {description:d,unconfirmed:false};
  const versions=[...d.matchAll(new RegExp('(?:^| )'+esc(stem)+' ((?:4G|5G)(?: (?:4G|5G))*)(?= |$)','g'))].flatMap(m=>m[1].split(' '));
  const target=network[2], hasVersion=versions.includes(target), mixed=versions.some(v=>v!==target);
  // Alguns anúncios informam apenas o código de fábrica, como G980 para S20 4G.
  // Aceita o código conhecido da versão selecionada quando não há outro código conflitante.
  const tokens=d.split(' '), ownCodes=codes.map(hardwareStem).filter(Boolean);
  const ownCode=ownCodes.some(code=>hasHardware(tokens,code));
  const conflicting=tokens.filter(t=>/^(?:[A-Z]\d{3}|XT\d{4})[A-Z0-9]*$/.test(t))
    .some(t=>!ownCodes.some(code=>hasHardware([t],code)));
  const codeConfirmed=ownCode&&!conflicting;
  return {description:d.replace(new RegExp('((?:^| )'+esc(stem)+') ((?:4G|5G)(?: (?:4G|5G))*)(?= |$)','g'),(all,prefix,list)=>list.split(' ').includes(target)?prefix:all),
    shared:mixed&&hasVersion,
    conflicting:(!hasVersion&&mixed)||(ownCodes.length>0&&conflicting),
    unconfirmed:(!hasVersion&&mixed)||(ownCodes.length>0&&conflicting)||(!hasVersion&&!codeConfirmed&&!(target==='5G'&&verified5GNames.has(brand+':'+stem)))};
}
const json = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Rafcell-Quote-Version':'catalog-v19-servico-carga'}});
async function readLimited(r, limit=1500000) {
  if (!r.ok || !r.body) throw Error('unavailable');
  const reader=r.body.getReader(), chunks=[]; let n=0;
  while (true) {const {done,value}=await reader.read(); if(done)break; n+=value.length; if(n>limit){await reader.cancel();throw Error('too large')} chunks.push(value);}
  const all=new Uint8Array(n);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length;}
  return new TextDecoder().decode(all);
}
async function publicPage(url,timeout=6500,limit=1500000) {
  let r;
  try {
    r=await fetch(url,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(timeout),headers:{'Accept':'text/html','Cache-Control':'no-cache'}});
  } catch(error) {
    throw Error(error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':'network');
  }
  if(!r.ok)throw Error('http-'+r.status);
  const html=await readLimited(r,limit);
  if(/(?:cf-chl-|challenge-platform|captcha|access denied)/i.test(html))throw Error('blocked');
  return html;
}
async function supplierPage(brand,term,endpoint=SUPPLIER) {
  const url=new URL(endpoint);url.searchParams.set('pesquisa',term);
  try{return await publicPage(url);}catch(error){
    if(error?.message!=='too large')throw error;
    const prefix=brand==='motorola'?'MOTO':brand==='samsung'?'SAMSUNG':brand==='apple'?'IPHONE':BRANDS[brand][0].toUpperCase();
    url.searchParams.set('pesquisa',prefix+' '+term);
    return publicPage(url);
  }
}
function plain(s) {
  return s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&#(\d+);/g,(_,n)=>Number(n)<128?String.fromCharCode(Number(n)):' ').replace(/\s+/g,' ').trim();
}
export function parseRows(html,includeBranchLookup=false) {
  const rows=[];
  for(const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells=[...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].slice(0,4).map(m=>plain(m[1]));
    if(cells.length!==4 || !/^[A-Z0-9-]{2,20}$/i.test(cells[0])) continue;
    const price=cells[2].match(/^R\$\s*([\d.]+),(\d{2})$/);const qty=cells[3].match(/^\d+$/);
    if(!price||!qty)continue;
    const cost=Number(price[1].replace(/\./g,''))+Number(price[2])/100;
    if(cost>0&&cost<10000) {
      const stockPath=includeBranchLookup?tr[1].match(/\bhx-get="(\/modalestoque\/[A-Z0-9-]+\?codfornecedor=[^"<>]+)"/i)?.[1]:null;
      const image=tr[1].match(/<img\b[^>]*\bsrc="(\/static\/img\/[A-Z0-9-]+_1\.(?:webp|png|jpg))"/i)?.[1];
      const imageUrl=image&&image.split('/').at(-1).startsWith(cells[0]+'_1.')?new URL(image,SUPPLIER).href:null;
      rows.push({code:cells[0],description:norm(cells[1]),cost,stock:Number(cells[3]),
        ...(stockPath?{stockPath}:{}),...(imageUrl?{imageUrl}:{})});
    }
  }
  return rows;
}
// A Maxcell frequentemente lista gerações compartilhadas como
// "FRONTAL IPHONE 12 12 PRO" sem repetir a palavra IPHONE.
function appleScreenModels(description) {
  const d=norm(description).replace(/\b(\d{1,2}|XS|XR|X)(PROMAX|PRO|PLUS|MINI)\b/g,'$1 $2')
    .replace(/\bPROMAX\b/g,'PRO MAX');
  const models=[];
  for(const start of d.matchAll(/\bIPHONE\s+/g)) {
    const words=d.slice(start.index+start[0].length).split(' ');
    for(let i=0;i<words.length&&models.length<10;) {
      const stem=words[i].replace(/^([6-9])G$/,'$1');
      if(!/^(?:[3-9](?:GS|S|C|G)?|[12]\dE?|XS|XR|X|SE|AIR)$/.test(stem))break;
      let name=stem;i++;
      if(stem==='SE'&&/^(?:2016|2020|2022|[123])$/.test(words[i]||''))name+=' '+words[i++];
      else if(words[i]==='PRO'&&words[i+1]==='MAX'){name+=' PRO MAX';i+=2;}
      else if(/^(?:PRO|PLUS|MINI|MAX)$/.test(words[i]||''))name+=' '+words[i++];
      const label=appleDeviceLabel('IPHONE '+name);if(!label)break;
      models.push(norm(label));
    }
  }
  return [...new Set(models)];
}
export function matchesModel(description, model, codes=[], allowShared=false) {
  if(/^IPHONE\s/.test(norm(model))) {
    const models=appleScreenModels(description), target=norm(model);
    if(models.length)return (allowShared?models:models.slice(0,1)).includes(target);
  }
  // A Maxcell escreve iPhone 8G, 7G e 6G para a geração do aparelho.
  const d=norm(description).replace(/\b(IPHONE [6789])\s?G(?= |$)/g,'$1'), m=baseModel(model);
  if(!m)return false;
  const re=new RegExp('(?:^| )'+esc(m)+'(?= |$)','g');let hit;
  while((hit=re.exec(d))) {
    let rest=d.slice(hit.index+hit[0].length).trim();
    const allowed=codes.map(c=>norm(c).replace(/^SM /,'').replace(/ /g,''));
    // Em uma lista de frontais compartilhadas, o próximo modelo não faz
    // parte da versão do modelo já encontrado. Não herdar seu sufixo.
    if(allowShared && /^[A-Z]{1,2}\d{2}[A-Z]?(?: |$)/.test(rest))return true;
    let code, invalid=false;
    while((code=rest.match(/^([A-Z]{1,3}\d{2,4}[A-Z0-9]*)(?: |$)/))) {
      // A descrição pode listar vários modelos completos ou um código de fabricação.
      if(!allowed.some(c=>c===code[1]||(/\d$/.test(code[1])&&c.startsWith(code[1]))) &&
          !(allowShared&&/^[A-Z]{1,2}\d{2}[A-Z]?$/.test(code[1]))){invalid=true;break;}
      rest=rest.slice(code[1].length).trim();
      if(/^(?:4G|5G)(?: |$)/.test(rest))rest=rest.replace(/^(?:4G|5G)\s*/,'');
    }
    if(invalid)continue;
    // Reject another version after an otherwise matching base model.
    if(/^(?:PRO MAX|PRO|MAX|PLUS|MINI|ULTRA|5G|4G|FE|LITE|NEO|POWER|PLAY|CORE|PRIME|EDGE|SE|S|I|[A-Z]{1,3}\d{2,4}|\d{2,4})(?: |$)/.test(rest))continue;
    return true;
  }
  return false;
}
function sharedModels(description, model) {
  if(/^IPHONE\s/.test(norm(model)))return appleScreenModels(description).length>1;
  const selected=new Set(baseModel(model).split(' '));
  const d=norm(description);
  return (d.match(/\b[A-Z]{1,2}\d{2}[A-Z]?\b/g)||[]).some(m=>!selected.has(m)) ||
    [...d.matchAll(/\b([A-Z]{1,2}\d{2}) (PLUS|FE|ULTRA|PRO|MINI|LITE|CORE|PRIME|EDGE|SE)\b/g)]
      .some(m=>selected.has(m[1])&&!selected.has(m[2]));
}
const replacementLabel=/\b(?:WEFIX|EFIX|IFIX|DIAMONDS?|DEJI|PREMIUM|PREM|INCELL|COMPATIVEL|SIMILAR|PARALEL[AO]|RECONDICIONAD[AO]|RETIRAD[AO]|USAD[AO]|SUCATA|PRIMEIRA LINHA|1A? LINHA|(?:NAO|TIPO|QUALIDADE|PADRAO|ESTILO) (?:ORIGINAL|ORIG))\b/;
function declaredOriginal(description) {
  const d=norm(description);
  return /\b(?:ORIGINAL|ORIG)\b/.test(d)&&!replacementLabel.test(d);
}
function reportedOriginalScreen(description) {
  return isScreenPart(description)&&declaredOriginal(description);
}
// A Nacional da Maxcell participa da primeira faixa sem ser anunciada como original.
function maxNationalScreen(row) {
  const d=norm(row.description);
  return row.source==='Maxcell'&&isScreenPart(d)&&/\bNACIONAL\b/.test(d)&&!replacementLabel.test(d);
}
// "Original Nacional" descreve a oferta, sem criar uma faixa acima de Original.
function originalNational(description) {
  return declaredOriginal(description)&&/\bNACIONAL\b/.test(norm(description));
}
function nationalOriginalScreen(description) {
  return isScreenPart(description)&&originalNational(description);
}
export function tierFor(row) {
  const d=row.description;
  if(reportedOriginalScreen(d)||maxNationalScreen(row))return 'Original informada';
  if(/\bINCELL\b/.test(d))return /\b(?:ECONOMICA?|PRIMEIRA LINHA|1A LINHA|1 LINHA)\b/.test(d)?'Econômica':'Compatível';
  if(/\b(WEFIX|EFIX|IFIX|DIAMONDS?|NACIONAL|SUPER PREMIUM)\b/.test(d))return 'Super Premium';
  if(/\b(PREMIUM|PREM)\b/.test(d) || (row.code==='M3155' && /\bMOTO G34\b/.test(d)))return 'Premium';
  if(/\b(ECONOMICA?|PRIMEIRA LINHA|1A LINHA|1 LINHA)\b/.test(d))return 'Econômica';
  return 'Compatível';
}
const hasScreenFrame=description=>/\b(CA|C A|COM ARO)\b/.test(description)&&!/\bSEM ARO\b/.test(description);
function variantFor(row) {
  const tier=tierFor(row);
  if(nationalOriginalScreen(row.description))return 'Original nacional informada';
  if(maxNationalScreen(row))return 'Nacional informada · confirmar originalidade';
  return tier==='Premium'&&/\b(?:AMOLED|OLED)\b/.test(row.description)?'Premium OLED':tier;
}
export function isScreenPart(description) {
  const d=norm(description);
  if(/\b(FLEX|VIDRO|CAM|CAMP|CAMF|CAMFR|CAMERA|CAMERAS|PELICULA|LENTE|BIOM|BIOMETRIA|SENSOR|ALTO FAL|CAPA|TAMPA|PROTETOR|PROTECAO|ADESIVO|COLA|CARCACA|KIT)\b/.test(d))return false;
  return /\b(FRONTAL|DISPLAY|TELA)\b/.test(d)||/\bMODULO (?:LCD|OLED|AMOLED|DISPLAY|TELA)\b/.test(d);
}
const modelSuffixes=new Set(['PRO','PLUS','ULTRA','FE','MINI','MAX','LITE','POWER','PLAY','NEO','SE','CORE','PRIME','EDGE','S','T','X']);
export function supplierNames(description, brand, query,kind='screen') {
  const chargePart=isChargeBoard(description)||isLooseChargeConnector(description);
  const d=chargePart?chargeModelDescription(description):batteryDescription(description);
  const q=baseModel(query), words=d.split(' '), terms=q.split(' '), found=new Set();
  const part=kind==='battery'?isBatteryPart(d):kind==='any'?(isScreenPart(d)||isBatteryPart(d)||chargePart):isScreenPart(d);
  if(!BRANDS[brand]?.[1].test(d)||!part||!q)return [];
  for(let i=0;i<=words.length-terms.length;i++) {
    if(!terms.slice(0,-1).every((t,j)=>words[i+j]===t))continue;
    const last=words[i+terms.length-1], requested=terms.at(-1);
    if(!last?.startsWith(requested)||/^\d/.test(last.slice(requested.length)))continue;
    let name=[...terms.slice(0,-1),last].join(' '), j=i+terms.length;
    while(j<words.length&&modelSuffixes.has(words[j]))name+=' '+words[j++];
    // A frontal que cita XT2117 é cadastrada pelo fabricante para o Moto G Power.
    if(brand==='motorola'&&name==='G10 PLAY'&&words.some(word=>/^XT2117(?:\d)?$/.test(word)))continue;
    const versions=[];while(j<words.length&&/^(4G|5G)$/.test(words[j]))versions.push(words[j++]);
    if(versions.length)for(const v of new Set(versions))found.add(name+' '+v);else found.add(name);
  }
  return [...found];
}
// O nome comercial é compartilhado pela busca e pela cotação.
function appleDeviceLabel(value) {
  let name=norm(value).replace(/^APPLE(?: |$)/,'').replace(/^IPHONE\s*/,'').trim();
  name=name.replace(/^(\d{1,2}|XS|XR|X)(PROMAX|PRO|PLUS|MINI|MAX|E)$/,'$1 $2').replace(/\bPROMAX\b/g,'PRO MAX');
  if(!/^(?:SE(?: (?:[123]|2016|2020|2022))?|[3-5](?:GS|S|C|G)?|[6-9]S?|X(?:R|S)?|AIR|DUO|ORIGINAL|(?:1[0-9]|[2-9][0-9])E?)(?: PLUS| MINI| PRO MAX| PRO| MAX)?$/.test(name))return null;
  const words=name.split(' ').map(s=>({PRO:'Pro',PLUS:'Plus',MINI:'Mini',MAX:'Max',AIR:'Air',DUO:'Duo'}[s]||s.replace(/^(\d+)(GS|S|C|G|E)$/,(m,n,t)=>n+t.toLowerCase())));
  return 'iPhone '+words.join(' ');
}
function displayModel(brand, name) {
  if(brand==='apple')return appleDeviceLabel(name)||name;
  const prefix=brand==='samsung'?'Galaxy':brand==='motorola'?'Moto':brand==='apple'?'':BRANDS[brand][0];
  return !prefix||norm(name).startsWith(norm(prefix)+' ')?name:prefix+' '+name;
}
const brandLabels={samsung:'Samsung',motorola:'Motorola',apple:'Apple','xiaomi / redmi':'Xiaomi / Redmi',poco:'POCO',realme:'Realme',nokia:'Nokia',lg:'LG',asus:'Asus',honor:'Honor',huawei:'Huawei',oppo:'Oppo',vivo:'Vivo',infinix:'Infinix',tecno:'Tecno',sony:'Sony',google:'Google',blackview:'Blackview',doogee:'Doogee',hotwav:'Hotwav','multilaser / multi':'Multilaser / Multi',positivo:'Positivo'};
export function supplierDevices(rows,term,kind='screen'){
  const found=new Map();
  for(const row of rows)for(const [brand,[,pattern]] of Object.entries(BRANDS)){
    if(!pattern.test(row.description))continue;
    for(const name of supplierNames(row.description,brand,term,kind)){
      const label=displayModel(brand,name),key=brand+'|'+norm(label);
      found.set(key,{brand:brandLabels[brand],label});
    }
  }
  const devices=[...found.values()];
  return devices.filter(d=>!devices.some(o=>o.brand===d.brand&&(norm(o.label)===norm(d.label)+' 4G'||norm(o.label)===norm(d.label)+' 5G'))).slice(0,30);
}
// Consulte os nomes e códigos mesmo quando a loja de peças estiver indisponível.
// Preserve a marca digitada antes de normalizar o modelo. Sem isso, por exemplo,
// "Galaxy A16" também retornava aparelhos Hotwav e Oppo com o mesmo nome.
function queryBrand(value) {
  const q=norm(value);
  const hints=[
    ['samsung',/^(?:SAMSUNG|GALAXY)(?: |$)|^SM ?[A-Z]\d/],
    ['motorola',/^(?:MOTOROLA|MOTO)(?: |$)|^XT ?\d/],
    ['apple',/^(?:APPLE|IPHONE)(?: |$)/],
    ['xiaomi / redmi',/^(?:XIAOMI|REDMI|MI)(?: |$)/],
    ['poco',/^POCO(?: |$)/],['realme',/^REALME(?: |$)/],
    ['nokia',/^NOKIA(?: |$)/],['lg',/^LG(?: |$)/],
    ['asus',/^(?:ASUS|ZENFONE)(?: |$)/],['honor',/^HONOR(?: |$)/],
    ['huawei',/^HUAWEI(?: |$)/],['oppo',/^OPPO(?: |$)/],
    ['vivo',/^VIVO(?: |$)/],['infinix',/^INFINIX(?: |$)/],
    ['tecno',/^TECNO(?: |$)/],['sony',/^(?:SONY|XPERIA)(?: |$)/],
    ['google',/^(?:GOOGLE|PIXEL)(?: |$)/],['blackview',/^BLACKVIEW(?: |$)/],
    ['doogee',/^DOOGEE(?: |$)/],['hotwav',/^HOTWAV(?: |$)/],
    ['multilaser / multi',/^(?:MULTILASER|MULTI)(?: |$)/],['positivo',/^POSITIVO(?: |$)/]
  ];
  return hints.find(([,pattern])=>pattern.test(q))?.[0]||'';
}
function deviceCodeKey(value) {
  return norm(value).replace(/^SM /,'').replace(/ /g,'').replace(/^SM(?=[A-Z]\d{3})/,'');
}
async function catalogDevices(env,origin,brand,query) {
  const response=await env.ASSETS.fetch(new Request(new URL('/device-catalog.json',origin)));
  if(!response.ok)throw Error('catalog unavailable');
  const catalog=await response.json(), code=deviceCodeKey(query), wanted=baseModel(query);
  if(brand==='auto'||brand==='apple') {
    const apple=globalThis.RafcellAppleSearch.search(query,catalog.apple,brand==='apple');
    if(apple&&(apple.length||brand==='apple'))return apple.map(d=>({...d,rank:0}));
  }
  const brands=brand==='auto'?Object.keys(BRANDS):[brand];
  const matches=[];
  for(const b of brands) {
    const keys=b==='xiaomi / redmi'?
      (/^(?:XIAOMI )?REDMI(?: |$)/.test(norm(query))?['redmi']:['redmi','xiaomi']):[BRANDS[b][0]];
    for(const key of keys)for(const [name,codes] of catalog[key]||[]) {
      if(/\b(?:CHROMEBOOK|TABLET|WATCH|BUDS|TV|IPAD)\b/i.test(name))continue;
      const model=baseModel(chargeDeviceName(catalogModelLabel(b,name)));
      const exactCode=modelCodes(b,name,codes).some(c=>deviceCodeKey(c)===code);
      const appleWanted=b==='apple'?wanted.replace(/^IPHONE\s*/,''):wanted;
      const appleModel=b==='apple'?model.replace(/^IPHONE\s*/,''):model;
      const exactName=model===wanted||(b==='apple'&&appleModel===appleWanted);
      if(exactCode||exactName||model.startsWith(wanted)||b==='apple'&&appleModel.startsWith(appleWanted))
        matches.push({brand:brandLabels[b],label:catalogModelLabel(b,name),rank:exactCode?2:exactName?1:0});
    }
  }
  return matches.sort((a,b)=>b.rank-a.rank||a.label.localeCompare(b.label,'pt-BR'));
}
async function searchSupplierModels(url,env) {
  const brand=String(url.searchParams.get('brand')||'').toLowerCase().trim();
  const q=stripModelQuotes(url.searchParams.get('q'));
  const filter=url.searchParams.get('kind');
  const kind=['battery','screen'].includes(filter)?filter:'any';
  if((brand!=='auto'&&!Object.hasOwn(BRANDS,brand))||q.length<3||q.length>48||!/^[\p{L}\p{N} .+()/-]+$/u.test(q))return json({models:[]},400);
  const term=baseModel(q);
  if(term.length<2||term.length>40)return json(brand==='auto'?{devices:[]}:{models:[]});
  // O mesmo catálogo identifica o aparelho nos três serviços.
  // A disponibilidade e o preço da peça são verificados separadamente.
  const scoped=brand==='auto'?(queryBrand(q)||'auto'):brand;
  const catalog=await Promise.allSettled([catalogDevices(env,url.origin,scoped,q)]);
  const saved=catalog[0].status==='fulfilled'?catalog[0].value:[];
  const exact=saved.some(d=>baseModel(d.label)===term||
    (scoped==='apple'&&appleDeviceLabel(q)===d.label));
  const supplier=await Promise.allSettled([ (async()=>{
      // O catálogo responde imediatamente para nomes exatos. Ao refinar uma
      // busca curta, consulte também os nomes usados nas peças do fornecedor.
      if(exact||term.length<3||saved.length>=2||(scoped==='apple'&&saved.length))return [];
      if(scoped==='auto') {
        const target=new URL(SUPPLIER);target.searchParams.set('pesquisa',term);
        return supplierDevices(parseRows(await publicPage(target)),term,kind);
      }
      const prefix=scoped==='motorola'?'MOTO':scoped==='apple'?'IPHONE':
        scoped==='samsung'?'SAMSUNG':BRANDS[scoped][0].toUpperCase();
      const target=new URL(SUPPLIER);target.searchParams.set('pesquisa',prefix+' '+term);
      const rows=parseRows(await publicPage(target,2500));
      const names=[...new Set(rows.flatMap(r=>supplierNames(r.description,scoped,term,kind)))];
      return names.filter(n=>!names.some(other=>other===n+' 4G'||other===n+' 5G'))
        .map(n=>({brand:brandLabels[scoped],label:displayModel(scoped,n)}));
    })() ]);
  const online=supplier[0].status==='fulfilled'?supplier[0].value:[];
  const results=new Map();
  for(const {brand,label} of [...saved,...online]) {
    const key=brand+':'+baseModel(chargeDeviceName(label));
    if(!results.has(key))results.set(key,{brand,label});
  }
  const all=[...results.values()];
  const devices=all.filter(d=>!all.some(other=>other.brand===d.brand&&
    (baseModel(other.label)===baseModel(d.label)+' 4G'||baseModel(other.label)===baseModel(d.label)+' 5G'))).slice(0,all.every(d=>d.brand==='Apple')?100:30);
  const payload=brand==='auto'?{devices}:{models:devices.map(d=>d.label)};
  return json({...payload,...(!devices.length&&supplier[0].status==='rejected'?{unavailable:true}:{})});
}
export function suggestedPrice(cost, reference=null) {
  if(!Number.isFinite(cost)||cost<=0)return null;
  const ceil10=n=>Math.ceil(n/10)*10;
  const base=cost<=70?180:cost<=250?ceil10(cost*2+50):ceil10(550+(cost-250)*(350/230));
  const floor=ceil10(cost+110); // R$20 frete, R$80 mão de obra, R$10 mínimo de sobra
  const target=reference && Number.isFinite(reference) ? Math.min(base, Math.floor((reference+100)/10)*10) : base;
  if(target<floor || (cost>400&&target>cost*2))return null;
  return target;
}
function slugFor(brand, model) {
  const m=matchModel(brand,model);
  if(brand==='apple')return slug(m);
  if(brand==='motorola')return 'motorola-'+slug(m);
  if(brand==='samsung')return 'samsung-'+slug(m);
  if(brand==='xiaomi / redmi')return 'xiaomi-'+slug(m);
  return BRANDS[brand] ? BRANDS[brand][0]+'-'+slug(m) : '';
}
export function parseMarket(html, brand, model, service='tela') {
  const out=[];
  const initialScreens=new Set();
  for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let j;try{j=JSON.parse(m[1])}catch{continue}
    const items=Array.isArray(j)?j:(j['@graph']||[j]);
    for(const s of items) {
      if(service==='tela'&&s?.['@type']==='FAQPage'&&Array.isArray(s.mainEntity)) {
        for(const question of s.mainEntity) {
          const answer=plain(String(question?.acceptedAnswer?.text||''));
          const initial=answer.match(/\bpreço inicial\b[^.!?]*?R\$\s*([\d.]+,\d{2})\s+com\s+(?:a\s+)?tela\s+([^.!?]+)/i);
          if(initial) {
            const price=Number(initial[1].replaceAll('.','').replace(',','.'));
            initialScreens.add(price+'|'+norm(initial[2]));
          }
        }
      }
      if(s?.['@type']!=='Service'||norm(s.serviceType)!=='TROCA DE '+(service==='bateria'?'BATERIA':'TELA'))continue;
      let source=norm(s.isRelatedTo?.model||'');
      const wanted=matchModel(brand,model);
      if(brand==='motorola'&&wanted==='G34')source=source.replace(/\bG34 5G\b/,'G34');
      if(!source || !matchesModel(source,wanted) || !BRANDS[brand][1].test(source))continue;
      for(const o of (Array.isArray(s.offers)?s.offers:s.offers?[s.offers]:[])) {
        const price=Number(o.price);
        if(excludesInstallation((o.name||'')+' '+(o.description||'')))continue;
        if(o.priceCurrency==='BRL'&&price>=50&&price<=10000)out.push({price,name:norm(o.name||''),
          variantTitle:plain(String(o.name||'')).split(/\s+[—–]\s+/).at(-1),description:norm(o.description||'')});
      }
    }
  }
  return out.map(offer=>initialScreens.has(offer.price+'|'+norm(offer.variantTitle))?
    {...offer,initialOffer:true}:offer);
}
function excludesInstallation(text) {
  return /\b(?:SEM (?:A )?(?:INSTALACAO|MAO DE OBRA|MONTAGEM)|(?:SOMENTE|APENAS|SO) (?:A )?(?:PECA|MAO DE OBRA)|SEM (?:A )?PECA|INSTALACAO (?:A PARTE|NAO INCLUSA))\b/.test(norm(text));
}
function matchingReference(tier, offers) {
  if(tier==='Compatível')return null;
  const match=tier==='Original informada'?/\bORIGINAL\b/:tier==='Super Premium'?/\bNACIONAL\b/:tier==='Premium'?/\b(VIVID|PREMIUM)\b/:/\bECONOMICA?\b/;
  const p=offers.filter(o=>match.test(o.name+' '+o.description)).map(o=>o.price);
  return p.length?Math.min(...p):null;
}
const UP_HELP='https://upehelp.com.br';
function publishedQuality(title) {
  const text=norm(title);
  if(/\b(?:ECONOMICA|PRIMEIRA LINHA|1A LINHA|1 LINHA)\b/.test(text))return 'Econômica';
  if(/\bORIGINAL\b/.test(text)&&!/\b(?:WEFIX|EFIX|IFIX|DIAMONDS?|PREMIUM|INCELL|COMPATIVEL|PARALEL[AO]|TIPO ORIGINAL|QUALIDADE ORIGINAL|PADRAO ORIGINAL)\b/.test(text))return 'Original informada';
  if(/\b(?:NACIONAL|WEFIX|EFIX|IFIX|DIAMONDS?|SUPER PREMIUM)\b/.test(text))return 'Super Premium';
  if(/\b(?:PREMIUM|VIVID)\b/.test(text))return 'Premium';
  if(/\b(?:COMPATIVEL|PARALELA?|TIPO ORIGINAL|QUALIDADE ORIGINAL|PADRAO ORIGINAL)\b/.test(text))return 'Compatível';
  if(/\bORIGINAL\b/.test(text))return 'Original informada';
  return null;
}
const upServiceNames={
  tela:/^TROCA (?:DA|DE|DO) (?:TELA|DISPLAY)\b/,
  bateria:/^TROCA (?:DA|DE|DO) BATERIA\b/,
  carga:/^TROCA (?:DA|DE|DO) (?:CONECTOR|SUBPLACA|PLACA)(?: DE)? CARGA\b/
};
export function parseUpReferences(products,brand,model,codes,service,includeRelated=false) {
  if(!Array.isArray(products)||!Object.hasOwn(upServiceNames,service)||!Object.hasOwn(BRANDS,brand))return [];
  const base=networkStem(model)||matchModel(brand,model);
  const refs=[];
  for(const product of products) {
    if(product?.is_in_stock!==true||product.prices?.currency_code!=='BRL'||
      product.prices.currency_minor_unit!==2||!/^\d+$/.test(product.prices.price))continue;
    const name=plain(String(product.name||'').replace(/&(?:ndash|mdash);|&#82(?:11|12);/gi,' '));
    const title=norm(name);
    if(excludesInstallation(title)||!upServiceNames[service].test(title)||Object.entries(BRANDS).some(([key,[,pattern]])=>key!==brand&&pattern.test(title)))continue;
    const version=supplierMatch(brand,model,title,codes);
    const exact=!version.unconfirmed&&matchesModel(version.description,base,codes);
    const stem=networkStem(model);
    const related=!exact&&includeRelated&&stem&&!version.conflicting&&matchesModel(
      title.replace(new RegExp('((?:^| )'+esc(stem)+') (?:4G|5G)(?= |$)','g'),'$1'),stem);
    if(!exact&&!related)continue;
    const price=Number(product.prices.price)/100;
    if(price<50||price>10000)continue;
    let url;
    try { url=new URL(product.permalink); } catch { continue; }
    if(url.origin!==UP_HELP||!url.pathname.startsWith('/produto/'))continue;
    const serviceKind=service==='carga'?(
      /\b(?:PLACA|SUBPLACA)\b/.test(title+' '+norm(url.pathname))?'subplaca':'conector'):undefined;
    refs.push({source:'Up&Help',title:name,price,url:url.origin+url.pathname,serviceKind,
      quality:publishedQuality(name),startingAt:product.type==='variable',...(!exact?{versionUnconfirmed:true}:{})});
  }
  return refs;
}
async function upMarket(brand,model,codes,service) {
  const term=networkStem(model)||matchModel(brand,model);
  const query=new URL('/wp-json/wc/store/v1/products',UP_HELP);
  query.searchParams.set('search',term);
  query.searchParams.set('per_page','30');
  try {
    const response=await fetch(query.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),
      headers:{Accept:'application/json'}});
    const products=JSON.parse(await readLimited(response,500000));
    return {ok:true,references:parseUpReferences(products,brand,model,codes,service,true)};
  } catch { return {ok:false,references:[]}; }
}
function consertoReferences(offers,url,versionUnconfirmed=false) {
  return offers.map(offer=>({source:'Conserto Mania',
    title:offer.variantTitle||offer.name||'Serviço publicado',price:offer.price,url,
    quality:publishedQuality(offer.name),
    ...(offer.initialOffer?{initialOffer:true}:{}),
    screenSpec:screenCharacteristics(offer.name+' '+offer.description),
    startingAt:/\b(?:VALOR INICIAL|A PARTIR DE)\b/.test(offer.name+' '+offer.description),
    ...(versionUnconfirmed?{versionUnconfirmed:true}:{})}));
}
function serviceMarketSummary(up,consertoOffers=[],consertoUrl=null,consertoAvailable=false,related=[]) {
  const refs=[...up.references,...consertoReferences(consertoOffers,consertoUrl),...related];
  const distinct=new Map(refs.map(ref=>[ref.source+'|'+ref.title+'|'+ref.price,ref]));
  const marketReferences=[...distinct.values()].sort((a,b)=>Number(!!a.versionUnconfirmed)-Number(!!b.versionUnconfirmed)||a.price-b.price).slice(0,8);
  return {marketReferences,marketStatus:marketReferences.length?'matched':up.ok||consertoAvailable?'no-match':'unavailable'};
}
async function screenBatteryMarketSummary(up,offers,marketUrl,marketAvailable,brand,model,service) {
  const family=networkStem(model);
  let related=[];
  if(family&&!offers.length&&!up.references.some(reference=>!reference.versionUnconfirmed)) {
    const url=MARKET+'troca-de-'+service+'-'+slugFor(brand,family);
    try {
      const html=await publicPage(url,3500);
      related=consertoReferences(parseMarket(html,brand,family,service),url,true);
    } catch {}
  }
  return serviceMarketSummary(up,offers,marketUrl,marketAvailable,related);
}
async function canonicalModel(env, brand, entered, origin, context=null) {
  entered=String(entered).replace(/\s*\((?:SM[- ]?[A-Z0-9-]+|XT[0-9-]+)\)\s*$/i,'').trim();
  if(brand==='apple') {
    let label=appleDeviceLabel(entered);
    if(!label) {
      const response=await env.ASSETS.fetch(new Request(new URL('/device-catalog.json',origin)));
      if(response.ok)label=globalThis.RafcellAppleSearch.resolve(entered,(await response.json()).apple);
    }
    return label?{name:norm(label),codes:[]}:null;
  }
  const r=await env.ASSETS.fetch(new Request(new URL('/device-catalog.json',origin)));
  if(!r.ok)return null;const catalog=await r.json();
  const key=BRANDS[brand]?.[0];if(!key||!Array.isArray(catalog[key]))return null;
  const entries=context&&brand==='xiaomi / redmi'?[...catalog[key],...(catalog.xiaomi||[])]:catalog[key];
  if(context)context.rows=entries;
  const input=norm(entered);
  // Em subplacas, versões 4G e 5G não podem ser escolhidas automaticamente.
  if(context?.charge&&!networkModel(entered)&&entries.some(([name])=>
    baseModel(name)===baseModel(entered)+' 5G')&&entries.some(([name])=>baseModel(name)===baseModel(entered)))return null;
  // Um nome exato tem precedência sobre apelidos usados em outro modelo.
  let hits=entries.filter(([name])=>norm(name)===input);
  if(!hits.length)hits=entries.filter(([name])=>baseModel(name)===baseModel(entered));
  if(!hits.length)hits=entries.filter(([name,codes])=>modelCodes(brand,name,codes).some(c=>deviceCodeKey(c)===deviceCodeKey(entered)));
  if(!hits.length&&context?.charge)hits=entries.filter(([name])=>baseModel(chargeDeviceName(name))===baseModel(entered));
  if(!hits.length&&brand==='motorola'&&baseModel(entered)==='G35')
    hits=entries.filter(([name])=>baseModel(name)==='G35 5G');
  if(!hits.length&&networkModel(entered)?.[2]==='4G') {
    const stem=networkStem(entered);
    hits=entries.filter(([name])=>baseModel(name)===stem);
    if(hits.length===1)return {name:hits[0][0]+' 4G',codes:hits[0][1]};
  }
  // O catálogo local pode estar incompleto. A consulta posterior exige uma frontal
  // do fornecedor com marca e modelo correspondentes antes de retornar preços.
  if(!hits.length&&/\d/.test(baseModel(entered))&&/^[A-Z0-9]+(?: [A-Z0-9]+){0,6}$/.test(baseModel(entered))&&baseModel(entered).length<=48)
    return {name:entered,codes:[],unverified:true};
  if(!hits.length||new Set(hits.map(([name])=>norm(name))).size!==1)return null;
  return {name:catalogModelLabel(brand,hits[0][0]),codes:modelCodes(brand,hits[0][0],hits.flatMap(([,codes])=>codes))};
}
const screenTiers=['Original informada','Super Premium','Premium','Econômica','Compatível'];
const batteryTiers=['Original informada','Premium','Compatível'];
// Regras comuns ao catálogo Zakka, à busca e à confirmação do produto X3.
const partnerKeys={
  screen:new Set(['Original informada']),battery:new Set(['Original informada']),
  charge:new Set(['conector-original','subplaca-original'])
};
function partAllowed(o,kind) {
  if(o.source==='Maxcell')return true;
  if(o.source!=='Zakka Cell'&&o.source!=='X3 Distribuidora')return false;
  return partnerKeys[kind].has(kind==='charge'?(o.connectorOriginal?'conector-original':o.kind):o.tier);
}
const quoteReady=option=>option.available&&!option.versionUnconfirmed&&Number.isFinite(option.price);
// Fichas do fabricante por modelo comercial. A tecnologia nunca é inferida pela faixa de preço.
const verifiedFactoryDisplays={
  samsung: [
    [['S20 FE','S20 FE 4G'],'OLED','Super AMOLED','https://news.samsung.com/br/samsung-apresenta-galaxy-s20-fe-no-brasil'],
    [['S20 FE 5G'],'OLED','Super AMOLED','https://www.samsung.com/ie/business/smartphones/galaxy-s/galaxy-s20-fe-sm-g781-5g-sm-g781bzwdeua/'],
    [['A06','A06 4G'],'LCD','PLS LCD','https://www.samsung.com/br/smartphones/galaxy-a/galaxy-a06-light-green-128gb-sm-a065mlggzto/'],
    [['A06 5G'],'LCD','PLS LCD','https://www.samsung.com/ae/smartphones/galaxy-a/galaxy-a06-5g-black-128gb-sm-a066ezkvmea/'],
    [['A07','A07 4G'],'LCD','PLS LCD','https://www.samsung.com/br/smartphones/galaxy-a/galaxy-a07-green-128gb-sm-a075mzggzto/'],
    [['A07 5G'],'LCD','PLS LCD','https://www.samsung.com/br/smartphones/galaxy-a/galaxy-a07-5g-black-128gb-sm-a076mzkbzto/'],
    [['A13','A13 4G'],'LCD','PLS LCD','https://www.samsung.com/ie/business/smartphones/galaxy-a/galaxy-a13-black-64gb-sm-a135fzkveub/'],
    [['A13 5G'],'LCD','PLS LCD','https://www.samsung.com/ph/smartphones/galaxy-a/galaxy-a13-5g-awesome-black-128gb-sm-a136bzkhphl/'],
    [['A14','A14 4G'],'LCD','PLS LCD','https://www.samsung.com/ae/business/smartphones/galaxy-a/galaxy-a14-blackmist-128gb-sm-a145pzkhmea/'],
    [['A14 5G'],'LCD','PLS LCD','https://www.samsung.com/pt/business/smartphones/galaxy-a/galaxy-a14-5g-galaxy-a14-5g-sm-a146plggeub/'],
    [['A15','A15 4G','A15 5G'],'OLED','Super AMOLED','https://news.samsung.com/br/poderosos-nas-maos-e-economicos-no-bolso-samsung-apresenta-novos-integrantes-da-familia-galaxy-a-no-brasil'],
    [['A16','A16 4G'],'OLED','Super AMOLED','https://shop.samsung.com/br/galaxy-a16/p'],
    [['A16 5G'],'OLED','Super AMOLED','https://shop.samsung.com/br/galaxy-a16-5g/p'],
    [['A17','A17 4G'],'OLED','Super AMOLED','https://www.samsung.com/br/smartphones/galaxy-a/galaxy-a17-black-128gb-sm-a175fzkfzto/'],
    [['A17 5G'],'OLED','Super AMOLED','https://www.samsung.com/br/smartphones/galaxy-a/galaxy-a17-5g-gray-128gb-sm-a176bzaozto/'],
    [['A25','A25 5G'],'OLED','Super AMOLED','https://shop.samsung.com/br/galaxy-a25/p'],
    [['A34','A34 5G','A54','A54 5G'],'OLED','Super AMOLED','https://news.samsung.com/br/samsung-galaxy-a54-5g-e-galaxy-a34-5g-experiencias-incriveis-para-todos'],
    [['A35','A35 5G'],'OLED','Super AMOLED','https://shop.samsung.com/br/galaxy-a35-256gb/p'],
    [['A55','A55 5G'],'OLED','Super AMOLED','https://shop.samsung.com/br/galaxy-a55-256gb/p']
  ],
  motorola:[
    [['G15'],'LCD','IPS LCD','https://www.motorola.com.br/smartphone-moto-g15-128-gb/p/'],
    [['G34','G34 5G'],'LCD','IPS LCD','https://www.motorola.com.br/moto-g34-5g-128-gb/p'],
    [['G35','G35 5G'],'LCD','IPS LCD','https://www.motorola.com.br/smartphone-moto-g35-5g-128gb/p'],
    [['G52'],'OLED','pOLED','https://www.motorola.com.br/smartphone-moto-g52/p?idsku=1340'],
    [['G54','G54 5G'],'LCD','IPS LCD','https://www.motorola.com.br/smartphone-moto-g54-5g/p'],
    [['G84','G84 5G'],'OLED','pOLED','https://www.motorola.com.br/smartphone-moto-g84-5g/p']
  ],
  apple:[
    [['IPHONE 11'],'LCD','IPS LCD','https://support.apple.com/pt-br/111865'],
    [['IPHONE XR'],'LCD','IPS LCD','https://support.apple.com/pt-br/111868'],
    [['IPHONE SE 2','IPHONE SE 2020'],'LCD','IPS LCD','https://support.apple.com/pt-br/111882'],
    [['IPHONE SE 3','IPHONE SE 2022'],'LCD','IPS LCD','https://support.apple.com/pt-br/111866']
  ]
};
export function factoryScreenFor(brand,model) {
  const name=baseModel(model);
  const known=verifiedFactoryDisplays[brand]?.find(entry=>entry[0].includes(name));
  if(known) {
    const [,family,label,sourceUrl]=known;
    return {family,label,sourceUrl};
  }
  if(brand==='apple'&&/^IPHONE (?:X|XS(?: MAX)?|11 PRO(?: MAX)?|1[2-7](?:E| MINI| PLUS| PRO(?: MAX)?)?|AIR)$/.test(name))
    return {family:'OLED',label:'OLED',sourceUrl:'https://support.apple.com/pt-br/109039'};
  return null;
}
function advertisedScreen(description) {
  const d=norm(description);
  const oled=d.match(/\b(SUPER AMOLED|DYNAMIC AMOLED|AMOLED|P ?OLED|SOFT OLED|HARD OLED|OLED)\b/)?.[1];
  const lcd=d.match(/\b(INCELL|IN CELL|IPS LCD|PLS LCD|TFT LCD|LCD|IPS|PLS|TFT)\b/)?.[1];
  if(oled&&lcd)return {conflicting:true};
  if(oled)return {family:'OLED',label:/^P ?OLED$/.test(oled)?'pOLED':oled};
  if(lcd)return {family:'LCD',label:/^IN ?CELL$/.test(lcd)?'Incell (LCD)':lcd};
  return null;
}
export function screenFrameStatus(option) {
  const d=norm(option.description||'');
  if(/\b(?:SEM ARO|S A|SARO|WITHOUT FRAME)\b/.test(d))return 'without';
  if(option.frame===true||/\b(?:COM ARO|C A|CA|WITH FRAME)\b/.test(d))return 'with';
  return 'unknown';
}
function screenCharacteristics(description,withFrame=false) {
  const text=norm(description);
  const frame=/\b(?:SEM ARO|S A|SARO)\b/.test(text)?'without':
    withFrame||/\b(?:COM ARO|C A|CA)\b/.test(text)?'with':null;
  const variant=text.match(/\b(?:ARO|VARIANTE) ([PG])\b/)?.[1]||null;
  return {technology:advertisedScreen(text)?.family||null,frame,variant};
}
function compareScreenReference(option,reference) {
  if(reference.versionUnconfirmed)return 'version';
  if(option.versionUnconfirmed)return 'compatibility';
  const part=screenCharacteristics(option.description||option.label||'',option.frame);
  const other=reference.screenSpec||screenCharacteristics(reference.title||'');
  const colors=screenColors({description:reference.title});
  const color=option.color||screenColors(option)[0];
  if(colors.length&&color&&!colors.includes(color))return 'color';
  if(colors.length&&!color)return 'unspecified-color';
  if(part.frame&&other.frame&&part.frame!==other.frame)return 'frame';
  if(part.technology&&other.technology&&part.technology!==other.technology)return 'technology';
  if(part.variant!==other.variant&&(part.variant||other.variant))return 'variant';
  if(reference.quality&&reference.quality!==option.tier)return 'quality';
  if(nationalOnly(option))return 'unspecified';
  return reference.quality===option.tier&&part.frame&&other.frame&&part.technology&&other.technology?'match':'unspecified';
}
export function screenMarketSelection(option,references) {
  const fits=references.map((reference,index)=>({index,fit:compareScreenReference(option,reference)}));
  return fits.find(item=>item.fit==='match'&&!references[item.index].startingAt&&!references[item.index].initialOffer)||
    fits.find(item=>item.fit==='match')||
    fits.find(item=>item.fit==='unspecified'&&references[item.index].quality===option.tier)||
    fits.find(item=>item.fit==='unspecified')||
    fits.find(item=>!references[item.index].versionUnconfirmed&&references[item.index].quality===option.tier)||
    fits.find(item=>!references[item.index].versionUnconfirmed)||fits[0];
}
function matchingScreenPrice(option,offers) {
  const references=consertoReferences(offers,null);
  const match=screenMarketSelection(option,references);
  return match?.fit==='match'?references[match.index].price:null;
}
export function supplierPriority(source) {
  return ['Maxcell','Zakka Cell','X3 Distribuidora','Mercado Livre'].indexOf(source) < 0 ? 4 :
    ['Maxcell','Zakka Cell','X3 Distribuidora','Mercado Livre'].indexOf(source);
}
const partnerFreight=60;
const fixedFreight=source=>source==='Maxcell'?20:
  source==='Zakka Cell'||source==='X3 Distribuidora'?partnerFreight:0;
const addFreight=(amount,freight)=>Math.round((amount+freight)*100)/100;
const purchaseTotal=option=>Number.isFinite(option.cost)?
  addFreight(option.cost,fixedFreight(option.source)):Infinity;

// Preserve o custo de catálogo. A tabela da Maxcell já contempla a logística local.
// O frete dos parceiros entra uma vez, depois da margem, sem alterar preços de mercado.
export function priceWithFreight(option) {
  if(option.serviceOnly)return option;
  const freight=fixedFreight(option.source);
  if(!freight||!Number.isFinite(option.cost)||option.cost<=0||option.referenceOnly||
    Number.isFinite(option.deliveredCost))return option;
  const priced={...option,deliveredCost:purchaseTotal(option)};
  if(option.source==='Maxcell'||option.kind==='conector')return priced;
  const total=value=>Number.isFinite(value)&&value>0?addFreight(value,freight):value;
  for(const field of ['price','referencePrice'])if(field in option)priced[field]=total(option[field]);
  if(option.referenceRange) {
    const {min,max}=option.referenceRange;
    priced.referenceRange={min:total(min),max:total(max)};
  }
  return priced;
}
export function comparePartSources(a,b) {
  return purchaseTotal(a)-purchaseTotal(b)||supplierPriority(a.source)-supplierPriority(b.source)||
    Number(!!a.shared)-Number(!!b.shared)||Number(!!b.frame)-Number(!!a.frame)||0;
}
// Apenas cores normalizadas podem sair no orçamento. Os rótulos livres e os
// códigos de catálogo ficam no painel, inclusive quando várias cores têm o mesmo preço.
const colorAliases={
  PRETO:'Preto',PRETA:'Preto',BLACK:'Preto',BRANCO:'Branco',BRANCA:'Branco',WHITE:'Branco',
  PRATA:'Prata',SILVER:'Prata',DOURADO:'Dourado',DOURADA:'Dourado',GOLD:'Dourado',
  AZUL:'Azul',BLUE:'Azul','AZUL CLARO':'Azul claro','AZUL ESCURO':'Azul escuro',
  'AZUL MARINHO':'Azul marinho','AZUL CELESTE':'Azul celeste',VERDE:'Verde',GREEN:'Verde',
  'VERDE CLARO':'Verde claro','VERDE ESCURO':'Verde escuro','VERDE MENTA':'Verde menta',
  ROXO:'Roxo',ROXA:'Roxo',PURPLE:'Roxo',LILAS:'Lilás',LAVANDA:'Lavanda',VIOLETA:'Violeta',
  ROSA:'Rosa',PINK:'Rosa',ROSE:'Rosé',VERMELHO:'Vermelho',VERMELHA:'Vermelho',RED:'Vermelho',
  AMARELO:'Amarelo',AMARELA:'Amarelo',YELLOW:'Amarelo',CINZA:'Cinza',GRAFITE:'Grafite',
  CREME:'Creme',BEGE:'Bege',LARANJA:'Laranja',BORDO:'Bordô',TITANIO:'Titânio',CORAL:'Coral'
};
const colorWord=new RegExp('\\b('+Object.keys(colorAliases).sort((a,b)=>b.length-a.length).join('|')+')\\b','g');
export function screenColors(o) {
  const labels=(o.supplierVariants||[]).map(v=>norm(v).replace(/^CORES? |^COR /,''));
  const names=labels.length?labels:(norm(o.description||'').match(colorWord)||[]);
  if(!labels.length&&new Set(names).size>1)return [];
  return [...new Set(names.map(name=>colorAliases[name]).filter(Boolean))];
}
const screenLines=['Original','Super Premium','Premium','Econômica'];
const screenLine=o=>o.tier==='Original informada'?'Original':o.tier==='Compatível'?'Econômica':o.tier;
const nationalOnly=o=>!!o.label?.startsWith('Nacional informada');
const cityRank=city=>city==='Bebedouro'?0:city==='Barretos'?1:2;
const screenOrder=(a,b)=>purchaseTotal(a)-purchaseTotal(b)||supplierPriority(a.source)-supplierPriority(b.source)||
  cityRank(a.selectedCity)-cityRank(b.selectedCity)||Number(!!a.shared)-Number(!!b.shared)||
  Number(!!b.frame)-Number(!!a.frame)||a.price-b.price||String(a.code||'').localeCompare(String(b.code||''));
const screenReady=o=>quoteReady(o)&&o.price>0&&Number.isFinite(o.cost)&&o.cost>0&&!o.pending&&!o.marking&&!o.referenceOnly;
export function screenGroups(options,brand,model,partnersOnly=false) {
  const factory=factoryScreenFor(brand,model), groups=new Map();
  options.forEach((o,index)=>{
    if(!partAllowed(o,'screen')||!screenReady(o)||!screenLines.includes(screenLine(o)))return;
    if(partnersOnly&&!['Zakka Cell','X3 Distribuidora'].includes(o.source))return;
    const tech=advertisedScreen(o.description||o.label||'');
    if(tech?.conflicting||o.tier==='Original informada'&&factory&&tech&&tech.family!==factory.family)return;
    const line=screenLine(o),frameStatus=screenFrameStatus(o);
    const size=screenCharacteristics(o.description||'',o.frame).variant||'';
    const technology=tech?.family||'';
    if(!groups.has(line))groups.set(line,[]);
    const colors=screenColors(o);
    for(const color of colors.length?colors:[''])
      groups.get(line).push({index,color,frameStatus,technology,size});
  });
  return screenLines.filter(line=>groups.has(line)).map(line=>{
    const pool=groups.get(line), best=new Map();
    const order=(a,b)=>screenOrder(options[a.index],options[b.index])||
      Number(b.frameStatus==='with')-Number(a.frameStatus==='with')||a.color.localeCompare(b.color,'pt-BR');
    for(const v of pool) {
      const key=[v.frameStatus,v.size,v.technology,v.color].join('|');
      if(!best.has(key))best.set(key,[]);
      best.get(key).push(v);
    }
    const variants=[...best.values()].map(list=>{
      list.sort(order);
      return {...list[0],matches:list.map(v=>v.index)};
    }).sort(order);
    // Um item de cor desconhecida não comprova estoque de nenhuma cor.
    // Se não oferece economia nem outra montagem, basta exibir as cores conhecidas.
    const visible=variants.filter(v=>v.color||!variants.some(x=>x.color&&x.frameStatus===v.frameStatus&&
      x.size===v.size&&x.technology===v.technology&&nationalOnly(options[x.index])===nationalOnly(options[v.index])&&
      purchaseTotal(options[x.index])<=purchaseTotal(options[v.index])));
    return {line,variants:visible};
  }).filter(g=>g.variants.length);
}
export function customerScreenChoices(options,brand,model) {
  return screenGroups(options,brand,model).map(g=>options[g.variants[0].index]);
}
// Uma escolha por qualidade ou tipo de peça, preservando as marcações de placa.
export function serviceGroups(options,kind) {
  const groups=new Map();
  options.forEach((o,i)=>{
    if(o.source&&!o.referenceOnly&&!partAllowed(o,kind))return;
    const key=kind==='battery'?o.tier:[o.kind,o.connectorOriginal?'original':'',o.marking||'',o.pulled?'retirada':''].join('|');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i);
  });
  const ready=o=>quoteReady(o)&&o.price>0&&!o.pending&&(o.serviceOnly||Number.isFinite(o.cost)&&o.cost>0);
  const result=[];
  for(const indexes of groups.values()){
    const available=indexes.filter(i=>ready(options[i]));
    if(available.length)result.push(available.sort((a,b)=>comparePartSources(options[a],options[b])));
    else result.push([indexes.sort((a,b)=>Number(!!options[b].available)-Number(!!options[a].available)||
      Number(!!options[a].versionUnconfirmed)-Number(!!options[b].versionUnconfirmed)||comparePartSources(options[a],options[b]))[0]]);
  }
  const rank=o=>kind==='battery'?batteryTiers.indexOf(o.tier):
    o.kind==='conector'?(o.connectorOriginal?0:1):o.kind==='subplaca-original'?2:3;
  // O estoque desempata dentro do mesmo reparo. A troca do conector vem
  // antes das subplacas mesmo quando há só um valor inicial ou uma faixa.
  function stage(o) {
    if(kind!=='charge')return ready(o)?0:1;
    if(o.kind!=='conector')return ready(o)?4:5;
    if(ready(o))return 0;
    if(o.startingPrice||o.serviceRange)return 1;
    return o.referenceRange||o.referencePrice?2:3;
  }
  return result.sort(([a],[b])=>stage(options[a])-stage(options[b])||rank(options[a])-rank(options[b]));
}
function customerServiceChoices(options,kind) {
  const choices=serviceGroups(options,kind).map(([first])=>options[first]);
  if(kind!=='charge')return choices;
  // Um único serviço e uma oferta por tipo e versão, sem duplicar o reparo.
  return choices.filter((o,index)=>o.kind!=='conector'||index===0);
}
export function assessAdminParts(options,kind,brand,model) {
  const factoryScreen=kind==='screen'?factoryScreenFor(brand,model):null;
  const tiers=kind==='screen'?['Original informada','Super Premium','Premium','Econômica','Compatível']:
    kind==='battery'?batteryTiers:['Conector','Original informada','Paralela'];
  const grade=option=>tiers.includes(option.tier)?tiers.indexOf(option.tier):tiers.length;
  const canRecommend=option=>quoteReady(option)&&!option.pending&&!option.marking&&!option.pulled;
  const order=(a,b)=>grade(a)-grade(b)||(kind==='screen'?screenOrder(a,b):comparePartSources(a,b));
  const assessed=options.map(option=>{
    const qualityPriority=grade(option)<tiers.length?grade(option)+1:null;
    const assessedPart={...option,qualityPriority};
    if((option.tier==='Original informada'||option.connectorOriginal)&&originalNational(option.description))
      assessedPart.originalNational=true;
    if(kind!=='screen')return assessedPart;
    const part=advertisedScreen(option.description||option.label||'');
    return {...assessedPart,colors:screenColors(option),frameStatus:screenFrameStatus(option),
      size:screenCharacteristics(option.description||'',option.frame).variant||'',technology:part?.family||'',screenTechnology:part?.label||null,
      technologyFit:part?.conflicting?'conflicting':!part||!factoryScreen?'unknown':
        part.family===factoryScreen.family?'same':'different'};
  });
  const choose=pool=>pool.filter(canRecommend).sort(order)[0];
  const best=kind==='charge'?null:choose(kind==='screen'?assessed.filter(option=>
    option.technologyFit==='same'||option.technologyFit==='unknown'&&option.tier==='Original informada'):assessed);
  const connector=kind==='charge'?assessed.find(o=>o.kind==='conector'&&o.serviceOnly)||choose(assessed.filter(option=>option.kind==='conector'&&option.connectorOriginal))||
    choose(assessed.filter(option=>option.kind==='conector')):null;
  const board=kind==='charge'?choose(assessed.filter(option=>option.kind?.startsWith('subplaca-'))):null;
  for(const option of assessed) {
    if(option===best)option.recommendation='best';
    else if(option===connector)option.recommendation='connector';
    else if(option===board)option.recommendation='board';
    else if(canRecommend(option)&&(kind!=='screen'||option.technologyFit==='same'||
      option.technologyFit==='different'&&(option.tier!=='Original informada'||nationalOnly(option))||
      option.technologyFit==='unknown'&&option.tier==='Original informada'))option.recommendation='alternative';
    else option.recommendation='review';
  }
  if(kind==='screen') {
    const selections=screenGroups(assessed,brand,model);
    const visible=new Set(selections.flatMap(g=>g.variants.map(v=>v.index)));
    assessed.forEach((o,i)=>{o.customerVisible=visible.has(i);});
    return {options:assessed,screenGroups:selections,partnerGroups:screenGroups(assessed,brand,model,true),
      partGuide:{factoryScreen,hasBest:!!best}};
  }
  return {options:assessed,serviceGroups:serviceGroups(assessed,kind),partGuide:{factoryScreen,hasBest:!!best}};
}
const qualityOrder=['Conector','Original informada','Super Premium','Premium','Econômica','Compatível','Paralela'];
const qualityRank=tier=>qualityOrder.includes(tier)?qualityOrder.indexOf(tier):qualityOrder.length;
const quotedPriceOrder=(a,b)=>qualityRank(a.tier)-qualityRank(b.tier)||
  ((a.price??Infinity)-(b.price??Infinity))||0;
const quoteOrder=(a,b)=>Number(quoteReady(b))-Number(quoteReady(a))||
  Number(b.available)-Number(a.available)||Number(a.versionUnconfirmed)-Number(b.versionUnconfirmed)||
  quotedPriceOrder(a,b);
const stocked=row=>row.stock>0||!!row.branches?.length;
function supplierRowOrder(a,b) {
  return Number(stocked(b)&&!b.version.unconfirmed)-Number(stocked(a)&&!a.version.unconfirmed)||
    Number(stocked(b))-Number(stocked(a))||Number(a.version.unconfirmed)-Number(b.version.unconfirmed)||
    Number(!!a.version.conflicting)-Number(!!b.version.conflicting)||
    a.cost-b.cost||Number(!!a.shared)-Number(!!b.shared);
}
async function addMaxBranchStock(rows, classify, tiers) {
  const candidates=[];
  for(const tier of tiers) {
    const group=rows.filter(row=>classify(row)===tier);
    const least=Math.min(...group.filter(row=>row.stock>0&&!row.version.unconfirmed).map(row=>row.cost));
    candidates.push(...group.filter(row=>row.stock===0&&row.stockPath&&row.cost<least)
      .sort(supplierRowOrder).slice(0,2));
  }
  await Promise.all(candidates.map(async row=>{row.branches=await supplierBranchStock(row);}));
}
// A consulta direta da filial prevalece sobre o detalhe. Depósito e Barretos
// são o mesmo estoque. Nunca somar os dois saldos.
const maxCity=city=>['DEPOSITO','BARRETOS'].includes(norm(city))?'Barretos':
  norm(city)==='BEBEDOURO'?'Bebedouro':city.trim();
export function maxScreenRows(results) {
  const byCode=new Map();
  for(const {city:rawCity,html} of results)for(const row of parseRows(html,true)) {
    const city=maxCity(rawCity);
    const key=row.code+'|'+row.description;
    if(!byCode.has(key))byCode.set(key,{...row,locations:[]});
    const entry=byCode.get(key);
    entry.stockPath ||= row.stockPath;
    if(!entry.locations.some(x=>x.city===city))
      entry.locations.push({city,quantity:row.stock,cost:row.cost});
  }
  return [...byCode.values()];
}
export async function loadMaxScreenStock(rows) {
  const lookup=new Map();
  for(const row of [...rows].sort((a,b)=>Number(a.version.unconfirmed)-Number(b.version.unconfirmed)||
    Number(a.locations.some(x=>x.quantity>0))-Number(b.locations.some(x=>x.quantity>0))||a.cost-b.cost)) {
    if(row.stockPath&&!lookup.has(row.code)&&lookup.size<12)
      lookup.set(row.code,supplierLocations(row));
  }
  await Promise.all(rows.map(async row=>{
    const extra=await lookup.get(row.code);
    row.otherStockChecked=!!extra?.length;
    for(const location of (extra||[]).map(x=>({...x,city:maxCity(x.city)}))) {
      if(!row.locations.some(x=>norm(x.city)===norm(location.city)))
        row.locations.push({...location,cost:row.cost});
    }
    row.locations.sort((a,b)=>cityRank(a.city)-cityRank(b.city)||a.city.localeCompare(b.city,'pt-BR'));
    const stockedHere=row.locations.filter(x=>x.quantity>0);
    row.stock=stockedHere.reduce((sum,x)=>sum+x.quantity,0);
    row.branches=stockedHere.map(x=>x.city);
    row.remoteOnly=!!row.stock&&stockedHere.every(x=>cityRank(x.city)>1);
    const best=stockedHere.slice().sort((a,b)=>a.cost-b.cost||cityRank(a.city)-cityRank(b.city))[0];
    if(best){row.cost=best.cost;row.selectedCity=best.city;}
  }));
}
function mergeSupplierQuotes(options,fallback,priceFor,admin,keepScreenTechnologies=false) {
  const tiers=new Set();
  for(const item of fallback) {
    const key=keepScreenTechnologies?item.sourceUrl||item.code:item.key;
    if(tiers.has(key))continue;
    const financials=priceFor(item);
    if(!admin&&!Number.isFinite(financials.price))continue;
    if(!admin) {
      if(options.some(option=>option.tier===item.tier&&quoteReady(option)))continue;
      for(let i=options.length-1;i>=0;i--)if(options[i].tier===item.tier)options.splice(i,1);
    }
    options.push({...item,...financials,available:true,versionUnconfirmed:false});
    tiers.add(key);
  }
}
async function review(env, brand, entered, origin, admin, catalogOnly=false) {
  const context={rows:[]},device=await canonicalModel(env,brand,entered,origin,context);if(!device)return {state:'model-unverified',options:[]};
  const model=device.name;
  const stem=networkStem(model), base=stem||matchModel(brand,model);
  const search=stem||(brand==='motorola'?'MOTO '+base:base);
  const codes=[...new Set(device.codes.map(hardwareStem).filter(Boolean))].slice(0,3);
  const marketUrl=MARKET+'troca-de-tela-'+slugFor(brand,model);
  const up=admin&&!catalogOnly?upMarket(brand,model,device.codes,'tela'):null;
  const zakkaPromise=zakkaSupplier('screen',brand,model,device.codes,context.rows);
  const [suppliers,market]=await Promise.all([
    Promise.allSettled([...new Set([search,...codes])].flatMap(term=>
      [['Bebedouro',SUPPLIER],['Barretos',BARRETOS]].map(async ([city,endpoint])=>
        ({city,html:await supplierPage(brand,term,endpoint)})))),
    publicPage(marketUrl).then(value=>({status:'fulfilled',value}),reason=>({status:'rejected',reason}))
  ]);
  const rows=maxScreenRows(suppliers.filter(r=>r.status==='fulfilled').map(r=>r.value));
  const offers=market.status==='fulfilled'?parseMarket(market.value,brand,model):[];
  const matches=rows.map(r=>({...r,source:'Maxcell',version:supplierMatch(brand,model,r.description,device.codes),shared:sharedModels(r.description,base)}))
    .filter(r=>{
      if(!isScreenPart(r.description)||!matchesModel(r.version.description,base,device.codes,true))return false;
      if(BRANDS[brand][1].test(r.description))return true;
      return codes.some(code=>hasHardware(r.description.split(' '),code))&&
        !Object.values(BRANDS).some(([,pattern])=>pattern.test(r.description));
    });
  const fallbackPromise=x3Fallback('screen',brand,model,device.codes,context.rows,admin);
  await loadMaxScreenStock(matches);
  const options=[];
  for(const tier of screenTiers) {
    const group=matches.filter(r=>tierFor(r)===tier).sort((a,b)=>supplierRowOrder(a,b)||
      Number(/\bFRONTAL\b/.test(b.description))-Number(/\bFRONTAL\b/.test(a.description))||
      Number(variantFor(b)==='Premium OLED')-Number(variantFor(a)==='Premium OLED')||
      Number(hasScreenFrame(b.description))-Number(hasScreenFrame(a.description))||a.cost-b.cost);
    for(const row of group) {
      const variant=variantFor(row);
      const reference=matchingReference(tier,offers);
      const equivalent=matchingScreenPrice({tier,description:row.description,versionUnconfirmed:row.version.unconfirmed},offers);
      const estimate=suggestedPrice(row.cost,equivalent)??suggestedPrice(row.cost);
      const price=!row.version.unconfirmed&&(stocked(row)||!admin)?estimate:null;
      const label=variant==='Premium OLED'&&/\bAMOLED\b/.test(row.description)?'Premium AMOLED':variant;
      options.push({tier,...(label!==tier?{label}:{}),price,available:stocked(row),frame:hasScreenFrame(row.description),
        shared:row.version.unconfirmed||row.version.shared||row.shared,versionUnconfirmed:row.version.unconfirmed,
        ...(admin&&price===null&&Number.isFinite(estimate)?{referencePrice:estimate}:{}),
        cost:row.cost,reference,code:row.code,description:row.description,source:'Maxcell',branches:row.branches,imageUrl:row.imageUrl,
        locations:row.locations,remoteOnly:row.remoteOnly,selectedCity:row.selectedCity,otherStockChecked:row.otherStockChecked});
    }
  }
  const fallback=await fallbackPromise;
  mergeSupplierQuotes(options,fallback,item=>{
    const reference=matchingReference(item.tier,offers);
    return {reference,price:suggestedPrice(item.cost,matchingScreenPrice(item,offers))??suggestedPrice(item.cost)};
  },admin,admin);
  for(const item of await zakkaPromise) {
    const reference=matchingReference(item.tier,offers);
    const estimate=suggestedPrice(item.cost,matchingScreenPrice(item,offers))??suggestedPrice(item.cost);
    options.push({...item,reference,price:item.versionUnconfirmed?null:estimate,
      ...(item.versionUnconfirmed&&Number.isFinite(estimate)?{referencePrice:estimate}:{})});
  }
  const mercado=admin&&!options.some(quoteReady)?marketComparison(env,'screen',brand,model,device.codes,context.rows):null;
  const marketSummary=admin&&!catalogOnly?await screenBatteryMarketSummary(await up,offers,marketUrl,
    market.status==='fulfilled',brand,model,'tela'):{};
  if(admin)marketSummary.mercadoLivre=mercado?await mercado:{state:'not-needed'};
  if(!options.length&&suppliers.every(result=>result.status==='rejected')){
    const reason=String(suppliers[0].reason?.message||'network');
    const detail=/^(?:http-\d{3}|timeout|network|blocked)$/.test(reason)?reason:'network';
    return {state:'supplier-unavailable',detail,options:[],...marketSummary};
  }
  if(!options.some(quoteReady)&&offers.length) {
    const referencePrice=Math.min(...offers.map(o=>o.price));
    options.push({tier:'Referência de serviço',label:'Referência de serviço',referenceOnly:true,
      referencePrice,price:null,available:false,pending:true,frame:false,source:'Conserto Mania',sourceUrl:marketUrl});
  }
  options.sort(quoteOrder);
  if(!admin) {
    options.splice(3);
    options.sort((a,b)=>quotedPriceOrder(a,b)||screenTiers.indexOf(a.tier)-screenTiers.indexOf(b.tier));
  }
  const marketStatus=options.some(o=>o.reference!==null)?'matched':market.status==='fulfilled'?'no-match':'unavailable';
  return {state:options.length?'ok':'no-verified-options',model,options,marketStatus,...marketSummary,
    checkedAt:new Date().toISOString(),marketUrl:offers.length?marketUrl:null};
}
// Valores de referência da loja. Ajuste aqui quando o custo de serviço mudar.
// Classificação comercial da Rafcell, aproximada por família e modelo.
// Linhas comerciais variam por geração. Modelos não reconhecidos exigem avaliação.
export function batteryDeviceTier(brand,model) {
  const raw=norm(model);
  if(/(?:^| )(?:PAD|TABLET|WATCH|TV|CHROMEBOOK|BOX|BUDS)(?: |$)/.test(raw)||String(model).includes('/'))return null;
  let m=baseModel(batteryDescription(model));
  const prefixes={realme:'REALME',honor:'HONOR',infinix:'INFINIX',tecno:'TECNO',oppo:'OPPO',vivo:'VIVO',nokia:'NOKIA',lg:'LG',huawei:'HUAWEI',google:'GOOGLE',asus:'ASUS'};
  if(prefixes[brand])m=m.replace(new RegExp('^'+prefixes[brand]+' '),'');
  const stem=m.replace(/ (?:4G|5G)$/,'');
  const exact={
    'samsung:A05':'basico','samsung:A05S':'basico','samsung:A14':'basico','samsung:A15':'basico','samsung:A16':'basico','samsung:A17':'basico',
    'samsung:A24':'intermediario','samsung:A25':'intermediario','samsung:A34':'intermediario','samsung:A35':'intermediario','samsung:A54':'intermediario','samsung:A55':'intermediario','samsung:A56':'intermediario',
    'samsung:S23 FE':'avancado','samsung:S24':'avancado','samsung:S24 PLUS':'avancado','samsung:S24 ULTRA':'avancado',
    'motorola:G15':'basico','motorola:G20':'basico','motorola:G34':'intermediario','motorola:ONE FUSION':'intermediario','motorola:G54':'intermediario','motorola:G84':'intermediario',
    'apple:IPHONE 13':'avancado','apple:IPHONE 14':'avancado','apple:IPHONE 15':'avancado'
  };
  const key=brand+':'+stem;
  if(Object.hasOwn(exact,key))return exact[key];
  if(brand==='samsung') {
    if(/^(?:A\d CORE|A[01]\d[A-Z]?|M[01]\d[A-Z]?|J[0-6]\d?[A-Z]?)(?: |$)/.test(m))return 'basico';
    if(/^(?:S\d{1,2}|A9\d|NOTE \d{1,2}|Z (?:FOLD|FLIP) ?\d*|W\d+)(?: |$)/.test(m))return 'avancado';
    if(/^(?:A[2-8]\d[A-Z]?|A[89]S|C\d{1,2}|M[2-9]\d[A-Z]?|F[2-9]\d[A-Z]?|J[7-9]\d?[A-Z]?)(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='motorola') {
    if(/^E\d{1,2}[A-Z]?(?: |$)/.test(m)||/^G(?:0?[1-9]|1\d)[A-Z]?(?: |$)/.test(m))return 'basico';
    if(/^(?:RAZR(?: |$)|EDGE(?: \d{1,2})? (?:PRO|ULTRA)(?: |$)|EDGE PLUS(?: |$))/.test(m))return 'avancado';
    if(/^(?:G\d{2,3}[A-Z]?|EDGE \d{1,2}(?: (?:NEO|FUSION))?)(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='apple') {
    if(/^IPHONE (?:SE(?: |$)|\d{2}E(?: |$)|[6-8]S?(?: |$))/.test(m))return 'intermediario';
    if(/^IPHONE (?:X(?:R|S)?|AIR|1[0-9]|[2-9][0-9])(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='poco') {
    if(/^C\d{1,2}(?: |$)/.test(m))return 'basico';
    if(/^[MX]\d{1,2}(?: |$)/.test(m))return 'intermediario';
    if(/^F\d{1,2}(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='xiaomi / redmi') {
    if(/\bREDMI\b/.test(raw)) {
      if(/^(?:A\d{1,2}[AC]?|\d{1,2}[AC])(?: |$)/.test(m))return 'basico';
      if(/^(?:NOTE \d{1,2}|\d{1,2}[A-Z]?)(?: |$)/.test(m))return 'intermediario';
      if(/^(?:K\d{1,2}|TURBO \d)(?: |$)/.test(m))return 'avancado';
    }
    if(/^(?:XIAOMI|MI) \d{1,2}(?: |$)/.test(raw)&&!/\b(?:LITE|T|T PRO)\b/.test(raw))return 'avancado';
    if(/^(?:XIAOMI|MI) (?:\d{1,2}T|A\d|MAX|LITE)(?: |$)/.test(raw))return 'intermediario';
  }
  if(brand==='realme') {
    if(/^C\d{1,3}[A-Z]?(?: |$)/.test(m))return 'basico';
    if(/^GT(?: |$)/.test(m))return 'avancado';
    if(/^(?:NARZO \d{2}[A-Z]?|\d{1,2}[A-Z]?)(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='honor') {
    if(/^X[5-6](?:[A-Z])?(?: |$)/.test(m))return 'basico';
    if(/^MAGIC \d(?: |$)/.test(m))return 'avancado';
    if(/^(?:X[7-9][A-Z]?|\d{2,3})(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='infinix') {
    if(/^(?:HOT|SMART) \d{1,2}(?:[A-Z])?(?: |$)/.test(m))return 'basico';
    if(/^GT \d{1,2}(?: |$)/.test(m))return 'avancado';
    if(/^(?:NOTE|ZERO) \d{1,2}(?:[A-Z])?(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='tecno') {
    if(/^(?:SPARK GO|SPARK \d{1,2}|POP \d{1,2})(?: |$)/.test(m))return 'basico';
    if(/^(?:CAMON|POVA) \d{1,2}(?: |$)/.test(m))return 'intermediario';
    if(/^PHANTOM \w+(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='google') {
    if(/^PIXEL \d{1,2}A(?: |$)/.test(m))return 'intermediario';
    if(/^PIXEL (?:\d{1,2}|FOLD)(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='oppo') {
    if(/^A(?:0\d|1\d)(?: |$)/.test(m))return 'basico';
    if(/^(?:A[2-9]\d|RENO \d{1,2})(?: |$)/.test(m))return 'intermediario';
    if(/^FIND X\d{1,2}(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='vivo') {
    if(/^Y(?:0\d|1\d)(?:[A-Z])?(?: |$)/.test(m))return 'basico';
    if(/^Y\d{2,3}(?:[A-Z])?(?: |$)/.test(m))return 'intermediario';
    if(/^IQOO (?:\d{1,2}|PRO)(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='nokia') {
    if(/^(?:C\d{1,2}|[1-3](?:\.\d)?)(?: |$)/.test(m))return 'basico';
    if(/^(?:G\d{1,2}|X\d{1,2}|[4-9](?:\.\d)?)(?: |$)/.test(m))return 'intermediario';
  }
  if(brand==='lg') {
    if(/^K\d{1,2}(?: |$)/.test(m))return 'basico';
    if(/^(?:Q\d{1,2}|G\d{1,2} (?:THINQ|PRO)|VELVET)(?: |$)/.test(m))return 'intermediario';
    if(/^(?:G\d{1,2}|V\d{1,2})(?: |$)/.test(m))return 'avancado';
  }
  if(brand==='huawei') {
    if(/^Y\d{1,2}(?:[A-Z])?(?: |$)/.test(m))return 'basico';
    if(/^(?:NOVA \d{1,2}|P SMART)(?: |$)/.test(m))return 'intermediario';
    if(/^(?:P\d{2}|MATE \d{1,2})(?: |$)/.test(m))return 'avancado';
  }
  return null;
}
const batteryPricing={
  basico:{serviceFee:100,minimum:180,description:'Gama baixa. Adicional base de R$ 100. Valor mínimo com troca de R$ 180.'},
  intermediario:{serviceFee:150,description:'Gama média. Adicional base de R$ 150.'},
  avancado:{serviceFee:200,description:'Gama alta. Adicional base de R$ 200.'}
};
export function suggestedBatteryPrice(cost, reference=null, deviceTier=null) {
  if(!Number.isFinite(cost)||cost<=0||!Object.hasOwn(batteryPricing,deviceTier))return null;
  const rule=batteryPricing[deviceTier];
  return Math.max(rule.minimum||0,Math.round((cost+rule.serviceFee)*100)/100);
}
function batteryEstimateRange(cost) {
  const prices=Object.keys(batteryPricing).map(tier=>suggestedBatteryPrice(cost,null,tier)).filter(Number.isFinite);
  return prices.length?{min:Math.min(...prices),max:Math.max(...prices)}:null;
}
export function isBatteryPart(description) {
  const d=norm(description);
  return /\bBATERIA\b/.test(d)&&! /\b(CARREGADOR|CARREGADORES|FLEX|TAMPA|ADESIVO|COLA|PLACA|CONECTOR|CONEXAO|CAPA|SUPORTE|CABO|TESTADOR|KIT|PELICULA)\b/.test(d.replace(/\bCOM FLEX\b/g,''));
}
function batteryTier(description) {
  const d=norm(description);
  if(/\b(?:PREMIUM|PREM)\b/.test(d))return 'Premium';
  return declaredOriginal(d)?'Original informada':'Compatível';
}
// A Maxcell usa nomes comerciais, códigos de fábrica e listas de modelos
// compartilhados, às vezes sem escrever a marca. A identidade vem do catálogo.
function batteryDescription(value) {
  return norm(value)
    .replace(/\b([A-Z]\d{1,3})(POWER|PLAY|PLUS|PRO|LITE|NEO|ULTRA|MINI|FE)(?=[A-Z]\d|\b)/g,'$1 $2 ')
    .replace(/\b(\d{1,2})(PLUS|PRO|LITE|MINI)(?=\b)/g,'$1 $2 ')
    .replace(/([A-Z]\d{1,3})(?=[A-Z]\d{1,3}(?:\b|[A-Z]\d))/g,'$1 ')
    .replace(/\s+/g,' ').trim();
}
function hardwareStem(code) {
  const c=norm(code).replace(/^SM /,'').replace(/ /g,'');
  return c.match(/^([A-Z]\d{3}|XT\d{4}|RMX\d{4}|CPH\d{4}|M20\d{2}|Z(?:B|C|D|E|S)\d{3}[A-Z]{2})/)?.[1]||'';
}
function hasHardware(tokens,code) {
  if(!code)return false;
  return tokens.some(t=>t===code||t.startsWith(code)&&/^[A-Z0-9]{1,4}$/.test(t.slice(code.length))||
    t.startsWith('B'+code)&&/^[A-Z0-9]{0,5}$/.test(t.slice(code.length+1)));
}
function createBatteryMatcher(brand,model,codes,catalogRows,isPart=isBatteryPart) {
  const normalized=batteryDescription(model),network=networkModel(normalized),stem=network?.[1]||baseModel(normalized);
  if(!stem)return ()=>null;
  const related=catalogRows.filter(([name])=>baseModel(batteryDescription(name)).replace(/ (?:4G|5G)$/,'')===stem);
  const knownNetworks=new Set(related.map(([name])=>networkModel(name)?.[2]||'4G'));
  const target=network?.[2]||(knownNetworks.has('5G')&&knownNetworks.has('4G')?'4G':null);
  const ownCodes=codes.map(hardwareStem).filter(Boolean);
  const otherCodes=(target?related:[]).filter(([name])=>(networkModel(name)?.[2]||'4G')!==target)
    .flatMap(([,cs])=>cs.map(hardwareStem)).filter(Boolean);
  const names=new RegExp('(?:^| )'+esc(stem)+'(?= |$)','g');
  let brandCodes;
  return description=>{
    const d=batteryDescription(description);
    if(!isPart(d))return null;
    const tokens=d.split(' ');
    const ownCode=ownCodes.some(code=>hasHardware(tokens,code));
    if(!ownCode&&d.search(names)===-1)return null;
    const explicitBrand=BRANDS[brand]?.[1]?.test(d);
    if(!explicitBrand) {
      if(Object.values(BRANDS).some(([,pattern])=>pattern.test(d)))return null;
      if(!ownCode){
        brandCodes??=catalogRows.flatMap(([,cs])=>cs.map(hardwareStem)).filter(Boolean);
        if(!brandCodes.some(code=>hasHardware(tokens,code)))return null;
      }
    }
    const otherCode=otherCodes.some(code=>hasHardware(tokens,code));
    let named=false,ambiguous=false;
    for(const hit of d.matchAll(names)) {
      const rest=d.slice(hit.index+hit[0].length).trim().split(' ').filter(Boolean);
      if(modelSuffixes.has(rest[0]))continue;
      const versions=[];while(/^(?:4G|5G)$/.test(rest[0]||''))versions.push(rest.shift());
      if(target&&versions.length&&!versions.includes(target))continue;
      named=true;
      if(target&&!versions.length&&!ownCode&&(knownNetworks.size!==1||!knownNetworks.has(target)))ambiguous=true;
      else if(!versions.length&&!ownCode&&otherCode&&target)continue;
      else return {unconfirmed:false,shared:sharedModels(d,stem)};
    }
    if(named&&ambiguous&&!otherCode)return {unconfirmed:true,shared:true};
    if(ownCode&&!otherCode)return {unconfirmed:false,shared:sharedModels(d,stem)};
    return null;
  };
}
export function matchBattery(description,brand,model,codes=[],catalogRows=[],isPart=isBatteryPart) {
  return createBatteryMatcher(brand,model,codes,catalogRows,isPart)(description);
}
// Serviço opcional da loja. A remoção do aviso depende da peça, do modelo e da avaliação.
export function batteryAddonFor(brand,model) {
  if(brand!=='apple')return null;
  const m=norm(model);
  if(!/^IPHONE (?:XR|XS(?: MAX)?|SE (?:2|3|2020|2022)|AIR|(?:1[1-9]|[2-9][0-9])E?(?: PLUS| MINI| PRO MAX| PRO| MAX| E)?)$/.test(m))return null;
  return {id:'transferencia-flex',price:150,label:'Transferência do flex da bateria'};
}
// Só referências com compatibilidade documentada podem ampliar a descrição do fornecedor.
const verifiedBatteryReferences={
  BASS830:{brand:'samsung',title:/\bDEJI\b/,models:new Set(['A14','A14 4G','A14 5G']),excludedCodes:new Set(['A146P'])},
  BASS613:{brand:'samsung',title:/\b(?:ORIGINAL|ORIG)\b/,models:new Set(['A02','A04S','A12','A13','A13 4G','A21S','M12']),excludedCodes:new Set()}
};
function batteryReferenceMatch(row,brand,model,selectedCode) {
  if(!row.stockPath||!isBatteryPart(row.description))return undefined;
  const ref=new URL(row.stockPath,SUPPLIER).searchParams.get('codfornecedor')?.toUpperCase();
  const fit=Object.hasOwn(verifiedBatteryReferences,ref)?verifiedBatteryReferences[ref]:null;
  if(!fit||fit.brand!==brand||!fit.title.test(row.description)||!fit.models.has(baseModel(model)))return undefined;
  return fit.excludedCodes.has(selectedCode)?null:{unconfirmed:false,shared:true};
}
// Referências conferidas pelo código impresso na bateria e pelos modelos compatíveis.
const verifiedBatteryModels={
  JK50:{brand:'motorola',models:new Set(['E7 PLUS','E7 POWER','E40','G7 POWER','G8 POWER LITE','G9 PLAY','G10','G20','G30','G31','ONE FUSION'])},
  BA217ABY:{brand:'samsung',models:new Set(['A02','A04S','A12','A12 NACHO','A13','A13 4G','A13 5G','A21S','M12'])},
  BG781ABY:{brand:'samsung',models:new Set(['A52','A52 4G','A52S','A52S 5G','S20 FE','S20 FE 4G','S20 FE 5G'])},
  BA136:{brand:'samsung',models:new Set(['A13 5G'])}
};
function batteryModelCodes(description) {
  return [...new Set((norm(description).match(/\b(?:EB\s+B[AG]\d+[A-Z0-9]*|(?:JK|BN|BP|BLP|HB|BA|BG)\s*\d{2,6}[A-Z0-9]{0,5}|WT\s*S\s*W\d+)\b/g)||[])
    .map(code=>code.replace(/ /g,'').replace(/^EB(?=B[AG])/,'').replace(/^BA136ABY$/,'BA136')))];
}
async function batteryCatalogRows(term) {
  const url=new URL(SUPPLIER);
  url.searchParams.set('pesquisa',term);
  try{return parseRows(await publicPage(url,3000,450000),true);}catch{return null;}
}
// Datas de lançamento por modelo exato. Samsung Newsroom, Motorola News e consulta à Wikipédia.
const confirmedReleaseYears={
  "google":{
    "PIXEL 3A":2019,"PIXEL 4A":2020,"PIXEL 6A":2022,"PIXEL 7A":2023
  },
  "lg":{
    "LG G7 THINQ":2018,"LG Q60":2019,"Q61":2020
  },
  "motorola":{
    "EDGE 50 NEO":2024,"G22":2022,"G32":2022,"G42":2022,"G54 5G":2023,
    "G62 5G":2022,"G82 5G":2022
  },
  "nokia":{
    "NOKIA 5":2017,"NOKIA 5 1 PLUS":2018,"NOKIA 5 3":2020,"NOKIA 6":2017,"NOKIA 6 2":2019,
    "NOKIA 7":2017,"NOKIA 7 1":2018,"NOKIA 7 PLUS":2018,"NOKIA 8":2017,"NOKIA 8 1":2018,
    "NOKIA 8 3 5G":2020,"NOKIA 8 SIROCCO":2018,"NOKIA G10":2021,"NOKIA G50":2021,"NOKIA X6":2009
  },
  "oppo":{
    "A79 5G":2023
  },
  "poco":{
    "M4 PRO 5G":2021,"M5":2022,"X3":2020
  },
  "realme":{
    "REALME 5":2019,"REALME 7":2020,"REALME 7 PRO":2020,"REALME 8":2021,"REALME NARZO 20 PRO":2020
  },
  "samsung":{
    "A20":2019,"A20S":2019,"A22":2021,"A23":2022,"A24":2023,
    "A26 5G":2025,"A27 5G":2026,"A30":2019,"A32":2021,"A33 5G":2022,
    "A34 5G":2023,"A35 5G":2024,"A36 5G":2025,"A37 5G":2026,"A40":2019,
    "A50":2019,"A51":2020,"A51 5G":2020,"A52":2021,"A53 5G":2022,
    "A54 5G":2023,"A55 5G":2024,"A56 5G":2025,"A57 5G":2026,"A70":2019,
    "A73 5G":2022,"A80":2019,"A8S":2018,"C7":2016,"C9 PRO":2016,
    "F42 5G":2021,"F52 5G":2021,"J7 PLUS":2017,"J7 PRIME":2016,"M20":2019,
    "M22":2021,"M23 5G":2022,"M30":2019,"M30S":2019,"M31":2020,
    "M32":2021,"M33 5G":2022,"M34 5G":2023,"M35 5G":2024,"M51":2020,
    "M52 5G":2021,"M53 5G":2022,"M54 5G":2023,"M55 5G":2024
  },
  "vivo":{
    "VIVO Y29":2025,"Y31D":2026,"Y400":2025,"Y51":2020
  }
};
const releaseYearCache=new Map();
const olderBatteryModelYears=3;
function releaseLookupTitles(brand,model){
  const formatted=model.replace(/\b[a-z]/g,letter=>letter.toUpperCase());
  if(brand==='samsung')return [/^Samsung\b/i.test(formatted)?formatted:'Samsung '+formatted];
  if(brand==='motorola'){
    const core=formatted.replace(/^(?:Motorola|Moto)\s+/i,'');
    return [...new Set([formatted,(/^EDGE\b/i.test(core)?'Motorola ':'Moto ')+core])];
  }
  const prefix=brandLabels[brand]?.split(' / ')[0];
  return prefix&&!norm(formatted).startsWith(norm(prefix)+' ')?[formatted,prefix+' '+formatted]:[formatted];
}
function releaseYearFromIntro(intro){
  const text=String(intro||'');
  if(/\bis (?:an? |the )?(?:line|series|family) of\b/i.test(text.slice(0,250)))return null;
  const dates=new Set();
  for(const sentence of text.split(/[.!?\n]/).slice(0,3)){
    if(!/\b(?:announced|released|launched|introduced|unveiled|made available)\b/i.test(sentence))continue;
    if(/\b(?:predecessor|successor|pre-installed|operating system|software update)\b/i.test(sentence))continue;
    for(const year of sentence.match(/\b(?:19[89]\d|20[0-3]\d)\b/g)||[])dates.add(year);
  }
  return dates.size===1?Number([...dates][0]):null;
}
async function intermediateReleaseYear(brand,device){
  const verifiedYear=confirmedReleaseYears[brand]?.[baseModel(device.name)];
  if(verifiedYear)return verifiedYear;
  if(device.unverified)return null;
  const key=brand+':'+norm(device.name),saved=releaseYearCache.get(key);
  if(saved&&Date.now()<saved.expiry)return saved.year;
  const titles=releaseLookupTitles(brand,device.name);
  const expected=new Set(titles.map(norm));
  const url=new URL('https://en.wikipedia.org/w/api.php');
  url.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',
    prop:'extracts',exintro:'1',explaintext:'1',exchars:'550',redirects:'1',titles:titles.join('|')});
  let year=null;
  try {
    const response=await fetch(url,{signal:AbortSignal.timeout(2400),redirect:'error',
      headers:{Accept:'application/json','User-Agent':'RafcellCatalog/1.0 (https://rafcell.com.br/)'}});
    if(response.ok){
      const result=JSON.parse(await readLimited(response,25000));
      for(const page of result.query?.pages||[]){
        if(page.missing||!expected.has(norm(page.title)))continue;
        const found=releaseYearFromIntro(page.extract);
        if(found&&found<=new Date().getUTCFullYear()){year=found;break;}
      }
    }
  }catch{}
  if(releaseYearCache.size>=256)releaseYearCache.delete(releaseYearCache.keys().next().value);
  releaseYearCache.set(key,{year,expiry:Date.now()+(year?86400000:1800000)});
  return year;
}
async function reviewBattery(env,brand,entered,origin,selectedCode='',admin=false,catalogOnly=false) {
  const context={rows:[]},device=await canonicalModel(env,brand,entered,origin,context);
  if(!device)return {state:'model-unverified',options:[]};
  const model=device.name,batteryAddon=batteryAddonFor(brand,model),base=networkStem(model)||matchModel(brand,model);
  const codeSearch=[...new Set([selectedCode,...device.codes.map(hardwareStem)].filter(Boolean))].slice(0,4);
  const modelStem=baseModel(model);
  const knownCodes=Object.entries(verifiedBatteryModels).filter(([,fit])=>fit.brand===brand&&fit.models.has(modelStem))
    .map(([code])=>code);
  const terms=[...new Set([base,...codeSearch,...knownCodes].map(term=>'BATERIA '+term))];
  const marketUrl=MARKET+'troca-de-bateria-'+slugFor(brand,model);
  const deviceTier=batteryDeviceTier(brand,model);
  const up=admin&&!catalogOnly?upMarket(brand,model,device.codes,'bateria'):null;
  const zakkaPromise=zakkaSupplier('battery',brand,model,device.codes,context.rows);
  const [suppliers,market,releaseYear]=await Promise.all([
    Promise.all(terms.map(batteryCatalogRows)),
    publicPage(marketUrl,3000).then(value=>({status:'fulfilled',value}),()=>({status:'rejected'})),
    deviceTier==='intermediario'?intermediateReleaseYear(brand,device):null
  ]);
  const isOlderIntermediate=deviceTier==='intermediario'&&Number.isInteger(releaseYear)&&
    releaseYear<=new Date().getUTCFullYear()-olderBatteryModelYears;
  const pricingTier=isOlderIntermediate?'basico':deviceTier;
  const rows=new Map(suppliers.flatMap(result=>result||[]).map(row=>[row.code,row]));
  const matchDescription=createBatteryMatcher(brand,model,device.codes,context.rows);
  function matchNamed(row) {
    const byReference=batteryReferenceMatch(row,brand,model,selectedCode);
    return byReference===undefined?matchDescription(row.description):byReference;
  }
  const confirmedByName=()=>[...rows.values()].filter(row=>{
    const match=matchNamed(row);
    return match&&!match.unconfirmed;
  });
  if(!knownCodes.length&&!confirmedByName().some(row=>row.stock>0)) {
    // Uma consulta focada pelo modelo encontra anúncios cuja categoria está abreviada.
    for(const row of (await batteryCatalogRows(base))||[])if(isBatteryPart(row.description))rows.set(row.code,row);
  }
  const extraCodes=[...new Set(confirmedByName().flatMap(row=>batteryModelCodes(row.description)))]
    .filter(code=>!knownCodes.includes(code)).slice(0,3);
  const batteryCodes=new Set([...knownCodes,...extraCodes]);
  if(extraCodes.length) {
    const hits=await Promise.all(extraCodes.map(code=>batteryCatalogRows('BATERIA '+code)));
    for(const row of hits.flatMap(result=>result||[]))rows.set(row.code,row);
  }
  const offers=market.status==='fulfilled'?parseMarket(market.value,brand,model,'bateria'):[];
  // Uma oferta pública de serviço pode não identificar a linha da bateria.
  // Serve como referência inicial do modelo, com essa limitação no painel.
  const reference=offers.length?Math.min(...offers.map(o=>o.price)):null;
  const matches=[...rows.values()].filter(row=>isBatteryPart(row.description)).map(row=>{
    if(batteryReferenceMatch(row,brand,model,selectedCode)===null)return {...row,version:null};
    const named=matchNamed(row);
    const foreignBrand=Object.entries(BRANDS).some(([key,[,pattern]])=>key!==brand&&pattern.test(row.description));
    const sameCode=!foreignBrand&&batteryModelCodes(row.description).some(code=>batteryCodes.has(code));
    const version=named||(sameCode?{unconfirmed:false,shared:true}:null);
    return {...row,version,shared:!!version?.shared};
  }).filter(row=>row.version);
  const fallbackPromise=x3Fallback('battery',brand,model,device.codes,context.rows);
  await addMaxBranchStock(matches,row=>batteryTier(row.description),batteryTiers);
  const options=[];
  for(const tier of batteryTiers) {
    const group=matches.filter(r=>batteryTier(r.description)===tier).sort((a,b)=>supplierRowOrder(a,b)||a.cost-b.cost);
    if(!group.length)continue;
    const row=group[0],estimate=suggestedBatteryPrice(row.cost,reference,pricingTier);
    const price=stocked(row)&&!row.version.unconfirmed?estimate:null;
    options.push({tier,price,available:stocked(row),frame:false,shared:row.version.unconfirmed||row.shared,
      versionUnconfirmed:row.version.unconfirmed,cost:row.cost,reference,code:row.code,description:row.description,
      ...(admin&&price===null&&Number.isFinite(estimate)?{referencePrice:estimate}:{}),
      ...(admin&&!Number.isFinite(estimate)?{referenceRange:batteryEstimateRange(row.cost)}:{}),
      kind:'bateria',source:'Maxcell',branches:row.branches,imageUrl:row.imageUrl});
  }
  const fallback=await fallbackPromise;
  mergeSupplierQuotes(options,fallback,item=>{
    const price=suggestedBatteryPrice(item.cost,reference,pricingTier);
    return {price,reference,...(admin&&price===null?{referenceRange:batteryEstimateRange(item.cost)}:{})};
  },admin);
  for(const item of await zakkaPromise) {
    const estimate=suggestedBatteryPrice(item.cost,reference,pricingTier);
    options.push({...item,reference,price:item.versionUnconfirmed?null:estimate,
      ...(item.versionUnconfirmed&&Number.isFinite(estimate)?{referencePrice:estimate}:{}),
      ...(!Number.isFinite(estimate)?{referenceRange:batteryEstimateRange(item.cost)}:{})});
  }
  const mercado=admin&&!options.some(quoteReady)?marketComparison(env,'battery',brand,model,device.codes,context.rows):null;
  const marketSummary=admin&&!catalogOnly?await screenBatteryMarketSummary(await up,offers,marketUrl,
    market.status==='fulfilled',brand,model,'bateria'):{};
  if(admin)marketSummary.mercadoLivre=mercado?await mercado:{state:'not-needed'};
  if(!options.some(quoteReady)&&offers.length) {
    options.push({tier:'Referência de serviço',label:'Referência de serviço',referenceOnly:true,
      referencePrice:Math.min(...offers.map(o=>o.price)),price:null,available:false,pending:true,
      frame:false,source:'Conserto Mania',sourceUrl:marketUrl});
  }
  if(!options.length&&!rows.size)return {state:suppliers.some(Boolean)?'no-verified-options':'supplier-unavailable',
    batteryAddon,options:[],...marketSummary};
  options.sort(quoteOrder);
  return {state:options.length?'ok':'no-verified-options',model,deviceTier,pricingTier,releaseYear,pricing:batteryPricing[pricingTier]||null,batteryAddon,options,
    marketStatus:offers.length?'matched':market.status==='fulfilled'?'no-match':'unavailable',
    ...marketSummary,checkedAt:new Date().toISOString(),marketUrl:offers.length?marketUrl:null};
}
// Verifica a sessão com uma leitura autenticada que não precisa carregar a agenda.
// Respostas de erro da integração não são interpretadas como sessão expirada.
async function adminAuthorization(env, token, origin) {
  if (typeof token !== 'string' || token.length < 16 || token.length > 512) return 'unauthorized';
  try {
    const cfgResponse = await env.ASSETS.fetch(new Request(new URL('/rafcell-config.js', origin)));
    if (!cfgResponse.ok) return 'unavailable';
    const cfg = await cfgResponse.text();
    const found = cfg.match(/["']agendaApi["']\s*:\s*["'](https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec)["']/);
    if (!found) return 'unavailable';
    const endpoint = found[1];
    const signal = AbortSignal.timeout(23000);
    let currentUrl = endpoint;
    let response = await fetch(currentUrl, {
      method:'POST', redirect:'manual', signal,
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({action:'adminDurationsGet',token})
    });
    for (let redirects=0; redirects<3 && [301,302,303,307,308].includes(response.status); redirects++) {
      const location = response.headers.get('location');
      if (!location) return 'unavailable';
      const destination = new URL(location, currentUrl);
      if (destination.origin !== 'https://script.googleusercontent.com') return 'unavailable';
      currentUrl = destination.href;
      response = await fetch(currentUrl, {redirect:'manual', signal});
    }
    if (!response.ok) return 'unavailable';
    const result = await response.json();
    if (result?.ok === true && result.duracoes && typeof result.duracoes === 'object' && !Array.isArray(result.duracoes)) return 'authorized';
    if (result?.ok === false && /sess[aã]o|token|autentic|autoriz|acesso negado|senha|login/i.test(String(result.mensagem || ''))) return 'unauthorized';
    return 'unavailable';
  } catch { return 'unavailable'; }
}
// A referência pública muda se a peça, o custo ou a estimativa mudar.
export async function publicScreenOption(brand, model, option, variant=null) {
  const {tier,label,price,available,frame,shared}=option;
  const confirmed=option.pending===true||(!option.versionUnconfirmed&&Number.isFinite(price)&&price>0);
  let quoteId=null;
  if(confirmed){
    const bytes=new TextEncoder().encode(JSON.stringify([brand,model,option.code,option.description,option.cost,option.reference,price,frame,available,shared,...(variant?[variant.color,variant.frameStatus,variant.size,variant.technology]:[]),...(option.kind?[option.kind]:[]),...(option.startingPrice?[option.startingPrice]:[]),...(option.referenceRange?[option.referenceRange]:[]),...(option.serviceRange?[option.serviceRange]:[]),...(option.conditionalRates?[option.conditionalRates]:[])]));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    quoteId=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  }
  return {tier,label,price:confirmed?price:null,available,frame,shared,quoteId,
    ...(variant?{color:variant.color,technology:variant.technology,size:variant.size,frameStatus:variant.frameStatus}:{}),
    ...(isScreenPart(option.description||'')?{frameStatus:screenFrameStatus(option)}:{}),
    ...(option.pending?{pending:true}:{}),
    ...(option.versionUnconfirmed?{versionUnconfirmed:true}:{}),
    ...(option.referenceOnly?{referenceOnly:true}:{}),
    ...(Number.isFinite(option.referencePrice)?{referencePrice:option.referencePrice}:{}),
    ...(option.referenceRange?{referenceRange:option.referenceRange}:{}),
    ...(option.serviceRange?{serviceRange:option.serviceRange}:{}),
    ...(Number.isFinite(option.startingPrice)?{startingPrice:option.startingPrice}:{})};
}
export async function publicScreenGroups(options,brand,model) {
  const groups=screenGroups(options,brand,model);
  if(!groups.length) {
    const reference=options.find(o=>o.referenceOnly&&Number.isFinite(o.referencePrice));
    return reference?[await publicScreenOption(brand,model,reference)]:[];
  }
  return Promise.all(groups.map(async group=>{
    const [first,...variants]=await Promise.all(group.variants.map(v=>publicScreenOption(brand,model,options[v.index],v)));
    return {...first,line:group.line,...(variants.length?{variants}:{})};
  }));
}
// A short-lived server-side snapshot keeps both views on the same catalog.
// It is never returned directly to an unauthenticated request.
const repairCatalogMemory=new Map();
export async function sharedRepairCatalog(kind,brand,model,code,origin,load) {
  const key=new URL('/__rafcell_internal_catalog_v19',origin);
  key.search=new URLSearchParams({kind,brand,model:baseModel(model),code:code||''}).toString();
  const id=key.href, now=Date.now(), saved=repairCatalogMemory.get(id);
  if(saved && saved.expires>now)return await saved.value;
  const value=(async()=>{
    const cache=globalThis.caches?.default;
    if(cache)try {
      const hit=await cache.match(new Request(id));
      if(hit)return await hit.json();
    }catch{}
    const catalog=await load();
    const result=Array.isArray(catalog?.options)?
      {...catalog,options:catalog.options.map(priceWithFreight)}:catalog;
    if(result?.state==='ok' && cache)try {
      await cache.put(new Request(id),new Response(JSON.stringify(result),{
        headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=180'}
      }));
    }catch{}
    return result;
  })();
  if(repairCatalogMemory.size>=100)repairCatalogMemory.delete(repairCatalogMemory.keys().next().value);
  repairCatalogMemory.set(id,{expires:now+180000,value});
  try {
    const result=await value;
    if(result?.state!=='ok')repairCatalogMemory.delete(id);
    return result;
  }catch(error){repairCatalogMemory.delete(id);throw error;}
}
export async function handleScreenQuote(request,env) {
  const u=new URL(request.url), battery=['/api/battery-quote','/api/battery-review'].includes(u.pathname),
    admin=['/api/screen-review','/api/battery-review'].includes(u.pathname);
  if(u.pathname==='/api/device-search') {
    // Internal device lookup is never a search landing page.
    const response=request.method!=='GET'?json({state:'method-not-allowed'},405):
      !u.search?json({models:[]}):await searchSupplierModels(u,env);
    const headers=new Headers(response.headers);
    headers.set('X-Robots-Tag','noindex, nofollow');
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
  if(!['/api/screen-quote','/api/screen-review','/api/battery-quote','/api/battery-review'].includes(u.pathname))return null;
  if((admin&&request.method!=='POST')||(!admin&&request.method!=='GET'))return json({state:'method-not-allowed'},405);
  let p;
  if(admin) {
    if(request.headers.get('Origin')!==u.origin)return json({state:'forbidden'},403);
    if(Number(request.headers.get('Content-Length')||0)>2048)return json({state:'invalid'},413);
    try {p=JSON.parse(await request.text());}catch{return json({state:'invalid'},400)}
    const authorization=await adminAuthorization(env,p.token,u.origin);
    if(authorization!=='authorized')return json({state:authorization},authorization==='unauthorized'?401:503);
  }else p={brand:u.searchParams.get('brand'),model:u.searchParams.get('model')};
  const brand=String(p.brand||'').toLowerCase().trim(),requestedModel=stripModelQuotes(p.model);
  const codePattern=brand==='samsung'?/(?:^|\()((?:SM[- ]?)?[A-Z]\d{3}[A-Z0-9]{0,3})\)?$/i:
    /(?:^|\()(XT[0-9-]+)\)?$/i;
  const rawCode=requestedModel.match(codePattern)?.[1];
  const selectedCode=rawCode?deviceCodeKey(rawCode):'';
  const model=requestedModel
    .replace(/\s*\((?:SM[- ]?[A-Z0-9-]+|XT[0-9-]+)\)\s*$/i,'')
    .replace(/\b([A-Z]{1,3})\s*\((\d{1,3})\)/gi,'$1$2').replace(/\(((?:19|20)\d{2})\)/g,'$1').trim();
  if(!Object.hasOwn(BRANDS,brand)||!model||model.length>75||! /^[\p{L}\p{N} .+()/_-]+$/u.test(model))return json({state:'invalid',options:[]},400);
  try {
    // Both views select from the same catalog. Public responses are sanitized below.
    const result=await sharedRepairCatalog(battery?'battery':'screen',brand,model,selectedCode,u.origin,
      ()=>battery?reviewBattery(env,brand,model,u.origin,selectedCode,true,false):review(env,brand,model,u.origin,true,false));
    if(admin) {
      if(result.state!=='ok')return json(result);
      const options=await adminShipping(result.options.map(option=>({...option})),env);
      if(!battery)for(const option of options) {
        const offers=result.marketReferences||[],colors=screenColors(option);
        option.marketSelection=screenMarketSelection(option,offers);
        if(colors.length>1&&offers.length)option.marketByColor=Object.fromEntries(
          colors.map(color=>[color,screenMarketSelection({...option,color},offers)]));
      }
      return json({...result,...assessAdminParts(options,battery?'battery':'screen',brand,result.model)});
    }
    const options=battery?await Promise.all(customerServiceChoices(result.options,'battery').map(o=>publicScreenOption(brand,result.model,o))):
      await publicScreenGroups(result.options,brand,result.model);
    return json({state:result.state,detail:result.detail,marketStatus:result.marketStatus,checkedAt:result.checkedAt,...(battery?{batteryAddon:result.batteryAddon||null}:{}),options});
  }catch{return json({state:'internal-unavailable',options:[]});}
}




// Subplacas de carga. A procedência anunciada e a compatibilidade exigem conferência.
export function isChargeBoard(description) {
  const d=norm(description);
  if(/\b(FLEX|CABO|CONECTOR FPC|TESTADOR|TAMPA|KIT|ADESIVO|COLA|CIRCUITO INTEGRADO|SUCATA)\b/.test(d.replace(/\bCOM FLEX\b/g,'')))return false;
  return /\b(?:(?:SUB ?)?PLACA|SUB ?PLA|PLA)(?: DE)? CARGA?\b/.test(d)||
    /\b(?:SUB ?PLACA|PLACA)\b/.test(d)&&/\bCARGA\b/.test(d);
}
// O conector avulso é distinto da subplaca completa e dos conectores de flex.
export function isLooseChargeConnector(description) {
  const d=norm(description);
  if(/\b(?:SUB ?PLACA|PLACA|FPC|FLEX|CABO|CARREGADOR|TESTADOR|KIT|TAMPA|ADESIVO|AUDIO|FONE|CIRCUITO|ISOLADO)\b/.test(d))return false;
  return /\bCONECTOR\b/.test(d)&&/\b(?:CARGA|USB|TYPEC|USBC|MICROUSB|V8|LIGHTNING|DOCK)\b/.test(d);
}
const usbCChargeModels={
  samsung:new Set(['A02S','A03S','A04','A04E','A04S','A05','A05S','A06','A07','A10E','A11','A12','A13','A14','A15','A16','A17',
    'A20','A20S','A21S','A22','A23','A24','A25','A26','A30','A30S','A31','A32','A33','A34','A35','A36','A50','A51','A52','A52S','A53','A54','A55','A56',
    'A70','A71','A72','A73','A80','M12','M13','M14','M15','M20','M23','M30','M31','M52','NOTE 10 LITE','NOTE 20 ULTRA','Z FLIP 3']),
  motorola:new Set(['E7','E7 POWER','E13','E20','E22','E32','E40','G05','G7 PLAY','G8','G8 PLAY','G8 PLUS','G8 POWER','G9 PLAY','G9 POWER','G9 PLUS',
    'G10','G15','G20','G22','G23','G24','G30','G31','G32','G34','G42','G50','G52','G53','G54','G60','G60S','G62','G71','G84','G100','G200','ONE FUSION','ONE VISION']),
  'xiaomi / redmi':new Set(['NOTE 8','NOTE 8 PRO','NOTE 9','NOTE 10','NOTE 11','NOTE 12','NOTE 13','NOTE 13 PRO','NOTE 14','14C'])
};
const v8ChargeModels={
  samsung:new Set(['A01','A01 CORE','A02','A03','A03 CORE','A10','A10S','A7 2018','J2 PRIME','J4','J5 PRIME','J6','J7 PRIME']),
  motorola:new Set(['E5 PLUS','E6 PLAY','E6S','G6 PLAY','G8 POWER LITE']),
  'xiaomi / redmi':new Set(['9A','9C','10A','12C'])
};
function chargePortHint(brand,model) {
  const name=baseModel(model).replace(/ (?:4G|5G)$/,'');
  if(v8ChargeModels[brand]?.has(name))return ' MICRO USB';
  if(usbCChargeModels[brand]?.has(name)||
     brand==='samsung'&&/^S(?:8|9|10E?|2[0-6])(?: PLUS| ULTRA| FE| LITE)?$/.test(name)||
     brand==='motorola'&&/^EDGE(?: |$)/.test(name)||
     brand==='apple'&&/^IPHONE (?:1[5-8]E?|AIR)(?: |$)/.test(name))return ' USB C';
  return '';
}
function explicitChargePort(description) {
  const value=norm(description);
  const usbC=/\b(?:TYPE C|TIPO C|USB C|TYPEC|USBC)\b/.test(value);
  const microUsb=/\b(?:V8|MICRO USB|MICROUSB|MICRO B)\b/.test(value);
  if(usbC===microUsb)return '';
  return usbC?' USB C':' MICRO USB';
}
function boardLabor(tier,description) {
  const port=explicitChargePort(description);
  if(port===' MICRO USB')return 100;
  if(tier==='basico')return port===' USB C'?150:null;
  return tier==='intermediario'||tier==='avancado'?200:null;
}
// Sem tipo de porta ou faixa comercial confirmados, preserve uma faixa de referência.
function chargeLaborRange(tier,description) {
  const port=explicitChargePort(description);
  if(port===' MICRO USB')return {min:100,max:100};
  if(tier==='intermediario'||tier==='avancado')return {min:200,max:200};
  if(tier==='basico')return port===' USB C'?{min:150,max:150}:{min:100,max:150};
  return port===' USB C'?{min:150,max:200}:{min:100,max:200};
}
function chargeReferenceRange(cost,tier,description) {
  if(!Number.isFinite(cost)||cost<=0)return null;
  const range=chargeLaborRange(tier,description);
  return {min:Math.round((cost+range.min)*100)/100,max:Math.round((cost+range.max)*100)/100};
}
// A subplaca já contém o conector. O total usa o serviço da faixa e uma única peça.
export function chargeBoardPrice(cost,tier,description='') {
  const service=boardLabor(tier,description);
  return Number.isFinite(cost)&&cost>0&&Number.isFinite(service)?
    Math.round((service+cost)*100)/100:null;
}
export function isOriginalChargeBoard(description) {
  const d=norm(description);
  return isChargeBoard(d)&&declaredOriginal(d);
}
// A rede pode vir depois da marcação da placa. Preserve a marcação no item exibido.
function chargeModelDescription(description) {
  return norm(description)
    .replace(/\b(?:VERSAO|REV(?:ISAO)?|VER) [A-Z0-9]{1,2} (?=(?:4G|5G)\b)/g,'')
    .replace(/\bPOCOPHONE\b/g,'POCO')
    .replace(/\bZENF\b/g,'ZENFONE')
    .replace(/\b(?:MOTO|MOTOROLA) EGDE\b/g,'MOTO EDGE');
}
function chargeDeviceName(name) {
  return name.replace(/\b([A-Z]{1,3})\s*\((\d{1,3})\)/gi,'$1$2')
    .replace(/\s*\(([A-Z]{2}\d{3}[A-Z]{2})\)\s*$/i,'').trim();
}
// Exibe somente marcações reconhecidas no catálogo, sem garantir compatibilidade.
export function chargeBoardMark(description,brand,model) {
  const d=norm(description);
  const family=networkStem(model)||baseModel(model);
  if(brand==='samsung') {
    // Códigos de versões diferentes não podem concorrer pelo mesmo menor preço.
    const series={
      A10S:/\bA10S(?: A107[A-Z0-9]*)? (?:V )?(M15|M16)\b/,
      A20S:/\bA20S(?: A207[A-Z0-9]*)? (?:V )?(M12|M14)\b/,
      A12:/\b(A125|A127)[A-Z0-9]*\b/
    };
    const match=series[family]?.exec(d);
    if(match)return match[1];
  }
  const letter=d.match(/\b(?:REV(?:ISAO)?|VERSAO|VER|V) ([A-Z])\b/);
  if(letter)return letter[1];
  const rev=d.match(/\b(?:REV(?:ISAO)?|VERSAO|VER)\s+(\d{1,2})(?:\s+(\d{1,2}))?\b/)||
    d.match(/\bV([1-3])(?:\s+(\d{1,2}))?\b/);
  return rev?'V'+rev[1]+(rev[2]?'.'+rev[2]:''):null;
}
function chargeBoardGroups(rows,brand,model) {
  const groups=new Map();
  for(const row of rows) {
    const mark=chargeBoardMark(row.description,brand,model);
    const key=String(mark||'')+'|'+String(!!row.version?.unconfirmed);
    if(!groups.has(key))groups.set(key,{row,mark});
  }
  return [...groups.values()];
}
// Valor de balcão da Rafcell. A compra de um conector avulso nunca altera a tarifa do reparo.
export function chargePrice(_cost,deviceTier,description='') {
  if(explicitChargePort(description)===' MICRO USB')return 100;
  return ({basico:150,intermediario:200,avancado:250})[deviceTier]??null;
}
function connectorService(tier,port,brand) {
  const rate=chargePrice(null,tier,port);
  const starting=rate===250;
  const portUnconfirmed=!port&&brand!=='apple';
  const pending=starting||portUnconfirmed||!rate;
  return {kind:'conector',tier:'Conector',serviceOnly:true,code:'servico-conector',
    label:'Troca só do conector de carga',description:'Troca do conector na subplaca original',
    price:pending?null:rate,pending,available:true,frame:false,shared:false,
    ...(starting&&!portUnconfirmed?{startingPrice:rate}:{}),
    ...(pending&&(!rate||portUnconfirmed)?{conditionalRates:{
      ...(portUnconfirmed?{v8:100}:{}),...(rate?{typeC:rate,starting}:{
        low:chargePrice(null,'basico'),mid:chargePrice(null,'intermediario'),high:chargePrice(null,'avancado')})
    }}:{})};
}
export function originalChargeOffer(item,brand,model,codes=[],rows=[]) {
  const title=String(item?.title||''),d=norm(title),price=Number(item?.price);
  if(item?.condition!=='new'||!Number.isFinite(price)||price<=0||price>5000||
     !Number.isFinite(Number(item?.available_quantity))||Number(item.available_quantity)<=0||
     !/\bORIGINAL\b/.test(d)||/\b(?:COMPATIVEL|PARALEL[AO]|TIPO ORIGINAL|QUALIDADE ORIGINAL|RETIRAD[AO]|RECONDICIONAD[AO]|USAD[AO]|SIMILAR|PREMIUM)\b/.test(d)||
     !isChargeBoard(d))return null;
  const match=matchBattery(chargeModelDescription(title),brand,model,codes,rows,isChargeBoard);
  if(!match||match.unconfirmed)return null;
  return {price,shared:!!match.shared,id:String(item.id||''),title};
}
const storePostalCode='14720190';
const x3Origin='https://www.x3distribuidoraloja.com.br';
const mercadoApi='https://api.mercadolibre.com';
const noShipping={status:'unavailable'};

function summarizeShipping(rates) {
  if(!rates.length)return noShipping;
  const timing=rate=>rate.date?Date.parse(rate.date):rate.days??Infinity;
  const lowest=[...rates].sort((a,b)=>a.price-b.price||timing(a)-timing(b))[0];
  const timed=rates.filter(rate=>Number.isFinite(timing(rate)));
  const fastest=timed.sort((a,b)=>timing(a)-timing(b)||a.price-b.price)[0];
  return {status:'quoted',lowest,...(fastest&&fastest!==lowest?{fastest}:{})};
}
function readShippingPrice(value) {
  if(typeof value==='string'&&!/^\d+(?:\.\d+)?$/.test(value))return null;
  if(typeof value!=='number'&&typeof value!=='string')return null;
  const price=Number(value);
  return Number.isFinite(price)&&price>=0&&price<=10000?price:null;
}
export function parseX3Shipping(data) {
  if(!Array.isArray(data))return noShipping;
  const rates=data.flatMap(entry=>{
    const price=readShippingPrice(entry?.price),days=entry?.deliveryTime;
    if(price===null||!entry?.name||!/^\d{1,3}$/.test(String(days))||
       (entry.erro!=null&&!['0',0,false].includes(entry.erro)))return [];
    return [{name:String(entry.name).slice(0,64),price,days:Number(days)}];
  });
  const shipping=summarizeShipping(rates);
  if(shipping.status!=='quoted')return shipping;
  const distinct=new Map(rates.map(rate=>[norm(rate.name)+'|'+rate.days+'|'+rate.price,rate]));
  const quickest=[...distinct.values()].sort((a,b)=>a.days-b.days||a.price-b.price).slice(0,2);
  return {...shipping,quickest};
}
export function parseMercadoShipping(data) {
  if(!Array.isArray(data?.options))return noShipping;
  const destination=String(data.destination?.zip_code||'').replace(/\D/g,'');
  if(destination&&destination!==storePostalCode)return noShipping;
  const rates=data.options.flatMap(entry=>{
    const price=readShippingPrice(entry?.cost);
    if(price===null||entry.currency_id!=='BRL'||!entry.name||
      entry.shipping_method_type==='pickup'||/\b(?:RETIRADA|RETIRE|PICKUP)\b/.test(norm(entry.name)))return [];
    const date=entry.estimated_delivery_time?.date;
    const validDate=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(date)&&Number.isFinite(Date.parse(date));
    return [{name:String(entry.name).slice(0,64),price,...(validDate?{date:date.slice(0,10)}:{})}];
  });
  return summarizeShipping(rates);
}
async function quotePartShipping(option,env) {
  const freight=fixedFreight(option.source);
  if(freight)return {status:'fixed',lowest:{price:freight}};
  try {
    if(option.source==='Mercado Livre'&&env.MELI_ACCESS_TOKEN&&/^MLB\d{6,16}$/.test(option.shippingProductId||'')) {
      const url=new URL('/items/'+option.shippingProductId+'/shipping_options',mercadoApi);
      url.searchParams.set('zip_code',storePostalCode);
      const response=await fetch(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
        headers:{Authorization:'Bearer '+env.MELI_ACCESS_TOKEN,Accept:'application/json'}});
      if(response.ok)return parseMercadoShipping(JSON.parse(await readLimited(response,100000)));
    }
  } catch {}
  return noShipping;
}
async function adminShipping(options,env) {
  const requests=new Map();
  return Promise.all(options.map(async option=>{
    if(!option.source)return option;
    const {shippingProductId,...part}=option;
    const key=option.source+'|'+(shippingProductId||'');
    if(!requests.has(key))requests.set(key,quotePartShipping(option,env));
    return {...part,shipping:await requests.get(key)};
  }));
}
const mercadoTerms={screen:['tela'],battery:['bateria'],charge:['subplaca carga','conector carga']};
function publicMercadoSearch(kind,brand,model) {
  return mercadoTerms[kind].map(term=>{
    const query=[term,brand==='apple'?'':brandLabels[brand],model].filter(Boolean).join(' ');
    return {label:term,url:'https://lista.mercadolivre.com.br/'+encodeURIComponent(query.replace(/\s+/g,'-'))};
  });
}
export function mercadoPart(item,kind,brand,model,codes,rows) {
  const id=String(item?.id||''),description=String(item?.title||''),price=readShippingPrice(item?.price);
  if(!/^MLB\d{6,16}$/.test(id)||!description||item.condition!=='new'||item.currency_id!=='BRL'||
     (item.status&&item.status!=='active')||!Number.isFinite(Number(item.available_quantity))||Number(item.available_quantity)<=0||
     price===null||price<=0||/\b(?:RECONDICIONAD[AO]|RETIRAD[AO]|USAD[AO]|SUCATA)\b/.test(norm(description)))return null;
  let link;
  try {link=new URL(item.permalink);}catch{return null;}
  if(!['https://produto.mercadolivre.com.br','https://www.mercadolivre.com.br'].includes(link.origin))return null;
  const part=x3VerifiedPart(description,kind,brand,model,codes,rows);
  if(!part)return null;
  let imageUrl;
  try {
    const photo=new URL(item.secure_thumbnail||item.thumbnail);
    if(photo.protocol==='https:'&&/^http2?\.mlstatic\.com$/.test(photo.hostname))imageUrl=photo.href;
  }catch{}
  return {...part,cost:price,available:true,versionUnconfirmed:false,code:'meli:'+id,description,
    source:'Mercado Livre',sourceUrl:link.origin+link.pathname,imageUrl,shippingProductId:id,
    frame:kind==='screen'&&hasScreenFrame(norm(description))};
}
// As referências de mercado nunca voltam a entrar como ofertas de peças.
async function marketComparison(env,kind,brand,model,codes,rows) {
  const {options,...status}=await mercadoSupplier(env,kind,brand,model,codes,rows);
  return {...status,references:options.map(o=>({description:o.description,cost:o.cost,sourceUrl:o.sourceUrl}))};
}
async function mercadoSupplier(env,kind,brand,model,codes,rows) {
  const searches=publicMercadoSearch(kind,brand,model);
  if(!env.MELI_ACCESS_TOKEN)return {state:'authorization-required',reason:'not-configured',options:[],searches};
  const responses=await Promise.all(mercadoTerms[kind].map(async term=>{
    const url=new URL('/sites/MLB/search',mercadoApi);
    url.search=new URLSearchParams({q:[term,brand==='apple'?'':brandLabels[brand],model].filter(Boolean).join(' '),limit:'25'});
    try {
      const response=await fetch(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6500),
        headers:{Authorization:'Bearer '+env.MELI_ACCESS_TOKEN,Accept:'application/json'}});
      if(!response.ok)return {state:[401,403].includes(response.status)?'authorization-required':'unavailable',options:[]};
      const data=JSON.parse(await readLimited(response,350000));
      if(!Array.isArray(data.results))return {state:'unavailable',options:[]};
      const options=data.results.map(item=>mercadoPart(item,kind,brand,model,codes,rows)).filter(Boolean);
      return {state:'checked',options};
    }catch{return {state:'unavailable',options:[]};}
  }));
  const options=[...new Map(responses.flatMap(result=>result.options).map(item=>[item.code,item])).values()]
    .sort((a,b)=>Number(b.tier==='Original informada')-Number(a.tier==='Original informada')||
      Number(!!a.shared)-Number(!!b.shared)||a.cost-b.cost);
  const state=options.length?'matched':responses.some(result=>result.state==='checked')?'no-match':
    responses.some(result=>result.state==='authorization-required')?'authorization-required':'unavailable';
  return {state,...(state==='authorization-required'?{reason:'access-denied'}:{}),options:options.slice(0,5),searches};
}
async function originalChargeMarket(env,brand,model,codes,rows) {
  if(!env.MELI_ACCESS_TOKEN)return {state:'authorization-required',offer:null};
  const url=new URL('https://api.mercadolibre.com/sites/MLB/search');
  url.searchParams.set('q',brandLabels[brand]+' '+model+' placa carga original');
  url.searchParams.set('limit','25');
  try {
    const r=await fetch(url,{headers:{Authorization:'Bearer '+env.MELI_ACCESS_TOKEN,Accept:'application/json'},signal:AbortSignal.timeout(6500),cache:'no-store'});
    if(!r.ok)return {state:r.status===401||r.status===403?'authorization-required':'unavailable',offer:null};
    const data=await r.json();
    if(!Array.isArray(data.results))return {state:'unavailable',offer:null};
    const offers=data.results.map(x=>originalChargeOffer(x,brand,model,codes,rows)).filter(Boolean);
    // Prefere correspondências sem indicação de múltiplos modelos.
    const exact=offers.filter(x=>!x.shared),group=exact.length?exact:offers;
    group.sort((a,b)=>a.price-b.price);
    return {state:group.length?'matched':'no-match',offer:group[0]||null};
  }catch{return {state:'unavailable',offer:null};}
}
async function supplierLocations(row) {
  if(!row.stockPath)return [];
  const url=new URL(row.stockPath,SUPPLIER);
  if(url.origin!==new URL(SUPPLIER).origin||url.pathname!=='/modalestoque/'+row.code)return [];
  try {
    const page=await publicPage(url,2400);
    return [...page.matchAll(/<p\b[^>]*>(.*?)<\/p>/gis)]
      .map(match=>plain(match[1]).match(/^([\p{L} ]+):\s*(\d+)$/u))
      .filter(Boolean)
      .map(match=>({city:match[1].trim(),quantity:Number(match[2])}));
  }catch{return [];}
}
async function supplierBranchStock(row) {
  const available=(await supplierLocations(row)).filter(x=>x.quantity>0&&norm(x.city)!=='BEBEDOURO').map(x=>maxCity(x.city));
  return [...new Set(available)].sort((a,b)=>Number(b==='Barretos')-Number(a==='Barretos')||
    Number(norm(b)==='JABOTICABAL')-Number(norm(a)==='JABOTICABAL')).slice(0,3);
}
export async function handleChargeQuote(request,env,admin=false) {
  const u=new URL(request.url);
  let input;
  if(admin) {
    if(request.method!=='POST')return json({state:'method-not-allowed'},405);
    if(request.headers.get('Origin')!==u.origin)return json({state:'forbidden'},403);
    if(Number(request.headers.get('Content-Length')||0)>2048)return json({state:'invalid'},413);
    try {
      const body=await request.text();
      if(new TextEncoder().encode(body).byteLength>2048)return json({state:'invalid'},413);
      input=JSON.parse(body);
      if(!input||typeof input!=='object')return json({state:'invalid'},400);
    }catch{return json({state:'invalid'},400);}
    const authorization=await adminAuthorization(env,input.token,u.origin);
    if(authorization!=='authorized')return json({state:authorization},authorization==='unauthorized'?401:503);
  }else {
    if(request.method!=='GET')return json({state:'method-not-allowed'},405);
    input={brand:u.searchParams.get('brand'),model:u.searchParams.get('model')};
  }
  const brand=String(input.brand||'').toLowerCase().trim();
  const entered=stripModelQuotes(input.model)
    .replace(/\s*\((?:SM[- ]?[A-Z0-9-]+|XT[0-9-]+)\)\s*$/i,'')
    .replace(/\b([A-Z]{1,3})\s*\((\d{1,3})\)/gi,'$1$2').replace(/\(((?:19|20)\d{2})\)/g,'$1').trim();
  if(!Object.hasOwn(BRANDS,brand)||!entered||entered.length>75||! /^[\p{L}\p{N} .+()/_-]+$/u.test(entered))return json({state:'invalid',options:[]},400);
  try {
    const result=await sharedRepairCatalog('charge',brand,entered,'',u.origin,async()=>{
      const response=await chargeCatalog(env,brand,entered,u.origin);
      return await response.json();
    });
    if(result.state!=='ok')return json({state:result.state,options:[]});
    if(admin)return json({...result,chargeTier:deviceTierForCharge(brand,result.model),
      connectorListings:await adminShipping(result.connectorListings,env),
      ...assessAdminParts(await adminShipping(result.options,env),'charge',brand,result.model)});
    const publicOptions=await Promise.all(customerServiceChoices(result.options,'charge').map(async o=>({
      ...await publicScreenOption(brand,result.model,o),kind:o.kind,
      ...(o.conditionalRates?{conditionalRates:o.conditionalRates}:{}),...(o.startingPrice?{startingPrice:o.startingPrice}:{}),
      ...(o.referencePrice?{referencePrice:o.referencePrice,versionUnconfirmed:!!o.versionUnconfirmed}:{}),
      ...(o.referenceRange?{referenceRange:o.referenceRange,versionUnconfirmed:!!o.versionUnconfirmed}:{}),
      ...(o.serviceRange?{serviceRange:o.serviceRange}:{}),
      ...(o.marking?{marking:o.marking}:{}),...(o.pulled?{pulled:true}:{})
    })));
    return json({state:result.state,options:publicOptions,portType:result.portType,
      marketStatus:result.marketStatus,checkedAt:result.checkedAt});
  }catch{return json({state:'internal-unavailable',options:[]});}
}
async function chargeCatalog(env,brand,entered,origin) {
  const admin=true;
  try {
    const context={rows:[],charge:true},device=await canonicalModel(env,brand,entered,origin,context);
    if(!device)return json({state:'model-unverified',options:[]});
    const model=chargeDeviceName(device.name);
    const embeddedCode=device.name.match(/\(([A-Z]{2}\d{3}[A-Z]{2})\)\s*$/i)?.[1];
    const deviceCodes=embeddedCode?[...device.codes,embeddedCode]:device.codes;
    const stem=networkStem(model)||matchModel(brand,model),tier=deviceTierForCharge(brand,model);
    const codes=[...new Set(deviceCodes.map(hardwareStem).filter(Boolean))].slice(0,4);
    const supplierBrand=brand==='motorola'?'MOTO':brand==='apple'?'IPHONE':BRANDS[brand][0].toUpperCase();
    // O fornecedor costuma inserir a marca entre "PLACA CARGA" e o modelo.
    // A busca pelo modelo também encontra placas compartilhadas e códigos abreviados.
    const terms=[...new Set(['PLACA CARGA '+supplierBrand+' '+stem,
      'PLACA DE CARGA '+supplierBrand+' '+stem,supplierBrand+' '+stem,stem,
      'PLACA CARGA '+stem,'SUBPLACA '+stem,'CONECTOR CARGA '+stem,
      ...codes.flatMap(code=>['PLACA CARGA '+code,'CONECTOR CARGA '+code])])];
    const up=admin?upMarket(brand,model,deviceCodes,'carga'):null;
    const zakkaPromise=zakkaSupplier('charge',brand,model,deviceCodes,context.rows);
    const [suppliers,market]=await Promise.all([
      Promise.allSettled(terms.map(term=>supplierPage(brand,term))),
      brand==='apple'?Promise.resolve({state:'no-match',offer:null}):originalChargeMarket(env,brand,model,deviceCodes,context.rows)
    ]);
    const valid=suppliers.filter(s=>s.status==='fulfilled'&&/<table\b/i.test(s.value));
    const rows=[...new Map(valid.flatMap(s=>parseRows(s.value,true)).map(r=>[r.code,r])).values()];
    function matches(isPart) {
      const match=createBatteryMatcher(brand,model,deviceCodes,context.rows,isPart);
      return rows.map(r=>({...r,version:match(chargeModelDescription(r.description))}))
        .filter(r=>r.version).sort((a,b)=>Number(a.version.unconfirmed)-Number(b.version.unconfirmed)||
          Number(b.stock>0)-Number(a.stock>0)||Number(a.version.shared)-Number(b.version.shared)||a.cost-b.cost);
    }
    const connectors=matches(isLooseChargeConnector),boards=matches(isChargeBoard);
    const chargeKind=row=>isLooseChargeConnector(row.description)?(declaredOriginal(row.description)?'conector-original':'conector'):
      isOriginalChargeBoard(row.description)?'subplaca-original':'subplaca-paralela';
    const chargeKinds=['conector','conector-original','subplaca-original','subplaca-paralela'];
    const fallbackPromise=x3Fallback('charge',brand,model,deviceCodes,context.rows);
    await addMaxBranchStock([...connectors,...boards],chargeKind,chargeKinds);
    connectors.sort(supplierRowOrder);
    boards.sort(supplierRowOrder);
    const partners=[...await fallbackPromise,...await zakkaPromise].filter(item=>partAllowed(item,'charge'));
    if(device.unverified&&!connectors.length&&!boards.length&&!partners.length)
      return json({state:'model-unverified',options:[]});
    const listedPorts=[...new Set([...connectors,...boards,...partners]
      .filter(r=>!r.version?.unconfirmed&&!r.versionUnconfirmed)
      .map(r=>explicitChargePort(r.description)).filter(Boolean))];
    const hint=chargePortHint(brand,model)||(listedPorts.length===1?listedPorts[0]:'');
    const options=[connectorService(tier,hint,brand)];
    // A compra de avulsos fica só na consulta interna, fora das alternativas para o cliente.
    const connectorListings=[
      ...connectors.map(r=>({code:r.code,description:r.description,cost:r.cost,source:'Maxcell',
        branches:r.branches,available:stocked(r),versionUnconfirmed:!!r.version.unconfirmed})),
      ...partners.filter(item=>item.kind==='conector')
    ].map(item=>({...item,deliveredCost:purchaseTotal(item)}));
    const allParallelRows=boards.filter(r=>!isOriginalChargeBoard(r.description));
    // Uma placa com versão identificada tem prioridade sobre anúncios genéricos.
    const parallelRows=allParallelRows.some(r=>!r.version.unconfirmed)
      ?allParallelRows.filter(r=>!r.version.unconfirmed||chargeBoardMark(r.description,brand,model)):allParallelRows;
    if(!parallelRows.length)options.push({
      tier:'Paralela',label:'Com subplaca paralela',price:null,available:false,frame:false,shared:false,
      pending:true,kind:'subplaca-paralela',code:'paralela-sob-consulta',description:'Paralela sob consulta',
      stockStatus:valid.length?'not-listed':null
    });
    for(const {row,mark} of chargeBoardGroups(parallelRows,brand,model)) {
      const price=row.version.unconfirmed||!stocked(row)?null:chargeBoardPrice(row.cost,tier,hint||explicitChargePort(row.description));
      const referencePrice=chargeBoardPrice(row.cost,tier,hint||explicitChargePort(row.description));
      const referenceRange=!Number.isFinite(referencePrice)?
        chargeReferenceRange(row.cost,tier,hint||explicitChargePort(row.description)):null;
      options.push({tier:'Paralela',label:'Com subplaca paralela'+(mark?' · marcação '+mark:'')+
        (row.version.unconfirmed?' · versão a confirmar':''),price,
        available:stocked(row)&&!row.version.unconfirmed,frame:false,shared:row.version.unconfirmed||row.version.shared||!!mark,
        ...(!Number.isFinite(price)&&Number.isFinite(referencePrice)?{referencePrice,versionUnconfirmed:row.version.unconfirmed}:{}),
        ...(referenceRange?{referenceRange}:{}),
        pending:!Number.isFinite(price),cost:row.cost,code:row.code,description:row.description,
        kind:'subplaca-paralela',source:'Maxcell',...(mark?{marking:mark}:{}),stockStatus:!stocked(row)?'out-of-stock':null,
        branches:row.branches,imageUrl:row.imageUrl});
    }
    const originals=boards.filter(r=>isOriginalChargeBoard(r.description));
    const originalOptions=originals;
    for(const {row,mark} of chargeBoardGroups(originalOptions,brand,model)) {
      const estimate=chargeBoardPrice(row.cost,tier,hint||explicitChargePort(row.description));
      const price=stocked(row)&&!row.version.unconfirmed?estimate:null;
      options.push({tier:'Original informada',label:'Com subplaca original informada'+(mark?' · marcação '+mark:''),
        price,available:stocked(row),frame:false,shared:row.version.unconfirmed||row.version.shared||!!mark,
        versionUnconfirmed:row.version.unconfirmed,pending:!Number.isFinite(price),
        ...(price===null&&Number.isFinite(estimate)?{referencePrice:estimate}:{}),
        ...(!Number.isFinite(estimate)?{referenceRange:chargeReferenceRange(row.cost,tier,hint||explicitChargePort(row.description))}:{}),
        cost:row.cost,code:row.code,description:row.description,kind:'subplaca-original',source:'Maxcell',branches:row.branches,imageUrl:row.imageUrl,...(mark?{marking:mark}:{})});
    }
    for(const item of partners) {
      if(item.kind!=='subplaca-original')continue;
      const port=hint||explicitChargePort(item.description);
      const estimate=chargeBoardPrice(item.cost,tier,port);
      const mark=chargeBoardMark(item.description,brand,model)||item.hardware;
      const label=item.pulled?'Subplaca original de retirada':'Com subplaca original informada';
      options.push({...item,label:label+(mark?' · marcação '+mark:''),price:item.versionUnconfirmed?null:estimate,
        ...(item.versionUnconfirmed&&Number.isFinite(estimate)?{referencePrice:estimate}:{}),
        ...(!Number.isFinite(estimate)?{referenceRange:chargeReferenceRange(item.cost,tier,port)}:{}),
        pending:item.versionUnconfirmed||!Number.isFinite(estimate),...(mark?{marking:mark,shared:true}:{})});
    }
    if(!options.some(o=>o.kind==='subplaca-original'))options.push({
      tier:'Original informada',label:'Com subplaca original',price:null,available:false,frame:false,shared:true,pending:true,
      code:'original-sob-consulta',description:'Original sob consulta',kind:'subplaca-original'});
    const marketSummary=admin?serviceMarketSummary(await up):{};
    marketSummary.mercadoLivre=options.some(o=>o.kind!=='conector'&&quoteReady(o))?{state:'not-needed'}:
      await marketComparison(env,'charge',brand,model,deviceCodes,context.rows);
    const portType=hint===' USB C'?'usb-c':hint===' MICRO USB'?'micro-usb':null;
    return json({state:'ok',model,options,portType,connectorListings,...marketSummary,
      marketStatus:market.state,checkedAt:new Date().toISOString()});
  }catch{return json({state:'internal-unavailable',options:[]});}
}
function deviceTierForCharge(brand,model){
  if(brand==='motorola'&&/^G2[234]$/.test(baseModel(model)))return 'basico';
  return batteryDeviceTier(brand,model);
}





// A X3 identifica algumas peças como originais de fábrica. A descrição do vendedor
// não substitui a conferência física da procedência e da versão pela Rafcell.
function x3Attr(tag,key) {
  const m=tag.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(["\\x27])([\\s\\S]*?)\\1','i'));
  return m?m[2].replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff))):'';
}
export function parseX3Search(html) {
  const out=[];
  for(const tag of html.match(/<a\b[^>]*>/gi)||[]) {
    if(!x3Attr(tag,'class').split(/\s+/).includes('produto-sobrepor'))continue;
    const title=x3Attr(tag,'title'),href=x3Attr(tag,'href');
    try {
      const url=new URL(href,'https://www.x3distribuidoraloja.com.br');
      // A X3 também usa /produto/slug sem a extensão .html.
      if(url.origin!==x3Origin||url.username||url.password||!title||
        !/^\/(?:produto\/)?[a-z0-9][a-z0-9-]*(?:\.html)?\/?$/.test(url.pathname))continue;
      url.search='';url.hash='';
      out.push({title,url:url.href});
    }catch{}
  }
  return [...new Map(out.map(x=>[x.url,x])).values()];
}
function x3ShippingProductId(html,sku) {
  const offers=(html.match(/<div\b[^>]*\bdata-produto-id=[^>]*>/gi)||[]).flatMap(tag=>{
    const classes=x3Attr(tag,'class').split(/\s+/),id=x3Attr(tag,'data-produto-id');
    return classes.includes('acoes-produto')&&classes.includes('disponivel')&&/^\d{1,14}$/.test(id)
      ?[{id,sku:classes.find(name=>name.startsWith('SKU-'))?.slice(4)}]:[];
  });
  const matching=sku?offers.filter(option=>option.sku===sku):offers;
  const ids=[...new Set(matching.map(option=>option.id))];
  return ids.length===1?ids[0]:null;
}
export function parseX3Product(html) {
  const h=/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if(!h)return null;
  const title=plain(h[1]),region=html.slice(h.index,h.index+14000),meta={};
  for(const tag of region.match(/<meta\b[^>]*>/gi)||[]) {
    const key=x3Attr(tag,'itemprop');
    if(key&&!Object.hasOwn(meta,key))meta[key]=x3Attr(tag,'content');
  }
  const cost=Number(meta.price),stock=/\/InStock$/i.test(meta.availability||'');
  if(meta.priceCurrency!=='BRL'||!Number.isFinite(cost)||cost<=0||cost>=10000||!stock||
     !/\/NewCondition$/i.test(meta.itemCondition||''))return null;
  let imageUrl;
  const imageTag=(html.slice(0,h.index).match(/<meta\b[^>]*>/gi)||[]).find(tag=>x3Attr(tag,'property')==='og:image');
  try {
    const url=new URL(x3Attr(imageTag||'','content'));
    if(url.origin==='https://cdn.awsli.com.br'&&url.pathname.includes('/produto/')&&/\.(?:webp|jpe?g|png)$/i.test(url.pathname))imageUrl=url.href;
  } catch {}
  const shippingProductId=x3ShippingProductId(html,meta.sku);
  return {title,cost,sku:meta.sku||'',...(imageUrl?{imageUrl}:{}),...(shippingProductId?{shippingProductId}:{})};
}
// A classificação usa a descrição publicada. Tecnologia OLED/Incell sozinha
// não comprova procedência original nem uma linha de qualidade.
export function classifyX3Part(kind,title) {
  const d=norm(title);
  if(kind==='screen') {
    if(!isScreenPart(d))return null;
    const tier=tierFor({description:d});
    const technology=d.match(/\b(AMOLED|OLED|INCELL)\b/)?.[1];
    return {key:tier,tier,label:nationalOriginalScreen(d)?'Original nacional informada':tier==='Compatível'&&technology?technology:
      tier==='Premium'&&technology?tier+' '+technology:tier,kind:'tela'};
  }
  if(kind==='battery') {
    if(!isBatteryPart(d))return null;
    const tier=batteryTier(d);
    return {key:tier,tier,label:tier,kind:'bateria'};
  }
  if(kind==='charge') {
    if(isLooseChargeConnector(d)) {
      const connectorOriginal=declaredOriginal(d);
      return {key:connectorOriginal?'conector-original':'conector',tier:'Conector',kind:'conector',connectorOriginal};
    }
    if(!isChargeBoard(d))return null;
    const original=isOriginalChargeBoard(d);
    return {key:original?'subplaca-original':'subplaca-paralela',
      tier:original?'Original informada':'Paralela',kind:original?'subplaca-original':'subplaca-paralela'};
  }
  return null;
}
function x3VerifiedPart(title,kind,brand,model,codes,rows,matchPart=null,allowUnconfirmed=false) {
  const d=kind==='charge'?chargeModelDescription(title):norm(title);
  // Alguns títulos da X3 usam apenas o código de fábrica. Para Android,
  // o verificador compartilhado exige código compatível e rejeita outra marca.
  if(brand==='apple'&&!BRANDS[brand]?.[1]?.test(d))return null;
  const part=classifyX3Part(kind,d);if(!part)return null;
  if(brand==='apple') {
    if(!matchesModel(d,model,codes,true))return null;
    return {...part,shared:sharedModels(d,model)};
  }
  const isPart=kind==='screen'?isScreenPart:kind==='battery'?isBatteryPart:
    part.kind==='conector'?isLooseChargeConnector:isChargeBoard;
  const match=matchPart?matchPart(d):matchBattery(d,brand,model,codes,rows||[],isPart);
  return match&&(!match.unconfirmed||allowUnconfirmed)?{...part,shared:!!match.shared||(/\b4G\b/.test(d)&&/\b5G\b/.test(d))}:null;
}
function confirmedX3Battery(product,url,brand,model) {
  if(!BRANDS[brand][1].test(norm(product.title)))return false;
  const codes=batteryModelCodes(product.title+' '+new URL(url).pathname);
  // A X3 documenta G780/G781 na ficha deste SKU, embora o título curto omita os códigos.
  if(product.sku==='05533'&&brand==='samsung'&&/\bDEJI\b/.test(norm(product.title)))codes.push('BG781ABY');
  return codes.some(code=>{
    const fit=verifiedBatteryModels[code];
    return fit?.brand===brand&&fit.models.has(baseModel(model));
  });
}
// O catálogo público da Zakka usa a API de leitura do WooCommerce.
// Preço de varejo por unidade, antes do frete. Confirmar a procedência com a loja.
export function zakkaProduct(item,kind,brand,model,codes=[],rows=[]) {
  if(!item||item.type!=='simple'||!item.is_in_stock||!item.is_purchasable||item.has_options)return null;
  const title=String(item.name||''), p=item.prices||{};
  // Fichas conferidas manualmente para a cópia anterior à sincronização de descrições.
  const known={8203:'A156',6727:'ORIGINAL RETIRADA'};
  const info=kind==='charge'?norm(item.chargeInfo??item.description??known[item.id]??''):'';
  const hardware=brand==='samsung'&&info&&info.match(/\b(?:SM )?([AGMSF]\d{3})[A-Z0-9]*\b/)?.[1];
  if(hardware&&codes.length&&!codes.map(hardwareStem).includes(hardware))return null;
  const pulled=/\bRETIRAD[AO]\b/.test(info);
  const d=norm(title+(hardware?' '+hardware:''));
  const minor=Number(p.currency_minor_unit), raw=String(p.price||'');
  if(p.currency_code!=='BRL'||!/^\d+$/.test(raw)||!Number.isInteger(minor)||minor<0||minor>3)return null;
  const cost=Number(raw)/10**minor;
  if(!Number.isFinite(cost)||cost<=0||cost>=10000||/\b(?:USAD[AO]|RETIRAD[AO]|SUCATA|RECONDICIONAD[AO])\b/.test(d))return null;
  let url;try{url=new URL(item.permalink);}catch{return null;}
  if(url.origin!=='https://zakkacell.com'||!/^\/produto\/[a-z0-9-]+\/$/.test(url.pathname))return null;
  const categoryBrand=(item.categories||[]).some(c=>{
    const name=norm(c.name||'');
    return brand==='apple'?name==='APPLE':BRANDS[brand]?.[1].test(name);
  });
  const otherBrand=Object.entries(BRANDS).some(([key,[,pattern]])=>key!==brand&&pattern.test(d));
  if(otherBrand||(!BRANDS[brand]?.[1].test(d)&&!categoryBrand))return null;
  const description=BRANDS[brand]?.[1].test(d)?d:(brand==='apple'?'IPHONE':BRANDS[brand][0].toUpperCase())+' '+d;
  const part=classifyX3Part(kind,description);
  if(!part||!partnerKeys[kind].has(part.key))return null;
  const target=networkModel(model)?.[2],networks=[...new Set(d.match(/\b(?:4G|5G)\b/g)||[])];
  if(target&&networks.length&&!networks.includes(target))return null;
  let match;
  if(brand==='apple') {
    if(!matchesModel(description,model,codes,true))return null;
    match={unconfirmed:false,shared:sharedModels(description,model)};
  } else {
    const isPart=kind==='screen'?isScreenPart:kind==='battery'?isBatteryPart:
      part.kind==='conector'?isLooseChargeConnector:isChargeBoard;
    match=matchBattery(kind==='charge'?chargeModelDescription(description):description,brand,model,codes,rows,isPart);
    if(!match)return null;
    const version=supplierMatch(brand,model,description,codes);
    if(version.conflicting)return null;
    const network=networkModel(model);
    const related=network?(rows||[]).filter(([name])=>
      (networkStem(name)||baseModel(name))===network[1]):[];
    const uniqueNetwork=network&&related.length>0&&related.every(([name])=>(networkModel(name)?.[2]||'4G')===network[2]);
    match.unconfirmed=match.unconfirmed||(version.unconfirmed&&!uniqueNetwork);
  }
  let imageUrl;
  try{const image=new URL(item.images?.[0]?.src);
    if(image.origin==='https://zakkacell.com'&&image.pathname.startsWith('/wp-content/uploads/'))imageUrl=image.href;
  }catch{}
  // Na Zakka, “conector de carga” identifica a subplaca completa. Primeiro
  // valide o título original e a versão do aparelho, depois normalize a peça.
  const classified=kind==='charge'&&part.kind==='conector'
    ?{key:'subplaca-original',tier:'Original informada',kind:'subplaca-original',fromConnectorTitle:true}:part;
  return {...classified,cost,available:true,code:'zakka:'+String(item.id||''),description:title,source:'Zakka Cell',
    ...(hardware?{hardware}:{}),...(pulled?{pulled:true}:{}),
    sourceUrl:url.origin+url.pathname,...(Array.isArray(item.variantLabels)?{supplierVariants:item.variantLabels.slice(0,20)}:{}),
    versionUnconfirmed:!!match.unconfirmed,shared:!!match.shared,
    frame:kind==='screen'&&hasScreenFrame(d),...(imageUrl?{imageUrl}:{})};
}
async function zakkaSupplier(kind,brand,model,codes,rows) {
  // A leitura direta do catálogo pode ser bloqueada ao servidor da central.
  // A cópia é atualizada diariamente a partir da API pública da Zakka.
  const terms=[networkStem(model)||baseModel(model),...codes.map(hardwareStem)].filter(Boolean)
    .map(t=>norm(t).replace(/ /g,''));
  const matches=zakkaCatalog.products.filter(item=>{
    const name=norm(item.name).replace(/ /g,'');
    return terms.some(term=>name.includes(term));
  }).map(item=>zakkaProduct(item,kind,brand,model,codes,rows)).filter(Boolean);
  const age=Date.now()-Date.parse(zakkaCatalog.updatedAt);
  if(age>48*3600000||!Number.isFinite(age)) {
    const live=await zakkaLiveSupplier(kind,brand,model,codes,rows);
    if(live.length)return live;
    // Uma cópia antiga não confirma estoque ou valor para o cliente.
    return matches.map(item=>({...item,versionUnconfirmed:true,catalogUpdatedAt:zakkaCatalog.updatedAt}));
  }
  return matches.map(item=>({...item,catalogUpdatedAt:zakkaCatalog.updatedAt}))
    .sort((a,b)=>Number(a.versionUnconfirmed)-Number(b.versionUnconfirmed)||a.cost-b.cost).slice(0,15);
}
async function zakkaLiveSupplier(kind,brand,model,codes,rows) {
  const stem=networkStem(model)||baseModel(model);
  const partTerm=kind==='screen'?'FRONTAL':kind==='battery'?'BATERIA':'CARGA';
  const terms=[...new Set([stem,partTerm+' '+stem,...codes.map(hardwareStem).filter(Boolean).slice(0,2)])];
  const signal=AbortSignal.timeout(8500);
  const results=await Promise.allSettled(terms.map(async term=>{
    const url=new URL('https://zakkacell.com/wp-json/wc/store/v1/products');
    url.search=new URLSearchParams({search:term,per_page:'50'});
    const get=async()=>JSON.parse(await readLimited(await fetch(url.href,{redirect:'error',cache:'no-store',signal,
      headers:{Accept:'application/json'}}),1200000));
    const first=await get();
    if(!Array.isArray(first)||first.length<50)return first;
    url.searchParams.set('page','2');
    try{const second=await get();return first.concat(Array.isArray(second)?second:[]);}catch{return first;}
  }));
  const items=results.flatMap(r=>r.status==='fulfilled'&&Array.isArray(r.value)?r.value:[]);
  return [...new Map(items.map(item=>[item.id,item])).values()]
    .map(item=>zakkaProduct(item,kind,brand,model,codes,rows)).filter(Boolean)
    .sort((a,b)=>Number(a.versionUnconfirmed)-Number(b.versionUnconfirmed)||a.cost-b.cost)
    .slice(0,15);
}

async function x3Fallback(kind,brand,model,codes,rows,keepScreenTechnologies=false) {
  const wanted=partnerKeys[kind];
  const label=brand==='apple'?'':brand==='motorola'?'Moto':
    brand==='xiaomi / redmi'&&/\bREDMI\b/.test(norm(model))?'Redmi':brandLabels[brand]?.split(' / ')[0]||'';
  const stem=networkStem(model)||baseModel(model);
  const terms=kind==='charge'?['placa carga','conector carga','subplaca']:kind==='screen'?['frontal','display']:['bateria'];
  const origin=x3Origin;
  // A classificação já validou o tipo da peça. Reutilize a análise do
  // catálogo para todos os anúncios desta consulta, evitando trabalho repetido.
  const matchPart=brand==='apple'?null:createBatteryMatcher(brand,model,codes,rows||[],()=>true);
  const signal=AbortSignal.timeout(12000);
  async function get(url) {
    let target=new URL(url);
    for(let i=0;i<3;i++) {
      if(target.origin!==origin)throw Error('redirect');
      const response=await fetch(target.href,{method:'GET',redirect:'manual',cache:'no-store',signal,headers:{Accept:'text/html'}});
      if([301,302,303,307,308].includes(response.status)){
        const location=response.headers.get('location');if(!location)throw Error('redirect');
        target=new URL(location,target);continue;
      }
      const html=await readLimited(response);
      if(/(?:cf-chl-|challenge-platform|access denied)/i.test(html))throw Error('blocked');
      return html;
    }
    throw Error('redirect');
  }
  try {
    const searchesByName=terms.map(term=>[term,label,stem].filter(Boolean).join(' '));
    const alternatives=[terms[0]+' '+baseModel(model),terms[0]+' '+stem.replace(/ /g,'')];
    const hardware=codes.map(hardwareStem).filter(Boolean).slice(0,2);
    const batteryCodes=kind==='battery'?Object.entries(verifiedBatteryModels)
      .filter(([,fit])=>fit.brand===brand&&fit.models.has(baseModel(model))).map(([code])=>code):[];
    // A busca genérica pode mostrar só as primeiras linhas do catálogo.
    // Manter as consultas pelo modelo e pedir também o termo usado pela loja.
    const nationalQuery=[kind==='charge'?'conector carga':terms[0],stem,'original nacional'].join(' ');
    const queries=[...new Set([...searchesByName,nationalQuery,...alternatives,
      ...[...hardware,...batteryCodes].map(code=>terms[0]+' '+code)])].slice(0,8);
    const searches=await Promise.allSettled(queries.map(async query=>{
      const url=new URL('/buscar',origin);url.searchParams.set('q',query);
      return parseX3Search(await get(url));
    }));
    const cards=[...new Map(searches.flatMap(s=>s.status==='fulfilled'?s.value:[]).map(c=>[c.url,c])).values()]
      .map(card=>({card,match:x3VerifiedPart(card.title,kind,brand,model,codes,rows,matchPart,true)}))
      .filter(x=>x.match&&wanted.has(x.match.key));
    const techRank=title=>kind!=='screen'?0:/\bAMOLED\b/i.test(title)?3:/\bOLED\b/i.test(title)?2:/\bINCELL\b/i.test(title)?0:1;
    cards.sort((a,b)=>techRank(b.card.title)-techRank(a.card.title));
    const counts=new Map(),selected=[];
    for(const item of cards) {
      // Reservar vagas para ambas as descrições na conferência das fichas.
      // O orçamento continua agrupado por qualidade e custo após a confirmação.
      const fields=[item.match.key,originalNational(item.card.title)];
      if(kind==='charge')fields.push(chargeBoardMark(item.card.title,brand,model)||'');
      if(keepScreenTechnologies)fields.push(advertisedScreen(item.card.title)?.family||'unknown',
        screenFrameStatus({description:item.card.title}),screenColors({description:item.card.title}).join(','));
      const key=fields.join('|');
      const n=counts.get(key)||0;
      if(n>=4||selected.length>=12)continue;
      counts.set(key,n+1);selected.push(item);
    }
    const checked=await Promise.all(selected.map(async({card,match})=>{
      try {
        const product=parseX3Product(await get(card.url));
        if(!product)return null;
        const confirmed=x3VerifiedPart(product.title,kind,brand,model,codes,rows,matchPart)||
          (kind==='battery'&&confirmedX3Battery(product,card.url,brand,model)?{...classifyX3Part(kind,product.title),shared:true}:null);
        if(!confirmed||confirmed.key!==match.key||!wanted.has(confirmed.key))return null;
        return {...confirmed,available:true,cost:product.cost,code:'x3:'+(product.sku||new URL(card.url).pathname),
          description:product.title,source:'X3 Distribuidora',sourceUrl:card.url,imageUrl:product.imageUrl,shippingProductId:product.shippingProductId,
          frame:kind==='screen'&&/\b(?:COM ARO|CA|C A)\b/.test(norm(product.title))&&!/\bSEM ARO\b/.test(norm(product.title))};
      }catch{return null;}
    }));
    return checked.filter(Boolean).sort((a,b)=>a.cost-b.cost||techRank(b.description)-techRank(a.description));
  }catch{return [];}
}


