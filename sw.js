const APP_VERSION="v0.13.4";
const CACHE="nutrition-tracker-shell-v87";
const ASSETS=["./","./index.html","./styles.css","./manifest.webmanifest","./src/app.js","./src/food-consolidation.js","./src/core.js","./src/i18n.js","./src/analytics.js","./src/recipes.js","./src/preparations.js","./src/backup-reminders.js","./icons/icon.svg"];
self.addEventListener("message",event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting();if(event.data?.type==="GET_VERSION")event.ports?.[0]?.postMessage({version:APP_VERSION});});
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(async()=>{if(self.registration.active){const cache=await caches.open(CACHE);await cache.put("./__nutrition_tracker_update__",new Response(APP_VERSION));}else await self.skipWaiting();})));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("nutrition-tracker-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return res;})));});

self.addEventListener("notificationclick",event=>{
 const notification=event.notification;
 const isBackup=notification.tag==="nutrition-backup-reminder"||notification.tag==="nutrition-weekly-backup-reminder"||notification.data?.action==="export-backup";
 const dismiss=isBackup&&event.action==="dismiss-backup";
 notification.close();
 if(!isBackup){
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{
   const client=clients.find(c=>"focus"in c);
   if(client)return client.focus();
   return self.clients.openWindow("./");
  }));
  return;
 }
 if(dismiss){
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{
   const client=clients.find(c=>"focus"in c);
   if(client)return client.focus().then(focused=>{focused.postMessage({type:"DISMISS_BACKUP_NOTICE"});return focused;});
   return self.clients.openWindow("./?action=dismiss-backup");
  }));
  return;
 }
 event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{
  const client=clients.find(c=>"focus"in c);
  if(client)return client.focus().then(focused=>{focused.postMessage({type:"EXPORT_JSON_BACKUP"});return focused;});
  return self.clients.openWindow("./?action=export-backup");
 }));
});
