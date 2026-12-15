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
    style.textContent = `
      #home .hero .rafcell-review-ticker{position:relative;z-index:2;box-sizing:border-box;align-self:flex-start;width:min(100%,430px);padding:10px 12px;border:1px solid #315a78;border-radius:13px;background:rgba(10,27,43,.93);color:#eaf5ff;box-shadow:0 3px 14px #0004;min-width:0}
      .rafcell-review-ticker .rr-head,.rafcell-review-ticker .rr-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .rafcell-review-ticker .rr-label{font-size:11px;font-weight:700;letter-spacing:.3px;color:#8cd4ff}
      .rafcell-review-ticker .rr-summary{font-size:11px;color:#e5f0fc}
      .rafcell-review-ticker .rr-author{font-size:14px;font-weight:700;margin-top:6px;overflow-wrap:anywhere}
      .rafcell-review-ticker .rr-stars{color:#ffcf58;font-size:13px;letter-spacing:1px}
      #home .hero .rafcell-review-ticker .rr-comment{font-size:13px!important;line-height:1.4!important;color:#e1edfa;margin:3px 0 5px!important;overflow-wrap:anywhere;white-space:pre-wrap}
      .rafcell-review-ticker .rr-clamped{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
      .rafcell-review-ticker .rr-controls{display:flex;align-items:center;gap:5px}
      .rafcell-review-ticker button{width:auto!important;min-height:0!important;margin:0!important;padding:3px 8px!important;border:1px solid #3d637f!important;border-radius:8px!important;background:#152e44!important;color:#e5f4ff!important;font-size:12px!important;line-height:1.5!important;cursor:pointer}
      .rafcell-review-ticker a{color:#9bd8ff;font-size:11px;text-decoration:underline}
      .rafcell-review-ticker .rr-position{font-size:11px;color:#b6cce0}
      .rafcell-review-ticker button:focus-visible,.rafcell-review-ticker a:focus-visible{outline:2px solid #7bd9ff;outline-offset:2px}
    `;
    document.head.append(style);
    const card = document.createElement('aside');
    card.className = 'rafcell-review-ticker';
    card.setAttribute('aria-label','Avaliações dos clientes no Google');
    const head = document.createElement('div'); head.className = 'rr-head';
    const label = document.createElement('span'); label.className = 'rr-label'; label.textContent = 'Avaliações no Google';
    const summary = document.createElement('span'); summary.className = 'rr-summary';
    summary.textContent = data.rating.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) + ' de 5 · ' + data.count.toLocaleString('pt-BR') + ' avaliações';
    head.append(label,summary);
    const body = document.createElement('div');
    const author = document.createElement('div'); author.className = 'rr-author';
    const stars = document.createElement('div'); stars.className = 'rr-stars';
    const comment = document.createElement('div'); comment.className = 'rr-comment';
    const makeButton = (text, label) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
      b.setAttribute('aria-label',label); return b;
    };
    const more = makeButton('Ler mais','Ler comentário completo');
    body.append(author,stars,comment,more);
    const bottom = document.createElement('div'); bottom.className = 'rr-bottom';
    const link = document.createElement('a'); link.href = 'https://g.page/r/CV9pli8vr9bFEBM/review';
    link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Avaliar no Google';
    const controls = document.createElement('div'); controls.className = 'rr-controls';
    const prev = makeButton('‹','Avaliação anterior');
    const next = makeButton('›','Próxima avaliação');
    const pause = makeButton('Pausar','Pausar rotação das avaliações');
    const position = document.createElement('span'); position.className = 'rr-position';
    controls.append(prev,position,next,pause); bottom.append(link,controls);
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
      comment.classList.add('rr-clamped');
      more.hidden = raw.length <= 110;
      more.style.display = more.hidden ? 'none' : '';
      more.textContent = 'Ler mais'; more.setAttribute('aria-label','Ler comentário completo');
      position.textContent = (index+1) + '/' + reviews.length;
    }
    function move(step) { index = (index + step + reviews.length) % reviews.length; render(); }
    prev.addEventListener('click',() => move(-1));
    next.addEventListener('click',() => move(1));
    more.addEventListener('click',() => {
      expanded = !expanded; comment.classList.toggle('rr-clamped',!expanded);
      more.textContent = expanded ? 'Mostrar menos' : 'Ler mais';
      more.setAttribute('aria-label',expanded ? 'Recolher comentário' : 'Ler comentário completo');
    });
    pause.addEventListener('click',() => {
      paused = !paused; pause.textContent = paused ? 'Retomar' : 'Pausar';
      pause.setAttribute('aria-label',paused ? 'Retomar rotação das avaliações' : 'Pausar rotação das avaliações');
    });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) {
      paused = true; pause.textContent = 'Retomar'; pause.setAttribute('aria-label','Retomar rotação das avaliações');
    }
    if (reviews.length < 2) controls.style.display = 'none';
    render(); intro.after(card);
    window.setInterval(() => {
      if (!paused && !expanded && !document.hidden && !home.classList.contains('hidden') &&
          !card.contains(document.activeElement) && !card.matches(':hover')) move(1);
    },9000);
  } catch (_) {
    // O link original para o Google permanece disponível se a consulta falhar.
  }
})();
