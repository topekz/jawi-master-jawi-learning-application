// Writes dist/sw.js with the list of every built file, so the whole app works offline after one visit.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk('dist').map((f) => path.relative('dist', f).split(path.sep).join('/')).filter((f) => f !== 'sw.js' && !f.endsWith('.woff'));
const h = crypto.createHash('sha1'); for (const f of files) h.update(f).update(fs.readFileSync('dist/' + f));
fs.writeFileSync('dist/sw.js', `const V='jawi-${h.digest('hex').slice(0, 10)}',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x.startsWith('jawi-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/api/'))return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('./'):Response.error())))});
`);
console.log('sw.js:', files.length, 'fail');
