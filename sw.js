// Caches the app shell so it opens offline. Bump CACHE whenever you change any file.
var CACHE='formly-v9';
var FILES=['./','index.html','css/app.css','js/util.js','js/data.js','js/ui.js','js/screens.js','js/food.js','js/barcode.js','js/scanner.js','js/food-screens.js','js/main.js','config.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(FILES)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  // Only cache our own files and the Supabase library; never cache API/auth calls.
  var ok=u.origin===location.origin||u.hostname==='cdn.jsdelivr.net';
  if(!ok)return;
  e.respondWith(fetch(e.request).then(function(r){var c=r.clone();caches.open(CACHE).then(function(x){x.put(e.request,c)});return r}).catch(function(){return caches.match(e.request).then(function(m){return m||(e.request.mode==='navigate'?caches.match('index.html'):Response.error())})}));
});
