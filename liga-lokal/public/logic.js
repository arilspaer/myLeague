/*
 * Logika liga: klasemen, pembuatan jadwal, validasi data.
 * Dipakai bersama oleh server (Node) dan halaman web (browser).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LeagueLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const isDone = m => Number.isInteger(m.hg) && Number.isInteger(m.ag) && m.hg >= 0 && m.ag >= 0;

  function computeTable(teams, matches, tiebreak) {
    const rows = new Map(teams.map(t => [t.id, { id: t.id, name: t.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]));
    const played = matches
      .filter(m => isDone(m) && m.home !== m.away && rows.has(m.home) && rows.has(m.away))
      .slice()
      .sort((a, b) => a.md - b.md);
    const add = (r, f, a) => {
      r.p++; r.gf += f; r.ga += a;
      if (f > a) { r.w++; r.pts += 3; r.form.push('M'); }
      else if (f === a) { r.d++; r.pts += 1; r.form.push('S'); }
      else { r.l++; r.form.push('K'); }
    };
    for (const m of played) {
      add(rows.get(m.home), m.hg, m.ag);
      add(rows.get(m.away), m.ag, m.hg);
    }
    const list = [...rows.values()].map(r => ({ ...r, gd: r.gf - r.ga }));
    const overall = (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name, 'id');
    if (tiebreak !== 'h2h') return list.sort(overall);

    list.sort((a, b) => b.pts - a.pts);
    const out = [];
    let i = 0;
    while (i < list.length) {
      let j = i;
      while (j < list.length && list[j].pts === list[i].pts) j++;
      const group = list.slice(i, j);
      if (group.length > 1) {
        const mini = new Map(group.map(g => [g.id, { pts: 0, gf: 0, ga: 0 }]));
        for (const m of played) {
          const h = mini.get(m.home), a = mini.get(m.away);
          if (!h || !a) continue;
          h.gf += m.hg; h.ga += m.ag; a.gf += m.ag; a.ga += m.hg;
          if (m.hg > m.ag) h.pts += 3;
          else if (m.hg < m.ag) a.pts += 3;
          else { h.pts++; a.pts++; }
        }
        group.sort((a, b) => {
          const x = mini.get(a.id), y = mini.get(b.id);
          return (y.pts - x.pts) || ((y.gf - y.ga) - (x.gf - x.ga)) || (y.gf - x.gf) || overall(a, b);
        });
      }
      out.push(...group);
      i = j;
    }
    return out;
  }

  // Metode lingkaran: setiap tim main sekali per pekan, tim ganjil dapat libur.
  function circleRounds(ids) {
    const list = [...ids];
    if (list.length % 2) list.push(null);
    const n = list.length;
    const rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const round = [];
      for (let i = 0; i < n / 2; i++) {
        const a = list[i], b = list[n - 1 - i];
        if (a && b) round.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push(round);
      list.splice(1, 0, list.pop());
    }
    return rounds;
  }

  // Jadwal baru, atau hanya laga yang belum ada jika jadwal sudah berjalan.
  function makeFixtures(ids, existing, mode) {
    const out = [];
    if (ids.length < 2) return out;
    if (existing.length === 0) {
      const rounds = circleRounds(ids);
      rounds.forEach((round, i) => round.forEach(([h, a]) => out.push({ md: i + 1, home: h, away: a })));
      if (mode === 'double') {
        rounds.forEach((round, i) => round.forEach(([h, a]) => out.push({ md: rounds.length + i + 1, home: a, away: h })));
      }
      return out;
    }
    const have = new Set();
    existing.forEach(m => {
      have.add(m.home + '>' + m.away);
      if (mode !== 'double') have.add(m.away + '>' + m.home);
    });
    const missing = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = 0; j < ids.length; j++) {
        if (i === j) continue;
        if (mode !== 'double' && j < i) continue;
        if (!have.has(ids[i] + '>' + ids[j])) missing.push([ids[i], ids[j]]);
      }
    }
    const base = Math.max(0, ...existing.map(m => m.md));
    const rounds = [];
    for (const [h, a] of missing) {
      let r = rounds.find(x => !x.busy.has(h) && !x.busy.has(a));
      if (!r) { r = { md: base + rounds.length + 1, busy: new Set() }; rounds.push(r); }
      r.busy.add(h); r.busy.add(a);
      out.push({ md: r.md, home: h, away: a });
    }
    return out;
  }

  function valid(s) {
    return !!s && Array.isArray(s.teams) && Array.isArray(s.matches)
      && s.teams.every(t => t && typeof t.id === 'string' && typeof t.name === 'string')
      && s.matches.every(m => m && typeof m.id === 'string' && typeof m.home === 'string' && typeof m.away === 'string' && Number.isInteger(m.md));
  }

  function normalize(s) {
    const int = v => (Number.isInteger(v) && v >= 0 && v <= 99 ? v : null);
    return {
      name: typeof s.name === 'string' ? s.name.slice(0, 40) : 'Liga Kita',
      tiebreak: s.tiebreak === 'h2h' ? 'h2h' : 'gd',
      mode: s.mode === 'double' ? 'double' : 'single',
      sample: !!s.sample,
      teams: s.teams.map(t => ({ id: t.id, name: t.name.slice(0, 40) })),
      matches: s.matches.map(m => ({ id: m.id, md: m.md, home: m.home, away: m.away, hg: int(m.hg), ag: int(m.ag) }))
    };
  }

  return { isDone, computeTable, circleRounds, makeFixtures, valid, normalize };
});
