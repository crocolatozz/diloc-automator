const FIXED_TYPING_SPEED_MS = 400;

let loadedSequence = null;
let loadedFileName = "";
let macrosByPreset = {};
let operatorStandardCounts = {
  operator1: 0,
  operator2: 0,
  operator3: 0
};
let isMacroRunning = false;
let typingSpeedMs = FIXED_TYPING_SPEED_MS;
let rowCount = 1;
let allowOutsideShift = false;
let activePreset = "";
let headerMeta = [];
let currentTheme = "light";
let popupAlertTimer = null;
let activeTabContext = null;
let lastTabRefreshAt = 0;
let refreshSeq = 0;
let isSyncingFromStorage = false;
let storedMacroRunning = false;
let loadedMacroIsOnlineTemp = false;
let onlineDbAdminMode = false;
let loadedOnlineUpdatedAt = "";
let loadedOnlineFilledAt = [];
let isStartingPlayback = false;
let isLoadingOnlineData = false;
let onlinePopupLiveSync = null;

const ONLINE_POPUP_SYNC_INTERVAL_MS = 4000;

const fileLabel = document.getElementById('fileLabel');
const loadOnlineBtn = document.getElementById('loadOnlineBtn');
const statusLineTime = document.getElementById('statusLineTime');
const statusLineOld = document.getElementById('statusLineOld');
const statusCard = document.getElementById('statusCard');
const statusLineFile = document.getElementById('statusLineFile');
const statusLineOp = document.getElementById('statusLineOp');
const clearFileBtnWrap = document.getElementById('clearFileBtnWrap');
const clearFileBtn = document.getElementById('clearFileBtn');
const popupAlert = document.getElementById('popupAlert');
const playBtnWrap = document.getElementById('playBtnWrap');
const toggleBtn = document.getElementById('toggleBtn');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const rowDecBtn = document.getElementById('rowDecBtn');
const rowIncBtn = document.getElementById('rowIncBtn');
const rowCountInput = document.getElementById('rowCountInput');
const outsideShiftToggle = document.getElementById('outsideShiftToggle');
const outsideShiftHint = document.getElementById('outsideShiftHint');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const clearConfirmModal = document.getElementById('clearConfirmModal');
const clearConfirmFileName = document.getElementById('clearConfirmFileName');
const confirmClearCancelBtn = document.getElementById('confirmClearCancelBtn');
const confirmClearOkBtn = document.getElementById('confirmClearOkBtn');

function sanitizeRowCount(val) {
  const n = parseInt(val, 10);
  if (Number.isNaN(n)) return 1;
  return Math.min(4, Math.max(1, n));
}

function normalizeStandardCounts(rawCounts, cacheObj = null, macrosObj = null) {
  if (typeof computeCountsFromCacheAndStorage === 'function') {
    return computeCountsFromCacheAndStorage(cacheObj, rawCounts, macrosObj);
  }
  const next = { operator1: 0, operator2: 0, operator3: 0 };
  for (const op of ['operator1', 'operator2', 'operator3']) {
    if (cacheObj && Array.isArray(cacheObj[op]) && cacheObj[op].length > 0) {
      next[op] = cacheObj[op].length;
    } else if (rawCounts && typeof rawCounts === 'object') {
      const n = parseInt(rawCounts[op], 10);
      if (Number.isInteger(n) && n > 0) next[op] = n;
    }
    if (next[op] === 0 && macrosObj && macrosObj[op]) {
      const mCount = parseInt(macrosObj[op].totalCells, 10);
      if (Number.isInteger(mCount) && mCount > 0) next[op] = mCount;
    }
  }
  return next;
}

function isRestrictedBrowserUrl(url) {
  if (!url) return true;
  const lower = String(url).toLowerCase();
  return (
    lower.startsWith('chrome://') ||
    lower.startsWith('edge://') ||
    lower.startsWith('about:') ||
    lower.startsWith('moz-extension://') ||
    lower.startsWith('chrome-extension://')
  );
}

function detectOperatorFromUrl(url) {
  const raw = String(url || '');
  const match = raw.match(/\/elogsheet\/(160|161|162)(?:[/?#]|$)/i);
  if (!match) return '';
  if (match[1] === '160') return 'operator1';
  if (match[1] === '161') return 'operator2';
  if (match[1] === '162') return 'operator3';
  return '';
}

function showPopupInlineAlert(message, tone = 'warn') {
  if (!popupAlert) return;
  clearTimeout(popupAlertTimer);
  popupAlert.classList.toggle('is-error', tone === 'error');
  const iconName = tone === 'error' ? 'xCircle' : 'warn';
  popupAlert.innerHTML = `${renderIcon(iconName, { size: 13 })}<span></span>`;
  popupAlert.querySelector('span').textContent = message;
  popupAlert.hidden = false;

  popupAlertTimer = setTimeout(() => {
    popupAlert.hidden = true;
  }, 4500);
}

function hidePopupInlineAlert() {
  if (!popupAlert) return;
  clearTimeout(popupAlertTimer);
  popupAlert.hidden = true;
}

function applyTheme(theme, persist = false) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  currentTheme = resolved;
  document.documentElement.setAttribute('data-theme', resolved);

  if (themeToggleBtn) {
    const isDark = resolved === 'dark';
    const label = isDark
      ? 'Dark Mode aktif — Klik untuk Light Mode'
      : 'Light Mode aktif — Klik untuk Dark Mode';
    themeToggleBtn.setAttribute('aria-checked', String(isDark));
    themeToggleBtn.setAttribute('aria-label', label);
    themeToggleBtn.setAttribute('title', label);
  }

  try {
    window.localStorage.setItem('pmr_options_theme', resolved);
  } catch (e) {}

  if (persist && !isSyncingFromStorage) {
    chrome.storage.local.set({ optionsTheme: resolved });
  }
}

function getEffectiveWebOperator() {
  const tabUrl = activeTabContext && activeTabContext.url ? activeTabContext.url : '';
  const urlOperator = detectOperatorFromUrl(tabUrl);
  const contentOperator = activeTabContext && activeTabContext.webOperator ? activeTabContext.webOperator : '';
  return urlOperator || contentOperator;
}

function getResolvedFileOperator(cells) {
  const count = Array.isArray(cells) ? cells.length : 0;
  if (count <= 0) return '';
  if (loadedMacroIsOnlineTemp && activePreset && PRESET_SHORT_LABELS[activePreset]) {
    return activePreset;
  }
  if (
    activePreset &&
    PRESET_SHORT_LABELS[activePreset] &&
    Number(operatorStandardCounts[activePreset]) === count
  ) {
    return activePreset;
  }
  return resolveStrictOperatorByCount(count, operatorStandardCounts, loadedFileName);
}

function isPopupOnlineLiveSyncEligible() {
  return Boolean(
    onlineDbAdminMode &&
    loadedMacroIsOnlineTemp &&
    loadedSequence &&
    loadedSequence.length > 0 &&
    activePreset &&
    PRESET_SHORT_LABELS[activePreset]
  );
}

function ensurePopupOnlineLiveSyncController() {
  if (!onlinePopupLiveSync && typeof createOnlineDbLiveSyncController === 'function') {
    onlinePopupLiveSync = createOnlineDbLiveSyncController({
      intervalMs: ONLINE_POPUP_SYNC_INTERVAL_MS,
      getContext: () => ({
        active: isPopupOnlineLiveSyncEligible(),
        paused: Boolean(isMacroRunning || isStartingPlayback)
      }),
      onTick: async () => {
        if (!isPopupOnlineLiveSyncEligible() || isMacroRunning || isStartingPlayback) return;
        if (typeof syncOnlineDbOperatorUpdateToStorage === 'function') {
          await syncOnlineDbOperatorUpdateToStorage(activePreset, { timeoutMs: 3200 });
        }
      }
    });
  }
  return onlinePopupLiveSync;
}

function syncPopupOnlineLiveSyncState(runImmediateOnActivate = false) {
  const ctrl = ensurePopupOnlineLiveSyncController();
  if (!ctrl) return;
  ctrl.syncState(
    isPopupOnlineLiveSyncEligible(),
    Boolean(isMacroRunning || isStartingPlayback),
    Boolean(runImmediateOnActivate)
  );
}

function renderStatusCard(totalCells, fileOp, webOp) {
  if (!statusCard || !statusLineFile || !statusLineOp) return;

  if (!loadedSequence || loadedSequence.length === 0 || !fileOp || !PRESET_SHORT_LABELS[fileOp]) {
    statusCard.hidden = true;
    statusLineFile.innerHTML = '';
    statusLineFile.title = '';
    statusLineOp.innerHTML = '';
    statusLineOp.title = '';
    if (statusLineTime) statusLineTime.hidden = true;
    if (statusLineOld) statusLineOld.hidden = true;
    statusLineOp.classList.remove('is-match', 'is-mismatch');
    return;
  }

  statusCard.hidden = false;

  if (statusLineTime) {
    statusLineTime.hidden = !loadedMacroIsOnlineTemp;
    if (loadedMacroIsOnlineTemp) {
      const age = describeOnlineDataAge(loadedOnlineUpdatedAt);
      statusLineTime.classList.toggle('is-stale', age.isStale);
      statusLineTime.innerHTML = `${renderIcon(age.isStale ? 'warn' : 'clock', { size: 12 })}<span class="status-line-text"></span>`;
      statusLineTime.querySelector('.status-line-text').textContent = age.text;
      statusLineTime.title = age.isStale
        ? 'Data mungkin bukan untuk jam ini. Cek sinkronisasi DILOC Editor di HP.'
        : 'Waktu terakhir data dikirim DILOC Editor';
    }
  }
  if (statusLineOld) {
    const oldCount = loadedMacroIsOnlineTemp ? getOldOnlineColumns(loadedOnlineFilledAt).length : 0;
    statusLineOld.hidden = oldCount === 0;
    statusLineOld.textContent = `${oldCount} angka belum diperbarui > ${ONLINE_DATA_STALE_MINUTES} menit`;
  }
  const baseFileName = loadedFileName || 'macro.pmr';

  statusLineFile.innerHTML = `${renderIcon('file', { className: 'icon-sky', size: 13 })}<span class="status-line-text"></span>`;
  const fileTextEl = statusLineFile.querySelector('.status-line-text');
  fileTextEl.textContent = baseFileName;
  statusLineFile.title = loadedMacroIsOnlineTemp ? `${baseFileName} (DILOC Editor)` : baseFileName;

  const expectedCount = Number(operatorStandardCounts[fileOp]) || 0;
  const cells = groupSequenceIntoCells(loadedSequence);
  const comp = typeof inspectMacroCompleteness === 'function'
    ? inspectMacroCompleteness(cells, expectedCount)
    : { isIncomplete: false, emptyCellCount: 0, isColumnMismatch: false };
  const hasIncompleteWarn = Boolean(loadedMacroIsOnlineTemp && comp.isIncomplete);

  const isMatch = Boolean(webOp && fileOp && webOp === fileOp);
  let opLabelText = `${PRESET_SHORT_LABELS[fileOp]} (${totalCells} data)`;
  if (hasIncompleteWarn) {
    if (comp.isColumnMismatch && expectedCount > 0) {
      opLabelText = `${PRESET_SHORT_LABELS[fileOp]} (${totalCells}/${expectedCount} data)`;
    } else if (comp.emptyCellCount > 0) {
      opLabelText = `${PRESET_SHORT_LABELS[fileOp]} (${totalCells} data · ${comp.emptyCellCount} kosong)`;
    }
  }

  const opIcon = (isMatch && !hasIncompleteWarn)
    ? renderIcon('checkCircle', { className: 'icon-emerald', size: 13 })
    : renderIcon('warn', { className: 'icon-amber', size: 13 });

  statusLineOp.classList.toggle('is-match', isMatch && !hasIncompleteWarn);
  statusLineOp.classList.toggle('is-mismatch', !isMatch || hasIncompleteWarn);
  statusLineOp.innerHTML = `${opIcon}<span class="status-line-text"></span>`;
  statusLineOp.querySelector('.status-line-text').textContent = opLabelText;

  let opTooltipText = '';
  if (!isMatch) {
    opTooltipText = webOp
      ? `Tab aktif ${PRESET_SHORT_LABELS[webOp]}, file untuk ${PRESET_SHORT_LABELS[fileOp]}`
      : `Buka tab logsheet ${PRESET_SHORT_LABELS[fileOp]} untuk mengaktifkan Play`;
  } else if (hasIncompleteWarn) {
    opTooltipText = comp.isColumnMismatch && expectedCount > 0
      ? `Data belum lengkap: ${totalCells} dari ${expectedCount} kolom (tetap bisa dijalankan)`
      : `Data memiliki ${comp.emptyCellCount} sel kosong (akan dilewati)`;
  } else {
    opTooltipText = `Cocok dengan tab aktif (${PRESET_SHORT_LABELS[webOp]})`;
  }
  statusLineOp.title = opTooltipText;
}

function updateClearFileButtonState(hasLoadedFile) {
  if (!clearFileBtnWrap || !clearFileBtn) return;
  const visible = Boolean(hasLoadedFile) && !isMacroRunning;
  clearFileBtnWrap.hidden = !visible;
  clearFileBtn.disabled = !visible;
}

function updatePlayButtonTooltip(hasFile, fileOp, webOp) {
  if (!playBtnWrap) return;
  if (isMacroRunning) {
    setElementTooltip(playBtnWrap, '');
    return;
  }
  if (!hasFile) {
    setElementTooltip(playBtnWrap, 'Ambil data DILOC Editor atau muat file terlebih dahulu');
    return;
  }
  if (!activeTabContext || !webOp) {
    setElementTooltip(playBtnWrap, 'Buka halaman logsheet DILOC terlebih dahulu');
    return;
  }
  if (fileOp && webOp !== fileOp) {
    setElementTooltip(
      playBtnWrap,
      `File ${PRESET_SHORT_LABELS[fileOp] || fileOp} tidak sesuai dengan tab ${PRESET_SHORT_LABELS[webOp] || webOp}`
    );
    return;
  }
  setElementTooltip(playBtnWrap, '');
}

// Satu data ONLINE DB = pembacaan untuk satu jam, jadi tidak boleh disalin ke beberapa baris
function getEffectiveRowCount() {
  return loadedMacroIsOnlineTemp ? 1 : rowCount;
}

function syncOnlineLoadButton() {
  if (!loadOnlineBtn) return;
  loadOnlineBtn.disabled = isMacroRunning || isLoadingOnlineData;
  loadOnlineBtn.querySelector('.load-online-text').textContent = isLoadingOnlineData
    ? 'Mengambil data...'
    : 'Ambil dari DILOC Editor';
}

function syncRowCountStepper() {
  if (rowCountInput) {
    rowCountInput.value = String(getEffectiveRowCount());
    rowCountInput.disabled = loadedMacroIsOnlineTemp;
    rowCountInput.title = loadedMacroIsOnlineTemp ? 'Data DILOC Editor hanya untuk 1 baris (1 jam)' : '';
  }
  if (rowDecBtn) {
    rowDecBtn.disabled = loadedMacroIsOnlineTemp || rowCount <= 1;
  }
  if (rowIncBtn) {
    rowIncBtn.disabled = loadedMacroIsOnlineTemp || rowCount >= 4;
  }
}

function syncOutsideShiftToggle() {
  if (outsideShiftToggle) outsideShiftToggle.checked = allowOutsideShift;
  if (outsideShiftHint) outsideShiftHint.hidden = !allowOutsideShift;
}

function updateUIState() {
  syncOnlineLoadButton();
  syncRowCountStepper();
  syncOutsideShiftToggle();

  const webOp = getEffectiveWebOperator();

  if (!loadedSequence || loadedSequence.length === 0) {
    renderStatusCard(0, '', webOp);
    updateClearFileButtonState(false);
    updatePlayButtonTooltip(false, '', webOp);
    if (toggleBtn) {
      if (isMacroRunning) {
        toggleBtn.disabled = false;
        toggleBtn.classList.add('running');
        toggleBtn.innerHTML = `${renderIcon('stop', { size: 13 })}<span>Stop</span>`;
      } else {
        toggleBtn.disabled = true;
        toggleBtn.classList.remove('running');
        toggleBtn.innerHTML = `${renderIcon('play', { size: 13 })}<span>Play</span>`;
      }
    }
    if (fileLabel) {
      fileLabel.classList.toggle('disabled', isMacroRunning);
    }
    return;
  }

  const cells = groupSequenceIntoCells(loadedSequence);
  const fileOp = getResolvedFileOperator(cells);
  const isOperatorMatch = Boolean(fileOp && webOp && webOp === fileOp);

  renderStatusCard(cells.length, fileOp, webOp);
  updateClearFileButtonState(Boolean(fileOp && PRESET_SHORT_LABELS[fileOp]));
  updatePlayButtonTooltip(true, fileOp, webOp);

  if (toggleBtn) {
    if (isMacroRunning) {
      toggleBtn.disabled = false;
      toggleBtn.classList.add('running');
      toggleBtn.innerHTML = `${renderIcon('stop', { size: 13 })}<span>Stop</span>`;
    } else {
      toggleBtn.disabled = !isOperatorMatch;
      toggleBtn.classList.remove('running');
      toggleBtn.innerHTML = `${renderIcon('play', { size: 13 })}<span>Play</span>`;
    }
  }
  if (fileLabel) {
    fileLabel.classList.toggle('disabled', isMacroRunning);
  }
}

function safeSendTabMessage(tabId, message, tabUrl = '') {
  return new Promise((resolve) => {
    if (typeof tabId !== 'number' || tabId < 0 || (tabUrl && isRestrictedBrowserUrl(tabUrl))) {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    try {
      const maybePromise = chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          finish(null);
          return;
        }
        finish(response ?? null);
      });
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => finish(null));
      }
    } catch (err) {
      finish(null);
    }
  });
}

async function queryActiveTabStatus(tab) {
  if (!tab || !tab.id || isRestrictedBrowserUrl(tab.url)) {
    return null;
  }

  const response = await safeSendTabMessage(tab.id, { action: "GET_STATUS" }, tab.url);
  if (!response) {
    return {
      url: tab.url || '',
      webOperator: detectOperatorFromUrl(tab.url),
      tableColCount: 0,
      activeColCount: 0,
      isRunning: null
    };
  }

  return {
    url: response.pageUrl || tab.url || '',
    webOperator: response.webOperator || detectOperatorFromUrl(response.pageUrl || tab.url),
    tableColCount: Number(response.tableColCount) || 0,
    activeColCount: Number(response.activeColCount) || 0,
    isRunning: Boolean(response.isRunning)
  };
}

function sleepMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function queryActiveTabStatusWithRetry(tab, seq) {
  let status = await queryActiveTabStatus(tab);
  if (seq !== refreshSeq) return null;

  const isDilocCandidate = Boolean(
    (status && status.webOperator) ||
    /\/elogsheet\//i.test(tab.url || '') ||
    (status && status.isRunning === null)
  );

  if (isDilocCandidate && (!status || status.tableColCount === 0)) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await sleepMs(250);
      if (seq !== refreshSeq) return null;
      status = await queryActiveTabStatus(tab);
      if (seq !== refreshSeq) return null;
      if (status && status.tableColCount > 0) {
        break;
      }
    }
  }

  return status;
}

async function reconcileMacroRunningWithTab(tabIsRunning) {
  const resolved = tabIsRunning === true;
  const changed = isMacroRunning !== resolved;
  if (changed) {
    isMacroRunning = resolved;
  }
  if (!resolved && storedMacroRunning) {
    storedMacroRunning = false;
    try {
      await chrome.storage.local.set({ macroRunning: false });
    } catch (e) {}
  } else if (resolved) {
    storedMacroRunning = true;
  }
  if (changed) {
    syncPopupOnlineLiveSyncState(false);
  }
}

async function refreshActiveTabContext(shouldUpdateUi = true) {
  const seq = ++refreshSeq;
  lastTabRefreshAt = Date.now();
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (seq !== refreshSeq) return null;

    if (!tab?.id || isRestrictedBrowserUrl(tab.url)) {
      activeTabContext = null;
      await reconcileMacroRunningWithTab(false);
      if (shouldUpdateUi) updateUIState();
      return null;
    }

    const status = await queryActiveTabStatusWithRetry(tab, seq);
    if (seq !== refreshSeq) return null;

    activeTabContext = status;
    const activeTabIsRunning = Boolean(status && status.isRunning === true);
    await reconcileMacroRunningWithTab(activeTabIsRunning);

    if (shouldUpdateUi) updateUIState();
    return { tab, status };
  } catch (err) {
    if (seq === refreshSeq && shouldUpdateUi) updateUIState();
    return null;
  }
}

function handleDroppedFile(file) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const rawData = JSON.parse(event.target.result);
      const result = await persistImportedMacroFile(file.name, rawData);

      loadedSequence = result.savedMacro.sequence;
      loadedFileName = result.savedMacro.fileName;
      loadedMacroIsOnlineTemp = Boolean(result.savedMacro.isOnlineDbTemp);
      loadedOnlineUpdatedAt = loadedMacroIsOnlineTemp && typeof result.savedMacro.onlineUpdatedAt === 'string'
        ? result.savedMacro.onlineUpdatedAt
        : "";
      macrosByPreset = result.macrosByPreset || macrosByPreset;
      operatorStandardCounts = normalizeStandardCounts(result.operatorStandardCounts, null, macrosByPreset);
      activePreset = result.activePreset;
      headerMeta = result.headerMeta || [];
      isMacroRunning = false;

      hidePopupInlineAlert();
      syncPopupOnlineLiveSyncState(false);
      await refreshActiveTabContext(true);
    } catch (err) {
      let msg = err && err.code === 'STRICT_OPERATOR_MISMATCH' && err.message
        ? err.message
        : '';
      if (!msg) {
        const counts = await getStandardOperatorCountsFromStorage();
        msg = formatRejectedFileMessage(0, counts);
      }
      showPopupInlineAlert(msg, 'error');
      updateUIState();
    }
  };
  reader.readAsText(file);
}

async function loadOnlineDataForActiveTab() {
  if (isLoadingOnlineData || isMacroRunning || isStartingPlayback) return;
  isLoadingOnlineData = true;
  hidePopupInlineAlert();
  syncOnlineLoadButton();

  try {
    await refreshActiveTabContext(true);
    const webOp = getEffectiveWebOperator();
    if (!webOp) {
      showPopupInlineAlert('Buka dulu halaman logsheet DILOC, lalu klik lagi.', 'warn');
      return;
    }

    let counts = await getStandardOperatorCountsFromStorage();
    if (!(Number(counts[webOp]) > 0)) {
      const masterRes = await syncMasterParametersFromFirestore();
      if (masterRes && masterRes.counts) counts = masterRes.counts;
    }

    const entry = await fetchSingleOnlineDbOperatorDoc(webOp, Number(counts[webOp]) || 0);
    if (entry.networkError) {
      showPopupInlineAlert('Gagal terhubung ke database. Cek koneksi lalu coba lagi.', 'error');
      return;
    }
    if (!entry.hasData) {
      showPopupInlineAlert(`Data ${PRESET_SHORT_LABELS[webOp]} di DILOC Editor masih kosong. Pastikan Live Sync di HP aktif.`, 'warn');
      return;
    }

    // UI diperbarui lewat listener chrome.storage.onChanged
    await persistImportedMacroFile(entry.fileName, entry.payload, {
      isOnlineDbTemp: true,
      forcedOperatorKey: webOp,
      onlineUpdatedAt: entry.updatedAt,
      onlineSyncFingerprint: entry.fingerprint
    });
  } catch (err) {
    showPopupInlineAlert((err && err.message) || 'Gagal memuat data dari DILOC Editor.', 'error');
  } finally {
    isLoadingOnlineData = false;
    updateUIState();
  }
}

function openImportMiniWindow() {
  if (fileLabel && fileLabel.classList.contains('disabled')) return;
  const importUrl = chrome.runtime.getURL('import.html?mode=file');
  if (chrome.windows && typeof chrome.windows.create === 'function') {
    chrome.windows.create({
      url: importUrl,
      type: 'popup',
      width: 420,
      height: 320
    });
  } else {
    chrome.tabs.create({ url: importUrl });
  }
}

async function sanitizeAndClearInvalidStoredMacro(data, stdCounts) {
  const legacyCustom = data.fileSourceType === 'custom';
  if (data.fileSourceType !== undefined) {
    try {
      await chrome.storage.local.remove('fileSourceType');
    } catch (e) {}
  }

  const saved = data.savedMacro;
  if (!saved || !Array.isArray(saved.sequence) || saved.sequence.length === 0) {
    loadedMacroIsOnlineTemp = false;
    loadedOnlineUpdatedAt = "";
    if (legacyCustom) {
      try {
        await chrome.storage.local.remove(['savedMacro', 'activePreset', 'headerMeta']);
      } catch (e) {}
    }
    return false;
  }

  const isOnlineTemp = Boolean(saved.isOnlineDbTemp);
  const seq = saved.sequence.map(step => ({
    ...step,
    key: step.key === ',' ? '.' : step.key
  }));
  const cells = groupSequenceIntoCells(seq);
  const hasAnyCounts = Number(stdCounts.operator1) > 0 || Number(stdCounts.operator2) > 0 || Number(stdCounts.operator3) > 0;
  const resolvedOp = isOnlineTemp
    ? ((saved.onlineDbOperator && PRESET_SHORT_LABELS[saved.onlineDbOperator]) ? saved.onlineDbOperator : (saved.operatorKey || data.activePreset || ''))
    : resolveStrictOperatorByCount(cells.length, stdCounts, saved.fileName);

  if (legacyCustom || (!isOnlineTemp && hasAnyCounts && !resolvedOp)) {
    loadedSequence = null;
    loadedFileName = "";
    loadedMacroIsOnlineTemp = false;
    loadedOnlineUpdatedAt = "";
    activePreset = "";
    headerMeta = [];
    try {
      await chrome.storage.local.remove(['savedMacro', 'activePreset', 'headerMeta', 'fileSourceType']);
    } catch (e) {}
    return false;
  }

  loadedSequence = seq;
  loadedFileName = saved.fileName || "macro.pmr";
  loadedMacroIsOnlineTemp = isOnlineTemp;
  loadedOnlineUpdatedAt = (isOnlineTemp && typeof saved.onlineUpdatedAt === 'string') ? saved.onlineUpdatedAt : "";
  loadedOnlineFilledAt = saved.onlineFilledAt || [];
  if (isOnlineTemp) {
    activePreset = (saved.onlineDbOperator && PRESET_SHORT_LABELS[saved.onlineDbOperator])
      ? saved.onlineDbOperator
      : ((data.activePreset && PRESET_SHORT_LABELS[data.activePreset]) ? data.activePreset : (resolvedOp || saved.operatorKey || ""));
  } else {
    activePreset = (data.activePreset && PRESET_SHORT_LABELS[data.activePreset] && (!hasAnyCounts || Number(stdCounts[data.activePreset]) === cells.length))
      ? data.activePreset
      : (resolvedOp || saved.operatorKey || "");
  }
  return true;
}

async function triggerBackgroundMasterSync() {
  if (typeof syncMasterParametersFromFirestore !== 'function') return null;
  try {
    const res = await syncMasterParametersFromFirestore();
    if (res && res.ok) {
      operatorStandardCounts = normalizeStandardCounts(res.counts, res.cache, macrosByPreset);
      if (activePreset && res.cache && Array.isArray(res.cache[activePreset])) {
        headerMeta = res.cache[activePreset];
      }
      updateUIState();
    }
    return res;
  } catch (e) {
    return null;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  hydrateDataIcons();
  initCustomTooltips();
  removeLegacyRandomizeStorage();

  try {
    const data = await chrome.storage.local.get([...UNIFIED_STORAGE_KEYS, 'fileSourceType']);
    macrosByPreset = (data.macrosByPreset && typeof data.macrosByPreset === 'object')
      ? { ...data.macrosByPreset }
      : {};
    operatorStandardCounts = normalizeStandardCounts(
      data.operatorStandardCounts,
      data.masterParametersCache || null,
      macrosByPreset
    );

    let initialTheme = data.optionsTheme;
    if (initialTheme !== 'dark' && initialTheme !== 'light') {
      try {
        initialTheme = window.localStorage.getItem('pmr_options_theme') === 'dark' ? 'dark' : 'light';
      } catch (e) {
        initialTheme = 'light';
      }
    }
    applyTheme(initialTheme, false);

    const hasValidMacro = await sanitizeAndClearInvalidStoredMacro(data, operatorStandardCounts);

    storedMacroRunning = Boolean(data.macroRunning);
    isMacroRunning = storedMacroRunning;
    onlineDbAdminMode = Boolean(data.onlineDbAdminMode);

    const migrationPayload = {};
    typingSpeedMs = FIXED_TYPING_SPEED_MS;
    if (data.typingSpeedMs !== FIXED_TYPING_SPEED_MS) {
      migrationPayload.typingSpeedMs = FIXED_TYPING_SPEED_MS;
    }

    rowCount = sanitizeRowCount(data.rowCount);
    allowOutsideShift = data.allowOutsideShift === true;
    if (data.rowCount !== undefined && Number(data.rowCount) > 4) {
      migrationPayload.rowCount = rowCount;
    }
    if (Object.keys(migrationPayload).length > 0) {
      chrome.storage.local.set(migrationPayload);
    }

    if (hasValidMacro) {
      headerMeta = Array.isArray(data.headerMeta) ? data.headerMeta : [];
    }
    await refreshActiveTabContext(true);
    syncPopupOnlineLiveSyncState(true);
    triggerBackgroundMasterSync();
  } catch (err) {
    console.error("Gagal membaca storage:", err);
  }
});

window.addEventListener('focus', () => {
  if (Date.now() - lastTabRefreshAt > 350) {
    refreshActiveTabContext(true);
  }
});

document.addEventListener('pointerenter', () => {
  if (Date.now() - lastTabRefreshAt > 600) {
    refreshActiveTabContext(true);
  }
}, { passive: true });

if (chrome.tabs && chrome.tabs.onActivated && typeof chrome.tabs.onActivated.addListener === 'function') {
  chrome.tabs.onActivated.addListener(() => {
    refreshActiveTabContext(true);
  });
}

if (chrome.tabs && chrome.tabs.onUpdated && typeof chrome.tabs.onUpdated.addListener === 'function') {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!tab || !tab.active) return;
    if (changeInfo && (changeInfo.url || changeInfo.status === 'complete')) {
      refreshActiveTabContext(true);
    }
  });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  let dirty = false;
  isSyncingFromStorage = true;

  try {
    if (changes.optionsTheme) {
      applyTheme(changes.optionsTheme.newValue || 'light', false);
    }
    if (changes.operatorStandardCounts) {
      operatorStandardCounts = normalizeStandardCounts(changes.operatorStandardCounts.newValue, null, macrosByPreset);
      dirty = true;
    }
    if (changes.masterParametersCache) {
      const cacheVal = changes.masterParametersCache.newValue;
      operatorStandardCounts = normalizeStandardCounts(operatorStandardCounts, cacheVal, macrosByPreset);
      dirty = true;
    }
    if (changes.onlineDbAdminMode) {
      onlineDbAdminMode = Boolean(changes.onlineDbAdminMode.newValue);
      dirty = true;
    }
    if (changes.savedMacro) {
      const val = changes.savedMacro.newValue;
      if (val && Array.isArray(val.sequence) && val.sequence.length > 0) {
        const isOnlineTemp = Boolean(val.isOnlineDbTemp);
        const cells = groupSequenceIntoCells(val.sequence);
        const hasAnyCounts = Number(operatorStandardCounts.operator1) > 0 || Number(operatorStandardCounts.operator2) > 0 || Number(operatorStandardCounts.operator3) > 0;
        const resolved = isOnlineTemp
          ? ((val.onlineDbOperator && PRESET_SHORT_LABELS[val.onlineDbOperator]) ? val.onlineDbOperator : (val.operatorKey || activePreset || ''))
          : (resolveStrictOperatorByCount(cells.length, operatorStandardCounts, val.fileName) || (hasAnyCounts ? '' : (val.operatorKey || '')));
        if (resolved) {
          loadedSequence = val.sequence;
          loadedFileName = val.fileName || "macro.pmr";
          loadedMacroIsOnlineTemp = isOnlineTemp;
          loadedOnlineUpdatedAt = (isOnlineTemp && typeof val.onlineUpdatedAt === 'string') ? val.onlineUpdatedAt : "";
          loadedOnlineFilledAt = val.onlineFilledAt || [];
          if (!changes.activePreset) {
            activePreset = resolved;
          }
        } else {
          loadedSequence = null;
          loadedFileName = "";
          loadedMacroIsOnlineTemp = false;
          loadedOnlineUpdatedAt = "";
          activePreset = "";
        }
      } else {
        loadedSequence = null;
        loadedFileName = "";
        loadedMacroIsOnlineTemp = false;
        loadedOnlineUpdatedAt = "";
        if (!changes.activePreset) {
          activePreset = "";
        }
        if (!changes.headerMeta) {
          headerMeta = [];
        }
      }
      dirty = true;
    }
    if (changes.macrosByPreset) {
      const val = changes.macrosByPreset.newValue;
      macrosByPreset = (val && typeof val === 'object') ? { ...val } : {};
    }
    if (changes.typingSpeedMs) {
      typingSpeedMs = FIXED_TYPING_SPEED_MS;
    }
    if (changes.rowCount) {
      rowCount = sanitizeRowCount(changes.rowCount.newValue);
      dirty = true;
    }
    if (changes.allowOutsideShift) {
      allowOutsideShift = changes.allowOutsideShift.newValue === true;
      dirty = true;
    }
    if (changes.activePreset) {
      activePreset = changes.activePreset.newValue || "";
      dirty = true;
    }
    if (changes.headerMeta) {
      headerMeta = Array.isArray(changes.headerMeta.newValue) ? changes.headerMeta.newValue : [];
      dirty = true;
    }
    if (changes.macroRunning) {
      storedMacroRunning = Boolean(changes.macroRunning.newValue);
      isMacroRunning = storedMacroRunning;
      dirty = true;
    }

    if (dirty) {
      updateUIState();
      syncPopupOnlineLiveSyncState(Boolean(changes.onlineDbAdminMode && changes.onlineDbAdminMode.newValue));
    }
  } finally {
    isSyncingFromStorage = false;
  }
});

window.addEventListener('beforeunload', () => {
  if (onlinePopupLiveSync) {
    onlinePopupLiveSync.stop();
  }
});

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme, true);
  });
}

function openClearConfirmModal() {
  if (!clearConfirmModal || isMacroRunning || !loadedSequence || loadedSequence.length === 0) return;
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    try {
      document.activeElement.blur();
    } catch (e) {}
  }
  if (clearConfirmFileName) {
    clearConfirmFileName.textContent = loadedFileName || 'macro.pmr';
  }
  clearConfirmModal.hidden = false;
}

function closeClearConfirmModal() {
  if (!clearConfirmModal) return;
  clearConfirmModal.hidden = true;
}

async function performClearLoadedFile() {
  closeClearConfirmModal();
  loadedSequence = null;
  loadedFileName = "";
  loadedMacroIsOnlineTemp = false;
  loadedOnlineUpdatedAt = "";
  activePreset = "";
  headerMeta = [];
  hidePopupInlineAlert();
  syncPopupOnlineLiveSyncState(false);
  try {
    await chrome.storage.local.remove(['savedMacro', 'activePreset', 'headerMeta', 'fileSourceType']);
    await chrome.storage.local.set({ onlineDbAdminMode: false });
  } catch (e) {}
  updateUIState();
}

if (clearFileBtn) {
  clearFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openClearConfirmModal();
  });
}

if (confirmClearCancelBtn) {
  confirmClearCancelBtn.addEventListener('click', () => {
    closeClearConfirmModal();
  });
}

if (confirmClearOkBtn) {
  confirmClearOkBtn.addEventListener('click', () => {
    performClearLoadedFile();
  });
}

if (clearConfirmModal) {
  clearConfirmModal.addEventListener('click', (e) => {
    if (e.target === clearConfirmModal) {
      closeClearConfirmModal();
    }
  });
}

if (fileLabel) {
  fileLabel.addEventListener('click', (e) => {
    e.preventDefault();
    openImportMiniWindow();
  });

  fileLabel.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openImportMiniWindow();
    }
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    fileLabel.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!fileLabel.classList.contains('disabled')) {
        fileLabel.classList.add('is-dragover');
      }
    });
  });

  ['dragleave', 'dragend'].forEach((evtName) => {
    fileLabel.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      fileLabel.classList.remove('is-dragover');
    });
  });

  fileLabel.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileLabel.classList.remove('is-dragover');
    if (fileLabel.classList.contains('disabled')) return;
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    handleDroppedFile(file);
  });
}

async function commitRowCount(nextVal) {
  if (isSyncingFromStorage) return;
  rowCount = sanitizeRowCount(nextVal);
  syncRowCountStepper();
  await chrome.storage.local.set({ rowCount });
}

if (rowDecBtn) {
  rowDecBtn.addEventListener('click', () => {
    commitRowCount(rowCount - 1);
  });
}

if (rowIncBtn) {
  rowIncBtn.addEventListener('click', () => {
    commitRowCount(rowCount + 1);
  });
}

if (rowCountInput) {
  rowCountInput.addEventListener('change', () => {
    commitRowCount(rowCountInput.value);
  });
  rowCountInput.addEventListener('blur', () => {
    commitRowCount(rowCountInput.value);
  });
}

if (loadOnlineBtn) {
  loadOnlineBtn.addEventListener('click', loadOnlineDataForActiveTab);
}

if (outsideShiftToggle) {
  outsideShiftToggle.addEventListener('change', async () => {
    allowOutsideShift = outsideShiftToggle.checked;
    syncOutsideShiftToggle();
    await chrome.storage.local.set({ allowOutsideShift });
  });
}

if (openSettingsBtn) {
  openSettingsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    window.close();
  });
}

if (toggleBtn) {
  toggleBtn.addEventListener('click', async () => {
    if (isStartingPlayback) return;
    if (!isMacroRunning && (!loadedSequence || loadedSequence.length === 0)) return;

    if (rowCountInput && !loadedMacroIsOnlineTemp) {
      rowCount = sanitizeRowCount(rowCountInput.value);
      syncRowCountStepper();
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || isRestrictedBrowserUrl(tab.url)) {
      showPopupInlineAlert("Pindah dulu ke tab web logsheet DILOC, lalu tekan Play!", "warn");
      return;
    }

    hidePopupInlineAlert();

    if (isMacroRunning) {
      isMacroRunning = false;
      storedMacroRunning = false;
      await chrome.storage.local.set({ macroRunning: false });
      await safeSendTabMessage(tab.id, { action: "STOP_MACRO" }, tab.url);
      updateUIState();
      syncPopupOnlineLiveSyncState(false);
      return;
    }

    isStartingPlayback = true;
    syncPopupOnlineLiveSyncState(false);

    try {
      const tabStatus = await queryActiveTabStatus(tab);
      if (tabStatus) {
        activeTabContext = tabStatus;
      }
      const webOp = getEffectiveWebOperator();

      const preCheckCells = groupSequenceIntoCells(loadedSequence);
      const preCheckOp = getResolvedFileOperator(preCheckCells);
      if (!preCheckOp || !webOp || webOp !== preCheckOp) {
        updateUIState();
        showPopupInlineAlert(
          preCheckOp
            ? `Tab aktif (${webOp ? PRESET_SHORT_LABELS[webOp] : 'Non-DILOC'}) tidak cocok dengan ${PRESET_SHORT_LABELS[preCheckOp]}.`
            : 'Data file tidak sesuai standar operator.',
          'warn'
        );
        return;
      }

      let onlineFetchFailed = false;
      if (onlineDbAdminMode && loadedMacroIsOnlineTemp && typeof syncOnlineDbOperatorUpdateToStorage === 'function') {
        const prePlayRes = await syncOnlineDbOperatorUpdateToStorage(preCheckOp, {
          forcePrePlay: true,
          timeoutMs: 3200
        });
        onlineFetchFailed = !(prePlayRes && prePlayRes.ok);
        if (prePlayRes && prePlayRes.ok && prePlayRes.updated && prePlayRes.savedMacro && Array.isArray(prePlayRes.savedMacro.sequence)) {
          loadedSequence = prePlayRes.savedMacro.sequence;
          loadedFileName = prePlayRes.savedMacro.fileName || loadedFileName;
          loadedOnlineUpdatedAt = prePlayRes.savedMacro.onlineUpdatedAt || loadedOnlineUpdatedAt;
          loadedOnlineFilledAt = prePlayRes.savedMacro.onlineFilledAt || [];
          if (Array.isArray(prePlayRes.headerMeta) && prePlayRes.headerMeta.length > 0) {
            headerMeta = prePlayRes.headerMeta;
          }
          updateUIState();
        }
      }

      const latest = await chrome.storage.local.get(['activePreset']);

      const cells = groupSequenceIntoCells(loadedSequence);
      const latestPreset = (latest.activePreset && PRESET_SHORT_LABELS[latest.activePreset])
        ? latest.activePreset
        : activePreset;
      activePreset = latestPreset;
      const fileOp = getResolvedFileOperator(cells);

      if (!fileOp || !webOp || webOp !== fileOp) {
        updateUIState();
        showPopupInlineAlert(
          fileOp
            ? `Tab aktif (${webOp ? PRESET_SHORT_LABELS[webOp] : 'Non-DILOC'}) tidak cocok dengan ${PRESET_SHORT_LABELS[fileOp]}.`
            : 'Data file tidak sesuai standar operator.',
          'warn'
        );
        return;
      }

      const activeRowCount = getEffectiveRowCount();
      const rowValues = cells.map(cell => cell.rawValue);
      const rowsPayload = Array.from({ length: activeRowCount }, () => rowValues);
      const onlineAge = loadedMacroIsOnlineTemp ? describeOnlineDataAge(loadedOnlineUpdatedAt) : null;
      await chrome.storage.local.set({ rowCount, typingSpeedMs: FIXED_TYPING_SPEED_MS });

      const sourceLabel = `${loadedFileName || PRESET_SHORT_LABELS[fileOp]} (${cells.length} data)`;

      const dispatchRes = await safeSendTabMessage(tab.id, {
        action: "START_MACRO",
        rows: rowsPayload,
        rowCount: activeRowCount,
        allowOutsideShift,
        activePreset: fileOp,
        fileName: loadedFileName,
        sourceLabel,
        expectedCellCount: cells.length,
        isOnlineDbTemp: Boolean(loadedMacroIsOnlineTemp),
        onlineData: onlineAge
          ? { ageText: onlineAge.text, isStale: onlineAge.isStale, fetchFailed: onlineFetchFailed, oldColumns: getOldOnlineColumns(loadedOnlineFilledAt) }
          : null
      }, tab.url);

      if (!dispatchRes) {
        updateUIState();
        showPopupInlineAlert("Tab target belum siap menerima perintah. Muat ulang halaman lalu coba lagi.", "warn");
        return;
      }

      isMacroRunning = true;
      storedMacroRunning = true;
      updateUIState();
      setTimeout(() => window.close(), 70);
    } finally {
      isStartingPlayback = false;
      syncPopupOnlineLiveSyncState(false);
    }
  });
}
