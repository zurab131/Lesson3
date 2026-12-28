// Игра без интернета: при установке сохраняем все файлы.
// С сетью берём свежую версию, без сети или при медленной сети — сохранённую.
const CACHE='hangman-v4',WAIT=2500;
const FILES=['./','words.js','game.js','style.css','manifest.webmanifest','fonts/fonts.css',
 ...['caveat-cyrillic-700','caveat-latin-700','golos-text-cyrillic-400','golos-text-cyrillic-600','golos-text-latin-400','golos-text-latin-600'].map(f=>`fonts/${f}-normal.woff2`),
 'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
// Удаляем только старые версии этой игры: на том же адресе могут жить другие
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('hangman-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
 const q=e.request;if(q.method!=='GET'||!q.url.startsWith(registration.scope))return;
 e.respondWith((async()=>{
  const c=await caches.open(CACHE),old=await c.match(q.mode==='navigate'?'./':q,{ignoreSearch:true});
  const net=fetch(q.url,{cache:'no-cache'}).then(r=>{if(r.ok)e.waitUntil(c.put(q.mode==='navigate'?'./':q,r.clone()));return r});
  if(!old)return net;
  net.catch(()=>{});
  return Promise.race([net.then(r=>r.ok?r:old).catch(()=>old),new Promise(r=>setTimeout(r,WAIT,old))])})())});
