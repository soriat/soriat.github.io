self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const pages=(await self.clients.matchAll({type:'window'})).filter(page=>page.url.startsWith(self.registration.scope));
  if(pages.length){await pages[0].focus();pages[0].postMessage(event.notification.data)}
  else await self.clients.openWindow(self.registration.scope);
 })());
});
