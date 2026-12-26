const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const EXT = path.join(__dirname, '..', 'diloc-automator');
const PAGE_URL = 'http://diloc.test/elogsheet/160';
const VALUES = ['50.5', '51.5', '52.5', '53.5'];
const FULL = VALUES.join();
const STATUS_OPTIONS = ['AUTO', 'MANUAL', 'OFF'];

function rowHtml(time, o = {}) {
  const cells = VALUES.map((_, i) => {
    const id = `${time.slice(0, 2)}_${i}`;
    const control = o.selectAt === i
      ? `<select id="${id}"><option value="">Select...</option>${STATUS_OPTIONS.map(v => `<option>${v}</option>`).join('')}</select>`
      : `<input id="${id}" ${o.disabled ? 'disabled' : ''}>`;
    return `<td style="padding:12px" class="data-cell ${o.outside ? 'cell-outside-shift' : ''} ${o.permission ? 'permission-locked' : ''}" ${o.future ? 'title="Jam belum tiba"' : ''}>${control}</td>`;
  }).join('');
  return `<tr class="data-row ${o.outside ? 'row-outside-shift' : ''}"><td class="col-waktu ${o.outside ? '' : 'active-shift-time'}">${time}</td>${cells}</tr>`;
}

const pageHtml = rows => `<!DOCTYPE html><h5>E-LOGSHEET FIELD - Op. Lap 1</h5><table data-pmr-sandbox="true"><tbody>${rows.join('')}</tbody></table>`;

const SHIFT_ROWS = [
  rowHtml('05:00', { outside: true }),
  rowHtml('06:00', { outside: true }),
  rowHtml('07:00'),
  rowHtml('08:00', { outside: true, disabled: true }),
  rowHtml('09:00', { outside: true, future: true }),
  rowHtml('10:00', { outside: true, permission: true })
];

async function run({ rows = SHIFT_ROWS, values = VALUES, click, onPadding, override, mode = 'off', rowCount = 1 }) {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  try {
    await ctx.route(/^https?:/, r => (r.request().url() === PAGE_URL
      ? r.fulfill({ contentType: 'text/html', body: pageHtml(rows) })
      : r.abort()));

    const admin = await ctx.newPage();
    await admin.goto('chrome://extensions');
    const id = await admin.evaluate(() => new Promise(res => chrome.developerPrivate.getExtensionsInfo({}, l => res(l[0].id))));

    const page = await ctx.newPage();
    await page.goto(PAGE_URL);

    // Popup dibuka sebagai tab, jadi "tab aktif" diarahkan ke halaman logsheet
    const popup = await ctx.newPage();
    await popup.addInitScript(url => {
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = () => query({ url });
      window.close = () => {};
    }, PAGE_URL);
    await popup.goto(`chrome-extension://${id}/import.html`);
    await popup.evaluate(async ({ values, mode, rowCount }) => {
      const sequence = values.flatMap(v => [
        ...(typeof v === 'number' ? Array(v).fill({ key: 'Key.down' }) : [...v].map(key => ({ key }))),
        { key: 'Key.tab' }
      ]);
      const headerMeta = values.map((_, index) => ({ index, tag: `T${index}`, equipment: 'E', unit: 'bar', type: 'number' }));
      await chrome.storage.local.set({
        savedMacro: { sequence, fileName: 'a.pmr', operatorKey: 'operator1', totalCells: values.length },
        activePreset: 'operator1',
        headerMeta,
        masterParametersCache: { operator1: headerMeta },
        operatorStandardCounts: { operator1: values.length },
        lastMasterSyncAt: new Date().toISOString(),
        randomMode: mode,
        randomRange: 3,
        rowCount
      });
    }, { values, mode, rowCount });

    if (click) {
      await page.bringToFront();
      const control = page.locator(`[id="${click}"]`);
      if (onPadding) await control.locator('..').click({ position: { x: 3, y: 3 } });
      else await control.click({ force: true });
    }

    await popup.goto(`chrome-extension://${id}/popup.html`);
    if (override) await popup.locator('#outsideShiftToggle').check();
    await popup.locator('#toggleBtn').click({ timeout: 8000 });

    const card = page.locator('#pmr-confirm-modal-host .pmr-modal-card');
    await card.waitFor({ timeout: 8000 });
    const first = await card.innerText();
    let last = '';
    if (await page.locator('#pmr-btn-confirm').count()) {
      await page.locator('#pmr-btn-confirm').click();
      await page.locator('#pmr-btn-close').waitFor({ timeout: 30000 });
      last = await card.innerText();
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    }
    const cells = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('tr'), tr => [
      tr.cells[0].textContent.slice(0, 2),
      Array.from(tr.querySelectorAll('input, select'), el => el.value).filter(Boolean).join()
    ])));
    const storage = await popup.evaluate(() => chrome.storage.local.get(['allowOutsideShift', 'rowCount']));
    return { first, last, cells, storage };
  } finally {
    await ctx.close();
  }
}

describe('luar jam aktif', { concurrency: 3 }, () => {
  test('opsi mati: baris luar shift ditolak dengan petunjuk', async () => {
    const r = await run({ click: '05_0' });
    assert.match(r.first, /Di Luar Jam Aktif/);
    assert.equal(r.cells['05'], '');
  });
  test('opsi nyala: nilai asli terisi, jam disebut, opsi ter-reset', async () => {
    const r = await run({ click: '05_0', override: true, mode: 'all' });
    assert.match(r.first, /Di luar jam aktif: jam 05:00/);
    assert.match(r.last, /Pengisian Logsheet Selesai/);
    assert.equal(r.cells['05'], FULL);
    assert.equal(r.storage.allowOutsideShift, false);
  });
  test('opsi nyala: klik di tepi sel tetap dikenali', async () => {
    const r = await run({ click: '05_0', onPadding: true, override: true });
    assert.equal(r.cells['05'], FULL);
  });
  test('opsi nyala: beberapa baris', async () => {
    const r = await run({ click: '05_0', override: true, rowCount: 3 });
    assert.deepEqual([r.cells['05'], r.cells['06'], r.cells['07']], [FULL, FULL, FULL]);
    assert.match(r.last, /Pengisian Logsheet Selesai/);
  });
  test('opsi nyala tanpa klik: hanya shift aktif', async () => {
    const r = await run({ override: true });
    assert.equal(r.cells['07'], FULL);
    assert.equal(r.cells['05'], '');
  });
  test('opsi nyala: sel disabled tetap ditolak', async () => {
    const r = await run({ click: '08_0', override: true });
    assert.match(r.first, /Masih Dikunci DILOC/);
    assert.equal(r.cells['08'], '');
  });
  test('opsi nyala: jam belum tiba tetap ditolak', async () => {
    const r = await run({ click: '09_0', override: true });
    assert.match(r.first, /Jam Logsheet Belum Tiba/);
    assert.equal(r.cells['09'], '');
  });
  test('opsi nyala: sel tanpa izin tetap ditolak', async () => {
    const r = await run({ click: '10_0', override: true });
    assert.match(r.first, /Masih Dikunci DILOC/);
    assert.equal(r.cells['10'], '');
  });
});

describe('dropdown dan jumlah baris', { concurrency: 3 }, () => {
  const dropdownRows = [rowHtml('07:00', { selectAt: 1 }), rowHtml('08:00', { selectAt: 1 })];
  const withDropdown = v => [VALUES[0], v, VALUES[2], VALUES[3]];

  test('teks dan urutan yang cocok terisi', async () => {
    const [text, order] = await Promise.all(['manual', 3].map(v => run({ rows: dropdownRows, values: withDropdown(v) })));
    assert.equal(text.cells['07'], '50.5,MANUAL,52.5,53.5');
    assert.equal(order.cells['07'], '50.5,OFF,52.5,53.5');
    assert.match(text.last, /Pengisian Logsheet Selesai/);
    assert.match(order.last, /Pengisian Logsheet Selesai/);
  });
  test('teks yang tidak ada dilaporkan per jam, sel lain tetap terisi', async () => {
    const r = await run({ rows: dropdownRows, values: withDropdown('STANDBY'), rowCount: 2 });
    assert.equal(r.cells['07'], '50.5,52.5,53.5');
    assert.equal(r.cells['08'], '50.5,52.5,53.5');
    assert.match(r.last, /Pengisian Belum Lengkap/);
    assert.match(r.last, /2 dropdown tidak terisi.*jam 07:00 kolom #2; jam 08:00 kolom #2/);
    assert.match(r.last, /6 sel \(2 dari 2 baris\)/);
    assert.equal(r.storage.rowCount, 2);
  });
  test('urutan berlebih tidak dipaksa ke opsi terakhir', async () => {
    const r = await run({ rows: dropdownRows, values: withDropdown(5) });
    assert.equal(r.cells['07'], '50.5,52.5,53.5');
    assert.match(r.last, /1 dropdown tidak terisi.*jam 07:00 kolom #2/);
  });
  test('data kosong untuk dropdown bukan ketidakcocokan', async () => {
    const r = await run({ rows: dropdownRows, values: withDropdown('') });
    assert.match(r.last, /Pengisian Logsheet Selesai/);
  });
  test('baris habis: peringatan dan setting tidak ter-reset', async () => {
    const r = await run({ rows: [rowHtml('13:00'), rowHtml('14:00')], rowCount: 4 });
    assert.deepEqual([r.cells['13'], r.cells['14']], [FULL, FULL]);
    assert.match(r.last, /Pengisian Belum Lengkap/);
    assert.match(r.last, /Hanya 2 dari 4 baris/);
    assert.equal(r.storage.rowCount, 4);
  });
  test('pengisian normal selesai dan setting ter-reset', async () => {
    const r = await run({ rows: [rowHtml('13:00'), rowHtml('14:00')], rowCount: 2 });
    assert.match(r.last, /Pengisian Logsheet Selesai/);
    assert.match(r.last, /8 sel \(2 dari 2 baris\)/);
    assert.equal(r.storage.rowCount, 1);
  });
});

test('export: urutan dropdown di luar daftar tidak ditebak', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(EXT, 'randomizer.js'), 'utf8');
  const resolve = new Function(`${src}; return resolveCleanExportValue;`)();
  const cell = n => ({ isDropdownArrow: true, arrowStepIndex: n, rawValue: `__PMR_ARROW_DOWN__:${n}` });
  assert.equal(resolve(cell(3), { options: STATUS_OPTIONS }), 'OFF');
  assert.equal(resolve(cell(5), { options: STATUS_OPTIONS }), '__PMR_ARROW_DOWN__:5');
});
