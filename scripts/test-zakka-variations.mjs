import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compactCatalog} from './refresh-zakka-catalog.mjs';
import {zakkaProduct,comparePartSources,assessAdminParts,suggestedPrice} from '../screen-quote-worker.js';
const parent={id:1,name:'FRONTAL SAMSUNG A54 ORIGINAL NACIONAL COM ARO',type:'variable',is_in_stock:true,is_purchasable:true,
 permalink:'https://zakkacell.com/produto/frontal-a54/',categories:[{name:'Samsung'}],images:[]};
const variation=(id,price,color,stock=true)=>({id,parent:1,type:'variation',is_in_stock:stock,is_purchasable:true,
 variation:'Cor: '+color,prices:{currency_code:'BRL',currency_minor_unit:2,price:String(price)}});
const products=compactCatalog([parent],[variation(2,40000,'PRETO'),variation(3,40000,'VERDE'),
 variation(4,42000,'ROXA'),variation(5,30000,'AZUL',false)]);
assert.equal(products.length,2);
assert.deepEqual(products[0].variantLabels,['Cor: PRETO','Cor: VERDE']);
assert.equal(products.some(p=>p.prices.price==='30000'),false);
const rows=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8')).samsung;
const z=zakkaProduct(products[0],'screen','samsung','Galaxy A54 5G',['SM-A546B'],rows);
assert.ok(z&&z.available&&!z.versionUnconfirmed);
const za={...z,price:suggestedPrice(z.cost)};
const x={tier:'Original informada',source:'X3 Distribuidora',cost:499,price:920,available:true,
 description:'FRONTAL SAMSUNG A54 5G ORIGINAL COM ARO'};
assert.equal(assessAdminParts([x,za],'screen','samsung','Galaxy A54 5G').options.find(o=>o.recommendation==='best').source,'Zakka Cell');
assert.ok(comparePartSources({...x,tier:'Premium',cost:250},{...za,tier:'Premium',cost:180})>0);
console.log('Variações, estoque e menor custo por qualidade: OK');
