// Leitura das avaliações da unidade Rafcell Celulares de Taiúva.
const REVIEW_LOCATION_PROPERTY = 'RAFCELL_REVIEW_LOCATION';
const REVIEW_LINK = 'https://g.page/r/CV9pli8vr9bFEBM/review';

function googleBusinessGet_(url) {
  const response = UrlFetchApp.fetch(url, {
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) throw new Error('Google Business Profile HTTP ' + status);
  return JSON.parse(response.getContentText());
}

function normalizeRafcell_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function localizarRafcell() {
  const matches = {};
  let accountPage = '';
  do {
    const accounts = googleBusinessGet_('https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=100' +
      (accountPage ? '&pageToken=' + encodeURIComponent(accountPage) : ''));
    for (const account of accounts.accounts || []) {
      if (!/^accounts\/\d+$/.test(account.name || '')) continue;
      let page = '';
      do {
        const locations = googleBusinessGet_('https://mybusinessbusinessinformation.googleapis.com/v1/' +
          account.name + '/locations?readMask=name,title,storefrontAddress&pageSize=100' +
          (page ? '&pageToken=' + encodeURIComponent(page) : ''));
        for (const loc of locations.locations || []) {
          const address = loc.storefrontAddress || {};
          const city = normalizeRafcell_([address.locality, ...(address.addressLines || [])].join(' '));
          if (/^locations\/\d+$/.test(loc.name || '') &&
              normalizeRafcell_(loc.title).includes('rafcell') && city.includes('taiuva')) {
            if (!matches[loc.name]) matches[loc.name] = account.name + '/' + loc.name;
          }
        }
        page = locations.nextPageToken || '';
      } while (page);
    }
    accountPage = accounts.nextPageToken || '';
  } while (accountPage);
  const locations = Object.values(matches);
  if (locations.length !== 1) throw new Error('Não foi possível identificar uma única Rafcell em Taiúva.');
  PropertiesService.getScriptProperties().setProperty(REVIEW_LOCATION_PROPERTY, locations[0]);
  Logger.log('Unidade Rafcell de Taiúva vinculada.');
}

function obterAvaliacoesRafcell_() {
  const location = PropertiesService.getScriptProperties().getProperty(REVIEW_LOCATION_PROPERTY);
  if (!/^accounts\/\d+\/locations\/\d+$/.test(location || '')) throw new Error('Unidade ainda não configurada.');
  const data = googleBusinessGet_('https://mybusiness.googleapis.com/v4/' + location +
    '/reviews?pageSize=3&orderBy=' + encodeURIComponent('updateTime desc'));
  const stars = {ONE:1, TWO:2, THREE:3, FOUR:4, FIVE:5};
  return {
    ok: true, rating: data.averageRating, count: data.totalReviewCount,
    reviewLink: REVIEW_LINK,
    reviews: (data.reviews || []).map(r => ({
      author: r.reviewer && !r.reviewer.isAnonymous ? String(r.reviewer.displayName || 'Cliente Google') : 'Cliente Google',
      stars: stars[r.starRating] || null,
      comment: String(r.comment || ''),
      updated: r.updateTime || ''
    }))
  };
}

function doGet() {
  let result;
  try { result = obterAvaliacoesRafcell_(); }
  catch (err) { result = {ok:false}; }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
