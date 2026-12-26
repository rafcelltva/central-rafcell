// Avaliações públicas da Rafcell.
(async () => {
  const home = document.getElementById('home');
  const hero = home?.querySelector('.hero');
  if (!hero) return;
  try {
    // Uma página antiga em cache pode carregar este arquivo sem a configuração.
    if (!window.RAFCELL_CONFIG) await import('/rafcell-config.js?v=1');
    const endpoint = new URL(window.RAFCELL_CONFIG.reviewsEndpoint);
    if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'script.google.com' ||
        !endpoint.pathname.startsWith('/macros/s/')) return;
    // O aplicativo público também oferece JSONP para navegadores com restrições de CORS.
    const readReviewsDirect = () => new Promise((resolve, reject) => {
      const url = new URL(endpoint);
      url.searchParams.set('callback', 'rafcellReceiveReviews');
      const script = document.createElement('script');
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        script.remove();
        delete window.rafcellReceiveReviews;
      };
      window.rafcellReceiveReviews = data => { cleanup(); resolve(data); };
      script.onerror = () => { cleanup(); reject(new Error('Falha na consulta')); };
      timer = setTimeout(() => { cleanup(); reject(new Error('Tempo de consulta esgotado')); }, 20000);
      script.src = url.toString();
      document.head.append(script);
    }).catch(async () => {
      const response = await fetch(endpoint, {cache: 'no-store'});
      if (!response.ok) throw new Error('Falha na consulta');
      return response.json();
    });
    const readReviews = async () => {
      try {
        const response = await fetch('/api/public-reviews', {cache: 'no-store'});
        if (!response.ok) throw new Error('Consulta indisponível');
        const result = await response.json();
        if (!result.ok) throw new Error('Resposta indisponível');
        return result;
      } catch (_) {
        return readReviewsDirect();
      }
    };
    const data = await readReviews();
    let lastData = JSON.stringify(data);
    if (!data.ok || !Number.isFinite(data.rating) || !Number.isInteger(data.count) ||
        !Array.isArray(data.reviews)) return;
    const reviews = data.reviews.filter(r => r && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5);
    if (!reviews.length) return;
    // Embaralha todas as avaliações a cada abertura.
    const storageKey = 'rafcell-reviews-recentes-v1';
    const reviewKey = r => String(r.author || '') + '|' + String(r.updated || '') + '|' + r.stars;
    let recent = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
      if (Array.isArray(saved)) recent = saved.filter(k => typeof k === 'string').slice(0, 3);
    } catch (_) {}
    for (let i = reviews.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [reviews[i], reviews[j]] = [reviews[j], reviews[i]];
    }
    const fresh = reviews.findIndex(r => !recent.includes(reviewKey(r)));
    if (fresh > 0) [reviews[0], reviews[fresh]] = [reviews[fresh], reviews[0]];
    else if (fresh < 0 && reviews.length > 1 && reviewKey(reviews[0]) === recent[0]) {
      const other = reviews.findIndex(r => reviewKey(r) !== recent[0]);
      if (other > 0) [reviews[0], reviews[other]] = [reviews[other], reviews[0]];
    }

    const style = document.createElement('style');
    style.textContent = `
      #home .rafcell-review-ticker {
        position: relative; z-index: 1;
        display: block; width: min(100%, 360px); margin: 12px 0 16px auto; padding: 9px 11px;
        box-sizing: border-box;
        background: linear-gradient(120deg,rgba(16,37,56,.97),rgba(11,25,39,.97));
        border: 1px solid #2e4a60; border-radius: 14px; color: #edf5ff;
        box-shadow: 0 3px 10px #0002;
      }
      #home .rafcell-review-ticker .rr-head,
      #home .rafcell-review-ticker .rr-person,
      #home .rafcell-review-ticker .rr-bottom,
      #home .rafcell-review-ticker .rr-controls {
        display: flex; align-items: center; gap: 8px;
      }
      #home .rafcell-review-ticker .rr-head,
      #home .rafcell-review-ticker .rr-bottom { justify-content: space-between; }
      #home .rafcell-review-ticker .rr-head { flex-wrap: wrap; gap: 3px 6px; }
      #home .rafcell-review-ticker .rr-head a {
        color: #a1dbff; font-size: 13px; font-weight: 700; text-decoration: none;
      }
      #home .rafcell-review-ticker .rr-summary { font-size: 12px; color: #bdcfe1; white-space: nowrap; }
      #home .rafcell-review-ticker .rr-person { margin-top: 7px; flex-wrap: wrap; gap: 4px 9px; }
      #home .rafcell-review-ticker .rr-author { font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
      #home .rafcell-review-ticker .rr-stars { color: #ffcc55; font-size: 14px; letter-spacing: 1px; }
      #home .rafcell-review-ticker .rr-comment {
        margin: 3px 0 0 !important; font-size: 13px !important; line-height: 1.4 !important;
        color: #d4e2f1; overflow-wrap: anywhere; white-space: normal;
      }
      #home .rafcell-review-ticker .rr-clamped {
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      }
      #home .rafcell-review-ticker .rr-bottom { margin-top: 5px; }
      #home .rafcell-review-ticker .rr-controls { margin-left: auto; gap: 4px; }
      #home .rafcell-review-ticker button {
        display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto !important;
        width: auto !important; min-width: 28px !important; min-height: 28px !important;
        margin: 0 !important; padding: 3px 6px !important; border: 1px solid #34546d !important;
        border-radius: 7px !important; background: #142b40 !important; color: #e5f4ff !important;
        font-size: 13px !important; line-height: 1.2 !important; cursor: pointer;
      }
      #home .rafcell-review-ticker button.rr-more {
        min-width: 0 !important; border: 0 !important; background: transparent !important;
        color: #9cd9ff !important; padding-left: 0 !important; font-size: 12px !important;
      }
      #home .rafcell-review-ticker .rr-position { color: #b6cce0; font-size: 11px; }
      #home .rafcell-review-ticker button:focus-visible,
      #home .rafcell-review-ticker a:focus-visible { outline: 2px solid #7bd9ff; outline-offset: 2px; }
      #home .rafcell-review-ticker .rr-comment {
        max-width: 100% !important;
      }
      #home .rafcell-review-ticker .rr-comment:not(.rr-clamped) {
        max-height: min(180px, 35vh); overflow: auto;
      }
      @media(max-width: 800px) {
        #home .rafcell-review-ticker {
          position: relative; width: 100%; margin: 10px 0 14px; padding: 9px 11px; border-radius: 12px;
        }
      }
    `;
    document.head.append(style);
    const card = document.createElement('aside');
    card.className = 'rafcell-review-ticker';
    card.setAttribute('aria-label', 'Avaliações dos clientes no Google');
    const head = document.createElement('div'); head.className = 'rr-head';
    const link = document.createElement('a');
    link.href = 'https://g.page/r/CV9pli8vr9bFEBM/review';
    link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Avaliações no Google';
    const summary = document.createElement('span'); summary.className = 'rr-summary';
    summary.textContent = '★ ' + data.rating.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) +
      ' · ' + data.count.toLocaleString('pt-BR') + ' avaliações';
    head.append(link, summary);
    const person = document.createElement('div'); person.className = 'rr-person';
    const author = document.createElement('span'); author.className = 'rr-author';
    const stars = document.createElement('span'); stars.className = 'rr-stars';
    person.append(author, stars);
    const comment = document.createElement('p'); comment.className = 'rr-comment rr-clamped';
    const makeButton = (text, label) => {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = text;
      button.setAttribute('aria-label', label); return button;
    };
    const more = makeButton('Ler mais','Ler comentário completo'); more.className = 'rr-more';
    const bottom = document.createElement('div'); bottom.className = 'rr-bottom';
    const controls = document.createElement('div'); controls.className = 'rr-controls';
    const prev = makeButton('‹','Avaliação anterior');
    const next = makeButton('›','Próxima avaliação');
    const pause = makeButton('Ⅱ','Pausar rotação das avaliações');
    const position = document.createElement('span'); position.className = 'rr-position';
    controls.append(prev, position, next, pause); bottom.append(more, controls);
    card.append(head, person, comment, bottom);
    let index = 0, paused = false, expanded = false;
    function checkOverflow() {
      if (expanded) return;
      const clipped = comment.scrollHeight > comment.clientHeight + 1;
      more.style.display = clipped ? 'inline-flex' : 'none';
      bottom.style.display = clipped || reviews.length > 1 ? '' : 'none';
    }
    function render() {
      const r = reviews[index];
      const key = reviewKey(r);
      recent = [key, ...recent.filter(k => k !== key)].slice(0, 3);
      try { sessionStorage.setItem(storageKey, JSON.stringify(recent)); } catch (_) {}

      author.textContent = String(r.author || 'Cliente Google');
      stars.textContent = '★'.repeat(r.stars) + '☆'.repeat(5-r.stars);
      stars.setAttribute('aria-label', r.stars + ' de 5 estrelas');
      const raw = String(r.comment || '').split(/\n\s*\(Translated by Google\)/)[0].trim();
      comment.textContent = raw || 'Avaliação sem comentário.';
      expanded = false; comment.classList.add('rr-clamped');
      more.textContent = 'Ler mais'; more.setAttribute('aria-label','Ler comentário completo');
      position.textContent = (index+1) + '/' + reviews.length;
      window.requestAnimationFrame(checkOverflow);
    }
    function move(step) { index = (index + step + reviews.length) % reviews.length; render(); }
    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    more.addEventListener('click', () => {
      expanded = !expanded; comment.classList.toggle('rr-clamped', !expanded);
      more.textContent = expanded ? 'Fechar' : 'Ler mais';
      more.setAttribute('aria-label', expanded ? 'Recolher comentário' : 'Ler comentário completo');
      if (!expanded) window.requestAnimationFrame(checkOverflow);
    });
    pause.addEventListener('click', () => {
      paused = !paused; pause.textContent = paused ? '▶' : 'Ⅱ';
      pause.setAttribute('aria-label', paused ? 'Retomar rotação das avaliações' : 'Pausar rotação das avaliações');
    });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paused = true; pause.textContent = '▶'; pause.setAttribute('aria-label','Retomar rotação das avaliações');
    }
    if (reviews.length < 2) controls.style.display = 'none';
    render();
    const information = home.querySelector('.home-information');
    if (information) information.prepend(card);
    else hero.after(card);
    window.addEventListener('resize', () => window.requestAnimationFrame(checkOverflow));
    window.setInterval(() => {
      if (!paused && !expanded && !document.hidden && !home.classList.contains('hidden') &&
          !card.contains(document.activeElement) && !card.matches(':hover')) move(1);
    }, 8000);
    let refreshing = false;
    async function refreshReviews() {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const updated = await readReviews();
        if (!updated.ok || !Number.isFinite(updated.rating) || !Number.isInteger(updated.count) ||
            !Array.isArray(updated.reviews)) return;
        const signature = JSON.stringify(updated);
        if (signature === lastData) return;
        const valid = updated.reviews.filter(r => r && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5);
        if (!valid.length) return;
        lastData = signature;
        reviews.splice(0, reviews.length, ...valid);
        for (let i = reviews.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [reviews[i], reviews[j]] = [reviews[j], reviews[i]];
        }
        summary.textContent = '★ ' + updated.rating.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) +
          ' · ' + updated.count.toLocaleString('pt-BR') + ' avaliações';
        controls.style.display = reviews.length > 1 ? '' : 'none';
        index = 0;
        render();
      } catch (_) {
        // Mantém a última consulta válida até a próxima tentativa.
      } finally { refreshing = false; }
    }
    window.setInterval(refreshReviews, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshReviews();
    });
  } catch (_) {
    // O link de avaliação no rodapé permanece disponível.
  }
})();

