(() => {
  'use strict';
  const agenda = document.getElementById('adminAgendaView');
  const parts = document.getElementById('adminParts');
  const agendaLink = document.getElementById('adminAgendaJump');
  const partsLink = document.getElementById('adminPartsJump');
  if (!agenda || !parts || !agendaLink || !partsLink) return;

  function show(section) {
    const isParts = section === 'parts';
    agenda.hidden = isParts;
    parts.hidden = !isParts;
    for (const [link, active] of [[agendaLink, !isParts], [partsLink, isParts]]) {
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function fromLocation() {
    show(/^#adminParts(?:$|Title$)/.test(window.location.hash) ? 'parts' : 'agenda');
  }

  function navigate(event, section, link) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const hash = link.getAttribute('href');
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    show(section);
    if (section === 'agenda') document.getElementById('agendaTab')?.click();
    window.scrollTo({top: 0, behavior: 'auto'});
  }

  agendaLink.addEventListener('click', event => navigate(event, 'agenda', agendaLink));
  partsLink.addEventListener('click', event => navigate(event, 'parts', partsLink));
  window.addEventListener('popstate', fromLocation);
  window.addEventListener('hashchange', fromLocation);
  fromLocation();
})();
