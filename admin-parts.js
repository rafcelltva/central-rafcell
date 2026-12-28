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
  const percent = new Intl.NumberFormat('pt-BR', {style:'percent',maximumFractionDigits:1});
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const status = text => result.append(el('p', text, 'ap-status'));
  const supplierGroups = [
    ['Maxcell', 'maxcell'], ['Zakka Cell', 'zakka'], ['X3 Distribuidora', 'x3'], ['Mercado Livre', 'mercado']
  ];
  const destination = 'Taiúva · 14720-190';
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
    const isZakka = option.source === 'Zakka Cell' && url.origin === 'https://zakkacell.com' && url.pathname.startsWith('/wp-content/uploads/');
    const isMercado = option.source === 'Mercado Livre' && url.protocol === 'https:' && /^http2?\.mlstatic\.com$/.test(url.hostname);
    if (!isMax && !isX3 && !isZakka && !isMercado) return;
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
  function marketForPart(option, service, references) {
    const offers = (Array.isArray(references) ? references : []).filter(item => positive(item.price) &&
      (service !== 'charge' || item.serviceKind === (option.kind === 'conector' ? 'conector' : 'subplaca')));
    if (service === 'screen') {
      const selection = option.marketByColor?.[option.color] || option.marketSelection;
      const fit = selection?.fit;
      const selected = references?.[selection?.index];
      const related = (fit === 'match' || fit === 'unspecified') && offers.includes(selected);
      return {offers, reference:related ? selected : null, exact:related && fit === 'match'};
    }
    const tier = option.connectorOriginal ? 'Original informada' : option.tier;
    const verified = offers.filter(item => !item.versionUnconfirmed && !option.versionUnconfirmed);
    const equivalent = verified.find(item => item.quality === tier);
    return {offers, reference:equivalent || verified.find(item => !item.quality), exact:!!equivalent};
  }
  function renderMercadoSearch(data, service, device, target=result) {
    const marketplace = data.mercadoLivre;
    if (marketplace?.state === 'not-needed') return;
    const terms = {screen:['tela'],battery:['bateria'],charge:['subplaca carga','conector carga']};
    const searches = marketplace?.searches || terms[service].map(term => ({
      label:term,
      url:'https://lista.mercadolivre.com.br/'+encodeURIComponent([term, device.brand === 'Apple' ? '' : device.brand, device.model]
        .filter(Boolean).join(' ').replace(/\s+/g,'-'))
    }));
    const box = el('section', null, 'ap-mercado-search');
    box.append(el('h4', 'Buscar peças no Mercado Livre'));
    const links = el('div');
    for (const search of searches) {
      const link = sourceLink(search.url, 'Buscar '+search.label);
      if (link) links.append(link);
    }
    box.append(links);
    if(marketplace?.references?.length){
      const refs=el('details',null,'ap-supplier-detail');
      refs.append(el('summary','Referências de mercado fora do orçamento'));
      for(const ref of marketplace.references){
        const link=sourceLink(ref.sourceUrl,ref.description+' · '+money(ref.cost));
        if(link)refs.append(link);
      }
      box.append(refs);
    }
    if (marketplace?.state !== 'matched') {
      const message = marketplace?.reason === 'access-denied' ? 'O Mercado Livre recusou a consulta automática.' :
        marketplace?.state === 'authorization-required' ? 'A busca automática depende da autorização da API do Mercado Livre.' :
        marketplace?.state === 'no-match' ? 'A busca automática não confirmou anúncios compatíveis.' :
        'A busca automática está indisponível nesta consulta.';
      box.append(el('small', message + ' No anúncio, use o CEP 14720-190.'));
    }
    target.append(box);
  }
  function shippingRateText(rate) {
    let delivery = '';
    if (rate.date) delivery = ' · previsão ' + rate.date.split('-').reverse().join('/');
    else if (Number.isInteger(rate.days)) delivery = ' · ' + rate.days + (rate.days === 1 ? ' dia útil' : ' dias úteis');
    return money(rate.price) + (rate.name ? ' · ' + rate.name : '') + delivery;
  }
  function partArrival(option) {
    if (option.available !== true || option.versionUnconfirmed) return '';
    if (option.source === 'Maxcell') return 'Peça disponível · chegada geralmente em 1 dia útil';
    if (option.source === 'Zakka Cell') {
      const date = option.catalogUpdatedAt && new Date(option.catalogUpdatedAt);
      const stamp = date && Number.isFinite(date.getTime()) ? ' · catálogo de ' + date.toLocaleDateString('pt-BR', {timeZone:'America/Sao_Paulo'}) : '';
      return 'Estoque e prazo a confirmar com a Zakka Cell' + stamp;
    }
    if (option.source !== 'X3 Distribuidora' && option.source !== 'Mercado Livre') return '';
    const rate = option.shipping?.quickest?.[0] || option.shipping?.fastest || option.shipping?.lowest;
    if (rate?.date) return 'Sob encomenda · chegada prevista para ' + rate.date.split('-').reverse().join('/');
    if (Number.isInteger(rate?.days) && rate.days > 0)
      return 'Sob encomenda · chegada em ' + rate.days + (rate.days === 1 ? ' dia útil' : ' dias úteis');
    return 'Sob encomenda · prazo da peça a confirmar';
  }
  const delivered = o => positive(o.deliveredCost) ? o.deliveredCost : o.cost;
  function costDetail(o) {
    if (!positive(o.cost)) return '';
    const freight = o.shipping?.lowest?.price;
    return 'Peça ' + money(o.cost) + (positive(freight) ? ' + frete ' + money(freight) : '');
  }
  function renderPartShipping(card, option) {
    if (!option.shipping) return;
    const shipping = el('div', null, 'ap-part-shipping');
    shipping.append(el('strong', 'Frete para ' + destination));
    const arrival = partArrival(option);
    if (arrival) shipping.append(el('small', arrival));
    const {lowest, fastest, status} = option.shipping;
    if (status === 'fixed' && positive(option.deliveredCost)) {
      shipping.append(el('div', costDetail(option)), el('strong','Custo total · ' + money(option.deliveredCost)));
    } else if (lowest) {
      shipping.append(el('div', (fastest ? 'Mais econômico · ' : '') + shippingRateText(lowest)));
      if (fastest) shipping.append(el('div', 'Mais rápido · ' + shippingRateText(fastest)));
      if (positive(option.cost)) shipping.append(el('small', 'Peça + frete ' +
        (fastest ? 'mais econômico · ' : '· ') + money(option.cost + lowest.price)));
    } else if (status === 'unavailable') {
      shipping.append(el('small', 'Frete e prazo a confirmar no anúncio.'));
    }
    card.append(shipping);
  }
  function chargingRates(r) {
    if(!r)return '';
    const v8=r.v8?'V8 por '+money(r.v8)+' · ':'';
    return v8+(r.typeC?'Type-C '+(r.starting?'a partir de ':'por ')+money(r.typeC):
      'Type-C de gama baixa por '+money(r.low)+', média por '+money(r.mid)+' e alta a partir de '+money(r.high));
  }
  function cardEstimate(option, service) {
    if(service==='charge'&&option.kind==='conector'&&option.serviceOnly) {
      const start=positive(option.startingPrice),value=start?option.startingPrice:option.price;
      const note=chargingRates(option.conditionalRates);
      return {text:note?'A confirmar':(start?'A partir de ':'')+money(value),value,copy:true,startingAt:start,
        note:note||'Troca só do conector, mantendo a subplaca original.'};
    }
    const ranged = range => positive(range?.min) && positive(range?.max);
    if (positive(option.price) && option.available === true && !option.versionUnconfirmed)
      return {text:money(option.price), value:option.price, copy:true, note:'Total estimado com instalação.'};
    if (positive(option.referencePrice))
      return {text:money(option.referencePrice), value:option.referencePrice,
        note:option.versionUnconfirmed?'Compatibilidade a confirmar.':!option.available?'Disponibilidade a confirmar.':'Confirme antes de fechar.'};
    if (ranged(option.referenceRange))
      return {text:money(option.referenceRange.min)+' a '+money(option.referenceRange.max),
        copy:service==='charge' && option.kind==='conector' && option.available && !option.versionUnconfirmed,
        connectorRange:service==='charge' && option.kind==='conector',
        note:service==='battery'?'Faixa com instalação. Gama a confirmar.':'Faixa com instalação. Tipo de conector ou versão a confirmar.'};
    if (ranged(option.serviceRange))
      return {text:money(option.serviceRange.min)+' a '+money(option.serviceRange.max),
        copy:service==='charge' && option.kind==='conector',serviceOnly:true,
        note:'Faixa do serviço. Tipo de conector, peça e total a confirmar.'};
    if (positive(option.startingPrice))
      return {text:'A partir de '+money(option.startingPrice),value:option.startingPrice,startingAt:true,copy:true,
        note:'Valor inicial sujeito à avaliação.'};
    if (option.available && positive(option.cost))
      return {text:'Sob consulta',note:'Total com instalação a confirmar.'};
    return {text:'Sob consulta'};
  }
  function renderPublishedServices(market, offers, equivalent) {
    const variants = el('ul', null, 'ap-published-offers');
    for (const offer of offers) {
      if (offer === equivalent) continue;
      const variant = el('li');
      const name = sourceLink(offer.url, offer.title) || el('span', offer.title);
      variant.append(name, el('strong', (offer.startingAt ? 'A partir de ' : '') + money(offer.price)));
      const notes = [offer.source, offer.initialOffer ? 'Preço inicial publicado' : '',
        offer.versionUnconfirmed ? 'Versão do aparelho a confirmar' : ''].filter(Boolean);
      if (notes.length) variant.append(el('small', notes.join(' · ')));
      variants.append(variant);
    }
    if (variants.childElementCount) market.append(variants);
  }
  function renderMarket(market, estimate, match, option, service, model) {
    const {offers, reference, exact} = match;
    const row = el('div', null, 'ap-internet-row');
    row.append(el('span', 'Troca na internet'));
    market.append(row);
    if (reference) {
      const initial = reference.startingAt || reference.initialOffer;
      row.append(el('strong', (initial ? 'A partir de ' : '') + money(reference.price), 'ap-market-price'));
      const source = sourceLink(reference.url, reference.source) || el('span', reference.source);
      source.title = reference.title || reference.source;
      const note = el('small');
      note.append(source, exact ? ' · Mesma versão com instalação' : ' · Referência aproximada. Confira a versão da peça.');
      market.append(note);
      if (estimate.value && exact) {
        const diff = Math.round((estimate.value - reference.price) * 100) / 100;
        const description = diff === 0 ? 'Mesmo valor · 0%' :
          'Rafcell ' + money(Math.abs(diff)) + (diff < 0 ? ' abaixo' : ' acima') +
          ' · ' + percent.format(Math.abs(diff) / reference.price);
        const delta = el('p', description, 'ap-card-price-delta');
        delta.dataset.direction = diff < 0 ? 'below' : diff > 0 ? 'above' : 'same';
        market.append(delta);
        if (initial || estimate.startingAt) market.append(el('small', 'Diferença sobre o preço inicial.'));
      }
    } else {
      row.append(el('small', offers.length ? 'Sem equivalente confirmado' : 'Sem preço publicado'));
    }
    if (offers.length > Number(!!reference)) {
      const more = el('details', null, 'ap-online-offers');
      more.append(el('summary', 'Outros preços de serviço (' + (offers.length - Number(!!reference)) + ')'));
      renderPublishedServices(more, offers, reference);
      market.append(more);
    }
    if (!exact && model) {
      const part = service === 'screen' ? 'tela' : service === 'battery' ? 'bateria' :
        option.kind === 'conector' ? 'conector de carga' : 'subplaca de carga';
      const grade = service === 'screen' ? screenLineName(option) :
        option.connectorOriginal || option.tier === 'Original informada' ? 'original' : '';
      const frame = option.frameStatus === 'with' ? 'com aro' : option.frameStatus === 'without' ? 'sem aro' : '';
      const query = ['troca de',part,model,grade,option.technology,frame,option.size,option.color,'preço com instalação']
        .filter(Boolean).join(' ');
      market.append(sourceLink('https://www.google.com/search?q=' + encodeURIComponent(query), 'Pesquisar troca com instalação'));
    }
  }
  function renderCardPrices(card, estimate, match, option, service, model) {
    const columns = el('div', null, 'ap-card-prices');
    const rafcell = el('div', null, 'ap-card-price-column');
    rafcell.append(el('span', 'Estimativa Rafcell'), el('strong', estimate.text, 'ap-price'));
    if (estimate.note) rafcell.append(el('small', estimate.note));
    const market = el('div', null, 'ap-card-price-column');
    renderMarket(market, estimate, match, option, service, model);
    columns.append(rafcell, market);
    card.append(columns);
    if (!estimate.value || !match.exact) return;
    const maximum = Math.max(estimate.value, match.reference.price);
    for (const [column,value] of [[rafcell,estimate.value],[market,match.reference.price]]) {
      const track = el('div', null, 'ap-card-price-track');
      track.setAttribute('aria-hidden', 'true');
      const fill = el('span');
      fill.style.width = (100*value/maximum)+'%';
      track.append(fill);
      column.append(track);
    }
  }
  const recommendationLabels = {
    best:'Melhor opção', alternative:'Alternativa', review:'Conferir antes de indicar',
    connector:'Mais recomendada', board:'Se for preciso trocar a subplaca'
  };
  const chargeLines = [
    ['conector', 'Troca só do conector'],
    ['subplaca-original', 'Subplaca original'],
    ['subplaca-paralela', 'Subplaca paralela']
  ];
  const partLines = [
    ['Original informada', 'Original'],
    ['Super Premium', 'Super Premium'],
    ['Premium', 'Premium'],
    ['Econômica', 'Econômica'],
    ['Compatível', 'Compatível']
  ];
  function groupOptions(options, service) {
    const lines = service === 'charge' ? chargeLines : partLines;
    const groups = new Map(lines.map(([key, label]) => [key, {label, options:[]}]));
    const pending = {label:'A confirmar', options:[], pending:true};
    const supplierRank = name => {
      const index = supplierGroups.findIndex(([source]) => name === source);
      return index < 0 ? supplierGroups.length : index;
    };
    // O serviço fica na primeira posição, inclusive se o valor for inicial.
    const firstConnector = service === 'charge' && options.find(o => o.kind === 'conector');
    for (const option of options) {
      const key = service === 'charge' ? option.kind : option.tier;
      const ready = option.available === true && positive(option.price) && !option.versionUnconfirmed &&
        !option.pending && (service==='charge'||!option.marking) && option.technologyFit !== 'conflicting' &&
        !(option.tier === 'Original informada' && option.technologyFit === 'different');
      const group = ready || option === firstConnector ? groups.get(key) : null;
      (group || pending).options.push(option);
    }
    for (const group of groups.values()) {
      group.options.sort((a, b) => a.price - b.price || supplierRank(a.source) - supplierRank(b.source));
    }
    if (service === 'charge') {
      return [...groups.values(), pending].filter(group => group.options.length);
    }
    // Uma faixa por preço mantém a ordem decrescente mesmo quando há várias
    // peças da mesma linha com valores diferentes.
    const ranked = [];
    for (const [tier, group] of groups) {
      const byPrice = new Map();
      for (const option of group.options) {
        if (!byPrice.has(option.price)) byPrice.set(option.price, []);
        byPrice.get(option.price).push(option);
      }
      for (const [price, options] of byPrice) ranked.push({label:group.label, tier, price, options});
    }
    ranked.sort((a, b) => Number(b.options.some(o => o.recommendation === 'best')) - Number(a.options.some(o => o.recommendation === 'best')) ||
      [...groups.keys()].indexOf(a.tier) - [...groups.keys()].indexOf(b.tier) || a.price - b.price);
    if (pending.options.length) ranked.push(pending);
    return ranked;
  }
  function numberVisibleGroups(groups, test) {
    let position = 0;
    for (const group of groups) {
      for (const {card, option} of group.cards) card.hidden = !test(option);
      group.section.hidden = !group.cards.some(({card}) => !card.hidden);
      if (!group.section.hidden) group.heading.textContent = group.pending ? group.label : (++position) + 'ª opção · ' + group.label;
    }
  }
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
      const port = {'usb-c':'USB-C (Type-C)','micro-usb':'Micro USB (V8)'}[data.portType];
      const tier = {basico:'Gama baixa',intermediario:'Gama média',avancado:'Gama alta'}[data.chargeTier];
      guide.append(el('h4', [port || 'Conector a confirmar',tier || 'Gama a confirmar'].join(' · ')),
        el('p', 'Se a troca só do conector for possível, o cliente mantém a subplaca original. Caso contrário, informe o valor da subplaca antes de trocar.'));
    }
    const best = options.find(option => option.recommendation === 'best');
    if (best) {
      const jump = el('a', (best.qualityPriority === 1 ? 'Ver melhor opção · ' : 'Ver melhor disponível · ') +
        (best.label || best.tier) + (best.source ? ' · ' + best.source : ''));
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
        ['Conferir antes de indicar', option => option.recommendation === 'review']
      ]) {
        if (!options.some(test)) continue;
        const button = el('button', name);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(buttons.length === 0));
        button.addEventListener('click', () => {
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
          numberVisibleGroups(groups, test);
        });
        buttons.push(button);
        filters.append(button);
      }
      if (buttons.length > 1) guide.append(filters);
    }
    result.append(guide);
  }
  const quoteArt = {
    screen:'/service-assets/troca-de-tela.webp',
    battery:'/service-assets/troca-de-bateria.webp',
    charge:'/service-assets/conector-de-carga.webp'
  };
  const quoteFooter = 'Valores estimados com instalação, sujeitos à avaliação e à disponibilidade da peça.';
  const evaluationNotices = {
    screen:'Quando a tela está apagada ou sem toque, algumas funções não podem ser verificadas. Uma queda pode já ter danificado outros componentes. Com a tela funcionando, a equipe poderá testá-los. Danos anteriores sem relação com a troca serão informados e orçados separadamente, mediante sua aprovação.',
    liquid:'A oxidação pode afetar vários componentes. Algumas funções só podem ser testadas quando o aparelho volta a funcionar. Se forem identificadas outras falhas sem relação com o serviço realizado, avisaremos e apresentaremos um orçamento separado para aprovação.',
    general:'Durante a avaliação técnica, podem ser identificados danos preexistentes decorrentes de quedas, líquidos ou outras causas. Se houver problemas adicionais sem relação com o serviço solicitado, apresentaremos um orçamento separado para sua aprovação.'
  };
  const warrantyNotice = 'A garantia do serviço e das peças substituídas segue a legislação aplicável.';
  const quoteImages = new Map();

  function quoteImage(url) {
    if (!quoteImages.has(url)) {
      const image = new Image();
      image.src = url;
      quoteImages.set(url, image.decode().then(() => image, () => null));
    }
    return quoteImages.get(url);
  }

  function clientScreenQuality(option, highestSuperPremium) {
    if (option.label?.startsWith('Nacional informada')) return 'Linha nacional';
    if (option.tier === 'Original informada') return 'Padrão original · referência de 100%';
    if (option.tier === 'Super Premium')
      return option.price === highestSuperPremium ? 'Qualidade estimada · até 95%' : 'Qualidade estimada · até 90%';
    if (option.tier === 'Premium') return 'Qualidade estimada · até 85%';
    if (option.tier === 'Econômica') return 'Qualidade estimada · até 75%';
    if (option.tier === 'Compatível') return 'Alternativa de menor custo';
    return '';
  }

  function groupClientOptions(options) {
    const groups = [];
    for (const option of options) {
      let group = groups.at(-1);
      if (!group || group.key !== option.group) {
        group = {key:option.group, offers:[]};
        groups.push(group);
      }
      group.offers.push(option);
    }
    const result=groups.map(({key, offers}) => ({
      name:offers[0]?.kind?.startsWith('subplaca-')?key:offers.every(item => item.name === offers[0].name) ? offers[0].name : key,
      offers
    }));
    const boards=result.find(group=>group.offers[0]?.kind?.startsWith('subplaca-'));
    if(boards){
      boards.before='Se for preciso trocar a subplaca · instalação inclusa';
      for(const group of result.filter(g=>g.offers.some(o=>o.version))){
        group.offers=group.offers.map((o,i)=>({...o,
          price:(o.version?'Versão '+o.version:'Versão a confirmar')+' · '+o.price,
          details:[o.pending?'Preço de referência. Estoque a confirmar.':'',
            i===group.offers.length-1?'O técnico identifica a versão compatível antes da troca.':''].filter(Boolean).join(' ')}));
      }
    }
    return result;
  }

  function messageDot(color) {
    if(!color)return '';
    const marks={'Preto':'⚫','Branco':'⚪','Azul':'🔵','Verde':'🟢','Roxo':'🟣','Vermelho':'🔴','Laranja':'🟠','Amarelo':'🟡'};
    return ' '+(marks[color]||'◉ '+color);
  }
  function clientOfferNotes(group, offer) {
    return [!offer.version && offer.name !== group.name ? offer.name : '', offer.quality, offer.details, offer.arrival].filter(Boolean);
  }

  function clientQuoteFooter(groups) {
    if (groups.some(group => group.offers.some(o => o.kind === 'conector' || o.kind?.startsWith('subplaca-'))))
      return groups.some(group=>group.offers.some(o=>o.kind?.startsWith('subplaca-')))?
        'Os valores não se somam. Confirmamos a versão, a procedência e o estoque antes do serviço.':
        'Se for preciso trocar a subplaca, passamos o valor com instalação para sua aprovação.';
    const hasQualityPercent = groups.some(group => group.offers.some(offer => offer.quality.includes('%')));
    return hasQualityPercent ? quoteFooter + ' Percentuais estimados pela Rafcell em relação à tela original.' : quoteFooter;
  }

  function clientArrival(option) {
    const rate=option.shipping?.fastest||option.shipping?.quickest?.[0]||option.shipping?.lowest;
    if(rate?.date&&/^\d{4}-\d{2}-\d{2}$/.test(rate.date))return 'Previsão de chegada · '+rate.date.split('-').reverse().join('/');
    if(Number.isInteger(rate?.days)&&rate.days>0)return 'Previsão de chegada · '+rate.days+(rate.days===1?' dia útil':' dias úteis');
    return 'Disponibilidade e prazo a confirmar';
  }
  function clientScreenName(option) {
    const line=option.label?.startsWith('Nacional informada')?'Nacional informada · confirmar originalidade':
      option.label==='Original nacional informada'?'Original nacional informada':
      option.tier==='Premium'&&['OLED','AMOLED'].includes(option.screenTechnology)?'Premium '+option.screenTechnology:option.tier;
    const frame=option.frameStatus==='with'?'com aro':option.frameStatus==='without'?'sem aro':'aro a confirmar';
    return line+' · '+frame;
  }
  function clientOptions(groups, service) {
    const choices = new Map();
    const superPremiumPrices = groups.flatMap(group => group.options)
      .filter(option => option.tier === 'Super Premium' && positive(option.price) && option.available && !option.versionUnconfirmed)
      .map(option => option.price);
    const highestSuperPremiumPrice = superPremiumPrices.length ? Math.max(...superPremiumPrices) : null;
    for (const group of groups) {
      const superPremium = service === 'screen' && group.label === 'Super Premium';
      const options = superPremium ? [...group.options].sort((a, b) => a.price - b.price) : group.options;
      const highestSuperPremium = superPremium ? highestSuperPremiumPrice : null;
      for (const option of options) {
        if(option.customerVisible===false||option.referenceOnly&&service!=='screen')continue;
        const estimate = cardEstimate(option, service);
        if(service==='charge'){
          if(option.kind==='conector'){
            const name='Troca do conector · Mais recomendada';
            const details=[chargingRates(option.conditionalRates),
              'O técnico avalia a subplaca e, sempre que possível, troca só o conector para manter a subplaca original do aparelho.',
              'Se isso não for possível ou a subplaca estiver danificada, avisamos você e pedimos sua aprovação antes de trocá-la.'].filter(Boolean).join(' ');
            choices.set('conector',{variant:'conector',rank:0,name,group:name,kind:option.kind,price:estimate.text,
              value:estimate.value||0,arrival:'',quality:'',details});
          } else if(option.kind?.startsWith('subplaca-')&&(positive(option.price)||positive(option.referencePrice)||option.referenceRange)){
            const original=option.kind==='subplaca-original';
            const name=option.pulled?'Subplaca original de retirada':original?'Subplaca original':'Subplaca paralela';
            const version=option.marking||'';
            const key=name+'|'+version;
            const details=[original?'Confirmamos a procedência e a condição da peça antes da troca.':'',
              option.pending||!option.available?'Preço de referência. Versão e estoque a confirmar.':
              option.marking?'O técnico confere a versão da subplaca.':''].filter(Boolean).join(' ');
            const offer={variant:key,rank:original?1:2,group:name,name:name+(version?' · versão '+version:''),version,kind:option.kind,price:estimate.text,
              value:estimate.value||0,arrival:'',quality:'',details,pending:!!option.pending||!option.available};
            if(!choices.has(key)||choices.get(key).pending&&!offer.pending)choices.set(key,offer);
          }
          continue;
        }
        // Referências de versões compartilhadas podem compor uma estimativa,
        // desde que a necessidade de confirmar a peça acompanhe o valor.
        const referenceOnly = option.referenceOnly === true && positive(option.referencePrice);
        const provisional = service === 'screen' && group.pending &&
          positive(option.referencePrice) && option.available === true &&
          option.technologyFit !== 'conflicting' &&
          !(option.tier === 'Original informada' && option.technologyFit === 'different');
        if ((!estimate.copy && !provisional && !referenceOnly) || (group.pending && !estimate.startingAt && !provisional && !referenceOnly)) continue;
        const name = service==='screen'?clientScreenName(option):
          (option.label || (group.pending ? option.tier : group.label) || 'Opção');
        const technology = service === 'screen' ? option.screenTechnology : '';
        const quality = service === 'screen' ? (provisional && option.tier === 'Super Premium' ?
          'Qualidade estimada da linha Super Premium' : clientScreenQuality(option, highestSuperPremium)) : '';
        const variant = [name, technology, option.kind, quality].join('|');
        const arrival = clientArrival(option);
        const key = service==='screen'?variant:[variant, estimate.text, arrival].join('|');
        if (choices.has(key)) continue;
        if (estimate.startingAt && [...choices.values()].some(item => item.kind === option.kind)) continue;
        const details = referenceOnly ? 'Referência de serviço de mercado. Valor Rafcell e peça a confirmar.' :
          provisional ? 'Valor de referência · confirmar compatibilidade e disponibilidade antes de fechar.' :
          service==='screen'&&option.frameStatus==='without'?
            'O aro atual será avaliado para reaproveitamento. Se estiver danificado, a substituição será orçada para aprovação.' :
          estimate.connectorRange ? 'Faixa com instalação. Conector e total a confirmar.' :
          estimate.serviceOnly ? 'Faixa do serviço. Tipo de conector, peça e total a confirmar.' :
          estimate.startingAt ? 'Peça e total a confirmar.' : technology && !name.includes(technology) ? technology : '';
        const rank = group.pending ? 99 : (service === 'charge' ? chargeLines : partLines).findIndex(([tier]) => tier === (service === 'charge' ? option.kind : option.tier));
        choices.set(key, {variant, rank, group:group.pending ? name : group.label, name, kind:option.kind,
          price:estimate.text, value:estimate.value || 0, arrival:provisional ? '' : arrival, details, quality});
      }
    }
    return [...choices.values()].sort((a, b) => a.rank-b.rank||Number(!!a.pending)-Number(!!b.pending)||
      (a.version||'').localeCompare(b.version||'','pt-BR',{numeric:true})||a.value-b.value);
  }

  function quoteCard(model, serviceLabel, groups, logo, photo, notice='') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const width = 960;
    function wrap(text, size, weight, maxWidth) {
      ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
      const lines = [''];
      for (const word of text.split(/\s+/)) {
        const line = lines.at(-1);
        if (line && ctx.measureText(line + ' ' + word).width > maxWidth) lines.push(word);
        else lines[lines.length - 1] = line ? line + ' ' + word : word;
      }
      return lines;
    }
    const modelLines = wrap(model, 46, '700', 840);
    const rows = groups.map((group, index) => {
      const names = wrap((index + 1) + 'ª opção · ' + group.name, 32, '700', 796);
      const offers = group.offers.map(item => ({
        price:wrap(item.price,39,'700',796),colors:item.colors,
        notes:clientOfferNotes(group, item).flatMap(note => wrap(note, 25, '500', 796))
      }));
      return {before:group.before, recommended:group.offers[0]?.kind==='conector', names, offers, height:30 + names.length * 39 +
        offers.reduce((height, offer) => height + 60 + (offer.price.length-1)*45 + offer.notes.length * 30, 0)};
    });
    const footer = wrap(clientQuoteFooter(groups), 24, '500', 840);
    const noticeLines = notice ? wrap(notice, 24, '500', 840) : [];
    const noticeHeight = notice ? 58 + noticeLines.length * 30 : 0;
    const headerHeight = 248 + modelLines.length * 53;
    canvas.width = width;
    canvas.height = headerHeight + rows.reduce((height, row) => height + row.height + 18 + (row.before?52:0), 0) + 115 + footer.length * 30 + noticeHeight;
    function paint(text, x, y, size, color, weight='500') {
      ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    function box(x, y, w, h, radius, color) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fillStyle = color;
      ctx.fill();
    }
    const bg = ctx.createLinearGradient(0, 0, width, canvas.height);
    bg.addColorStop(0, '#112c45');
    bg.addColorStop(1, '#0a1624');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, canvas.height);
    if (logo) {
      const scale = Math.min(124 / logo.width, 88 / logo.height);
      ctx.drawImage(logo, 56, 39, logo.width * scale, logo.height * scale);
    }
    paint('RAFCELL CELULARES', logo ? 190 : 56, 78, 34, '#f2f8ff', '700');
    paint('Estimativa de reparo', logo ? 190 : 56, 113, 24, '#90d8ff');
    if (photo) {
      const cropWidth = Math.min(photo.width, photo.height * 1.62);
      const cropHeight = cropWidth / 1.62;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(742, 36, 162, 100, 14);
      ctx.clip();
      ctx.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2,
        cropWidth, cropHeight, 742, 36, 162, 100);
      ctx.restore();
    }
    paint(serviceLabel, 56, 180, 29, '#8dd4ff', '700');
    modelLines.forEach((line, i) => paint(line, 56, 231 + i * 53, 46, '#f2f8ff', '700'));
    paint('Instalação inclusa', 56, 218 + modelLines.length * 53, 24, '#ccdfef');
    let top = headerHeight;
    for (const row of rows) {
      if(row.before){paint(row.before,56,top+31,28,'#8dd4ff','700');top+=52;}
      box(54, top, 852, row.height, 22, row.recommended?'#10463e':'#183752');
      row.names.forEach((line, i) => paint(line, 82, top + 43 + i * 39, 32, '#f5faff', '700'));
      let next = top + 46 + row.names.length * 39;
      for (const offer of row.offers) {
        offer.price.forEach((line,i)=>{
          if(i)next+=45;
          paint(line,82,next,39,'#9cdeff','700');
        });
        if(offer.colors?.length){
          const start=118+ctx.measureText(offer.price.at(-1)).width;
          const gap=Math.min(39,(865-start)/offer.colors.length);
          offer.colors.forEach((color,i)=>{
            ctx.beginPath();ctx.arc(start+i*gap,next-14,Math.min(14,gap*.42),0,Math.PI*2);
            ctx.fillStyle=visuals.palette[color];ctx.fill();
            ctx.strokeStyle='#cde6f7';ctx.lineWidth=2;ctx.stroke();
          });
        }
        next += 35;
        for (const note of offer.notes) {
          paint(note, 82, next, 25, '#ccdfef');
          next += 30;
        }
        next += 25;
      }
      top += row.height + 18;
    }
    footer.forEach((line, i) => paint(line, 56, top + 37 + i * 30, 24, '#ccdfef'));
    top += 54 + footer.length * 30;
    if (notice) {
      paint('Avaliação técnica', 56, top + 18, 26, '#8dd4ff', '700');
      noticeLines.forEach((line, i) => paint(line, 56, top + 50 + i * 30, 24, '#ccdfef'));
      top += noticeHeight;
    }
    paint('rafcell.com.br', 56, top + 14, 29, '#8dd4ff', '700');
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }

  const visuals=window.RafcellScreens;
  const withVariant=(o,v,line)=>({...o,...v,line});
  const adminChoices=(groups,rows)=>groups.map(g=>g.variants.map(v=>withVariant(rows[v.index],v,g.line)));
  const validScreen=o=>positive(o.price)&&o.available&&!o.versionUnconfirmed&&!o.pending&&!o.marking&&
    o.technologyFit!=='conflicting'&&!(o.tier==='Original informada'&&o.technologyFit==='different');
  function showBalances(target,o) {
    const balances=o.locations||[];
    const locations=el('div',null,'ap-balances');
    const display=location=>{
      const found=Number.isInteger(location.quantity);
      const item=el('div',null,'ap-balance');
      item.dataset.stock=found&&location.quantity>0?'yes':'no';
      item.append(el('span',location.city),el('strong',found?location.quantity+' un.':'A confirmar'));
      if(found&&positive(location.cost)&&location.cost!==o.cost)item.append(el('small',money(location.cost)));
      locations.append(item);
    };
    for(const city of ['Bebedouro','Barretos'])display(balances.find(v=>v.city===city)||{city});
    for(const v of balances)if(v.quantity>0&&!['Bebedouro','Barretos'].includes(v.city))display(v);
    target.append(locations);
    if(!o.otherStockChecked)target.append(el('small','Outras filiais a confirmar.','ap-muted'));
  }
  const screenLineName=o=>o.originalNational?'Original Nacional':visuals.line(o);
  function stockSummary(o) {
    const location=o.locations?.find(x=>x.city===o.selectedCity);
    if(location?.quantity>0)return location.city+' · '+location.quantity+' un.';
    return o.selectedCity||(o.source==='Zakka Cell'?'Estoque no catálogo':o.available?'Em estoque':'A confirmar');
  }
  function compareScreens(section,current,data,pick) {
    const indexes=current.matches||[current.index];
    const sources=new Map();
    for(const index of indexes){
      const o={...data.options[index],index,matches:indexes,line:current.line,color:current.color,
        frameStatus:current.frameStatus,technology:current.technology,size:current.size};
      if(!sources.has(o.source))sources.set(o.source,[]);
      sources.get(o.source).push(o);
    }
    const summary=el('summary',sources.size>1?'Comparar fornecedores':
      indexes.length>1?'Comparar peças e estoques':'Ver estoque e detalhes');
    if(sources.size>1)summary.append(el('span',String(sources.size),'ap-count'));
    const content=el('div',null,'ap-compare-body');
    section.replaceChildren(summary,content);
    section.ontoggle=()=>{if(section.open&&!content.childElementCount)fill();};
    function offer(o,extra=false) {
      const chosen=o.index===current.index;
      const button=el('button',null,'ap-offer-row');
      button.type='button';
      button.setAttribute('aria-pressed',String(chosen));
      const info=el('span'),price=el('span');
      info.append(el('strong',extra?'Cód. '+o.code:o.source),el('small',screenLineName(o)+' · '+stockSummary(o)));
      info.append(el('small',costDetail(o)));
      price.append(el('strong',money(delivered(o))),el('small',chosen?'✓ Escolhida':'Usar esta'));
      button.append(info,price);
      button.addEventListener('click',()=>{
        if(chosen)return;
        pick(o);
        section.querySelector('button[aria-pressed="true"]')?.focus({preventScroll:true});
      });
      return button;
    }
    function fill(){
      if(indexes.length>1)content.append(el('p','Custo com frete até Taiúva. Toque para trocar.','ap-muted'));
      for(const list of sources.values()){
        if(indexes.length>1)content.append(offer(list[0]));
        if(list.length>1){
          const extra=el('details',null,'ap-other-codes');
          extra.open=list.slice(1).some(o=>o.index===current.index);
          extra.append(el('summary','Outros códigos · '+list[0].source+' ('+(list.length-1)+')'));
          for(const item of list.slice(1))extra.append(offer(item,true));
          content.append(extra);
        }
      }
      const details=el('div',null,'ap-selected-details');
      const top=el('div',null,'ap-card-intro'),info=el('div');
      info.append(el('strong',current.source+(current.code?' · Cód. '+current.code:'')));
      if(current.description)info.append(el('p',current.description,'ap-muted'));
      if(current.shared)info.append(el('small','Confira a versão e a compatibilidade.'));
      const link=sourceLink(current.sourceUrl,'Ver anúncio');
      if(link)info.append(link);
      top.append(info);
      addPartPhoto(top,current,visuals.title(current));
      details.append(top);
      if(current.source==='Maxcell')showBalances(details,current);
      const arrival=partArrival(current);
      if(arrival)details.append(el('small',arrival,'ap-muted'));
      content.append(details);
    }
    if(section.open)fill();
  }
  function samePriceColors(o,choices) {
    if(!o.color)return [];
    return [...new Set([o,...choices.filter(v=>v.price===o.price&&v.frameStatus===o.frameStatus&&v.size===o.size&&
      v.technology===o.technology&&v.tier===o.tier&&visuals.line(o)===visuals.line(v)&&!!v.shared===!!o.shared&&
      clientArrival(v)===clientArrival(o))].map(v=>v.color).filter(Boolean))];
  }
  function screenOffer(o,choices,all=false) {
    const quality=o.label?.startsWith('Nacional informada')?'':
      o.tier==='Super Premium'?'Qualidade estimada · até 95%':clientScreenQuality(o);
    return {variant:o.line,group:o.line,name:visuals.title(o),price:money(o.price),value:o.price,quality,
      arrival:clientArrival(o).startsWith('Previsão')?clientArrival(o):'',colors:all?samePriceColors(o,choices):o.color?[o.color]:[],
      details:[o.shared?'Compatibilidade a confirmar.':'',o.frameStatus==='without'?
        'A equipe vai avaliar se o aro atual pode ser reaproveitado. Uma troca do aro depende da sua aprovação.':''].filter(Boolean).join(' '),
      selected:o,choices};
  }
  function renderScreenResults(data,model) {
    const rows=data.options;
    // A resposta pública de contingência contém apenas preços de serviço.
    const lines=data.screenGroups?adminChoices(data.screenGroups,rows):
      rows.filter(o=>o.line).map(({variants=[],...o})=>[o,...variants.map(v=>({...v,line:o.line}))]);
    const factory=data.partGuide?.factoryScreen;
    if(factory){
      const note=el('p','Tela de fábrica · '+factory.label+'  ','ap-muted');
      const link=sourceLink(factory.sourceUrl,'Ver ficha');if(link)note.append(link);
      result.append(note);
    }
    if(lines.length)renderClientQuote(lines.map(list=>screenOffer(list[0],list)),model,'screen','Troca de tela',data);
    else status('Nenhum preço confirmado para envio. Confira a versão e o estoque.');
    const pending=rows.filter(o=>!validScreen(o)||o.referenceOnly);
    if(pending.length){
      const box=el('details',null,'ap-supplier-card');
      box.append(el('summary','Peças e referências a confirmar ('+pending.length+')'));
      for(const o of pending){
        const text=[o.source,o.description||o.label,cardEstimate(o,'screen').text].filter(Boolean);
        if(o.versionUnconfirmed||o.technologyFit==='conflicting'||o.technologyFit==='different')text.push('Conferir versão');
        else if(!o.available)text.push('Estoque a confirmar');
        box.append(el('p',text.join(' · '),'ap-muted'));
      }
      result.append(box);
    }
    const more=el('details',null,'ap-supplier-card');
    more.append(el('summary','Outras referências'));
    renderMercadoSearch(data,'screen',{model},more);
    if(more.children.length>1)result.append(more);
  }
  function screenEntry(entry,refresh,data,position) {
    const wrap=el('article',null,'ap-screen-entry');
    const header=el('div',null,'ap-grade-head'),name=el('strong'),price=el('strong',null,'ap-price');
    const spec=el('span',null,'ap-spec'),meta=el('div',null,'ap-offer-meta');
    const source=el('strong'),cost=el('span'),stock=el('span',null,'ap-stock');
    const market=el('div',null,'ap-service-market');
    market.setAttribute('aria-live','polite');
    const picker=el('div'),compare=el('details',null,'ap-compare');
    const all=el('button','Incluir todas as cores deste preço','ap-all-colors');
    const reset=el('button','Voltar ao menor custo','ap-revert');
    const variants=entry.option.choices;
    const automatic=o=>variants.find(v=>o.frameStatus===v.frameStatus&&o.size===v.size&&o.technology===v.technology&&o.color===v.color);
    all.type=reset.type='button';
    all.addEventListener('click',()=>entry.pick(entry.option.selected,entry.option.colors.length===1));
    reset.addEventListener('click',()=>entry.pick(automatic(entry.option.selected)));
    header.append(el('span',String(position).padStart(2,'0'),'ap-position'),name,price);
    price.setAttribute('aria-live','polite');
    meta.append(source,cost,stock);
    wrap.append(header,spec,market,meta,reset,picker,all,compare);
    const sendName=el('span'),sendPrice=el('strong');
    entry.label=el('label');
    entry.label.append(entry.checkbox,sendName,sendPrice);
    const mark=()=>wrap.dataset.included=String(entry.checkbox.checked);
    entry.checkbox.addEventListener('change',mark);
    function draw(o) {
      const winner=automatic(o);
      const pool=variants.map(v=>v===winner?o:v);
      name.textContent=sendName.textContent=o.tier==='Compatível'?'Econômica':screenLineName(o);
      wrap.setAttribute('aria-label',screenLineName(o));
      price.textContent=sendPrice.textContent=money(o.price);
      spec.textContent=[variants.some(v=>v.frameStatus!==o.frameStatus)?'':visuals.frame(o),visuals.spec(o),
        o.tier==='Compatível'?'Compatível':'',o.shared?'Conferir versão':'',
        o.technologyFit==='different'?'Tecnologia diferente da original':''].filter(Boolean).join(' · ');
      meta.hidden=!o.source;
      source.textContent=o.source||'';
      cost.textContent=costDetail(o);
      if(positive(o.deliveredCost))cost.append(el('b',' = '+money(o.deliveredCost)));
      market.hidden=!o.source;
      market.replaceChildren();
      if(!market.hidden)renderMarket(market,cardEstimate(o,'screen'),marketForPart(o,'screen',data.marketReferences),
        o,'screen',data.model);
      stock.textContent=stockSummary(o);
      reset.hidden=!winner||winner.index===o.index;
      if(!reset.hidden)reset.textContent='Voltar ao menor custo · '+money(delivered(winner));
      compare.hidden=!o.source||!Number.isInteger(o.index);
      if(!compare.hidden)compareScreens(compare,o,data,entry.pick);
      mark();
      visuals.controls(picker,pool,o,entry.pick);
      const multiple=entry.option.colors.length>1;
      all.hidden=samePriceColors(o,variants).length<2;
      all.setAttribute('aria-pressed',String(multiple));
      all.textContent=multiple?'✓ Todas as cores deste preço':'Incluir todas as cores deste preço';
      if(multiple)for(const button of picker.querySelectorAll('.rc-swatch'))
        button.setAttribute('aria-pressed',String(entry.option.colors.includes(button.title)));
    }
    entry.pick=(o,all=false)=>{
      if(!o||!validScreen(o))return;
      entry.option=screenOffer(o,variants,all);
      draw(o);refresh();
    };
    draw(entry.option.selected);
    return wrap;
  }

  function renderClientQuote(options, model, service, serviceLabel,screenData=null) {
    if (!options.length) return;
    const section = el('section', null, 'ap-client-quote');
    const screenCards=screenData?el('div',null,'ap-screen-grid'):null;
    const selector = el('fieldset');
    selector.append(el('legend', 'Opções para enviar ao cliente'));
    const selectedVariants = new Set();
    const entries = options.map((option,index) => {
      const label = el('label');
      const checkbox = el('input');
      checkbox.type = 'checkbox';
      checkbox.checked = !selectedVariants.has(option.variant);
      if(service==='charge'&&option.kind==='conector')checkbox.disabled=true;
      selectedVariants.add(option.variant);
      if(option.choices){
        const entry={checkbox,option};
        screenCards.append(screenEntry(entry,refresh,screenData,index+1));
        selector.append(entry.label);
        return entry;
      }
      label.append(checkbox, el('span', option.name + ' · ' + option.price +
        (option.quality ? ' · ' + option.quality : '') +
        (option.arrival ? ' · ' + option.arrival : '')));
      selector.append(label);
      return {checkbox, option};
    });
    const noticeFields = el('fieldset');
    noticeFields.append(el('legend', 'Aviso ao cliente'));
    const noticeLabel = el('label');
    const includeNotice = el('input');
    includeNotice.type = 'checkbox';
    includeNotice.checked = true;
    noticeLabel.append(includeNotice, el('span', 'Incluir aviso de avaliação técnica no cartão e na mensagem'));
    const contextLabel = el('label', 'Tipo de aviso');
    const noticeContext = el('select');
    for (const [value, label] of [['screen','Troca de tela'],['liquid','Sem ligar ou contato com líquido'],['general','Avaliação geral']]) {
      const option = el('option', label);
      option.value = value;
      noticeContext.append(option);
    }
    noticeContext.value = service === 'screen' ? 'screen' : 'general';
    contextLabel.append(noticeContext);
    noticeFields.append(noticeLabel, contextLabel);
    const noticePreview = el('p', '', 'ap-muted');
    noticeFields.append(noticePreview);
    const currentNotice = () => includeNotice.checked ?
      evaluationNotices[noticeContext.value] + ' ' + warrantyNotice : '';
    const previewLabel = el('label', 'Prévia da mensagem');
    const preview = el('textarea');
    preview.id = 'apClientMessage';
    previewLabel.htmlFor = preview.id;
    preview.readOnly = true;
    preview.rows = 8;
    const actions = el('div', null, 'ap-actions');
    const copy = el('button', 'Copiar mensagem', 'ap-primary');
    const share = el('button', 'Compartilhar cartão');
    const download = el('button', 'Salvar cartão (PNG)');
    for (const button of [copy, share, download]) button.type = 'button';
    share.hidden = true;
    actions.append(copy, share, download);
    const feedback = el('p', '', 'ap-status');
    feedback.setAttribute('role', 'status');
    if(screenCards){
      section.classList.add('ap-screen-quote');
      const intro=el('p',screenData.screenGroups?
        'Valores com instalação. O menor custo já inclui o frete. Só você vê custos, fornecedores e comparações.':
        'Valores estimados com instalação.','ap-muted');
      const noticeDetails=el('details',null,'ap-notice');
      noticeDetails.append(el('summary','Aviso de avaliação técnica'),noticeFields);
      const previewDetails=el('details',null,'ap-notice');
      previewDetails.append(el('summary','Prévia da mensagem'),preview);
      preview.setAttribute('aria-label','Prévia da mensagem');
      copy.textContent='Copiar orçamento';
      download.textContent='Salvar cartão';
      section.append(intro,screenCards,selector,actions,feedback,previewDetails,noticeDetails);
    }else section.append(selector, noticeFields, previewLabel, preview, actions, feedback);
    result.append(section);

    let file = null;
    let revision = 0;
    const illustrations = Promise.all([quoteImage('/rafcell-logo.jpg'), quoteImage(quoteArt[service])]);
    async function refresh() {
      const current = ++revision;
      const notice = currentNotice();
      noticeContext.disabled = !includeNotice.checked;
      noticePreview.textContent = notice;
      noticePreview.hidden = !notice;
      const chosen = groupClientOptions(entries.filter(({checkbox}) => checkbox.checked).map(({option}) => option));
      file = null;
      share.disabled = download.disabled = true;
      copy.disabled = !chosen.length;
      feedback.textContent = '';
      preview.value = chosen.length ? [
        '*Rafcell Celulares*', '*' + serviceLabel + ' · ' + model + '*', 'Instalação inclusa', '',
        ...chosen.flatMap((group, index) => [
          ...(group.before?['*'+group.before+'*','']:[]),
          '*' + (index + 1) + 'ª opção — ' + group.name + '*',
          ...group.offers.flatMap(offer => ['*' + offer.price + '*' + (offer.colors||[]).map(messageDot).join(''), ...clientOfferNotes(group, offer), ''])
        ]),
        clientQuoteFooter(chosen), ...(notice ? ['', '*Avaliação técnica*', notice] : []), service==='charge'?'Podemos agendar a avaliação?':'Qual opção você prefere?'
      ].join('\n') : '';
      if (!chosen.length) return;
      try {
        const [logo, photo] = await illustrations;
        if (current !== revision || !section.isConnected) return;
        const blob = await quoteCard(model, serviceLabel, chosen, logo, photo, notice);
        if (current !== revision || !section.isConnected) return;
        if (!blob) throw Error('card');
        file = new File([blob], 'Orcamento-Rafcell.png', {type:'image/png'});
        download.disabled = false;
        share.hidden = !navigator.canShare?.({files:[file]});
        share.disabled = share.hidden;
      } catch {
        feedback.textContent = 'Cartão indisponível neste aparelho. A mensagem continua pronta para copiar.';
      }
    }
    includeNotice.addEventListener('change', refresh);
    noticeContext.addEventListener('change', refresh);
    entries.forEach(({checkbox}) => checkbox.addEventListener('change', refresh));
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(preview.value);
        feedback.textContent = 'Mensagem copiada. Cole na conversa do cliente.';
      } catch {
        if(screenCards)preview.parentElement.open=true;
        preview.focus();
        preview.select();
        feedback.textContent = 'Selecione e copie a mensagem da prévia.';
      }
    });
    share.addEventListener('click', async () => {
      if (!file) return;
      try { await navigator.share({files:[file]}); }
      catch (error) {
        if (error.name !== 'AbortError') feedback.textContent = 'Use Salvar cartão (PNG) e anexe a imagem na conversa.';
      }
    });
    download.addEventListener('click', () => {
      if (!file) return;
      const link = el('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
    refresh();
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
      renderMercadoSearch(data, requestedService, device);
      return;
    }
    const options = (Array.isArray(data.options) ? data.options : []).map(o=>
      requestedService==='charge'&&o.kind==='conector'?{...o,serviceOnly:true,recommendation:'connector'}:o);
    if(requestedService==='screen'&&visuals&&(data.screenGroups||options.some(o=>o.line))){
      renderScreenResults(data,data.model||device.model);return;
    }
    const visible=data.serviceGroups?data.serviceGroups.map(([first,...others])=>({
      ...options[first],alternatives:others.map(i=>options[i])
    })):options;
    const ranked=requestedService==='charge'?visible.filter(o=>o.kind==='conector'||o.source||
      positive(o.price)||positive(o.referencePrice)||o.referenceRange):visible;
    const groups = groupOptions(ranked, requestedService);
    renderPartGuide(data, requestedService, visible, groups);
    const list = el('div', null, 'ap-ranked-options');
    let boardHeading=false;
    for (const group of groups) {
      if(requestedService==='charge'&&!boardHeading&&group.options.some(o=>o.kind?.startsWith('subplaca-'))){
        boardHeading=true;
        list.append(el('h4','Se for preciso trocar a subplaca · peça e instalação incluídas'));
      }
      group.section = el('section', null, 'ap-option-group');
      group.heading = el('h4', null, 'ap-option-number');
      group.cards = [];
      group.section.append(group.heading);
      list.append(group.section);
      for (const o of group.options) {
        const source = o.serviceOnly ? 'Serviço Rafcell' : o.source || 'Fornecedor a confirmar';
        const card = el('article', null, 'ap-card');
        const header = el('div', null, 'ap-option-heading');
        const provider = el('span', null, 'ap-option-supplier');
        provider.dataset.supplier = supplierGroups.find(entry => entry[0] === source)?.[1] || 'pending';
        const marker = el('span', null, 'ap-supplier-marker');
        marker.setAttribute('aria-hidden', 'true');
        provider.append(marker, el('span', source));
        header.append(provider);
        card.append(header);
        const nationalName=o.kind==='conector'?'Conector Original Nacional':
          o.kind==='subplaca-original'?'Subplaca Original Nacional':'Original Nacional';
        const label = o.pulled ? 'Subplaca original de retirada' : o.originalNational ? nationalName+(o.marking?' · versão '+o.marking:'') : o.label || o.tier || 'Opção';
        const intro = el('div', null, 'ap-card-intro');
        const productInfo = el('div');
        productInfo.append(el('h5', label + (requestedService==='screen'?
          (o.frameStatus==='with'?' · com aro':o.frameStatus==='without'?' · sem aro':' · aro a confirmar'):'')));
        if (recommendationLabels[o.recommendation]) {
          const text = o.marking?'Conferir versão '+o.marking:
            o.recommendation === 'best' && o.qualityPriority > 1 ? 'Melhor disponível' : recommendationLabels[o.recommendation];
          const badge = el('span', text, 'ap-recommendation');
          card.dataset.recommendation = o.recommendation;
          if (o.recommendation === 'best') {
            card.id = 'ap-best-option';
            card.tabIndex = -1;
          }
          productInfo.append(badge);
        }
        if (requestedService === 'screen' && data.partGuide) {
          const technology = o.technologyFit === 'conflicting' ? 'O anúncio informa tecnologias diferentes para a peça.' :
            o.screenTechnology ? 'Tela anunciada: ' + o.screenTechnology : 'Tecnologia da peça a confirmar';
          productInfo.append(el('p', technology + (o.technologyFit === 'different' ? ' · diferente da tela de fábrica' : ''), 'ap-muted'));
        }
        intro.append(productInfo);
        addPartPhoto(intro, o, label);
        card.append(intro);
        const estimate = cardEstimate(o, requestedService);
        const reference = marketForPart(o, requestedService, data.marketReferences);
        renderCardPrices(card, estimate, reference, o, requestedService, data.model || device.model);
        renderPartShipping(card, o);
        const details = [];
        if (positive(o.cost) && !positive(o.deliveredCost)) details.push('Custo informado: ' + money(o.cost));
        if (o.supplierVariants?.length) details.push('Variações disponíveis no catálogo: ' + o.supplierVariants.join(', '));
        if (o.pulled) details.push('A descrição indica peça de retirada. Confirme o estado e a aprovação do cliente.');
        else if (o.fromConnectorTitle) details.push('O anúncio chama a subplaca de “conector”. Confirme se é nova ou de retirada.');
        if (!o.serviceOnly && o.code && !String(o.code).includes('sob-consulta')) details.push('Código: ' + o.code);
        if (!o.available) details.push('Disponibilidade a confirmar');
        if (o.branches?.length) details.push('Estoque em ' + o.branches.join(', '));
        if (o.versionUnconfirmed || o.shared) details.push('Confira a compatibilidade e a versão');
        if (o.marking) details.push('Marcação: ' + o.marking);
        if (details.length) card.append(el('p', details.join(' · '), 'ap-muted'));
        if (!o.serviceOnly && o.description && !String(o.code || '').includes('sob-consulta')) card.append(el('p', o.description, 'ap-muted'));
        const product = sourceLink(o.sourceUrl, 'Abrir anúncio do fornecedor');
        if (product) card.append(product);
        if(o.alternatives?.length){
          const compare=el('details',null,'ap-compare');
          compare.append(el('summary','Comparar originais ('+(1+o.alternatives.length)+')'));
          compare.append(el('p','Custos com frete até Taiúva. O menor já está no orçamento.','ap-muted'));
          for(const candidate of [o,...o.alternatives]){
            const line=el('p',null,'ap-muted');
            line.append(el('strong',candidate.source+' · '+money(delivered(candidate))), ' · '+costDetail(candidate));
            if(candidate===o)line.append(' ✓');
            line.append(candidate.originalNational?' · Original Nacional':' · Original');
            if(candidate.code)line.append(' · '+candidate.code);
            const link=sourceLink(candidate.sourceUrl,'Ver anúncio');
            if(link)line.append(' ',link);
            compare.append(line);
          }
          card.append(compare);
        }
        group.section.append(card);
        group.cards.push({card, option:o});
      }
    }
    numberVisibleGroups(groups, () => true);
    result.append(list);
    if(requestedService==='charge'&&!boardHeading)
      status('Nenhuma subplaca com preço disponível. Se precisar substituí-la, consulte a versão e o valor antes de fechar.');
    if(requestedService==='charge'&&data.connectorListings?.length){
      const costs=el('details',null,'ap-compare');
      costs.append(el('summary','Custos de conectores avulsos · uso interno'));
      for(const item of data.connectorListings){
        const row=el('p',[item.source,item.description,item.code,money(item.deliveredCost)+' com frete',
          item.available?'':'Sem estoque',item.versionUnconfirmed?'Versão a confirmar':'',
          item.branches?.length?'Estoque em '+item.branches.join(', '):''].filter(Boolean).join(' · '));
        const link=sourceLink(item.sourceUrl,'Ver anúncio');
        if(link)row.append(' ',link);
        costs.append(row);
      }
      result.append(costs);
    }
    renderMercadoSearch(data, requestedService, device);
    if (!options.length) status('Nenhuma opção encontrada.');
    if (data.pricing?.description) status(data.pricing.description);
    status('Confirme peça, disponibilidade e valor antes de fechar o serviço.');
    renderClientQuote(clientOptions(groups, requestedService), data.model || device.model, requestedService,
      choices.find(c => c[0] === requestedService)[1]);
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
