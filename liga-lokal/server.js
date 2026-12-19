'use strict';

/*
 * Papan Liga - server lokal tanpa dependensi.
 * Data disimpan di memori: aman selama server hidup, hilang saat dimatikan.
 * Semua perangkat yang membuka alamat server ini melihat data yang sama.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const L = require('./public/logic.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const BOOT = crypto.randomBytes(4).toString('hex'); // berubah tiap server dinyalakan ulang
const MAX_TEAMS = 64;
const MAX_MATCHES = 2000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

class HttpError extends Error {}
const fail = msg => { throw new HttpError(msg); };
const uid = () => crypto.randomBytes(5).toString('hex');
const clean = (s, n = 40) => String(s == null ? '' : s).trim().slice(0, n);

/* ---------- Data ---------- */

function blank() {
  return { name: 'Liga Kita', tiebreak: 'gd', mode: 'single', sample: false, teams: [], matches: [] };
}

function seed() {
  const names = ['Elang Merah', 'Rajawali Utara', 'Banteng Muda', 'Macan Selatan', 'Hiu Biru', 'Badak Putih'];
  const teams = names.map(n => ({ id: uid(), name: n }));
  const fx = L.makeFixtures(teams.map(t => t.id), [], 'single');
  const scores = [[2, 1], [0, 0], [3, 1], [1, 2], [2, 2], [0, 1], [4, 0], [1, 1], [2, 0], [1, 0]];
  return {
    name: 'Liga Kita', tiebreak: 'gd', mode: 'single', sample: true, teams,
    matches: fx.map((f, i) => ({
      id: uid(), md: f.md, home: f.home, away: f.away,
      hg: scores[i] ? scores[i][0] : null, ag: scores[i] ? scores[i][1] : null
    }))
  };
}

let state = seed();
let version = 1;

/* ---------- Aksi ---------- */
// Setiap aksi mengubah state. Aksi yang ditolak harus memanggil fail() sebelum mengubah apa pun.

const actions = {
  setName(a) { state.name = clean(a.name); },
  setTiebreak(a) { state.tiebreak = a.value === 'h2h' ? 'h2h' : 'gd'; },
  setMode(a) { state.mode = a.value === 'double' ? 'double' : 'single'; },

  addTeams(a) {
    if (!Array.isArray(a.names)) fail('Daftar nama tidak valid');
    if (state.teams.length + a.names.length > MAX_TEAMS) fail('Maksimal ' + MAX_TEAMS + ' tim');
    const taken = new Set(state.teams.map(t => t.name.toLowerCase()));
    let added = 0, skipped = 0;
    for (const raw of a.names) {
      const n = clean(raw);
      if (!n) continue;
      if (taken.has(n.toLowerCase())) { skipped++; continue; }
      taken.add(n.toLowerCase());
      state.teams.push({ id: uid(), name: n });
      added++;
    }
    if (!added && !skipped) fail('Ketik nama tim dulu');
    return added + ' tim ditambahkan' + (skipped ? ', ' + skipped + ' nama kembar dilewati' : '');
  },

  renameTeam(a) {
    const t = state.teams.find(x => x.id === a.id);
    if (!t) fail('Tim tidak ditemukan');
    const n = clean(a.name);
    if (!n) fail('Nama tim tidak boleh kosong');
    t.name = n;
  },

  deleteTeam(a) {
    state.teams = state.teams.filter(t => t.id !== a.id);
    state.matches = state.matches.filter(m => m.home !== a.id && m.away !== a.id);
    return 'Tim dihapus beserta laganya';
  },

  generate() {
    const fx = L.makeFixtures(state.teams.map(t => t.id), state.matches, state.mode);
    if (!fx.length) return 'Tidak ada laga baru untuk ditambahkan';
    if (state.matches.length + fx.length > MAX_MATCHES) fail('Terlalu banyak laga');
    fx.forEach(f => state.matches.push({ id: uid(), md: f.md, home: f.home, away: f.away, hg: null, ag: null }));
    return fx.length + ' laga ditambahkan';
  },

  clearMatches() { state.matches = []; return 'Jadwal dihapus'; },

  addMatch(a) {
    const h = state.teams.find(t => t.id === a.home);
    const w = state.teams.find(t => t.id === a.away);
    if (!h || !w) fail('Pilih tim kandang dan tandang');
    if (h.id === w.id) fail('Kandang dan tandang harus tim yang berbeda');
    if (state.matches.length >= MAX_MATCHES) fail('Terlalu banyak laga');
    const md = Number.isInteger(a.md) && a.md >= 1 && a.md <= 99 ? a.md : 1;
    state.matches.push({ id: uid(), md, home: h.id, away: w.id, hg: null, ag: null });
    return 'Laga ditambahkan';
  },

  deleteMatch(a) { state.matches = state.matches.filter(m => m.id !== a.id); },

  setScore(a) {
    const m = state.matches.find(x => x.id === a.id);
    if (!m) fail('Laga tidak ditemukan');
    if (a.side !== 'hg' && a.side !== 'ag') fail('Sisi skor tidak valid');
    const v = a.value;
    if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 99)) fail('Skor harus angka 0 sampai 99');
    m[a.side] = v;
  },

  reset() { state = blank(); return 'Semua data dikosongkan'; },
  keepSample() { state.sample = false; },

  restore(a) {
    if (!L.valid(a.state)) fail('Teks cadangan tidak valid');
    if (a.state.teams.length > MAX_TEAMS || a.state.matches.length > MAX_MATCHES) fail('Data cadangan terlalu besar');
    const s = L.normalize(a.state);
    s.sample = false;
    state = s;
    return 'Data dipulihkan';
  }
};

/* ---------- HTTP ---------- */

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 1000000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError('Data terlalu besar')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStatic(pathname, req, res) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { return sendJson(res, 400, { error: 'URL tidak valid' }); }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return sendJson(res, 403, { error: 'Dilarang' });
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Tidak ditemukan');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname === '/api/state' && req.method === 'GET') {
      const since = Number(url.searchParams.get('since'));
      if (since === version && url.searchParams.get('boot') === BOOT) {
        return sendJson(res, 200, { boot: BOOT, version, unchanged: true });
      }
      return sendJson(res, 200, { boot: BOOT, version, state });
    }

    if (url.pathname === '/api/action' && req.method === 'POST') {
      let a;
      try { a = JSON.parse(await readBody(req)); }
      catch (e) { if (e instanceof HttpError) throw e; fail('JSON tidak valid'); }
      if (!a || typeof a.type !== 'string' || !Object.prototype.hasOwnProperty.call(actions, a.type)) fail('Aksi tidak dikenal');
      const message = actions[a.type](a);
      version++;
      return sendJson(res, 200, { boot: BOOT, version, state, message: message || undefined });
    }

    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(url.pathname, req, res);
    sendJson(res, 405, { error: 'Metode tidak didukung' });
  } catch (e) {
    if (e instanceof HttpError) return sendJson(res, 400, { error: e.message });
    console.error(e);
    sendJson(res, 500, { error: 'Kesalahan server' });
  }
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error('Port ' + PORT + ' sedang dipakai program lain.');
    console.error('Coba port lain. PowerShell:  $env:PORT=3001; node server.js');
    console.error('                 Mac/Linux:  PORT=3001 node server.js');
  } else {
    console.error(e);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const lan = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) lan.push(i.address);
  }
  console.log('');
  console.log('Papan Liga sudah jalan.');
  console.log('  Di laptop ini : http://localhost:' + PORT);
  lan.forEach(ip => console.log('  Wi-Fi yang sama: http://' + ip + ':' + PORT));
  console.log('');
  console.log('Untuk HP lewat VS Code: buka tab PORTS, forward port ' + PORT + ', lalu buka alamat yang muncul.');
  console.log('Data tersimpan di memori dan hilang saat server dimatikan (Ctrl+C).');
  console.log('');
});
