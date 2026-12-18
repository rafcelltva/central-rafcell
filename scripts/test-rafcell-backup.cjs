const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const code = fs.readFileSync(__dirname + '/../apps-script/RafcellBackup.gs','utf8');
function fixture(privateFile = true) {
  const properties = new Map([['RAFCELL_ADMIN_PIN','secret-test'],['RAFCELL_DURACOES','{}']]);
  const files = new Map(), triggers = [];
  const event = {
    getTitle:()=> 'Rafcell - Cliente fictício',
    isRecurringEvent:()=> false, isAllDayEvent:()=> false, getId:()=> 'event-1',
    getStartTime:()=> new Date('2026-12-18T11:30:00Z'),
    getEndTime:()=> new Date('2026-12-18T12:30:00Z'),
    getDescription:()=> 'Cliente: Exemplo', getLocation:()=> 'Loja',
    getTag:k=> k === 'rafcellCancelled' ? '1' : null
  };
  const file = {
    data:'{}', trashed:false,
    getSharingAccess:()=> privateFile ? 'PRIVATE' : 'ANYONE',
    getEditors:()=> [], getViewers:()=> [], getId:()=> 'file-1',
    setContent(s){this.data=s;},
    getBlob(){return {getDataAsString:()=>this.data};},
    setTrashed(v){this.trashed=v;}
  };
  const context = vm.createContext({
    AGENDA:'test-calendar', Date, Number, JSON, Object, Array, MimeType:{PLAIN_TEXT:'text/plain'},
    CalendarApp:{getCalendarById:()=>({getEvents:()=>[event]})},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>properties.get(k)||null, setProperty:(k,v)=>properties.set(k,v)
    })},
    Utilities:{DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},
      computeDigest:(_,s)=>Array.from(crypto.createHash('sha256').update(s).digest()).map(x=>x>127?x-256:x)},
    DriveApp:{Access:{PRIVATE:'PRIVATE'}, createFile:()=>{files.set('file-1',file);return file;},
      getFileById:id=>files.get(id)},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
    ScriptApp:{getProjectTriggers:()=>triggers,
      newTrigger:name=>({timeBased(){return this;},everyDays(){return this;},atHour(){return this;},
        inTimezone(){return this;},create(){triggers.push({getHandlerFunction:()=>name});}})}
  });
  vm.runInContext(code,context);
  return {context,properties,file,triggers};
}
{
  const f=fixture();
  assert.equal(f.context.rafcellBackupInstall(),true);
  assert.equal(f.context.rafcellBackupVerifyLatest(),true);
  assert.equal(f.context.rafcellBackupRestorePreview().ok,true);
  assert.equal(f.context.rafcellBackupRestorePreview().count,1);
  assert.ok(!f.file.data.includes('secret-test'));
  assert.equal(f.context.rafcellBackupInstall(),true);
  assert.equal(f.triggers.length,1);
  f.file.data=f.file.data.replace('Exemplo','Alterado');
  assert.equal(f.context.rafcellBackupVerifyLatest(),false);
}
{
  const f=fixture(false);
  assert.equal(f.context.rafcellBackupInstall(),false);
  assert.equal(f.file.data,'{}');
  assert.equal(f.file.trashed,true);
  assert.equal(f.triggers.length,0);
}
console.log('Testes locais de backup e recuperação em memória passaram.');
