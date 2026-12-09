// End-to-end test of every control on the dashboard: filters, buttons, settings, detail views and the
// "Check for updates now" flow (GitHub API mocked). Uses the real data in pharma-monitor/data.
//
//   npm install --no-save playwright@1.56.1   (or set NODE_PATH to a global install)
//   node pharma-monitor/tests/dashboard.test.mjs            # bundled Chromium
//   PW_CHANNEL=chrome node pharma-monitor/tests/dashboard.test.mjs   # installed Google Chrome (CI)
//   DASHBOARD_URL=https://jurajgre-72.github.io/pharma-monitor/ node …  # test the published site

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8000 + Math.floor(Math.random() * 900);
const URL = process.env.DASHBOARD_URL || `http://127.0.0.1:${PORT}/pharma-monitor/`;
const DATA = process.env.DASHBOARD_URL
  ? await (await fetch(new globalThis.URL('data/items.json', URL))).json()
  : JSON.parse(fs.readFileSync(path.join(ROOT, 'pharma-monitor/data/items.json'), 'utf8'));
const TOKEN = 'github_pat_TEST_0123456789abcdefghijklmnop';
// the dashboard's data file only (the GitHub commits query also mentions data/items.json)
const ITEMS_URL = (u) => u.hostname !== 'api.github.com' && u.pathname.endsWith('/data/items.json');

let failures = 0, passes = 0;
function check(name, ok, detail = '') {
  if (ok) { passes++; console.log(`  ✓ ${name}`); }
  else { failures++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

const server = process.env.DASHBOARD_URL ? null
  : spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
if (server) await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...opts });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => {
    // blocked web fonts and the deliberately mocked HTTP 401 are expected, not page errors
    const src = (m.location() && m.location().url) || '';
    if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|api\.github\.com/.test(src + m.text())) page.errors.push(`${m.text()} (${src})`);
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());  // keep the test offline-safe
  return page;
}
const count = (page, sel) => page.locator(sel).count();
const texts = (page, sel) => page.locator(sel).allInnerTexts();

try {
  // ------------------------------------------------------------------ load
  console.log('Loading');
  let page = await newPage();
  await page.goto(URL);
  await page.waitForSelector('article.item');
  const total = DATA.items.length;
  const shown = await count(page, 'article.item');
  check('items render', shown === Math.min(60, total), `${shown} shown, ${total} in data`);
  check('stat: tracked count', (await page.locator('#sTotal').innerText()) === String(total));
  check('stat: last check filled', (await page.locator('#sChecked').innerText()) !== '–');
  check('sources list shows every source', (await count(page, '.src-row')) === Object.keys(DATA.sources).length);
  check('status strip hidden when idle', await page.locator('#updStatus').isHidden());
  check('logo loads', await page.locator('.bar .logo').evaluate((img) => img.complete && img.naturalWidth > 0));
  const icons = await page.evaluate(async () => {
    const out = {};
    const manifestHref = document.querySelector('link[rel="manifest"]').href;
    const m = await fetch(manifestHref).then((r) => r.json());
    const urls = [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => l.href)
      .concat(m.icons.map((i) => new URL(i.src, manifestHref).href));
    for (const u of urls) {
      const img = new Image(); img.src = u;
      out[u.split('/').pop()] = await img.decode().then(() => `${img.naturalWidth}x${img.naturalHeight}`, () => 'broken');
    }
    out.manifest = `${m.name}|${m.display}|${m.icons.length}`;
    return out;
  });
  check('app icons load (favicon, apple-touch-icon, manifest icons)',
    !Object.values(icons).includes('broken') && icons['apple-touch-icon.png'] === '180x180' && icons['icon-512.png'] === '512x512'
      && icons['icon-maskable-512.png'] === '512x512', JSON.stringify(icons));
  check('web app manifest', icons.manifest === 'PHARMACOPOLA Regulatory Monitor|standalone|3', icons.manifest);
  check('Mac app download link', (await page.getAttribute('#macDownload', 'href')) === 'https://github.com/JurajGre-72/JurajGre-72.github.io/releases/download/monitor-mac-latest/PHARMACOPOLA-Monitor.dmg');

  // ------------------------------------------------------------------ search
  console.log('Search');
  await page.fill('#q', '362/2011');
  await page.waitForTimeout(300);
  const titles = await texts(page, 'article.item');
  check('search narrows the list', titles.length > 0 && titles.length < shown, `${titles.length} results`);
  check('every result matches the search', titles.every((t) => t.includes('362/2011')));
  await page.fill('#q', 'zzz-no-such-thing');
  await page.waitForTimeout(300);
  check('no-match message', (await page.locator('#out .empty').innerText()).includes('Nothing matches'));
  await page.fill('#q', '');
  await page.waitForTimeout(300);
  check('clearing search restores the list', (await count(page, 'article.item')) === shown);

  // ------------------------------------------------------------------ priority
  console.log('Priority filter');
  await page.click('#prio button[data-v="high"]');
  let pills = await texts(page, 'article.item .pill.high, article.item .pill.medium, article.item .pill.low');
  check('High shows only high', pills.length > 0 && pills.every((p) => p === 'High'), pills.slice(0, 5).join(','));
  check('High button pressed', (await page.getAttribute('#prio button[data-v="high"]', 'aria-pressed')) === 'true');
  await page.click('#prio button[data-v="medium"]');
  pills = await texts(page, 'article.item .pill.high, article.item .pill.medium, article.item .pill.low');
  check('Medium+ hides low', pills.length > 0 && !pills.includes('Low'));
  await page.click('#prio button[data-v="all"]');
  check('All restores', (await count(page, 'article.item')) === shown);

  // ------------------------------------------------------------------ category & source
  console.log('Category and source filters');
  const cats = await page.locator('#cat option').allTextContents();
  check('category options built from data', cats.length > 2, cats.join(' | '));
  await page.selectOption('#cat', 'Law change');
  let catPills = await texts(page, 'article.item .pill.cat');
  check('category filter', catPills.length > 0 && catPills.every((c) => c === 'Law change'));
  await page.selectOption('#cat', '');
  await page.selectOption('#src', 'sukl_recall');
  const srcMeta = await texts(page, 'article.item .meta');
  check('source filter', srcMeta.length > 0 && srcMeta.every((m) => m.includes('Stiahnutia liekov')));
  await page.selectOption('#src', '');
  check('filters reset', (await count(page, 'article.item')) === shown);

  // ------------------------------------------------------------------ show more
  console.log('Show more');
  if (total > 60) {
    check('"Show more" visible', await page.locator('#moreWrap').isVisible());
    await page.click('#more');
    check('"Show more" loads the rest', (await count(page, 'article.item')) === Math.min(120, total));
  } else {
    check('"Show more" hidden when everything fits', await page.locator('#moreWrap').isHidden());
  }

  // ------------------------------------------------------------------ mark read / only new
  console.log('Mark all read / Unread filter');
  const newBefore = Number(await page.locator('#sNew').innerText());
  await page.click('#status button[data-v="unread"]');
  const onlyNewCount = await count(page, 'article.item');
  check('"Unread" shows only NEW items', onlyNewCount === Math.min(newBefore, 60) && (await count(page, 'article.item .pill.new')) === onlyNewCount,
    `${onlyNewCount} vs ${newBefore}`);
  await page.click('#markRead');
  check('"Mark all read" zeroes the counter', (await page.locator('#sNew').innerText()) === '0');
  check('"Mark all read" clears NEW badges', (await count(page, '.pill.new')) === 0);
  check('"Unread" now empty', (await count(page, 'article.item')) === 0);
  await page.click('#status button[data-v="all"]');
  await page.reload();
  await page.waitForSelector('article.item');
  check('read state remembered after reload', (await page.locator('#sNew').innerText()) === '0');

  // ------------------------------------------------------------------ theme
  console.log('Dark mode toggle');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const bgLight = await bg();
  await page.click('#theme');
  check('toggle switches to dark', (await page.getAttribute('html', 'data-theme')) === 'dark' && (await bg()) !== bgLight);
  await page.reload();
  await page.waitForSelector('article.item');
  check('dark mode remembered after reload', (await page.getAttribute('html', 'data-theme')) === 'dark');
  await page.click('#theme');
  check('toggle back to light', (await page.getAttribute('html', 'data-theme')) === 'light' && (await bg()) === bgLight);

  // ------------------------------------------------------------------ detail views
  console.log('"What changed" details');
  async function openDetail(query, kindSelector) {
    await page.fill('#q', query);
    await page.waitForTimeout(300);
    const card = page.locator('article.item', { has: page.locator('.more-btn') }).first();
    if (!(await card.count())) return null;
    await card.locator('.more-btn').click();
    await card.locator(`.detail ${kindSelector}`).first().waitFor({ timeout: 5000 });
    return card;
  }
  let card = await openDetail('Law change', '.chg');
  if (card) {
    check('law change: provisions listed', (await card.locator('.chg').count()) > 0);
    check('law change: old/new highlighted', (await card.locator('.detail ins, .detail del').count()) > 0);
    check('law change: links to old and new wording', (await card.locator('.detail .hint a').count()) >= 2);
    await card.locator('.more-btn').click();
    check('detail collapses', await card.locator('.detail').isHidden());
    await card.locator('.more-btn').click();
    check('detail reopens', await card.locator('.detail').isVisible());
  } else check('law change item with details exists', false);

  card = await openDetail('Zoznam kategorizovaných liekov', 'table.pl');
  if (card) {
    const rows = () => card.locator('table.pl tbody tr').count();
    const changedRows = await rows();
    check('price list: changed medicines table', changedRows > 0);
    await card.locator('.tabs button[data-tab="added"]').click();
    const addedRows = await rows();
    check('price list: "Added" tab', addedRows > 0 && (await card.locator('.tabs button[data-tab="added"]').getAttribute('aria-pressed')) === 'true');
    await card.locator('.tabs button[data-tab="removed"]').click();
    check('price list: "Removed" tab', (await card.locator('table.pl, .hint').count()) > 0);
    await card.locator('.tabs button[data-tab="added"]').click();
    const firstName = (await card.locator('table.pl tbody tr td:nth-child(2)').first().innerText()).split('\n')[0].split(' ')[0];
    await card.locator('.tabs input').fill(firstName);
    const filtered = await rows();
    check('price list: filter box', filtered > 0 && filtered <= addedRows, `${filtered} of ${addedRows} for "${firstName}"`);
  } else check('price list item with details exists', false);

  card = await openDetail('Amends 362/2011', 'pre.amend, .chg');
  check('amendment text or law diff opens', !!card);
  await page.fill('#q', '');

  // ------------------------------------------------------------------ external links
  console.log('Links');
  const hrefs = await page.locator('article.item h3 a').evaluateAll((as) => as.map((a) => [a.href, a.target]));
  check('item titles link to the official source in a new tab', hrefs.length > 0 && hrefs.every(([h, t]) => /^https:\/\//.test(h) && t === '_blank'));
  const pdfs = await page.locator('.links a').evaluateAll((as) => as.map((a) => a.href));
  check('official PDF / Slov-Lex links are absolute', pdfs.every((h) => /^https:\/\//.test(h)));
  check('errors on the page', page.errors.length === 0, page.errors.join(' | '));

  // ------------------------------------------------------------------ update button: no setup, nothing new
  console.log('"Check for updates" – no sign-in, nothing new');
  const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
  page = await newPage();
  let apiCalls = [];
  await page.route('https://api.github.com/**', (route) => {
    const req = route.request(), u = req.url();
    apiCalls.push({ url: u, auth: req.headers().authorization || '', method: req.method() });
    if (u.includes('/actions/workflows/pharma-monitor.yml/runs?')) {
      return route.fulfill({ json: { workflow_runs: [{ id: 5, status: 'completed', conclusion: 'success',
        run_started_at: iso(7 * 60000), updated_at: iso(5 * 60000), created_at: iso(7 * 60000), html_url: 'https://github.com/run/5' }] } });
    }
    if (u.includes('/commits?')) return route.fulfill({ json: [{ commit: { committer: { date: iso(3600000) } } }] });
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.goto(URL);
  await page.waitForSelector('article.item');
  await page.waitForFunction(() => /min ago/.test(document.querySelector('#sChecked').innerText), null, { timeout: 5000 }).catch(() => {});
  check('"Last check" shows the latest automatic check', (await page.locator('#sChecked').innerText()) === '5 min ago',
    await page.locator('#sChecked').innerText());
  await page.click('#refresh');
  check('one click – no sign-in dialog', await page.evaluate(() => !document.querySelector('#setup').open));
  await page.waitForFunction(() => !document.querySelector('#refresh').disabled && /Up to date/.test(document.querySelector('#updStatus').innerText),
    null, { timeout: 15000 });
  check('reports "Up to date" with the time of the last check', /checked 5 min ago/.test(await page.locator('#updStatus').innerText()),
    await page.locator('#updStatus').innerText());
  check('no token is sent and nothing is started', apiCalls.every((c) => c.auth === '' && c.method === 'GET'));
  check('list still shown', (await count(page, 'article.item')) === shown);

  // ------------------------------------------------------------------ update button: a check is running, finds something
  console.log('"Check for updates" – a check is running and finds something');
  page = await newPage();
  apiCalls = [];
  let polls = 0, published = false;
  const runStart = iso(60000);
  await page.route('https://api.github.com/**', (route) => {
    const req = route.request(), u = req.url();
    apiCalls.push({ url: u, auth: req.headers().authorization || '', method: req.method() });
    if (u.includes('/actions/workflows/pharma-monitor.yml/runs?')) {
      return route.fulfill({ json: { workflow_runs: [{ id: 8, status: 'in_progress', conclusion: null, run_started_at: runStart,
        updated_at: runStart, created_at: runStart, html_url: 'https://github.com/run/8' }] } });
    }
    if (u.endsWith('/actions/runs/8')) {
      polls += 1;
      const done = polls >= 2;
      return route.fulfill({ json: { id: 8, status: done ? 'completed' : 'in_progress', conclusion: done ? 'success' : null,
        run_started_at: runStart, updated_at: new Date().toISOString(), html_url: 'https://github.com/run/8' } });
    }
    if (u.includes('/commits?')) { published = true; return route.fulfill({ json: [{ commit: { committer: { date: new Date().toISOString() } } }] }); }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.route(ITEMS_URL, (route) => {
    if (!published) return route.continue();
    const d = JSON.parse(JSON.stringify(DATA));
    d.updated = new Date().toISOString();
    d.items.unshift({ id: 'test:new', source: 'sukl_recall', source_name: 'ŠÚKL · Stiahnutia liekov z trhu', title: 'TEST recall',
      url: 'https://www.sukl.sk/', date: d.updated, detected: d.updated, category: 'Recall / quality', priority: 'high', tags: [], summary: '' });
    return route.fulfill({ json: d });
  });
  await page.goto(URL);
  await page.waitForSelector('article.item');
  await page.waitForFunction(() => /Checking now/.test(document.querySelector('#sChecked').innerText), null, { timeout: 5000 }).catch(() => {});
  check('"Last check" says a check is running', (await page.locator('#sChecked').innerText()) === 'Checking now…');
  await page.evaluate(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, Math.min(ms, 30), ...a); });
  await page.click('#refresh');
  await page.waitForFunction(() => !document.querySelector('#refresh').disabled && /Done/.test(document.querySelector('#updStatus').innerText),
    null, { timeout: 20000 });
  check('waits for the running check to finish', polls >= 2);
  check('reports the new item', (await page.locator('#updStatus').innerText()).includes('1 new item'));
  check('reloads the list with the new item', (await page.locator('article.item h3').first().innerText()) === 'TEST recall');
  check('stats updated after reload', (await page.locator('#sTotal').innerText()) === String(total + 1));
  check('still no sign-in and nothing started', apiCalls.every((c) => c.auth === '' && c.method === 'GET'));
  check('errors on the page', page.errors.length === 0, page.errors.join(' | '));

  // ------------------------------------------------------------------ optional extra check: setup dialog
  console.log('Optional "Start an extra check" – setup');
  page = await newPage();
  await page.route('https://api.github.com/**', (r) => r.fulfill({ json: { workflow_runs: [] } }));
  await page.goto(URL);
  await page.waitForSelector('article.item');
  await page.click('#extraCheck');
  check('"Start an extra check" opens the sign-in dialog', await page.evaluate(() => document.querySelector('#setup').open));
  check('"Run it on GitHub" points to the workflow',
    (await page.getAttribute('#runOnGithub', 'href')) === 'https://github.com/JurajGre-72/JurajGre-72.github.io/actions/workflows/pharma-monitor.yml');
  check('token link points to GitHub token page', (await page.locator('#setup a').first().getAttribute('href')).startsWith('https://github.com/settings/personal-access-tokens/new'));
  await page.fill('#tokenInput', 'not-a-token');
  await page.click('#tokenSave');
  check('invalid token is rejected', await page.evaluate(() => document.querySelector('#setup').open && !localStorage.getItem('pm-gh-token')));
  await page.click('#setupClose');
  check('× closes the dialog', await page.evaluate(() => !document.querySelector('#setup').open));
  await page.click('#extraCheck');
  await page.keyboard.press('Escape');
  check('Escape closes the dialog', await page.evaluate(() => !document.querySelector('#setup').open));

  // ------------------------------------------------------------------ optional extra check: full run (GitHub API mocked)
  console.log('Optional "Start an extra check" – run');
  await page.unroute('https://api.github.com/**');
  const calls = [];
  polls = 0; published = false;
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request(), u = req.url();
    calls.push({ method: req.method(), url: u, auth: req.headers().authorization || '', body: req.postData() });
    if (u.endsWith('/dispatches')) return route.fulfill({ status: 204, body: '' });
    if (u.includes('/runs?')) return route.fulfill({ json: { workflow_runs: [{ id: 7, status: 'queued', conclusion: null, created_at: new Date().toISOString(), html_url: 'https://github.com/run/7' }] } });
    if (u.endsWith('/runs/7')) {
      polls += 1;
      const done = polls >= 2;
      published = published || done;
      return route.fulfill({ json: { id: 7, status: done ? 'completed' : 'in_progress', conclusion: done ? 'success' : null, html_url: 'https://github.com/run/7' } });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.route(ITEMS_URL, (route) => {
    if (!published) return route.continue();
    const d = JSON.parse(JSON.stringify(DATA));
    d.updated = new Date().toISOString();
    d.items.unshift({ id: 'test:new', source: 'sukl_recall', source_name: 'ŠÚKL · Stiahnutia liekov z trhu', title: 'TEST recall',
      url: 'https://www.sukl.sk/', date: d.updated, detected: d.updated, category: 'Recall / quality', priority: 'high', tags: [], summary: '' });
    return route.fulfill({ json: d });
  });
  await page.evaluate(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, Math.min(ms, 30), ...a); });
  await page.click('#extraCheck');
  await page.fill('#tokenInput', TOKEN);
  await page.click('#tokenSave');
  check('valid token saved in this browser', (await page.evaluate(() => localStorage.getItem('pm-gh-token'))) === TOKEN);
  await page.waitForFunction(() => !document.querySelector('#refresh').disabled && /Done/.test(document.querySelector('#updStatus').innerText), null, { timeout: 20000 });
  const dispatch = calls.find((c) => c.url.endsWith('/actions/workflows/pharma-monitor.yml/dispatches'));
  check('starts the workflow on main', !!dispatch && dispatch.method === 'POST' && JSON.parse(dispatch.body).ref === 'main');
  check('sends the token only to api.github.com', calls.every((c) => c.auth === `Bearer ${TOKEN}` && c.url.startsWith('https://api.github.com/')));
  check('follows the run until it completes', polls >= 2);
  check('reports the result', (await page.locator('#updStatus').innerText()).includes('1 new item'));
  check('reloads the list with the new item', (await page.locator('article.item h3').first().innerText()) === 'TEST recall');

  // with a saved token the main button also starts an extra check
  calls.length = 0; polls = 0; published = false;
  await page.click('#refresh');
  check('saved token → no dialog on the button', await page.evaluate(() => !document.querySelector('#setup').open));
  await page.waitForFunction(() => !document.querySelector('#refresh').disabled, null, { timeout: 20000 });
  check('button with a saved token dispatches', calls.some((c) => c.url.endsWith('/dispatches')));

  // ------------------------------------------------------------------ optional extra check: rejected token, forget token
  console.log('Optional "Start an extra check" – errors and forgetting the token');
  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 401, body: '{}' }));
  await page.click('#refresh');
  await page.waitForFunction(() => /did not accept/.test(document.querySelector('#updStatus').innerText), null, { timeout: 10000 });
  check('rejected token → clear message', await page.locator('#updStatus.err').isVisible());
  await page.click('#updStatus [data-action="setup"]');
  check('"Enter a new token" reopens the dialog', await page.evaluate(() => document.querySelector('#setup').open));
  await page.click('#tokenForget');
  check('"Forget the saved token" removes it', await page.evaluate(() => !localStorage.getItem('pm-gh-token') && !document.querySelector('#setup').open));
  check('errors on the page', page.errors.length === 0, page.errors.join(' | '));

  // ------------------------------------------------------------------ phone width
  console.log('The page loads its newest published version by itself');
  {
    const p2 = await newPage();
    let deployed = false;
    // simulate publishing a new dashboard version: from now on the server sends a page with a new build stamp
    await p2.route((u) => /\/pharma-monitor\/(index\.html)?$/.test(u.pathname), async (route) => {
      if (!deployed) return route.continue();
      const resp = await route.fetch();
      const body = (await resp.text()).replace(/(<meta name="pm-build" content=")[^"]*/, '$1TEST-NEW');
      return route.fulfill({ response: resp, body });
    });
    await p2.route('https://api.github.com/**', (route) => {
      const u = route.request().url();
      if (u.includes('/runs?')) return route.fulfill({ json: { workflow_runs: [{ id: 9, status: 'completed', conclusion: 'success',
        run_started_at: iso(300000), updated_at: iso(240000), created_at: iso(300000), html_url: 'https://github.com/run/9' }] } });
      if (u.includes('/commits?')) return route.fulfill({ json: [{ commit: { committer: { date: iso(86400000) } } }] });
      return route.fulfill({ status: 404, body: '{}' });
    });
    await p2.goto(URL);
    await p2.waitForSelector('article.item');
    const build = () => p2.evaluate(() => document.querySelector('meta[name="pm-build"]').content);
    const oldBuild = await build();
    await p2.evaluate(() => window.pmKeepCurrent());
    await p2.waitForTimeout(500);
    check('no reload while nothing new is published', (await build()) === oldBuild && !p2.url().includes('?v='));
    deployed = true;
    await Promise.all([p2.waitForURL(/\?v=\d+/, { timeout: 10000 }), p2.evaluate(() => window.pmKeepCurrent())]);
    await p2.waitForSelector('article.item');
    check('a newly published version is loaded automatically', (await build()) === 'TEST-NEW');
    await p2.evaluate(() => window.pmKeepCurrent());
    await p2.waitForTimeout(800);
    check('no reload loop afterwards', (await build()) === 'TEST-NEW' && !/check=1/.test(p2.url()));

    // "Check for updates" on an out-of-date page: loads the new version, then finishes the check
    const p3 = await newPage();
    let deployed3 = false;
    await p3.route((u) => /\/pharma-monitor\/(index\.html)?$/.test(u.pathname), async (route) => {
      if (!deployed3) return route.continue();
      const resp = await route.fetch();
      return route.fulfill({ response: resp, body: (await resp.text()).replace(/(<meta name="pm-build" content=")[^"]*/, '$1TEST-3') });
    });
    await p3.route('https://api.github.com/**', (route) => {
      const u = route.request().url();
      if (u.includes('/runs?')) return route.fulfill({ json: { workflow_runs: [{ id: 9, status: 'completed', conclusion: 'success',
        run_started_at: iso(300000), updated_at: iso(240000), created_at: iso(300000), html_url: 'https://github.com/run/9' }] } });
      if (u.includes('/commits?')) return route.fulfill({ json: [{ commit: { committer: { date: iso(86400000) } } }] });
      return route.fulfill({ status: 404, body: '{}' });
    });
    await p3.goto(URL);
    await p3.waitForSelector('article.item');
    deployed3 = true;
    await p3.click('#refresh');
    await p3.waitForFunction(() => document.querySelector('meta[name="pm-build"]').content === 'TEST-3'
      && /Up to date/.test(document.querySelector('#updStatus').innerText), null, { timeout: 15000 });
    check('"Check for updates" loads the new page version and completes the check', true);
    check('address is tidied after the reload', !/[?&](v|check)=/.test(p3.url()));
    check('errors on the page', p2.errors.length === 0 && p3.errors.length === 0, p2.errors.concat(p3.errors).join(' | '));
    await p2.context().close(); await p3.context().close();
  }

  console.log('Plain-language explanations');
  {
    const p7 = await newPage();
    const withEx = JSON.parse(JSON.stringify(DATA));
    withEx.items.forEach((i) => { delete i.explain; });  // only the first item has one in this test
    withEx.items[0].explain = { about: 'A decree of the Ministry of Health.', what_changed: 'Section 30 now requires a temperature log.',
      impact: 'Update the cold-chain SOP before 1 July.' };
    await p7.route(ITEMS_URL, (r) => r.fulfill({ json: withEx }));
    await p7.route('https://api.github.com/**', (r) => r.fulfill({ json: { workflow_runs: [] } }));
    await p7.goto(URL);
    await p7.waitForSelector('article.item');
    const box = await p7.locator('article.item .explain').first().innerText().catch(() => '');
    check('explanation shown under the item', /About:.*Ministry of Health/s.test(box) && /What changed:.*temperature log/s.test(box)
      && /For PHARMACOPOLA:.*cold-chain SOP/s.test(box), box.slice(0, 120));
    check('items without an explanation keep their summary', await p7.locator('article.item p.sum').count() > 0);
    await p7.fill('#q', 'cold-chain');
    await p7.waitForTimeout(250);
    check('search finds words from the explanation', (await p7.locator('article.item').count()) === 1);
    check('errors on the page', p7.errors.length === 0, p7.errors.join(' | '));
    await p7.screenshot({ path: process.env.EXPLAIN_SHOT || '/dev/null', clip: { x: 0, y: 300, width: 1200, height: 420 } }).catch(() => {});
    await p7.context().close();
  }

  console.log('Marking chosen items read / unread');
  {
    const p9 = await newPage();
    const fx = JSON.parse(JSON.stringify(DATA));
    const now = new Date().toISOString(), old = '2020-01-01T00:00:00Z';
    fx.items.forEach((i, n) => { i.detected = n < 5 ? now : old; });  // the five newest are unread on a first visit
    const lawIds = new Set(fx.items.filter((i) => i.category === 'Law change').map((i) => i.id));
    await p9.route(ITEMS_URL, (r) => r.fulfill({ json: fx }));
    await p9.route('https://api.github.com/**', (r) => r.fulfill({ json: { workflow_runs: [] } }));
    await p9.goto(URL);
    await p9.waitForSelector('article.item');
    const unread = async () => Number(await p9.locator('#sNew').innerText());
    const firstId = await p9.locator('article.item').first().getAttribute('data-id');
    const card = (id) => p9.locator(`article.item[data-id="${id}"]`);
    check('five unread at the start', (await unread()) === 5);
    check('action buttons are off until something is ticked', await p9.locator('#selRead').isDisabled() && await p9.locator('#selUnread').isDisabled());

    await card(firstId).locator('input.sel').check();
    check('ticking an item selects it', (await p9.locator('#selCount').innerText()) === '1 selected' && await p9.locator('#selRead').isEnabled()
      && /selected/.test(await card(firstId).getAttribute('class')));
    await p9.click('#selRead');
    check('"Mark as read" marks just that item', (await unread()) === 4 && (await card(firstId).locator('.pill.new').count()) === 0
      && /Read/.test(await card(firstId).locator('.pill.read').innerText()));
    check('the selection is cleared afterwards', (await p9.locator('#selCount').innerText()) === '' && await p9.locator('#selRead').isDisabled());

    await p9.reload();
    await p9.waitForSelector('article.item');
    check('marks are remembered after reloading', (await unread()) === 4 && (await card(firstId).locator('.pill.read').count()) === 1);

    const oldId = await p9.locator('article.item').nth(6).getAttribute('data-id');  // read already (found before the first visit)
    await card(firstId).locator('input.sel').check();
    await card(oldId).locator('input.sel').check();
    check('several items can be ticked', (await p9.locator('#selCount').innerText()) === '2 selected');
    await p9.click('#selUnread');
    check('"Mark as unread" brings both back', (await unread()) === 6 && (await card(oldId).locator('.pill.new').count()) === 1);

    await p9.click('#status button[data-v="unread"]');
    check('"Unread" filter lists exactly the unread ones', (await count(p9, 'article.item')) === 6 && (await count(p9, 'article.item .pill.read')) === 0);
    await p9.click('#status button[data-v="read"]');
    check('"Read" filter lists only read ones', (await count(p9, 'article.item .pill.new')) === 0 && (await count(p9, 'article.item')) > 0);
    await p9.click('#status button[data-v="all"]');

    await p9.selectOption('#cat', 'Law change');
    await p9.check('#selAll');
    check('"Select all" takes every item matching the filters', (await p9.locator('#selCount').innerText()) === `${lawIds.size} selected`
      && /\(\d+\)/.test(await p9.locator('#selAllLabel').innerText()));
    await p9.click('#selRead');
    await p9.selectOption('#cat', '');
    const stillUnread = fx.items.filter((i, n) => (n < 5 || i.id === oldId) && !lawIds.has(i.id) && i.id !== firstId).length + (lawIds.has(firstId) ? 0 : 1);
    check('…and marks only those', (await unread()) === stillUnread, `${await unread()} vs ${stillUnread}`);

    await p9.check('#selAll');
    await p9.click('#selClear');
    check('"Clear selection" unticks everything', (await p9.locator('#selCount').innerText()) === '' && (await count(p9, 'input.sel:checked')) === 0);

    await p9.click('#markRead');
    check('"Mark all read" also clears items marked unread one by one', (await unread()) === 0 && (await count(p9, '.pill.new')) === 0);
    await p9.reload();
    await p9.waitForSelector('article.item');
    check('…and stays so after reloading', (await unread()) === 0);

    await p9.click('#lang button[data-v="sk"]');
    await p9.locator('article.item').first().locator('input.sel').check();
    check('Slovak labels', (await p9.locator('#selCount').innerText()) === 'Vybrané: 1' && (await p9.locator('#selRead').innerText()).includes('Označiť ako prečítané')
      && (await p9.locator('#selAllLabel').innerText()).startsWith('Vybrať všetky') && (await p9.locator('#status button[data-v="unread"]').innerText()) === 'Neprečítané'
      && (await p9.locator('article.item .pill.read').first().innerText()).includes('Prečítané'));
    check('errors on the page', p9.errors.length === 0, p9.errors.join(' | '));
    await p9.context().close();
  }

  console.log('Slovak / English switch');
  {
    const p8 = await newPage();
    const bi = JSON.parse(JSON.stringify(DATA));
    Object.assign(bi.items[0], {
      title_sk: 'Slovenský názov položky', category_sk: 'Kategória po slovensky', tags_sk: ['Štítok SK'],
      explain: { about: 'English about.', what_changed: 'English change.', impact: 'English impact.', auto: true,
                 sk: { about: 'Vyhláška ministerstva.', what_changed: 'Pribudol teplotný záznam.', impact: 'Aktualizujte SOP chladového reťazca.' } } });
    await p8.route(ITEMS_URL, (r) => r.fulfill({ json: bi }));
    await p8.route('https://api.github.com/**', (r) => r.fulfill({ json: { workflow_runs: [] } }));
    await p8.goto(URL);
    await p8.waitForSelector('article.item');
    const first = p8.locator('article.item').first();
    check('English by default', (await p8.getAttribute('html', 'lang')) === 'en' && /About:.*English about/s.test(await first.innerText()));
    const footerEn = await p8.locator('footer').innerHTML();
    await p8.click('#lang button[data-v="sk"]');
    const sk = await first.innerText();
    check('SK: the item title, category and tags are Slovak', sk.includes('Slovenský názov položky') && sk.includes('Kategória po slovensky') && sk.includes('Štítok SK'), sk.slice(0, 160));
    check('SK: the explanation is Slovak', /O čom to je:.*Vyhláška ministerstva/s.test(sk) && /Čo sa zmenilo:.*teplotný záznam/s.test(sk)
      && /Pre PHARMACOPOLA:.*chladového reťazca/s.test(sk), sk.slice(0, 200));
    check('SK: the page itself is Slovak', (await p8.getAttribute('html', 'lang')) === 'sk' && (await p8.locator('h1').innerText()) === 'Regulačný monitor'
      && (await p8.locator('#refreshLabel').innerText()).startsWith('Skontrolovať')
      && (await p8.getAttribute('#q', 'placeholder')).startsWith('Hľadať')
      && (await p8.locator('#cat option').allInnerTexts()).includes('Kategória po slovensky'));
    check('SK: "How alerts work" is shown in Slovak only', await p8.locator('.how ul.l-sk').isVisible() && !(await p8.locator('.how ul.l-en').isVisible()));
    check('SK: month headings are Slovak', /november|december|október/i.test(await p8.locator('h2.group-h').first().innerText()));
    await p8.fill('#q', 'teplotný');
    await p8.waitForTimeout(250);
    check('SK: search finds Slovak words', (await p8.locator('article.item').count()) === 1);
    await p8.fill('#q', '');
    await p8.waitForTimeout(250);
    await p8.reload();
    await p8.waitForSelector('article.item');
    check('the choice is remembered after reloading', (await p8.getAttribute('html', 'lang')) === 'sk'
      && (await p8.locator('article.item').first().innerText()).includes('Slovenský názov položky'));
    await p8.click('#lang button[data-v="en"]');
    check('EN again: everything back in English', (await p8.locator('h1').innerText()) === 'Regulatory Monitor'
      && (await p8.locator('footer').innerHTML()) === footerEn && /About:.*English about/s.test(await p8.locator('article.item').first().innerText()));
    check('errors on the page', p8.errors.length === 0, p8.errors.join(' | '));
    await p8.context().close();
  }

  console.log('Check times come from status.json (written by every check)');
  {
    const p4 = await newPage();
    const recent = new Date(Date.now() - 7 * 60000).toISOString();
    await p4.route((u) => u.pathname.endsWith('/data/status.json'), (route) => route.fulfill({ json: {
      checked: recent,
      sources: Object.fromEntries(Object.entries(DATA.sources).map(([k, v]) => [k, { ...v, ok: true, checked: recent, error: null }])) } }));
    await p4.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));  // even without GitHub's API
    await p4.goto(URL);
    await p4.waitForSelector('article.item');
    check('"Last check" shows the latest check, not the last data change', (await p4.locator('#sChecked').innerText()) === '7 min ago');
    const rows = await p4.locator('.src-row .st').allInnerTexts();
    check('every source shows the latest check time', rows.length > 0 && rows.every((t) => t === 'OK · checked 7 min ago'), rows.slice(0, 2).join(' | '));
    await p4.context().close();
  }

  console.log('Download page for colleagues');
  {
    const p5 = await newPage({ locale: 'sk-SK' });
    await p5.goto(new globalThis.URL('download/', URL).href);
    const dmg = 'https://github.com/JurajGre-72/JurajGre-72.github.io/releases/download/monitor-mac-latest/PHARMACOPOLA-Monitor.dmg';
    check('download page opens in Slovak for Slovak browsers', (await p5.locator('h1:visible').innerText()) === 'Regulačný monitor PHARMACOPOLA');
    check('download button points to the newest Mac app', (await p5.getAttribute('#dmgSk', 'href')) === dmg && (await p5.getAttribute('#dmgEn', 'href')) === dmg);
    check('logo loads on the download page', await p5.locator('.logo').evaluate((img) => img.complete && img.naturalWidth > 0));
    await p5.click('[data-set-lang="en"]');
    check('EN switch shows the English text', (await p5.locator('h1:visible').innerText()) === 'PHARMACOPOLA Regulatory Monitor');
    await p5.click('#openEn');
    await p5.waitForSelector('article.item');
    check('"Open the monitor" opens the dashboard', true);
    check('dashboard links to the download page', (await p5.getAttribute('#shareLink', 'href')) === 'download/');
    check('errors on the page', p5.errors.length === 0, p5.errors.join(' | '));
    await p5.context().close();

    // Windows: the install card comes first and Edge/Chrome can install the monitor as an app
    const p6 = await newPage({ locale: 'en-US', userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0' });
    await p6.goto(new globalThis.URL('download/?lang=en', URL).href);
    await p6.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
    const first = await p6.evaluate(() => [...document.querySelectorAll('section[data-lang="en"] .card')]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0].querySelector('h2').textContent.trim());
    check('Windows visitors see the Windows card first', first.startsWith('Windows'), first);
    if (!process.env.DASHBOARD_URL || URL.startsWith('https:')) {
      const cdp = await p6.context().newCDPSession(p6);
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      // test browsers are incognito, where Chrome never installs apps; any other error is a real problem
      const real = installabilityErrors.filter((e) => e.errorId !== 'in-incognito');
      check('the browser can install the monitor as an app', real.length === 0, JSON.stringify(real));
    }
    await p6.click('#installEn');  // no install prompt in a test browser: falls back to the manual steps
    check('without a prompt, "Install the app" points to the manual steps', await p6.locator('section[data-lang="en"] .manual.flash').count() === 1);
    check('errors on the page', p6.errors.length === 0, p6.errors.join(' | '));
    await p6.context().close();
  }

  console.log('iPhone and iPad');
  {
    const firstCard = (pg, lang) => pg.evaluate((l) => [...document.querySelectorAll(`section[data-lang="${l}"] .card`)]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0].querySelector('h2').textContent.trim(), lang);
    const iphoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
    const ph = await newPage({ viewport: { width: 390, height: 844 }, userAgent: iphoneUA, locale: 'sk-SK', isMobile: true, hasTouch: true });
    await ph.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'iPhone' }); });
    await ph.goto(new globalThis.URL('download/', URL).href);
    const card = await firstCard(ph, 'sk');
    check('iPhone visitors see the iPhone card first', card.startsWith('iPhone a iPad'), card);
    check('its button opens the dashboard', (await ph.getAttribute('#iosSk', 'href')) === '../' && (await ph.getAttribute('#iosEn', 'href')) === '../');
    check('the steps say Share → Add to Home Screen', /Zdieľať[\s\S]*Pridať na plochu/.test(await ph.locator('section[data-lang="sk"] .card.ios').innerText()));
    check('no horizontal scroll on the iPhone download page', (await ph.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    check('errors on the page', ph.errors.length === 0, ph.errors.join(' | '));
    await ph.context().close();

    // iPads report themselves as a Mac ("MacIntel") – touch support tells them apart
    const pad = await newPage({ viewport: { width: 820, height: 1180 }, locale: 'en-US', hasTouch: true,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15' });
    await pad.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
    });
    await pad.goto(new globalThis.URL('download/?lang=en', URL).href);
    check('iPad visitors see the iPhone/iPad card first, not the Mac one', (await firstCard(pad, 'en')).startsWith('iPhone and iPad'));
    await pad.context().close();
    const mac = await newPage({ locale: 'en-US' });
    await mac.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' }); });
    await mac.goto(new globalThis.URL('download/?lang=en', URL).href);
    check('Mac visitors still see the Mac cards first', (await firstCard(mac, 'en')).startsWith('Mac'));
    await mac.context().close();

    // the Home Screen app draws under the status bar: the dashboard must keep its content in the safe area
    const dash = await newPage({ viewport: { width: 390, height: 844 } });
    await dash.goto(URL);
    await dash.waitForSelector('article.item');
    const vp = await dash.getAttribute('meta[name="viewport"]', 'content');
    const barPad = await dash.evaluate(() => getComputedStyle(document.querySelector('.bar-in')).paddingTop);
    check('dashboard keeps clear of the iPhone notch (viewport-fit=cover + safe-area padding)', /viewport-fit=cover/.test(vp) && barPad === '14px', `${vp} / ${barPad}`);
    await dash.context().close();
  }

  console.log('Phone layout');
  page = await newPage({ viewport: { width: 375, height: 800 } });
  await page.goto(URL);
  await page.waitForSelector('article.item');
  check('no horizontal scroll at 375 px', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 375);
  check('update button visible on phone', await page.locator('#refresh').isVisible());
} catch (e) {
  failures++;
  console.log(`  ✗ test crashed: ${e.message}`);
} finally {
  await browser.close();
  if (server) server.kill();
}

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
