const APP_VERSION="v0.13.0";
const CACHE="nutrition-tracker-shell-v83";
const ASSETS=["./","./index.html","./styles.css","./manifest.webmanifest","./src/app.js","./src/food-consolidation.js","./src/core.js","./src/i18n.js","./src/analytics.js","./src/recipes.js","./src/preparations.js","./src/backup-reminders.js","./icons/icon.svg"];
self.addEventListener("message",event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting();if(event.data?.type==="GET_VERSION")event.ports?.[0]?.postMessage({version:APP_VERSION});});
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(async()=>{if(self.registration.active){const cache=await caches.open(CACHE);await cache.put("./__nutrition_tracker_update__",new Response(APP_VERSION));}else await self.skipWaiting();})));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("nutrition-tracker-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return res;})));});

self.addEventListener("notificationclick",event=>{const exportBackup=event.action==="export-backup";event.notification.close();event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{const client=clients.find(c=>"focus"in c);if(client){if(exportBackup)client.postMessage({type:"EXPORT_JSON_BACKUP"});return client.focus();}return self.clients.openWindow(exportBackup?"./?action=export-backup":"./");}));});
