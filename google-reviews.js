// URL do aplicativo da Web do Apps Script de avaliações.
const RAFCELL_REVIEWS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwMpeKG1fgckj4Mlg_bfk7xj4NKleACqqUnSZG0lOYyZFzeF4JLXf36Uf8VPnhl8iHr9w/exec';
(async () => {
  if (!RAFCELL_REVIEWS_ENDPOINT.startsWith('https://script.google.com/macros/s/')) return;
  const home = document.getElementById('home');
  if (!home) return;
  try {
    const response = await fetch(RAFCELL_REVIEWS_ENDPOINT);
    if (!response.ok) return;
    const data = await response.json();
    if (!data.ok || !Number.isFinite(data.rating) || !Number.isInteger(data.count) ||
        !Array.isArray(data.reviews)) return;
    const section = document.createElement('section');
    section.className = 'rafcell-google-reviews';
    section.setAttribute('aria-label', 'Avaliações no Google');
    const style = document.createElement('style');
    style.textContent = '.rafcell-google-reviews{margin:20px 0;padding:18px;border:1px solid #30465f;border-radius:16px;background:#102337;color:#eaf7ff}.rafcell-google-reviews h2{margin:0 0 8px}.rafcell-google-reviews article{margin:12px 0;padding:12px;border:1px solid #30465f;border-radius:12px}.rafcell-google-reviews p{white-space:pre-wrap;overflow-wrap:anywhere}.rafcell-google-reviews a{color:#a8d6ff}.rafcell-google-reviews .stars{color:#ffcf58}';
    document.head.append(style);
    const heading = document.createElement('h2');
    heading.textContent = 'O que nossos clientes dizem';
    const summary = document.createElement('p');
    summary.textContent = data.rating.toLocaleString('pt-BR', {minimumFractionDigits:1,maximumFractionDigits:1}) +
      ' de 5 · ' + data.count.toLocaleString('pt-BR') + ' avaliações no Google';
    section.append(heading, summary);
    for (const review of data.reviews) {
      const article = document.createElement('article');
      const author = document.createElement('strong');
      author.textContent = String(review.author || 'Cliente Google');
      article.append(author);
      if (Number.isInteger(review.stars) && review.stars >= 1 && review.stars <= 5) {
        const rating = document.createElement('div');
        rating.className = 'stars';
        rating.textContent = '★'.repeat(review.stars) + '☆'.repeat(5 - review.stars);
        rating.setAttribute('aria-label', review.stars + ' de 5 estrelas');
        article.append(rating);
      }
      if (review.comment) {
        const comment = document.createElement('p');
        comment.textContent = String(review.comment);
        article.append(comment);
      }
      section.append(article);
    }
    const link = document.createElement('a');
    link.href = 'https://g.page/r/CV9pli8vr9bFEBM/review';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Avaliar a Rafcell no Google';
    section.append(link);
    home.append(section);
  } catch (_) {
    // Mantém o link existente para o Google quando o serviço estiver indisponível.
  }
})();
