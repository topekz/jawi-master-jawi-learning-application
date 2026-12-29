// Serves the built app and, if Claude credentials exist, the tutor API. The key never reaches the browser.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'), PORT = +(process.env.PORT ?? 8787);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
let client = null; try { client = new Anthropic(); } catch { /* no credentials: the app falls back to its built-in tutor */ }
let ready = null;
async function check() { if (!client) return false; ready ??= client.models.list({ limit: 1 }).then(() => true, () => { ready = null; return false; }); return ready; }
const hits = new Map(); // simple per-address limit: 20 questions in 10 minutes
const limited = (ip) => { const now = Date.now(), a = (hits.get(ip) ?? []).filter((t) => now - t < 6e5); a.push(now); hits.set(ip, a); return a.length > 20; };
const body = (req) => new Promise((ok, no) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 60_000) { no(new Error('big')); req.destroy(); } }); req.on('end', () => ok(s)); req.on('error', no); });
const send = (res, code, x) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };

async function tutor(req, res) {
  if (req.method === 'GET') return send(res, 200, { ready: await check() });
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!(await check())) return send(res, 503, { error: 'no_credentials' });
  if (limited(req.socket.remoteAddress)) return send(res, 429, { error: 'rate_limited' });
  let q; try { q = JSON.parse(await body(req)); } catch { return send(res, 400, { error: 'bad_request' }); }
  const messages = Array.isArray(q.messages) ? q.messages.filter((m) => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string' && m.content.trim()).slice(-8) : [];
  while (messages[0]?.role === 'assistant') messages.shift();
  if (!messages.length || messages.at(-1).role !== 'user' || typeof q.system !== 'string') return send(res, 400, { error: 'bad_request' });
  const ac = new AbortController(); res.on('close', () => ac.abort());
  try {
    const s = client.beta.messages.stream({ model: 'claude-opus-5-6', max_tokens: 16000, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', system: q.system, messages }, { signal: ac.signal });
    s.on('text', (t) => { if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.write(t); });
    const m = await s.finalMessage();
    if (m.stop_reason === 'refusal' && !res.headersSent) return send(res, 422, { error: 'refusal' });
    res.end();
  } catch (e) {
    if (ac.signal.aborted) return;
    if (res.headersSent) return res.destroy();
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: 'rate_limited' });
    if (e instanceof Anthropic.AuthenticationError) { ready = null; return send(res, 503, { error: 'no_credentials' }); }
    if (e instanceof Anthropic.APIError) return send(res, 502, { error: 'upstream' });
    console.error(e); send(res, 500, { error: 'server' });
  }
}
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/api/tutor') return void tutor(req, res);
  let f = path.join(DIST, p); if (!f.startsWith(DIST + path.sep) && f !== DIST) return res.writeHead(403).end();
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  fs.stat(f, (e, st) => { if (e || !st.isFile()) return res.writeHead(404).end('Tidak ditemui'); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'content-length': st.size, 'cache-control': /assets\//.test(f) ? 'public,max-age=31536000,immutable' : 'no-cache' }); fs.createReadStream(f).pipe(res); });
}).listen(PORT, () => console.log(`Jawi Master: http://localhost:${PORT}`));
