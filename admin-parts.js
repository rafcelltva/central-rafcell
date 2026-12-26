(() => {
  'use strict';
  const app = document.getElementById('app');
  const anchor = document.getElementById('durationPanel');
  if (!app || !anchor) return;

  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const panel = el('section');
  panel.id = 'adminParts';
  panel.setAttribute('aria-labelledby', 'adminPartsTitle');
  const title = el('h2', 'Consulta de peças');
  title.id = 'adminPartsTitle';
  panel.append(title, el('p', 'Consulte os valores atuais para orientar o orçamento. Nenhum agendamento será criado.'));
  const services = el('div', null, 'ap-services');
  services.setAttribute('aria-label', 'Serviço');
  const choices = [['screen', 'Troca de tela'], ['battery', 'Troca de bateria'], ['charge', 'Conector de carga']];
  let service = 'screen', selected = null, timer, searchController, quoteController, sequence = 0, quoteSequence = 0;
  const buttons = new Map();
  for (const [value, label] of choices) {
    const button = el('button');
    button.type = 'button';
    button.dataset.service = value;
    const art = el('span', null, 'ap-service-art');
    art.setAttribute('aria-hidden', 'true');
    button.append(art, el('span', label, 'ap-service-name'));
    button.setAttribute('aria-pressed', String(value === service));
    button.addEventListener('click', () => {
      service = value;
      for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(key === service));
      clearQuote();
      if (selected || (manual.open && brand.value && model.value.trim())) runQuote();
    });
    buttons.set(value, button);
    services.append(button);
  }
  panel.append(services);
  const form = el('form');
  const modelLabel = el('label', 'Modelo do aparelho');
  modelLabel.htmlFor = 'apModel';
  const model = el('input');
  model.id = 'apModel';
  model.autocomplete = 'off';
  model.maxLength = 75;
  model.placeholder = 'Ex.: Galaxy A15 5G, Moto G15 ou iPhone 13';
  const suggestions = el('div', null, 'ap-suggestions');
  const searchStatus = el('p', '', 'ap-status');
  searchStatus.setAttribute('role', 'status');
  const manual = el('details', null, 'ap-manual');
  manual.append(el('summary', 'Não encontrei o modelo'));
  const brandLabel = el('label', 'Marca para busca manual');
  brandLabel.htmlFor = 'apBrand';
  const brand = el('select');
  brand.id = 'apBrand';
  const placeholder = el('option', 'Selecione a marca');
  placeholder.value = '';
  brand.append(placeholder);
  for (const name of ['Samsung','Motorola','Apple','Xiaomi / Redmi','POCO','Realme','Nokia','LG','Asus','Honor','Huawei','Oppo','Vivo','Infinix','Tecno','Sony','Google','Blackview','Doogee','Hotwav','Multilaser / Multi','Positivo']) {
    const option = el('option', name);
    option.value = name;
    brand.append(option);
  }
  manual.append(brandLabel, brand, el('p', 'Informe a versão completa, incluindo 4G ou 5G quando houver.'));
  const actions = el('div', null, 'ap-actions');
  const submit = el('button', 'Consultar novamente', 'ap-primary');
  actions.style.display = 'none';
  submit.type = 'submit';
  actions.append(submit);
  form.append(modelLabel, model, suggestions, searchStatus, manual, actions);
  panel.append(form);
  const result = el('div', null, 'ap-results');
  result.setAttribute('aria-live', 'polite');
  panel.append(result);
  panel.hidden = true;
  app.append(panel);

  function clearQuote() {
    quoteSequence++;
    quoteController?.abort();
    result.replaceChildren();
    submit.disabled = false;
    actions.style.display = 'none';
  }
  function stopSearch() {
    sequence++;
    clearTimeout(timer);
    searchController?.abort();
    suggestions.replaceChildren();
  }
  function selectDevice(device) {
    stopSearch();
    selected = {brand: device.brand, model: device.label};
    model.value = device.label;
    searchStatus.textContent = 'Selecionado · ' + device.brand + ' · ' + device.label;
    manual.open = false;
    clearQuote();
    runQuote();
  }
  model.addEventListener('input', () => {
    selected = null;
    stopSearch();
    clearQuote();
    const query = model.value.trim(), current = sequence;
    searchStatus.textContent = query.length < 3 ? 'Digite pelo menos 3 caracteres e escolha a versão.' : 'Buscando modelos…';
    if (query.length < 3 || query.length > 48) return;
    timer = setTimeout(async () => {
      searchController = new AbortController();
      try {
        const appleSearch = window.RafcellAppleSearch;
        let devices = appleSearch?.find(query) ?? null, data = {};
        if (devices === null && appleSearch && appleSearch.query(query) !== null) {
          try { await appleSearch.load(); devices = appleSearch.find(query); } catch {}
        }
        if (devices === null) {
          const params = new URLSearchParams({brand: 'auto', kind: 'any', q: query});
          const response = await fetch('/api/device-search?' + params, {cache: 'no-store', signal: searchController.signal});
          data = await response.json();
          if (!response.ok) throw Error();
          devices = Array.isArray(data.devices) ? data.devices : [];
        }
        if (current !== sequence) return;
        searchStatus.textContent = devices.length > 20 ? 'Role a lista ou digite o modelo e a versão completa.' :
          devices.length ? 'Escolha a versão correta.' :
          data.unavailable ? 'Busca temporariamente indisponível. Use a opção manual.' : 'Nenhum modelo localizado. Use a opção manual.';
        const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const only = devices.length === 1 ? devices[0] : null;
        if (only?.brand && only?.label && [only.label, only.brand + ' ' + only.label].some(v => normalize(v) === normalize(query))) {
          selectDevice(only);
          return;
        }
        for (const device of devices) {
          if (!device.brand || !device.label) continue;
          const b = el('button', device.brand === 'Apple' ? device.label : device.brand + ' · ' + device.label);
          b.type = 'button';
          b.addEventListener('click', () => selectDevice(device));
          suggestions.append(b);
        }
      } catch (error) {
        if (current === sequence && error.name !== 'AbortError') searchStatus.textContent = 'Falha na busca. Tente novamente ou informe a marca.';
      }
    }, 350);
  });

  const money = n => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(n);
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const status = text => result.append(el('p', text, 'ap-status'));
  function render(data, requestedService, device) {
    const title = el('h3', choices.find(c => c[0] === requestedService)[1] + ' · ' + (data.model || device.model));
    result.append(title);
    if (data.checkedAt && !Number.isNaN(Date.parse(data.checkedAt))) {
      const when = new Intl.DateTimeFormat('pt-BR', {timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(data.checkedAt));
      status('Consultado em ' + when + ' · horário de São Paulo');
    }
    if (data.state !== 'ok') {
      status(data.state === 'model-unverified' ? 'Modelo ou versão não confirmado. Confira o código do aparelho.' :
        'Nenhuma opção confirmada agora. Confira o modelo ou tente novamente.');
      return;
    }
    const options = Array.isArray(data.options) ? data.options : [];
    const copyLines = [];
    for (const o of options) {
      const card = el('article', null, 'ap-card');
      const label = o.label || o.tier || 'Opção';
      card.append(el('h3', label + (o.frame ? ' · com aro' : '')));
      if (o.source) card.append(el('p', 'Fornecedor: ' + o.source, 'ap-muted'));
      const confirmed = positive(o.price) && o.available === true && !o.versionUnconfirmed;
      if (confirmed) {
        card.append(el('div', money(o.price), 'ap-price'), el('p', 'Estimativa total com o serviço.'));
        copyLines.push(label + (o.frame ? ' com aro' : '') + ' — ' + money(o.price));
      } else if (positive(o.referencePrice)) {
        card.append(el('div', money(o.referencePrice), 'ap-price'),
          el('p', 'Estimativa com instalação. ' +
            (o.versionUnconfirmed ? 'Compatibilidade a confirmar.' : !o.available ? 'Disponibilidade a confirmar.' : 'Confirme antes de fechar.')));
      } else if (positive(o.referenceRange?.min) && positive(o.referenceRange?.max)) {
        card.append(el('div', money(o.referenceRange.min) + ' a ' + money(o.referenceRange.max), 'ap-price'),
          el('p', requestedService === 'battery' ? 'Faixa com instalação. Gama do aparelho a confirmar.' :
            'Faixa com instalação. Tipo de conector ou versão a confirmar.'));
      } else if (positive(o.serviceRange?.min) && positive(o.serviceRange?.max)) {
        card.append(el('div', money(o.serviceRange.min) + ' a ' + money(o.serviceRange.max), 'ap-price'),
          el('p', 'Referência do serviço. Total a confirmar.'));
      } else if (positive(o.startingPrice)) {
        card.append(el('div', 'A partir de ' + money(o.startingPrice), 'ap-price'), el('p', 'Valor inicial sujeito à avaliação.'));
        copyLines.push(label + ' — a partir de ' + money(o.startingPrice));
      } else if (o.available && positive(o.cost)) {
        card.append(el('div', 'Peça: ' + money(o.cost), 'ap-price'),
          el('p', 'Custo informado pelo fornecedor. Total com serviço a confirmar.'));
      } else {
        card.append(el('div', 'Sob consulta', 'ap-price'));
      }
      const details = [];
      if (positive(o.cost)) details.push('Custo informado: ' + money(o.cost));
      if (o.code && !String(o.code).includes('sob-consulta')) details.push('Código: ' + o.code);
      if (!o.available) details.push('Disponibilidade a confirmar');
      if (o.branches?.length) details.push('Estoque em ' + o.branches.join(', '));
      if (o.versionUnconfirmed || o.shared) details.push('Confira a compatibilidade e a versão');
      if (o.marking) details.push('Marcação: ' + o.marking);
      if (details.length) card.append(el('p', details.join(' · '), 'ap-muted'));
      if (o.description && !String(o.code || '').includes('sob-consulta')) card.append(el('p', o.description, 'ap-muted'));
      if (positive(o.reference)) card.append(el('p', 'Referência de mercado: ' + money(o.reference), 'ap-muted'));
      result.append(card);
    }
    if (!options.length) status('Nenhuma opção encontrada.');
    if (data.pricing?.description) status(data.pricing.description);
    if (data.marketStatus === 'unavailable') status('Referência de mercado indisponível nesta consulta.');
    if (data.marketStatus === 'no-match') status('Sem referência de mercado equivalente encontrada.');
    status('Confirme peça, disponibilidade e valor antes de fechar o serviço.');
    if (copyLines.length) {
      const copy = el('button', 'Copiar estimativas para o cliente');
      copy.type = 'button';
      const feedback = el('p', '', 'ap-status');
      copy.addEventListener('click', async () => {
        const text = 'Rafcell Celulares · ' + device.model + '\n' + choices.find(c => c[0] === requestedService)[1] + '\n' +
          copyLines.join('\n') + '\nValores estimados, sujeitos à avaliação e disponibilidade.';
        try { await navigator.clipboard.writeText(text); feedback.textContent = 'Copiado.'; }
        catch { const field = el('textarea'); field.value = text; field.readOnly = true; result.append(field); field.select(); feedback.textContent = 'Selecione e copie o texto.'; }
      });
      result.append(copy, feedback);
    }
  }
  brand.addEventListener('change', () => {
    if (manual.open && brand.value && model.value.trim()) { clearQuote(); runQuote(); }
  });
  model.addEventListener('change', () => {
    if (manual.open && brand.value && model.value.trim()) { clearQuote(); runQuote(); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    runQuote();
  });
  async function runQuote() {
    clearQuote();
    const token = sessionStorage.getItem('rafcellAdminToken');
    if (!token) { status('Entre novamente no painel.'); return; }
    let device = selected;
    if (!device && manual.open && brand.value && model.value.trim()) {
      device = {brand: brand.value, model: model.value.trim()};
      stopSearch();
    }
    if (!device) { status('Selecione uma versão da lista ou informe a marca na busca manual.'); return; }
    const requestedService = service, current = quoteSequence;
    const endpoint = {screen:'/api/screen-review',battery:'/api/battery-review',charge:'/api/charge-review'}[service];
    quoteController = new AbortController();
    const controller = quoteController;
    const timeout = setTimeout(() => controller.abort(), 70000);
    submit.disabled = true;
    status('Consultando fornecedor e referências…');
    try {
      let response;
      try {
        response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({token,brand:device.brand,model:device.model}),signal:controller.signal});
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        response = null;
      }
      if (current !== quoteSequence) return;
      // A consulta pública já oferece as estimativas aos visitantes. Ela não recebe a sessão
      // e não retorna custos internos. A agenda e as operações administrativas seguem protegidas.
      const publicMode = !response || [502,503,504].includes(response.status);
      if (publicMode) {
        const publicEndpoint = {screen:'/api/screen-quote',battery:'/api/battery-quote',charge:'/api/charge-quote'}[requestedService];
        const params = new URLSearchParams({brand:device.brand,model:device.model});
        response = await fetch(publicEndpoint + '?' + params, {signal:controller.signal,credentials:'omit',cache:'no-store'});
      }
      if (current !== quoteSequence) return;
      result.replaceChildren();
      if (!response.ok) {
        status(response.status === 401 ? 'Sessão expirada. Entre novamente no painel.' : 'Consulta indisponível. Tente novamente.');
        return;
      }
      const data = await response.json();
      if (current !== quoteSequence) return;
      if (publicMode) status('Exibindo estimativas públicas do site. Fornecedor e custos internos indisponíveis nesta consulta.');
      render(data, requestedService, device);
    } catch (error) {
      if (current === quoteSequence) { result.replaceChildren(); status(error.name === 'AbortError' ? 'A consulta demorou. Tente novamente.' : 'Não foi possível consultar. Tente novamente.'); }
    } finally {
      clearTimeout(timeout);
      if (current === quoteSequence) { submit.disabled = false; actions.style.display = ''; }
    }
  }
  document.addEventListener('rafcell-device-catalog-ready', () => {
    if (model.value.trim() && !selected && window.RafcellAppleSearch?.query(model.value) !== null)
      model.dispatchEvent(new Event('input'));
  });
  document.getElementById('logout')?.addEventListener('click', () => {
    stopSearch(); clearQuote(); selected = null; model.value = ''; brand.value = ''; manual.open = false; searchStatus.textContent = '';
  });
})();
