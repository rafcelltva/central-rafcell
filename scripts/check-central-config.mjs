import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sandbox = { window: {} };
runInNewContext(read('rafcell-config.js'), sandbox);
const config = sandbox.window.RAFCELL_CONFIG;
assert.ok(Object.isFrozen(config), 'Configuração deve ser imutável');
for (const key of ['agendaApi', 'reviewsEndpoint', 'pushApi']) {
  assert.equal(typeof config[key], 'string', key);
  assert.equal(new URL(config[key]).protocol, 'https:', key);
}
const pages = ['index.html', 'admin.html', 'meu-agendamento.html',
  'teste-visual.html', 'teste-visual-2.html', 'teste-visual-3.html'];
for (const path of pages) {
  const html = read(path);
  const configAt = html.indexOf('/rafcell-config.js?v=1');
  const apiAt = html.indexOf('const API=window.RAFCELL_CONFIG.agendaApi');
  assert.ok(configAt >= 0 && apiAt > configAt, path + ': ordem da configuração');
  assert.ok(!/const\s+API\s*=\s*['"]https:\/\/script\.google\.com\//.test(html), path + ': API repetida');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=|type\s*=\s*["']application\//i.test(match[1])) continue;
    new Script(match[2], { filename: path });
  }
}
assert.ok(read('google-reviews.js').includes('window.RAFCELL_CONFIG.reviewsEndpoint'));
assert.ok(read('admin.html').includes('window.RAFCELL_CONFIG.pushApi'));
console.log('Configuração central e scripts das páginas verificados.');
