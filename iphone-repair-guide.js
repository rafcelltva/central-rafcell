(() => {
  const get = id => document.getElementById(id);
  const guide = get('rafcell-iphone-guide');
  const history = get('iphoneHistory');
  if (!guide || !history) return;
  let lastKey = null;
  function sync() {
    const selected = typeof service === 'string' ? service : '';
    const brand = get('brand').value;
    const model = get('model').value.trim().toLowerCase();
    const applicable = brand === 'Apple' && (selected === 'Troca de tela' || selected === 'Troca de bateria');
    const key = [selected, brand, model].join('|');
    if (lastKey !== null && key !== lastKey && history.value) {
      history.value = '';
      if (typeof saveDraft === 'function') saveDraft();
    }
    lastKey = key;
    guide.hidden = !applicable;
    get('iphoneGuidePrompt').textContent = 'Confira se há algum aviso sobre ' +
      (selected === 'Troca de bateria' ? 'a bateria' : 'a tela') +
      '. Esta informação ajuda a equipe na avaliação.';
  }
  get('services').addEventListener('click', sync);
  get('brand').addEventListener('change', sync);
  get('model').addEventListener('input', sync);
  get('model').addEventListener('change', sync);
  history.addEventListener('change', () => { if (typeof saveDraft === 'function') saveDraft(); });
  window.addEventListener('pageshow', sync);
  sync();
})();
