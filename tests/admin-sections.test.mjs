import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../admin-sections.js', import.meta.url), 'utf8');
function setup(hash = '') {
  class Element {
    constructor(href) { this.attrs = {href}; this.events = {}; this.hidden = false; this.clicks = 0; }
    setAttribute(k,v) { this.attrs[k] = v; }
    removeAttribute(k) { delete this.attrs[k]; }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(k,f) { this.events[k] = f; }
    click() { this.clicks++; }
  }
  const ids = {
    adminAgendaView: new Element(), adminParts: new Element(),
    adminAgendaJump: new Element('#adminAgendaView'), adminPartsJump: new Element('#adminParts'),
    agendaTab: new Element()
  };
  const events = {}, location = {hash};
  const window = {location, history: {pushState(_s,_t,h) { location.hash=h; }},
    addEventListener(k,f) { events[k]=f; }, scrollTo() {}};
  vm.runInNewContext(source, {window, document: {getElementById: id => ids[id]}});
  function click(id, extra={}) {
    let prevented=false;
    ids[id].events.click({button:0, preventDefault(){prevented=true;}, ...extra});
    return prevented;
  }
  return {ids,window,events,click};
}
test('agenda is the default and parts stay hidden', () => {
  const {ids}=setup();
  assert.equal(ids.adminAgendaView.hidden,false);
  assert.equal(ids.adminParts.hidden,true);
  assert.equal(ids.adminAgendaJump.attrs['aria-current'],'page');
});
test('sections switch independently and preserve deep links', () => {
  const {ids,window,events,click}=setup('#adminParts');
  assert.equal(ids.adminAgendaView.hidden,true);
  assert.equal(ids.adminParts.hidden,false);
  assert.equal(click('adminAgendaJump'),true);
  assert.equal(window.location.hash,'#adminAgendaView');
  assert.equal(ids.adminAgendaView.hidden,false);
  assert.equal(ids.adminParts.hidden,true);
  assert.equal(ids.agendaTab.clicks,1);
  window.location.hash='#adminParts'; events.popstate();
  assert.equal(ids.adminParts.hidden,false);
  assert.equal(ids.adminAgendaView.hidden,true);
  assert.equal(ids.adminPartsJump.attrs['aria-current'],'page');
});
test('modified links retain browser behavior', () => {
  const {ids,click}=setup();
  assert.equal(click('adminPartsJump',{ctrlKey:true}),false);
  assert.equal(ids.adminParts.hidden,true);
});

test('notification controls belong to the agenda section', () => {
  const html=readFileSync(new URL('../admin.html', import.meta.url),'utf8');
  const start=html.indexOf("(()=>{const panel=document.createElement('details');panel.id='pushPanel'");
  assert.notEqual(start,-1);
  const code=html.slice(start,html.indexOf('</script>',start));
  const mounted=[];
  const agenda={prepend(panel){mounted.push(['agenda',panel.id]);}};
  const app={append(panel){mounted.push(['app',panel.id]);}};
  const document={
    createElement(){return {};},
    getElementById(id){return id==='adminAgendaView'?agenda:id==='app'?app:{};}
  };
  vm.runInNewContext(code,{document,window:{addEventListener(){}},navigator:{},token:''});
  assert.deepEqual(mounted,[['agenda','pushPanel']]);
});
