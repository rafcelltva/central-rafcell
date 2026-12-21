/* Atualiza o ano sem depender da hora local do visitante. */
(() => {
  const year = new Intl.DateTimeFormat('pt-BR', {year:'numeric', timeZone:'America/Sao_Paulo'}).format(new Date());
  document.querySelectorAll('[data-raf-year]').forEach(element => {
    element.textContent = year;
    element.setAttribute('datetime', year);
  });
})();
