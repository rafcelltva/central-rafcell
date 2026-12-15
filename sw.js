self.addEventListener('install',e=>{e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
self.addEventListener('push',e=>{
  let message;
  try{message=e.data?e.data.json():null;}catch{}
  const title=typeof message?.title==='string'?message.title.slice(0,70):'Rafcell Celulares';
  const body=typeof message?.body==='string'?message.body.slice(0,500):'Há uma atualização na agenda. Toque para consultar.';
  e.waitUntil(self.registration.showNotification(title,{body,data:{url:'/admin.html'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/admin.html'));
});
