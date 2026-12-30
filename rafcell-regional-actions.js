/* Formulário de orçamento das páginas regionais da Rafcell. */
(() => {
  const services = {
    'troca-de-tela': 'Troca de tela',
    'troca-de-bateria': 'Troca de bateria',
    'conector-de-carga': 'Troca de conector de carga',
    'reparo-de-placa': 'Reparo de placa',
    'celular-molhado': 'Celular molhado',
    'celular-que-nao-liga': 'Celular que não liga',
    'reparo-de-software': 'Reparo de software',
    'diagnostico': 'Outro diagnóstico'
  };
  const dialog = document.createElement('dialog');
  dialog.className = 'regional-quote-dialog';
  dialog.setAttribute('aria-labelledby', 'regional-quote-title');
  dialog.innerHTML = `
    <div class="regional-quote-head">
      <h2 id="regional-quote-title">Solicitar orçamento</h2>
      <button type="button" class="regional-quote-close" aria-label="Fechar formulário">×</button>
    </div>
    <p class="regional-quote-note">Informe os dados do aparelho. A equipe confirma o valor e a disponibilidade.</p>
    <form class="regional-quote-form">
      <label>Serviço<select name="service" required><option value="">Selecione o serviço</option></select></label>
      <label>Cidade<select name="city" required><option value="">Selecione a cidade</option><option>Taiaçu</option><option>Taquaral</option><option>Taiúva</option></select></label>
      <label>Seu nome<input name="name" autocomplete="name" maxlength="100" required></label>
      <label>Marca<input name="brand" maxlength="60" placeholder="Ex.: Samsung, Apple, Motorola" required></label>
      <label>Modelo<input name="model" maxlength="100" placeholder="Ex.: Galaxy A15" required></label>
      <label>O que aconteceu com o aparelho?<textarea name="issue" maxlength="700" placeholder="Descreva o defeito e quando começou" required></textarea></label>
      <a class="regional-about regional-quote-details" hidden>Ver detalhes do serviço</a>
      <button class="regional-quote-submit" type="submit">Preparar mensagem</button>
    </form>
    <section class="regional-quote-result" hidden>
      <p>Confira a mensagem antes de abrir o WhatsApp.</p>
      <p class="regional-quote-preview"></p>
      <a class="button green" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
      <button class="regional-quote-close regional-quote-edit" type="button">Editar dados</button>
    </section>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const result = dialog.querySelector('.regional-quote-result');
  const service = form.elements.service;
  const city = form.elements.city;
  const fixedCity = document.body.dataset.city || '';
  for (const [value, label] of Object.entries(services)) service.add(new Option(label, value));
  if (fixedCity) city.value = fixedCity;
  const details = dialog.querySelector('.regional-quote-details');
  function updateDetails() {
    const slug = service.value;
    details.hidden = !slug || slug === 'diagnostico';
    if (details.hidden) details.removeAttribute('href');
    else details.href = '/servicos/' + slug + '/';
  }
  service.addEventListener('change', updateDetails);
  function open(slug = '') {
    const previous = document.querySelector('.regional-dialog[open]');
    if (previous) previous.close();
    form.reset();
    service.value = Object.hasOwn(services, slug) ? slug : '';
    if (fixedCity) city.value = fixedCity;
    form.hidden = false;
    updateDetails();
    result.hidden = true;
    result.querySelector('a').removeAttribute('href');
    result.querySelector('.regional-quote-preview').textContent = '';
    if (!dialog.open) dialog.showModal();
    (slug ? form.elements.name : service).focus();
  }
  document.addEventListener('click', event => {
    const card = event.target.closest('a[data-service]');
    if (!card || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        !Object.hasOwn(services, card.dataset.service)) return;
    event.preventDefault();
    event.stopPropagation();
    open(card.dataset.service);
  }, true);
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-quote-start], [data-quote-service]');
    if (!trigger) return;
    event.preventDefault();
    open(trigger.dataset.quoteService || trigger.dataset.initialService || '');
  });
  dialog.querySelector('.regional-quote-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('.regional-quote-edit').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = key => String(data.get(key) || '').trim();
    for (const key of ['name', 'brand', 'model', 'issue']) {
      if (!value(key)) {
        const field = form.elements[key];
        field.setCustomValidity('Preencha este campo.');
        field.reportValidity();
        field.setCustomValidity('');
        return;
      }
    }
    const message = [
      'Olá, Rafcell! Gostaria de solicitar um orçamento.',
      'Nome: ' + value('name'),
      'Serviço: ' + services[value('service')],
      'Cidade: ' + value('city') + '/SP',
      'Marca: ' + value('brand'),
      'Modelo: ' + value('model'),
      'Defeito: ' + value('issue')
    ].join('\n');
    result.querySelector('.regional-quote-preview').textContent = message;
    result.querySelector('a').href = 'https://wa.me/5516993202332?text=' + encodeURIComponent(message);
    form.hidden = true;
    result.hidden = false;
    result.querySelector('a').focus();
  });
  dialog.addEventListener('close', () => {
    form.reset();
    result.querySelector('a').removeAttribute('href');
    result.querySelector('.regional-quote-preview').textContent = '';
  });
})();
