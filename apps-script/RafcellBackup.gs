// Backup privado da agenda. Requer autorização de acesso ao Google Drive.
// Não altera eventos, não envia mensagens e não exporta senhas ou chaves.
const RB_TAGS = [
  'rafcellCancelOrigin','rafcellCancelReason','rafcellCancelled',
  'rafcellCancelledAt','rafcellCustomerHash','rafcellMoveDate',
  'rafcellMoveHour','rafcellMoveRequest','rafcellPickup',
  'rafcellPickupConfirmed','rafcellReminder'
];

function rbDigest_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function(b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function rbPrivate_(file) {
  return file.getSharingAccess() === DriveApp.Access.PRIVATE &&
    file.getEditors().length === 0 && file.getViewers().length === 0;
}

function rbPayload_() {
  const calendar = CalendarApp.getCalendarById(AGENDA);
  if (!calendar) throw new Error('CALENDAR_UNAVAILABLE');
  const events = calendar.getEvents(new Date('1970-01-01T00:00:00Z'), new Date('2100-01-01T00:00:00Z'));
  const records = [];
  events.forEach(function(event) {
    const title = event.getTitle();
    if (!/^(Rafcell - |Bloqueio Rafcell)/.test(title)) return;
    // Séries recorrentes exigem tratamento específico para preservar ocorrências.
    if (event.isRecurringEvent()) throw new Error('RECURRING_REVIEW_REQUIRED');
    const tags = {};
    RB_TAGS.forEach(function(key) {
      const value = event.getTag(key);
      if (value !== null && value !== '') tags[key] = value;
    });
    records.push({
      id: event.getId(), title: title, start: event.getStartTime().toISOString(),
      end: event.getEndTime().toISOString(), allDay: event.isAllDayEvent(),
      description: event.getDescription() || '', location: event.getLocation() || '',
      tags: tags
    });
  });
  const props = PropertiesService.getScriptProperties();
  return {
    format: 'rafcell-agenda-backup', version: 1, createdAt: new Date().toISOString(),
    calendarId: AGENDA, records: records,
    settings: {
      durations: props.getProperty('RAFCELL_DURACOES'),
      remindersActive: props.getProperty('RAFCELL_REMINDERS_ACTIVE'),
      adminPinConfigured: !!props.getProperty('RAFCELL_ADMIN_PIN'),
      customerLinkSecretConfigured: !!props.getProperty('RAFCELL_CUSTOMER_LINK_SECRET')
    }
  };
}

function rbVerify_(envelope) {
  if (!envelope || typeof envelope.payload !== 'string' ||
      rbDigest_(envelope.payload) !== envelope.sha256) throw new Error('CHECKSUM');
  const payload = JSON.parse(envelope.payload);
  if (payload.format !== 'rafcell-agenda-backup' || payload.version !== 1 ||
      !payload.calendarId || !Array.isArray(payload.records)) throw new Error('FORMAT');
  const ids = Object.create(null);
  payload.records.forEach(function(record) {
    if (!record.id || ids[record.id] || !record.start || !record.end ||
        !Number.isFinite(Date.parse(record.start)) || !Number.isFinite(Date.parse(record.end)) ||
        Date.parse(record.end) <= Date.parse(record.start) || !record.tags) throw new Error('RECORD');
    ids[record.id] = true;
  });
  return payload.records.length;
}

function rafcellBackupCreate() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return false;
  const props = PropertiesService.getScriptProperties();
  let file = null;
  try {
    const payload = JSON.stringify(rbPayload_());
    const envelope = { payload: payload, sha256: rbDigest_(payload) };
    const count = rbVerify_(envelope);
    // Cria primeiro um arquivo vazio. Só grava dados após verificar o acesso.
    file = DriveApp.createFile('Rafcell-agenda-backup-' + new Date().toISOString().replace(/[:.]/g,'-') + '.json', '{}', MimeType.PLAIN_TEXT);
    if (!rbPrivate_(file)) throw new Error('NOT_PRIVATE');
    file.setContent(JSON.stringify(envelope));
    if (!rbPrivate_(file) || rbVerify_(JSON.parse(file.getBlob().getDataAsString('UTF-8'))) !== count)
      throw new Error('READBACK');
    props.setProperty('RAFCELL_BACKUP_STATE', JSON.stringify({ok:true, at:new Date().toISOString(), fileId:file.getId(), count:count}));
    return true;
  } catch (error) {
    // A cópia incompleta pode ser descartada. Os eventos originais permanecem intactos.
    if (file) { try { file.setTrashed(true); } catch (ignored) {} }
    const safeReasons = ['CALENDAR_UNAVAILABLE','RECURRING_REVIEW_REQUIRED','NOT_PRIVATE','READBACK','CHECKSUM','FORMAT','RECORD'];
    const reason = safeReasons.indexOf(error && error.message) >= 0 ? error.message : 'SERVICE_ERROR';
    props.setProperty('RAFCELL_BACKUP_STATE', JSON.stringify({ok:false, at:new Date().toISOString(), reason:reason}));
    return false;
  } finally {
    lock.releaseLock();
  }
}

function rafcellBackupVerifyLatest() {
  const props = PropertiesService.getScriptProperties();
  const state = JSON.parse(props.getProperty('RAFCELL_BACKUP_STATE') || '{}');
  if (!state.ok || !state.fileId) return false;
  try {
    const file = DriveApp.getFileById(state.fileId);
    return rbPrivate_(file) && rbVerify_(JSON.parse(file.getBlob().getDataAsString('UTF-8'))) === state.count;
  } catch (error) { return false; }
}

// Simula a leitura para recuperação em memória. Não cria eventos.
function rafcellBackupRestorePreview() {
  const props = PropertiesService.getScriptProperties();
  const state = JSON.parse(props.getProperty('RAFCELL_BACKUP_STATE') || '{}');
  if (!state.ok || !state.fileId) return {ok:false};
  try {
    const file = DriveApp.getFileById(state.fileId);
    if (!rbPrivate_(file)) return {ok:false};
    const envelope = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
    const count = rbVerify_(envelope);
    const decoded = JSON.parse(envelope.payload);
    const valid = count === state.count && decoded.records.every(function(r) {
      return typeof r.title === 'string' && typeof r.description === 'string' &&
        typeof r.location === 'string' && typeof r.allDay === 'boolean' &&
        Object.keys(r.tags).every(function(k) { return RB_TAGS.indexOf(k) >= 0; });
    });
    return {ok:valid, count:count, createdAt:decoded.createdAt};
  } catch (error) { return {ok:false}; }
}

function rafcellBackupInstall() {
  if (!rafcellBackupCreate() || !rafcellBackupVerifyLatest()) return false;
  const existing = ScriptApp.getProjectTriggers().filter(function(t) {
    return t.getHandlerFunction() === 'rafcellBackupCreate';
  });
  if (!existing.length) {
    ScriptApp.newTrigger('rafcellBackupCreate').timeBased().everyDays(1)
      .atHour(3).inTimezone('America/Sao_Paulo').create();
  }
  return true;
}
