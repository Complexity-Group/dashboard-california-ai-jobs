'use strict';
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const signed = (v, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%';
const pct = (v) => (v == null ? 'Too few' : signed(v, 1));
const count = (v) => v.toLocaleString('en-US');
const moved = (v) => (Math.abs(v) < 0.05 ? 'unchanged' : `${v < 0 ? 'down' : 'up'} ${Math.abs(v).toFixed(1)}%`);
const monthName = (s) => new Date(s + '-15T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

// None of the files has a comma inside a value. Numbers become numbers, and empty cells become null.
async function read(name) {
  const res = await fetch(`data/${name}.csv`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(','));
  return lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i] === '' ? null : isNaN(l[i]) ? l[i] : Number(l[i])])));
}

let data;
const pick = { region: 'California', measure: 'Potential exposure' };

// Round steps for an axis that covers lo to hi
function ticks(lo, hi, n) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find((k) => k * p >= raw) * p, out = [];
  for (let i = Math.floor(lo / step); (i - 1) * step < hi; i++) { out.push(Math.round(i * step * 1e6) / 1e6); if (i * step >= hi) break; }
  return out;
}

// Line chart against a base of 100. series: [{ key, color, name }]. at(row) gives the position in years.
function lines(id, rows, series, at, title) {
  const small = $(id).clientWidth < 480, W = small ? 380 : 520, H = small ? 270 : 300, L = 34, R = 12, T = 12, B = 28;
  const all = rows.flatMap((r) => series.map((s) => r[s.key])).filter((v) => v != null), Y = ticks(Math.min(70, ...all), Math.max(110, ...all), 5);
  const t0 = at(rows[0]), t1 = at(rows[rows.length - 1]), x = (r) => L + (W - L - R) * (at(r) - t0) / (t1 - t0);
  const y = (v) => H - B - (H - T - B) * (v - Y[0]) / (Y[Y.length - 1] - Y[0]);
  let s = Y.map((v) => `<line class="${v === 100 ? 'base' : 'grid'}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 9}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  for (let v = Math.ceil(t0); v <= t1; v += small ? 2 : 1) s += `<text x="${L + (W - L - R) * (v - t0) / (t1 - t0)}" y="${H - 7}" text-anchor="middle">${v}</text>`;
  for (const q of series) for (const c of ['halo', 'ln']) {
    let d = '', pen = false;
    for (const r of rows) { if (r[q.key] == null) pen = false; else { d += `${pen ? 'L' : 'M'}${x(r).toFixed(1)} ${y(r[q.key]).toFixed(1)}`; pen = true; } }
    s += `<path class="${c}"${c === 'ln' ? ` style="stroke:${q.color}"` : ''} d="${d}"/>`;
  }
  // Each point can be pointed at; the keyboard stops at the last one
  const w = (W - L - R) / (rows.length - 1);
  rows.forEach((r, i) => {
    if (series.every((q) => r[q.key] == null)) return;
    const tip = [title(r), ...series.map((q) => `${q.name}: ${r[q.key] == null ? 'too few' : r[q.key].toFixed(0)}`)].join('\n'), a = Math.max(L, x(r) - w / 2);
    s += `<rect class="hit"${i === rows.length - 1 ? ` tabindex="0" role="img" aria-label="${esc(tip.replace(/\n/g, '. '))}"` : ''} data-tip="${esc(tip)}" x="${a}" y="${T}" width="${Math.min(W - R, x(r) + w / 2) - a}" height="${H - T - B}"/>`;
  });
  $(id).innerHTML = `<svg viewBox="0 0 ${W} ${H}">${s}</svg>`;
}

// One row for each region. marks(row, x, y) draws the row; tip(row) describes it.
function dots(id, rows, values, marks, tip) {
  const small = $(id).clientWidth < 480, W = small ? 380 : 720, L = small ? 128 : 160, R = 18, h = 28, H = rows.length * h + 30;
  const all = rows.flatMap(values), T = ticks(Math.min(0, ...all), Math.max(0, ...all), small ? 4 : 7), x = (v) => L + (W - L - R) * (v - T[0]) / (T[T.length - 1] - T[0]);
  let s = T.map((v) => `<line class="${v ? 'grid' : 'base'}" x1="${x(v)}" x2="${x(v)}" y1="0" y2="${H - 28}"/><text x="${x(v)}" y="${H - 8}" text-anchor="middle">${signed(v)}</text>`).join('');
  rows.forEach((r, i) => {
    const y = i * h + h / 2, words = [r.region, ...tip(r)].join('\n');
    s += `<text class="nm${r.region === pick.region ? ' on' : ''}" x="0" y="${y + 4}">${esc(r.region)}</text>${marks(r, x, y)}<rect class="hit r" tabindex="0" role="button" aria-label="${esc(words.replace(/\n/g, '. '))}" data-region="${esc(r.region)}" data-tip="${esc(words)}" x="0" y="${i * h}" width="${W}" height="${h}"/>`;
  });
  $(id).innerHTML = `<svg viewBox="0 0 ${W} ${H}">${s}</svg>`;
}
const dot = (x, y, c) => `<circle class="pt" cx="${x}" cy="${y}" r="6" style="fill:var(--${c})"/>`;
const stateFirst = (f) => (a, b) => (b.region === 'California') - (a.region === 'California') || f(a, b);
const table = (id, heads, rows, cells, left = []) => {
  const td = (v, i) => `<td${left.includes(i + 1) ? ' class="l"' : ''}>${esc(v)}</td>`;
  $(id).innerHTML = `<thead><tr>${heads.map((h, i) => `<th scope="col"${left.includes(i) ? ' class="l"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.region === pick.region ? ' class="on"' : ''}><th scope="row">${esc(r.region)}</th>${cells(r).map(td).join('')}</tr>`).join('')}</tbody>`;
};

function headline() {
  const state = data.claims_now.filter((r) => r.region === 'California'), main = state.find((r) => r.measure === 'Potential exposure'), young = data.young_now.find((r) => r.region === 'California');
  const up = (m) => data.claims_now.filter((r) => r.measure === m && r.region !== 'California' && r.status === 'Rising unusually fast').map((r) => r.region);
  const both = up('Potential exposure').filter((r) => up('Observed AI use').includes(r)), n = state.filter((r) => r.status === 'Rising unusually fast').length;
  $('#when').textContent = `Claims, ${main.period}`;
  $('#headline').innerHTML = n === 2 ? 'Statewide, claims from the jobs most exposed to AI are <mark>rising unusually fast</mark>'
    : n === 1 ? 'Statewide, claims from the jobs most exposed to AI are rising unusually fast on <mark>one of two measures</mark>'
      : 'Unemployment claims show <mark>no unusual statewide rise</mark> in the jobs most exposed to AI';
  $('#lede').textContent = `In high-exposure industries, the number of jobs held by 22 to 24 year olds is ${moved(young.young_exposed_since_2022)} since late 2022. Across all industries, it is ${moved(young.young_all_since_2022)}.${both.length ? ` Regions where claims are rising unusually fast on both measures: ${both.join(', ')}.` : ''}`;
  $('#kpis').innerHTML = [['High-exposure claims', signed(main.high_change, 1), 'statewide, from a year earlier'], ['Low-exposure claims', signed(main.low_change, 1), 'statewide, from a year earlier'],
    ['Regions to watch', `${both.length} of 14`, 'where high-exposure claims are rising unusually fast on both measures'], ['Young workers', signed(young.young_exposed_since_2022, 1), 'jobs held by 22 to 24 year olds in high-exposure industries, since late 2022']]
    .map(([l, v, t]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${t}</div></div>`).join('');
}

function draw() {
  const { region, measure } = pick, here = (r) => r.region === region, c = data.claims_now.filter((r) => r.measure === measure), y = data.young_now, now = c.find(here), yn = y.find(here);
  for (const e of document.querySelectorAll('.rn')) e.textContent = region;
  $('#region').value = region; $('#measure').value = measure;
  const place = region === 'California' ? 'Statewide' : `In ${region}`;
  $('#summary').textContent = `${place}, high-exposure claims are ${moved(now.high_change)} from a year earlier and low-exposure claims are ${moved(now.low_change)}. The difference is ${now.status === 'Within usual range' ? 'within the usual range' : now.status.toLowerCase()}. `
    + (yn.too_small === 'yes' ? 'There are too few 22 to 24 year olds in high-exposure industries to report a change.' : `Jobs held by 22 to 24 year olds in high-exposure industries are ${moved(yn.young_exposed_since_2022)} since late 2022.`);
  lines('#c-claims', data.claims_series.filter((r) => here(r) && r.measure === measure), [{ key: 'high_index', color: 'var(--high)', name: 'High-exposure' }, { key: 'low_index', color: 'var(--low)', name: 'Low-exposure' }],
    (r) => Number(r.month.slice(0, 4)) + (Number(r.month.slice(5)) - 1) / 12, (r) => `Three months to ${monthName(r.month)}`);
  lines('#c-young', data.young_series.filter(here), [{ key: 'young_exposed', color: 'var(--high)', name: '22 to 24, high-exposure' }, { key: 'young_all', color: 'var(--low)', name: '22 to 24, all industries' }, { key: 'older_exposed', color: 'var(--older)', name: '45 to 54, high-exposure' }],
    (r) => Number(r.quarter.slice(0, 4)) + (Number(r.quarter.slice(5)) - 1) / 4, (r) => `Four quarters to ${r.quarter.slice(0, 4)} ${r.quarter.slice(4)}`);
  dots('#d-claims', c.slice().sort(stateFirst((a, b) => b.gap_change - a.gap_change)), (r) => [r.usual_low, r.usual_high, r.gap_change],
    (r, x, at) => `<rect class="band" x="${x(r.usual_low)}" y="${at - 5}" width="${x(r.usual_high) - x(r.usual_low)}" height="10"/>${dot(x(r.gap_change), at, 'high')}`,
    (r) => [`Change: ${pct(r.gap_change)}`, `Usual range: ${pct(r.usual_low)} to ${pct(r.usual_high)}`, r.status]);
  dots('#d-young', y.filter((r) => r.too_small === 'no').sort(stateFirst((a, b) => a.young_exposed_since_2022 - b.young_exposed_since_2022)), (r) => [r.young_exposed_since_2022, r.young_all_since_2022],
    (r, x, at) => `<line class="lead" x1="${x(r.young_exposed_since_2022)}" x2="${x(r.young_all_since_2022)}" y1="${at}" y2="${at}"/>${dot(x(r.young_all_since_2022), at, 'low')}${dot(x(r.young_exposed_since_2022), at, 'high')}`,
    (r) => [`High-exposure industries: ${pct(r.young_exposed_since_2022)}`, `All industries: ${pct(r.young_all_since_2022)}`]);
  table('#t-claims', ['Region', 'High-exposure claims, three months', 'High-exposure, on year', 'Low-exposure, on year', 'High relative to low'], c, (r) => [count(r.high_claims), pct(r.high_change), pct(r.low_change), r.status], [4]);
  table('#t-young', ['Region', 'Jobs, 22 to 24, high-exposure', 'Since late 2022', 'Since 2019', 'All industries, since 2019', 'Ages 45 to 54, high-exposure, since 2019'], y,
    (r) => [count(r.workers), pct(r.young_exposed_since_2022), pct(r.young_exposed_since_2019), pct(r.young_all_since_2019), pct(r.older_exposed_since_2019)]);
}

// The choice is kept in the address, so that a link can open the page on one region
function choose(change) {
  Object.assign(pick, change);
  const q = new URLSearchParams();
  if (pick.region !== 'California') q.set('region', pick.region);
  if (pick.measure !== 'Potential exposure') q.set('measure', 'observed');
  history.replaceState(null, '', (String(q) ? `?${q}` : location.pathname) + location.hash);
  draw();
}
$('#region').addEventListener('change', (e) => choose({ region: e.target.value }));
$('#measure').addEventListener('change', (e) => choose({ measure: e.target.value }));
const rowOf = (e) => e.target.closest?.('[data-region]');
document.addEventListener('click', (e) => { const el = rowOf(e); if (el) choose({ region: el.dataset.region }); });
document.addEventListener('keydown', (e) => {
  const el = rowOf(e); if (!el || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); const { region } = el.dataset, chart = el.closest('.chart').id;
  choose({ region }); document.querySelector(`#${chart} [data-region="${region}"]`)?.focus();
});

const tip = $('#tip');
const show = (el, x, y) => { tip.textContent = el.dataset.tip; tip.style.opacity = 1; tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - tip.offsetWidth - 8)) + 'px'; tip.style.top = Math.max(8, Math.min(y + 14, innerHeight - tip.offsetHeight - 8)) + 'px'; };
const over = (e) => { const el = e.target.closest?.('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tip.style.opacity = 0; };
document.addEventListener('pointermove', over); document.addEventListener('pointerdown', over);
document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip]'); if (el && el.matches(':focus-visible')) { const r = el.getBoundingClientRect(); show(el, r.left, r.bottom - 10); } });
document.addEventListener('focusout', () => { tip.style.opacity = 0; });
let timer; addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => data && draw(), 150); });

// ---- Downloads: an Excel file with the sources on its first sheet, or a ZIP with the CSV and its sources ----
async function download(kind, name, csv) {
  const get = async (file) => { const res = await fetch(`data/${file}`, { cache: 'no-cache' }); if (!res.ok) throw new Error(`${file}: ${res.status}`); return res; };
  const all = await (await get('sources.json')).json(), { title, about, sources } = all.files[name];
  Downloads.save(kind, name, csv ?? await (await get(name + '.csv')).text(), { title, page: all.page, cite: all.cite, license: all.license, about: [...about, ...all.about],
    sources: sources.map((s) => [s.used_for, s.owner, s.source, s.link, s.license]) });
}
document.querySelectorAll('button.csv').forEach((b) => b.addEventListener('click', () => download(b.dataset.as, b.dataset.file).catch((e) => { console.error(e); $('#status').textContent = 'The download could not be made. Please try again.'; })));

const files = ['claims_now', 'claims_series', 'young_now', 'young_series'];
Promise.all(files.map(read)).then((all) => {
  data = Object.fromEntries(files.map((f, i) => [f, all[i]]));
  const names = data.young_now.map((r) => r.region), q = new URLSearchParams(location.search);
  $('#region').replaceChildren(...names.map((n) => new Option(n)));
  if (names.includes(q.get('region'))) pick.region = q.get('region');
  if (q.get('measure') === 'observed') pick.measure = 'Observed AI use';
  headline(); draw();
  const c = data.claims_series, y = data.young_series;
  $('#status').textContent = `Claims through ${monthName(c[c.length - 1].month)}. Employment through ${y[y.length - 1].quarter.replace('Q', ' Q')}. Updated after each monthly claims release.`;
}).catch((e) => { console.error(e); $('#status').textContent = $('#lede').textContent = 'The data could not be loaded. Please try again later.'; });
