// Avaliações públicas da Rafcell exibidas junto ao cabeçalho.
const RAFCELL_REVIEWS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwMpeKG1fgckj4Mlg_bfk7xj4NKleACqqUnSZG0lOYyZFzeF4JLXf36Uf8VPnhl8iHr9w/exec';
(async () => {
  const home = document.getElementById('home');
  const hero = home?.querySelector('.hero');
  const intro = hero?.querySelector(':scope > p');
  if (!hero || !intro) return;
  try {
    const response = await fetch(RAFCELL_REVIEWS_ENDPOINT);
    if (!response.ok) return;
    const data = await response.json();
    if (!data.ok || !Number.isFinite(data.rating) || !Number.isInteger(data.count) ||
        !Array.isArray(data.reviews)) return;
    const reviews = data.reviews.filter(r => r && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5);
    if (!reviews.length) return;
    const style = document.createElement('style');
    style.textContent = "\n#home .hero .rafcell-review-ticker{position:absolute!important;top:12px;right:12px;z-index:5;box-sizing:border-box;width:205px;max-width:42%;padding:7px 9px;border:1px solid #386785;border-radius:11px;background:rgba(8,24,39,.94);color:#eaf5ff;box-shadow:0 3px 12px #0005;min-width:0}\n#home .hero .rafcell-review-ticker.rr-expanded{width:280px;max-width:calc(100% - 24px);max-height:65vh;overflow:auto;z-index:10}\n.rafcell-review-ticker .rr-head,.rafcell-review-ticker .rr-bottom,.rafcell-review-ticker .rr-controls{display:flex;align-items:center;justify-content:space-between;gap:4px}\n.rafcell-review-ticker .rr-head a{font-size:11px;font-weight:700;color:#8cd4ff;text-decoration:underline}\n.rafcell-review-ticker .rr-summary{font-size:10px;color:#e5f0fc;white-space:nowrap}\n.rafcell-review-ticker .rr-author{font-size:12px;font-weight:700;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.rafcell-review-ticker .rr-stars{color:#ffcf58;font-size:11px;line-height:1.2;letter-spacing:1px}\n#home .hero .rafcell-review-ticker .rr-comment{font-size:11px!important;line-height:1.3!important;color:#e1edfa;margin:3px 0!important;overflow-wrap:anywhere;white-space:normal}\n.rafcell-review-ticker .rr-clamped{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n.rafcell-review-ticker .rr-bottom{justify-content:flex-end;margin-top:3px}\n.rafcell-review-ticker button{width:auto!important;min-width:0!important;min-height:23px!important;margin:0!important;padding:1px 5px!important;border:1px solid #3d637f!important;border-radius:6px!important;background:#152e44!important;color:#e5f4ff!important;font-size:11px!important;line-height:1.3!important;cursor:pointer}\n.rafcell-review-ticker .rr-position{font-size:10px;color:#b6cce0}\n.rafcell-review-ticker button:focus-visible,.rafcell-review-ticker a:focus-visible{outline:2px solid #7bd9ff;outline-offset:2px}\n@media(max-width:600px){\n #home .hero .rafcell-review-ticker{width:158px;max-width:44%;top:10px;right:10px;padding:6px 7px}\n #home .hero .rafcell-heading-row{width:calc(100% - min(46%, 168px))!important;min-height:100px!important;flex-direction:column!important;align-items:flex-start!important;justify-content:center!important;gap:3px!important}\n #home .hero .rafcell-heading-row .rafcell-brand-slot{flex:0 0 auto!important;width:90px!important;max-width:100%!important}\n #home .hero .rafcell-heading-row .eyebrow{font-size:9px!important;line-height:1.25!important;letter-spacing:.7px!important;overflow-wrap:anywhere}\n}\n@media(max-width:350px){.rafcell-review-ticker .rr-position{display:none}}\n\n.rafcell-review-top-row{display:contents}\n@media(max-width:600px){\n #home .hero .rafcell-review-top-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,44%);gap:8px;align-items:start}\n #home .hero .rafcell-review-top-row .rafcell-heading-row{width:auto!important;min-height:0!important;align-self:center!important}\n #home .hero .rafcell-review-top-row .rafcell-review-ticker{position:relative!important;top:auto;right:auto;width:100%;max-width:100%}\n #home .hero .rafcell-review-top-row .rafcell-review-ticker.rr-expanded{grid-column:1/-1;width:100%;max-width:100%;max-height:45vh}\n}\n";
    document.head.append(style);
    const card = document.createElement('aside');
    card.className = 'rafcell-review-ticker';
    card.setAttribute('aria-label','Avaliações dos clientes no Google');
    const head = document.createElement('div'); head.className = 'rr-head';
    const label = document.createElement('span'); label.className = 'rr-label'; label.textContent = 'Google';
    const summary = document.createElement('span'); summary.className = 'rr-summary';
    summary.textContent = '★ ' + data.rating.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
    summary.title = data.count.toLocaleString('pt-BR') + ' avaliações no Google';
    head.append(label,summary);
    const body = document.createElement('div');
    const author = document.createElement('div'); author.className = 'rr-author';
    const stars = document.createElement('div'); stars.className = 'rr-stars';
    const comment = document.createElement('div'); comment.className = 'rr-comment';
    const makeButton = (text, label) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
      b.setAttribute('aria-label',label); return b;
    };
    const more = makeButton('Ler','Ler comentário completo');
    body.append(author,stars,comment,more);
    const bottom = document.createElement('div'); bottom.className = 'rr-bottom';
    const link = document.createElement('a'); link.href = 'https://g.page/r/CV9pli8vr9bFEBM/review';
    link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Google';
    const controls = document.createElement('div'); controls.className = 'rr-controls';
    const prev = makeButton('‹','Avaliação anterior');
    const next = makeButton('›','Próxima avaliação');
    const pause = makeButton('Ⅱ','Pausar rotação das avaliações');
    const position = document.createElement('span'); position.className = 'rr-position';
    head.replaceChildren(link,summary); controls.append(prev,position,next,pause); bottom.append(controls);
    card.append(head,body,bottom);
    let index = 0, paused = false, expanded = false;
    function render() {
      const r = reviews[index];
      author.textContent = String(r.author || 'Cliente Google');
      stars.textContent = '★'.repeat(r.stars) + '☆'.repeat(5-r.stars);
      stars.setAttribute('aria-label',r.stars + ' de 5 estrelas');
      const raw = String(r.comment || '').split(/\n\s*\(Translated by Google\)/)[0].trim();
      comment.textContent = raw || 'Avaliação sem comentário.';
      expanded = false;
      card.classList.remove('rr-expanded');
      comment.classList.add('rr-clamped');
      more.hidden = raw.length <= 55;
      more.style.display = more.hidden ? 'none' : '';
      more.textContent = 'Ler'; more.setAttribute('aria-label','Ler comentário completo');
      position.textContent = (index+1) + '/' + reviews.length;
    }
    function move(step) { index = (index + step + reviews.length) % reviews.length; render(); }
    prev.addEventListener('click',() => move(-1));
    next.addEventListener('click',() => move(1));
    more.addEventListener('click',() => {
      expanded = !expanded; card.classList.toggle('rr-expanded',expanded); comment.classList.toggle('rr-clamped',!expanded);
      more.textContent = expanded ? 'Fechar' : 'Ler';
      more.setAttribute('aria-label',expanded ? 'Recolher comentário' : 'Ler comentário completo');
    });
    pause.addEventListener('click',() => {
      paused = !paused; pause.textContent = paused ? '▶' : 'Ⅱ';
      pause.setAttribute('aria-label',paused ? 'Retomar rotação das avaliações' : 'Pausar rotação das avaliações');
    });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) {
      paused = true; pause.textContent = '▶'; pause.setAttribute('aria-label','Retomar rotação das avaliações');
    }
    if (reviews.length < 2) controls.style.display = 'none';
    render();
    const headingRow = hero.querySelector('.rafcell-heading-row');
    if (headingRow) {
      const topRow = document.createElement('div');
      topRow.className = 'rafcell-review-top-row';
      headingRow.replaceWith(topRow);
      topRow.append(headingRow,card);
    } else intro.before(card);
    window.setInterval(() => {
      if (!paused && !expanded && !document.hidden && !home.classList.contains('hidden') &&
          !card.contains(document.activeElement) && !card.matches(':hover')) move(1);
    },9000);
  } catch (_) {
    // O link original para o Google permanece disponível se a consulta falhar.
  }
})();
