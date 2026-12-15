const C='hisab-v15',A=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
const CDN='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(C).then(async c=>{
    await c.addAll(A);
    try{await c.put(CDN,await fetch(CDN,{mode:'no-cors'}))}catch(x){}
  }));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.href===CDN){
    e.respondWith(caches.match(CDN).then(m=>m||fetch(r).then(x=>{const cp=x.clone();caches.open(C).then(c=>c.put(CDN,cp));return x})));
    return;
  }
  if(u.origin!==location.origin||u.pathname.startsWith('/api')||u.pathname==='/reset.html')return;
  if(r.mode==='navigate'){
    // network first (so updates show immediately); fall back to the saved copy when offline or very slow
    e.respondWith(
      Promise.race([
        fetch(r).then(x=>{if(x.ok){const cp=x.clone();caches.open(C).then(c=>c.put('index.html',cp))}return x}),
        new Promise((_,rej)=>setTimeout(rej,4000))
      ]).catch(()=>caches.match('index.html').then(m=>m||caches.match('./')))
    );
    return;
  }
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>{
    const net=fetch(r).then(x=>{if(x.ok){const cp=x.clone();caches.open(C).then(c=>c.put(r,cp))}return x}).catch(()=>m);
    return m||net;
  }));
});
