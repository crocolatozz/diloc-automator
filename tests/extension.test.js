const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const EXT = path.join(__dirname, '..', 'diloc-automator');
const PAGE_URL = 'https://apm.petrokimia-gresik.com/elogsheet/160';
const VALUES = ['50.5', '51.5', '52.5', '53.5'];
const FULL = VALUES.join();
const STATUS_OPTIONS = ['AUTO', 'MANUAL', 'OFF'];
const minutesAgo = n => new Date(Date.now() - n * 60000).toISOString();

// Format dokumen diloc_admin_mode yang dikirim DILOC Editor
function editorDoc(values, fields = {}) {
  const str = stringValue => ({ stringValue });
  return {
    fields: {
      format: str('diloc-automator-preset'),
      opLap: { integerValue: '1' },
      ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, str(v)])),
      cells: {
        arrayValue: {
          values: values.map((v, i) => ({
            mapValue: { fields: { index: { integerValue: String(i) }, tag: str(`T${i}`), type: str('number'), value: str(v), checked: { booleanValue: true } } }
          }))
        }
      }
    }
  };
}

// content.js menganggap 5 kolom pertama bukan parameter, dan kolom ke-5 berisi jam.
const LEADING_CELLS = '<td>1</td><td>26/12/2026</td><td>Shift 1</td><td><select><option>Normal</option><option>Shutdown</option></select></td>';

function rowHtml(time, o = {}) {
  const cells = Array.from({ length: o.columns || VALUES.length }, (_, i) => {
    const id = `${time.slice(0, 2)}_${i}`;
    const prefill = o.prefill ? `value="${o.prefill}"` : '';
    const control = o.selectAt === i
      ? `<select id="${id}"><option value="">Select...</option>${STATUS_OPTIONS.map(v => `<option>${v}</option>`).join('')}</select>`
      : `<input id="${id}" ${prefill} ${o.disabled ? 'disabled' : ''} ${o.rejectAt === i ? 'data-reject' : ''}>`;
    return `<td style="padding:12px" class="data-cell ${o.outside ? 'cell-outside-shift' : ''} ${o.permission ? 'permission-locked' : ''}" ${o.future ? 'title="Jam belum tiba"' : ''}>${o.noControlAt === i ? '-' : control}</td>`;
  }).join('');
  return `<tr class="data-row ${o.outside ? 'row-outside-shift' : ''}">${LEADING_CELLS}<td class="col-waktu ${o.outside ? '' : 'active-shift-time'}">${time}</td>${cells}</tr>`;
}

const pageHtml = (rows, title = 'Op. Lap 1') => `<!DOCTYPE html><h5>E-LOGSHEET FIELD - ${title}</h5><table><tbody>${rows.join('')}</tbody></table>
<script>document.addEventListener('change', e => { if (e.target.dataset.reject !== undefined) setTimeout(() => { e.target.value = '1'; }, 300); });</script>`;

const SHIFT_ROWS = [
  rowHtml('05:00', { outside: true }),
  rowHtml('06:00', { outside: true }),
  rowHtml('07:00'),
  rowHtml('08:00', { outside: true, disabled: true }),
  rowHtml('09:00', { outside: true, future: true }),
  rowHtml('10:00', { outside: true, permission: true })
];

// online: dokumen Firestore tiruan. onlineAtPlay: dokumen saat Play ditekan (null = koneksi putus).
async function run({ rows = SHIFT_ROWS, values = VALUES, click, onPadding, override, rowCount = 1, online, onlineAtPlay = online, pageUrl = PAGE_URL, title = 'Op. Lap 1', again, inspect }) {
  let currentDoc = online;
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--no-proxy-server`, `--host-resolver-rules=MAP * ~NOTFOUND`, `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  try {
    await ctx.route(/^https?:/, r => {
      const url = r.request().url();
      if (url === pageUrl) return r.fulfill({ contentType: 'text/html', body: pageHtml(rows, title) });
      if (currentDoc && url.includes('/diloc_admin_mode/oplap_1')) return r.fulfill({ json: currentDoc });
      return r.abort();
    });

    const admin = await ctx.newPage();
    await admin.goto('chrome://extensions');
    const id = await admin.evaluate(() => new Promise(res => chrome.developerPrivate.getExtensionsInfo({}, l => res(l[0].id))));

    const page = await ctx.newPage();
    await page.goto(pageUrl);

    // Popup dibuka sebagai tab, jadi "tab aktif" diarahkan ke halaman logsheet
    const popup = await ctx.newPage();
    await popup.addInitScript(url => {
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = () => query({ url });
      window.close = () => {};
    }, pageUrl);
    await popup.goto(`chrome-extension://${id}/import.html`);
    await popup.evaluate(async ({ values, rowCount, isOnline }) => {
      const sequence = values.flatMap(v => [
        ...(typeof v === 'number' ? Array(v).fill({ key: 'Key.down' }) : [...v].map(key => ({ key }))),
        { key: 'Key.tab' }
      ]);
      const headerMeta = values.map((_, index) => ({ index, tag: `T${index}`, equipment: 'E', unit: 'bar', type: 'number' }));
      await chrome.storage.local.set({
        ...(isOnline ? {} : {
          savedMacro: { sequence, fileName: 'a.pmr', operatorKey: 'operator1', totalCells: values.length },
          activePreset: 'operator1',
          headerMeta
        }),
        masterParametersCache: { operator1: headerMeta },
        operatorStandardCounts: { operator1: values.length },
        lastMasterSyncAt: new Date().toISOString(),
        randomMode: 'all',
        selectedCellIndices: [0],
        rowCount
      });
    }, { values, rowCount, isOnline: Boolean(online) });

    if (click) {
      await page.bringToFront();
      const control = page.locator(`[id="${click}"]`);
      if (onPadding) await control.locator('..').click({ position: { x: 3, y: 3 } });
      else await control.click({ force: true });
    }

    await popup.goto(`chrome-extension://${id}/popup.html`);
    if (online) {
      await popup.locator('#loadOnlineBtn').click();
      await popup.locator('#statusCard:visible, #popupAlert:visible').first().waitFor({ timeout: 8000 });
    }
    const popupText = await popup.locator('.popup-shell').innerText();
    if (process.env.SHOT) await popup.locator('.popup-shell').screenshot({ path: `${process.env.SHOT}-popup.png` });
    if (inspect) return await inspect({ setDoc: doc => { currentDoc = doc; }, ctx, page, id, popup, popupText });
    currentDoc = onlineAtPlay;
    if (override) await popup.locator('#outsideShiftToggle').check();
    await popup.locator('#toggleBtn').click({ timeout: 8000 });

    const card = page.locator('#pmr-confirm-modal-host .pmr-modal-card');
    await card.waitFor({ timeout: 8000 });
    const first = await card.innerText();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-confirm.png` });
    let last = '';
    if (await page.locator('#pmr-btn-confirm').count()) {
      await page.locator('#pmr-btn-confirm').click();
      await page.locator('#pmr-btn-close').waitFor({ timeout: 30000 });
      last = await card.innerText();
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-final.png` });
    }
    if (again) {
      await page.locator('#pmr-btn-close').click();
      currentDoc = again.doc;
      await page.bringToFront();
      if (again.click) await page.locator(`[id="${again.click}"]`).click();
      await popup.locator('#toggleBtn').click({ timeout: 8000 });
      await page.locator('#pmr-btn-confirm').click();
      await page.locator('#pmr-btn-close').waitFor({ timeout: 30000 });
    }
    const cells = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('tbody tr'), tr => [
      tr.cells[4].textContent.slice(0, 2),
      Array.from(tr.querySelectorAll('.data-cell input, .data-cell select'), el => el.value).filter(Boolean).join()
    ])));
    const storage = await popup.evaluate(() => chrome.storage.local.get(null));
    return { first, last, cells, storage, popupText };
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
    const r = await run({ click: '05_0', override: true });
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
    assert.doesNotMatch(r.last, /dropdown tidak terisi/);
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

describe('nilai harus masuk ke kolom yang benar', { concurrency: 3 }, () => {
  test('data Editor ditolak jika kolom web lebih banyak', async () => {
    const r = await run({ rows: [rowHtml('13:00', { columns: 5 })], online: editorDoc(VALUES) });
    assert.match(r.first, /Jumlah Kolom Tidak Cocok[\s\S]*4 data[\s\S]*5 kolom/);
    assert.equal(r.cells['13'], '');
  });
  test('file ditolak jika baris tujuan kekurangan satu isian', async () => {
    const r = await run({ rows: [rowHtml('07:00'), rowHtml('08:00', { noControlAt: 1 })], click: '08_0' });
    assert.match(r.first, /Jumlah Kolom Tidak Cocok[\s\S]*jam 08:00/);
    assert.equal(r.cells['08'], '');
  });
  test('baris berikutnya yang kekurangan isian menghentikan pengisian', async () => {
    const r = await run({ rows: [rowHtml('07:00'), rowHtml('08:00', { noControlAt: 1 })], rowCount: 2 });
    assert.deepEqual([r.cells['07'], r.cells['08']], [FULL, '']);
    assert.match(r.last, /Pengisian Belum Lengkap[\s\S]*jam 08:00[\s\S]*jumlah kolom/);
  });
  test('nilai yang dikembalikan web dilaporkan dan tidak dihitung', async () => {
    const r = await run({ rows: [rowHtml('13:00', { rejectAt: 2 })] });
    assert.match(r.last, /Pengisian Belum Lengkap/);
    assert.match(r.last, /1 sel berubah setelah diisi[\s\S]*jam 13:00 kolom #3/);
    assert.match(r.last, /3 sel \(1 dari 1 baris\)/);
    assert.ok(r.storage.savedMacro);
  });
});

describe('ambil dari DILOC Editor', { concurrency: 3 }, () => {
  const openRow = [rowHtml('13:00'), rowHtml('14:00')];

  test('data terisi ke beberapa baris dan tetap termuat', async () => {
    const r = await run({ rows: openRow, rowCount: 2, online: editorDoc(VALUES, { exportedAt: minutesAgo(10), updatedAt: '05/12/26 13:05' }) });
    assert.deepEqual([r.cells['13'], r.cells['14']], [FULL, FULL]);
    assert.match(r.last, /8 sel \(2 dari 2 baris\)/);
    assert.equal(r.storage.savedMacro.isOnlineDbTemp, true);
    assert.equal(r.storage.onlineDbAdminMode, true);
    assert.equal(r.storage.rowCount, 1);
  });
  test('Play kedua tanpa memuat ulang memakai data terbaru', async () => {
    const newer = ['60.1', '60.2', '60.3', '60.4'];
    const r = await run({ rows: openRow, online: editorDoc(VALUES), again: { doc: editorDoc(newer), click: '14_0' } });
    assert.deepEqual([r.cells['13'], r.cells['14']], [FULL, newer.join()]);
  });
  test('data lama tidak diperingatkan', async () => {
    const r = await run({ rows: openRow, online: editorDoc(VALUES, { exportedAt: minutesAgo(3000) }) });
    assert.doesNotMatch(r.popupText + r.first, /lalu|lama|menit|Waktu Data|Gagal/);
    assert.equal(r.cells['13'], FULL);
  });
  test('Play memakai versi terbaru dari Editor', async () => {
    const newer = ['60.1', '60.2', '60.3', '60.4'];
    const r = await run({
      rows: openRow,
      online: editorDoc(VALUES, { exportedAt: minutesAgo(90) }),
      onlineAtPlay: editorDoc(newer, { exportedAt: minutesAgo(1) })
    });
    assert.equal(r.cells['13'], newer.join());
  });
  test('Play kedua tanpa klik sel lanjut ke baris kosong berikutnya', async () => {
    const newer = ['60.1', '60.2', '60.3', '60.4'];
    const r = await run({ rows: openRow, online: editorDoc(VALUES), again: { doc: editorDoc(newer) } });
    assert.deepEqual([r.cells['13'], r.cells['14']], [FULL, newer.join()]);
  });
  const playRejected = (doc, { afterExit = false } = {}) => run({
    rows: openRow,
    online: editorDoc(VALUES),
    inspect: async ({ page, popup, setDoc }) => {
      if (afterExit) await popup.evaluate(() => chrome.storage.local.set({ onlineDbAdminMode: false }));
      setDoc(doc);
      await popup.locator('#toggleBtn').click();
      await popup.locator('#popupAlert:visible').waitFor({ timeout: 12000 });
      assert.equal(await page.locator('#pmr-confirm-modal-host').count(), 0);
      assert.equal(await page.locator('.data-cell input').evaluateAll(els => els.map(el => el.value).join('')), '');
      return popup.locator('#popupAlert').innerText();
    }
  });
  test('gagal mengambil versi terbaru saat Play: tidak mengisi', async () => {
    assert.match(await playRejected(null), /Gagal mengambil data terbaru/);
  });
  test('gagal mengambil setelah keluar dari mode online: tidak mengisi', async () => {
    assert.match(await playRejected(null, { afterExit: true }), /Gagal mengambil data terbaru/);
  });
  test('data di Editor sudah di-reset saat Play: tidak mengisi', async () => {
    assert.match(await playRejected(editorDoc(['', '', '', ''])), /sudah kosong/);
  });
  test('sel kosong tidak menghapus isi DILOC dan dilaporkan', async () => {
    const r = await run({
      rows: [rowHtml('13:00', { prefill: '9.9' })],
      click: '13_0',
      online: editorDoc(['50.5', '', '52.5', ''], { exportedAt: minutesAgo(1) })
    });
    assert.match(r.first, /Ditemukan 2 sel sudah terisi/);
    assert.equal(r.cells['13'], '50.5,9.9,52.5,9.9');
    assert.match(r.last, /2 sel dilewati.*jam 13:00 kolom #2, #4/);
  });
  test('dokumen kosong menampilkan petunjuk', () => run({
    online: editorDoc(['', '', '', '']),
    inspect: ({ popupText }) => assert.match(popupText, /di DILOC Editor masih kosong/)
  }));
  test('Load File tetap membuka mode file, dan memuat file menutup sesi online', () => run({
    online: editorDoc(VALUES, { exportedAt: minutesAgo(1) }),
    inspect: async ({ id, popup }) => {
      await popup.goto(`chrome-extension://${id}/import.html?mode=file`);
      await popup.locator('#dropZone').waitFor();
      await popup.evaluate(() => { window.close = () => {}; });
      await popup.locator('#importFileInput').setInputFiles({
        name: 'x.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ format: 'diloc-automator-preset', opLap: 1, cells: VALUES.map((value, index) => ({ index, value, checked: true })) }))
      });
      await popup.locator('#importStatus.is-ok').waitFor();
      const st = await popup.evaluate(() => chrome.storage.local.get(null));
      assert.equal(st.savedMacro.fileName, 'x.json');
      assert.equal(st.onlineDbAdminMode, false);
    }
  }));
});

describe('halaman di luar Op. Lap 1-3', { concurrency: 3 }, () => {
  const alertOn = (pageUrl, title) => run({
    pageUrl,
    title,
    inspect: async ({ popup, page }) => {
      const playTooltip = await popup.evaluate(() => document.getElementById('playBtnWrap').dataset.tooltip || '');
      await popup.locator('#loadOnlineBtn').click();
      await popup.locator('#popupAlert:visible').waitFor({ timeout: 8000 });
      return {
        text: await popup.locator('#popupAlert').innerText(),
        playTooltip,
        canPlay: await popup.locator('#toggleBtn').isEnabled(),
        filled: await page.locator('.data-cell input').evaluateAll(els => els.map(el => el.value).join(''))
      };
    }
  });
  test('posisi lain disebut belum didukung', async () => {
    const r = await alertOn('https://apm.petrokimia-gresik.com/elogsheet/170', 'Operator Panel');
    assert.match(r.text, /Posisi logsheet ini belum didukung[\s\S]*Op\. Lap 1, 2, dan 3/);
    assert.match(r.playTooltip, /belum didukung/);
    assert.equal(r.canPlay, false);
  });
  test('judul mirip Op. Lap 1 di alamat lain tidak dikira Op. Lap 1', async () => {
    const r = await alertOn('https://apm.petrokimia-gresik.com/elogsheet/1600', 'Op. Lap 1');
    assert.match(r.text, /belum didukung/);
    assert.equal(r.canPlay, false);
    assert.equal(r.filled, '');
  });
  test('menu DILOC selain logsheet diarahkan ke menu logsheet', async () => {
    const r = await alertOn('https://apm.petrokimia-gresik.com/dashboard', 'Dashboard');
    assert.match(r.text, /Buka dulu menu logsheet Op\. Lap 1, 2, atau 3/);
  });
});

test('script hanya jalan di web DILOC', () => run({
  inspect: async ({ ctx, page, popup }) => {
    const tabId = await popup.evaluate(async () => (await chrome.tabs.query({}))[0].id);
    const status = async url => {
      await ctx.route(url, r => r.fulfill({ contentType: 'text/html', body: pageHtml(SHIFT_ROWS) }));
      await page.goto(url);
      return popup.evaluate(
        id => chrome.tabs.sendMessage(id, { action: 'GET_STATUS' }).then(r => r.webOperator, () => null),
        tabId
      );
    };
    assert.equal(await status('https://apm.petrokimia-gresik.com/elogsheet/161'), 'operator2');
    assert.equal(await status('https://situs-lain.test/elogsheet/160'), null);
  }
}));

test('randomize hilang dari UI dan storage, halaman Options tampil', () => run({
  values: ['50.5', '', '52.5', '0'],
  inspect: async ({ id, popup, popupText }) => {
    assert.doesNotMatch(popupText, /random|±/i);
    const errors = [];
    popup.on('pageerror', e => errors.push(e.message));
    await popup.setViewportSize({ width: 1280, height: 620 });
    await popup.goto(`chrome-extension://${id}/options.html`);
    await popup.locator('table.excel-table').waitFor();
    assert.doesNotMatch(await popup.locator('body').innerText(), /random|acak|centang/i);
    assert.match(await popup.locator('#statsBadges').innerText(), /Terisi: 3 dari 4[\s\S]*Kosong: 1/);
    if (process.env.SHOT) await popup.screenshot({ path: `${process.env.SHOT}-options.png` });
    await popup.locator('[data-filter="empty"]').click();
    assert.equal(await popup.locator('tr.row-orig td:visible').count(), 1);
    const st = await popup.evaluate(() => chrome.storage.local.get(null));
    for (const key of ['randomMode', 'randomRange', 'selectedCellIndices', 'selectedCellsByPreset']) assert.ok(!(key in st), key);
    assert.deepEqual(errors, []);
  }
}));

test('waktu DILOC Editor dibaca DD/MM dan formatnya benar', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(EXT, 'firestore-sync.js'), 'utf8');
  const fmt = new Function(`${src}; return formatWibTimestamp;`)();
  assert.equal(fmt('05/12/26 13:05'), '05/12/2026 13:05 WIB');
  assert.equal(fmt('26/12/2026 13:05'), '26/12/2026 13:05 WIB');
  assert.equal(fmt('2026-12-05T06:05:00.000Z'), '05/12/2026 13:05 WIB');
  assert.equal(fmt('bukan tanggal', '-'), '-');
});

test('export: urutan dropdown di luar daftar tidak ditebak', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(EXT, 'preset-utils.js'), 'utf8');
  const resolve = new Function(`${src}; return resolveCleanExportValue;`)();
  const cell = n => ({ isDropdownArrow: true, arrowStepIndex: n, rawValue: `__PMR_ARROW_DOWN__:${n}` });
  assert.equal(resolve(cell(3), { options: STATUS_OPTIONS }), 'OFF');
  assert.equal(resolve(cell(5), { options: STATUS_OPTIONS }), '__PMR_ARROW_DOWN__:5');
});
