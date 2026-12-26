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
  const percent = new Intl.NumberFormat('pt-BR', {style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const status = text => result.append(el('p', text, 'ap-status'));
  const supplierGroups = [
    ['Maxcell', 'maxcell'], ['X3 Distribuidora', 'x3'], ['Mercado Livre', 'mercado']
  ];
  function sourceLink(url, label) {
    let target;
    try { target = new URL(url); } catch { return null; }
    if (target.protocol !== 'https:') return null;
    const link = el('a', label);
    link.href = target.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function addPartPhoto(card, option, label) {
    let url;
    try { url = new URL(option.imageUrl); } catch { return; }
    const isMax = option.source === 'Maxcell' && url.origin === 'https://consultaestoque.app.br';
    const isX3 = option.source === 'X3 Distribuidora' && url.origin === 'https://cdn.awsli.com.br';
    if (!isMax && !isX3) return;
    const photo = el('img', null, 'ap-photo');
    photo.alt = label + ' · foto do catálogo ' + option.source;
    photo.loading = 'lazy';
    photo.decoding = 'async';
    photo.referrerPolicy = 'no-referrer';
    const alternatives = isMax && url.pathname.endsWith('.webp') ?
      ['png', 'jpg'].map(ext => url.href.replace(/\.webp$/, '.' + ext)) : [];
    photo.addEventListener('error', () => {
      if (alternatives.length) photo.src = alternatives.shift();
      else photo.remove();
    });
    photo.src = url.href;
    card.append(photo);
  }
  function renderMarket(data) {
    if (!Array.isArray(data.marketReferences)) return;
    const section = el('section', null, 'ap-market');
    section.append(el('h4', 'Referências de mercado'));
    if (!data.marketReferences.length) {
      section.append(el('p', data.marketStatus === 'unavailable' ?
        'As fontes de preço estão indisponíveis nesta consulta.' :
        'Nenhum preço publicado para este serviço e modelo nas fontes consultadas.'));
    }
    for (const reference of data.marketReferences) {
      if (!positive(reference.price)) continue;
      const row = el('div', null, 'ap-market-row');
      const description = el('div');
      const link = sourceLink(reference.url, reference.source);
      description.append(link || el('strong', reference.source), el('small', reference.title));
      row.append(description, el('strong', (reference.startingAt ? 'A partir de ' : '') + money(reference.price)));
      section.append(row);
    }
    result.append(section);
  }
  function renderPriceComparison(options, references) {
    if (!Array.isArray(references)) return;
    const market = references.filter(item => positive(item.price));
    const offers = options.flatMap(option => {
      const estimate = positive(option.price) ? option.price : option.referencePrice;
      const startingAt = !positive(estimate);
      const price = startingAt ? option.startingPrice : estimate;
      if (!positive(price)) return [];
      return [{price, quality:option.tier, source:option.source, startingAt,
        label:(option.label || option.tier || 'Opção') + (option.frame ? ' · com aro' : ''),
        pending:!positive(option.price) || option.available !== true || !!option.versionUnconfirmed || !!option.pending}];
    });
    if (!offers.length || !market.length) return;
    const section = el('section', null, 'ap-comparison');
    section.append(el('h4', 'Rafcell × mercado'));
    function selectPrice(title, items, format) {
      const label = el('label', title);
      const select = el('select');
      items.forEach((item, index) => {
        const option = el('option', format(item));
        option.value = String(index);
        select.append(option);
      });
      label.append(select);
      return {label, select};
    }
    const priceText = item => (item.startingAt ? 'A partir de ' : '') + money(item.price);
    const ourChoice = selectPrice('Preço Rafcell', offers,
      item => [item.label, item.source, priceText(item)].filter(Boolean).join(' · '));
    const marketChoice = selectPrice('Referência de mercado', market,
      item => [item.source, item.quality || 'Categoria não informada', priceText(item)].join(' · '));
    const inputs = el('div', null, 'ap-comparison-grid');
    inputs.append(ourChoice.label, marketChoice.label);
    const comparison = el('div');
    comparison.setAttribute('aria-live', 'polite');
    section.append(inputs, comparison);
    const preferred = offers.findIndex(item => !item.pending && item.quality &&
      market.some(reference => reference.quality === item.quality));
    ourChoice.select.selectedIndex = Math.max(0, preferred);
    const preferredReference = market.findIndex(item => item.quality && item.quality === offers[ourChoice.select.selectedIndex].quality);
    marketChoice.select.selectedIndex = Math.max(0, preferredReference);
    function updateComparison() {
      const ours = offers[ourChoice.select.selectedIndex];
      const other = market[marketChoice.select.selectedIndex];
      const maximum = Math.max(ours.price, other.price);
      const bars = el('div', null, 'ap-comparison-grid ap-comparison-bars');
      for (const [name, item, detail, color] of [
        ['Rafcell', ours, ours.label, 'rafcell'], ['Mercado', other, other.title, 'market']
      ]) {
        const card = el('div', null, 'ap-comparison-price');
        const track = el('div', null, 'ap-comparison-track');
        track.setAttribute('aria-hidden', 'true');
        const fill = el('span', null, 'ap-comparison-fill');
        fill.dataset.price = color;
        fill.style.width = (100 * item.price / maximum) + '%';
        track.append(fill);
        card.append(el('span', name), el('strong', priceText(item)),
          track, el('small', detail));
        bars.append(card);
      }
      const difference = Math.round((ours.price - other.price) * 100) / 100;
      const gap = difference === 0 ? 'Mesmo valor · 0%' :
        money(Math.abs(difference)) + (difference < 0 ? ' abaixo' : ' acima') +
        ' · ' + percent.format(difference / other.price);
      const delta = el('p', gap, 'ap-comparison-delta');
      delta.dataset.direction = difference < 0 ? 'below' : difference > 0 ? 'above' : 'same';
      const notes = ['Percentual calculado sobre o preço de mercado.'];
      if (!ours.quality || !other.quality) notes.push('Categoria não informada em uma das opções.');
      else if (ours.quality !== other.quality) notes.push('As peças são de categorias diferentes.');
      if (ours.pending) notes.push('Estimativa da Rafcell sujeita à confirmação.');
      if (ours.startingAt || other.startingAt) notes.push('A diferença considera o valor inicial anunciado.');
      comparison.replaceChildren(bars, delta, el('p', notes.join(' '), 'ap-muted'));
    }
    ourChoice.select.addEventListener('change', updateComparison);
    marketChoice.select.addEventListener('change', updateComparison);
    updateComparison();
    result.append(section);
  }
  const recommendationLabels = {
    best:'Melhor opção', alternative:'Alternativa', review:'Conferir antes de indicar',
    connector:'Melhor opção para conector', board:'Melhor opção para subplaca'
  };
  function renderPartGuide(data, service, options, groups) {
    if (!data.partGuide || !options.length) return;
    const guide = el('section', null, 'ap-part-guide');
    const factory = data.partGuide.factoryScreen;
    if (service === 'screen') {
      guide.append(el('h4', factory ? 'Tela de fábrica · ' + factory.label : 'Tela de fábrica a confirmar'));
      if (factory) {
        const link = sourceLink(factory.sourceUrl, 'Ver ficha do fabricante');
        if (link) guide.append(link);
      }
      if (!data.partGuide.hasBest) guide.append(el('p', factory ?
        'Nenhuma tela da mesma família de tecnologia com versão, estoque e preço confirmados nesta consulta.' :
        'Confira a tecnologia de fábrica antes de indicar uma tela.'));
    } else if (service === 'battery') {
      guide.append(el('h4', 'Indicação da bateria'));
      if (!data.partGuide.hasBest) guide.append(el('p', 'Confira a versão e a disponibilidade antes de indicar uma bateria.'));
    } else {
      guide.append(el('h4', 'Indicação para o reparo de carga'),
        el('p', 'O diagnóstico define se basta trocar o conector ou se é preciso substituir a subplaca.'));
    }
    const best = options.find(option => option.recommendation === 'best');
    if (best) {
      const jump = el('a', 'Ver melhor opção · ' + (best.label || best.tier) + (best.source ? ' · ' + best.source : ''));
      jump.href = '#ap-best-option';
      jump.addEventListener('click', event => {
        event.preventDefault();
        const card = document.getElementById('ap-best-option');
        if (card?.hidden) guide.querySelector('.ap-part-filters button')?.click();
        card?.scrollIntoView({block:'nearest'});
        card?.focus({preventScroll:true});
      });
      const shortcut = el('p');
      shortcut.append(jump);
      guide.append(shortcut);
    }
    if (service === 'screen' && factory) {
      const filters = el('div', null, 'ap-part-filters');
      filters.setAttribute('role', 'group');
      filters.setAttribute('aria-label', 'Filtrar telas');
      const buttons = [];
      for (const [name, test] of [
        ['Todas', () => true],
        ['Mesma tecnologia', option => option.technologyFit === 'same' && option.recommendation !== 'review'],
        ['Alternativas', option => option.recommendation === 'alternative'],
        ['A confirmar', option => option.recommendation === 'review']
      ]) {
        if (!options.some(test)) continue;
        const button = el('button', name);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(buttons.length === 0));
        button.addEventListener('click', () => {
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
          for (const {group, cards} of groups) {
            for (const {card, option} of cards) card.hidden = !test(option);
            group.hidden = cards.every(({card}) => card.hidden);
          }
        });
        buttons.push(button);
        filters.append(button);
      }
      if (buttons.length > 1) guide.append(filters);
    }
    result.append(guide);
  }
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
      renderMarket(data);
      return;
    }
    const options = Array.isArray(data.options) ? data.options : [];
    const renderedGroups = [];
    renderPartGuide(data, requestedService, options, renderedGroups);
    renderPriceComparison(options, data.marketReferences);
    const copyLines = [];
    const grouped = new Map();
    for (const o of options) {
      const source = o.source || 'Fornecedor a confirmar';
      if (!grouped.has(source)) grouped.set(source, []);
      grouped.get(source).push(o);
    }
    const sourceOrder = [...supplierGroups.map(group => group[0]), ...grouped.keys()];
    for (const source of new Set(sourceOrder)) {
      if (!grouped.has(source)) continue;
      const group = el('section', null, 'ap-supplier');
      group.dataset.supplier = supplierGroups.find(entry => entry[0] === source)?.[1] || 'pending';
      const heading = el('h4', null, 'ap-supplier-heading');
      const marker = el('span', null, 'ap-supplier-marker');
      marker.setAttribute('aria-hidden', 'true');
      heading.append(marker, el('span', source));
      group.append(heading);
      const cards = [];
      for (const o of grouped.get(source)) {
        const card = el('article', null, 'ap-card');
        const label = o.label || o.tier || 'Opção';
        card.append(el('h5', label + (o.frame ? ' · com aro' : '')));
        if (recommendationLabels[o.recommendation]) {
          const badge = el('span', recommendationLabels[o.recommendation], 'ap-recommendation');
          card.dataset.recommendation = o.recommendation;
          if (o.recommendation === 'best') {
            card.id = 'ap-best-option';
            card.tabIndex = -1;
          }
          card.append(badge);
        }
        if (requestedService === 'screen' && data.partGuide) {
          const technology = o.screenTechnology ? 'Tela anunciada: ' + o.screenTechnology : 'Tecnologia da peça a confirmar';
          card.append(el('p', technology + (o.technologyFit === 'different' ? ' · diferente da tela de fábrica' : ''), 'ap-muted'));
        }
        addPartPhoto(card, o, label);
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
        const product = sourceLink(o.sourceUrl, 'Abrir anúncio do fornecedor');
        if (product) card.append(product);
        group.append(card);
        cards.push({card, option:o});
      }
      renderedGroups.push({group, cards});
      result.append(group);
    }
    if (!options.length) status('Nenhuma opção encontrada.');
    if (data.pricing?.description) status(data.pricing.description);
    renderMarket(data);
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
