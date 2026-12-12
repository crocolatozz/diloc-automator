const dropZone = document.getElementById('dropZone');
const importFileInput = document.getElementById('importFileInput');
const importStatus = document.getElementById('importStatus');
const robotLogoBtn = document.getElementById('robotLogoBtn');
const importBadge = document.getElementById('importBadge');
const onlineDbPanel = document.getElementById('onlineDbPanel');
const onlineOpGrid = document.getElementById('onlineOpGrid');
const selectOnlineSaveBtn = document.getElementById('selectOnlineSaveBtn');
const exitOnlineDbBtn = document.getElementById('exitOnlineDbBtn');

const ROBOT_UNLOCK_REQUIRED_CLICKS = 5;
const ROBOT_UNLOCK_MAX_GAP_MS = 1000;
const ONLINE_OPERATOR_KEYS = ['operator1', 'operator2', 'operator3'];
const ONLINE_CATALOG_SYNC_INTERVAL_MS = 4500;

let unlockClickCount = 0;
let lastUnlockClickAt = 0;
let isOnlineDbMode = false;
let isOnlineDbLoading = false;
let isApplyingOnlineSave = false;
let isMacroRunning = false;
let selectedOnlineOp = '';
let onlineCatalogByOp = {};
let onlineCatalogLiveSync = null;

function setImportStatus(iconName, iconClass, text, tone) {
  if (!importStatus) return;
  importStatus.classList.remove('is-ok', 'is-warn', 'is-error');
  if (tone === 'ok') importStatus.classList.add('is-ok');
  if (tone === 'warn') importStatus.classList.add('is-warn');
  if (tone === 'error') importStatus.classList.add('is-error');

  importStatus.innerHTML = '';
  if (iconName) {
    importStatus.insertAdjacentHTML('beforeend', renderIcon(iconName, { className: iconClass || '', size: 14 }));
  }
  const span = document.createElement('span');
  span.textContent = text;
  importStatus.appendChild(span);
}

function getOperatorDisplayLabel(opKey) {
  if (opKey === 'operator2') return 'OPERATOR 2';
  if (opKey === 'operator3') return 'OPERATOR 3';
  return 'OPERATOR 1';
}

function updateOnlineDbActionButtonState() {
  if (!selectOnlineSaveBtn) return;
  selectOnlineSaveBtn.disabled = Boolean(isOnlineDbLoading || isApplyingOnlineSave);
}

function ensureImportLiveSyncController() {
  if (!onlineCatalogLiveSync && typeof createOnlineDbLiveSyncController === 'function') {
    onlineCatalogLiveSync = createOnlineDbLiveSyncController({
      intervalMs: ONLINE_CATALOG_SYNC_INTERVAL_MS,
      getContext: () => ({
        active: Boolean(isOnlineDbMode),
        paused: Boolean(isOnlineDbLoading || isApplyingOnlineSave || isMacroRunning)
      }),
      onTick: () => refreshOnlineDbCatalogInBackground()
    });
  }
  return onlineCatalogLiveSync;
}

function syncImportLiveSyncState() {
  const ctrl = ensureImportLiveSyncController();
  if (!ctrl) return;
  ctrl.syncState(
    Boolean(isOnlineDbMode),
    Boolean(isOnlineDbLoading || isApplyingOnlineSave || isMacroRunning),
    false
  );
}

function buildCatalogSignature(byOp) {
  return ONLINE_OPERATOR_KEYS.map((key) => {
    const e = byOp && byOp[key];
    if (!e) return `${key}:none`;
    return [
      key,
      e.hasData ? '1' : '0',
      e.networkError ? 'err' : 'ok',
      e.fingerprint || '',
      e.updatedAt || '',
      String(e.totalCells || 0),
      String(e.expectedCount || 0)
    ].join(':');
  }).join('|');
}

function renderOnlineOperatorCards() {
  if (!onlineOpGrid) return;
  const cardButtons = onlineOpGrid.querySelectorAll('.online-op-card');

  cardButtons.forEach((btn) => {
    const opKey = btn.dataset.opKey || '';
    const entry = onlineCatalogByOp[opKey] || null;
    const metaEl = btn.querySelector('.online-op-meta');
    const nameEl = btn.querySelector('.online-op-name');
    const opLabel = getOperatorDisplayLabel(opKey);
    if (nameEl) {
      nameEl.textContent = opLabel;
    }

    if (isOnlineDbLoading) {
      btn.disabled = true;
      btn.classList.add('is-muted');
      btn.classList.remove('is-selected', 'is-incomplete');
      btn.setAttribute('aria-pressed', 'false');
      btn.title = `${opLabel} — Memuat data ONLINE DB...`;
      if (metaEl) metaEl.textContent = 'Memuat...';
      return;
    }

    const isAvailable = Boolean(entry && entry.hasData && !entry.disabled && entry.payload);
    const isIncomplete = Boolean(isAvailable && entry.isIncomplete);
    const isSelected = Boolean(isAvailable && selectedOnlineOp === opKey);

    btn.disabled = !isAvailable;
    btn.classList.toggle('is-muted', !isAvailable);
    btn.classList.toggle('is-incomplete', isIncomplete);
    btn.classList.toggle('is-selected', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));

    let detailText = '';
    if (!entry || entry.networkError) {
      detailText = 'Tidak terhubung';
      btn.title = `${opLabel} — Gagal terhubung ke ONLINE DB`;
    } else if (!isAvailable) {
      detailText = 'Kosong';
      btn.title = `${opLabel} — Kosong / belum ada data di ONLINE DB`;
    } else {
      if (entry.expectedCount > 0 && entry.totalCells !== entry.expectedCount) {
        detailText = `${entry.totalCells}/${entry.expectedCount} data`;
      } else if (entry.emptyCellCount > 0) {
        detailText = `${entry.totalCells} data · ${entry.emptyCellCount} kosong`;
      } else {
        detailText = `${entry.totalCells} data`;
      }
      const wibTs = typeof formatWibTimestamp === 'function'
        ? formatWibTimestamp(entry.updatedAt, '')
        : '';
      const filePart = entry.fileName ? ` — ${entry.fileName}` : '';
      btn.title = wibTs
        ? `${opLabel}${filePart} (${detailText}) · Diperbarui: ${wibTs}`
        : `${opLabel}${filePart} (${detailText})`;
    }

    if (metaEl) {
      metaEl.textContent = detailText;
    }
  });

  updateOnlineDbActionButtonState();
}

function applyImportModeUI(onlineMode) {
  isOnlineDbMode = Boolean(onlineMode);

  if (importBadge) {
    importBadge.textContent = isOnlineDbMode ? 'ONLINE DB' : '.PMR / .JSON';
    importBadge.classList.toggle('is-online-db', isOnlineDbMode);
  }
  if (dropZone) {
    dropZone.hidden = isOnlineDbMode;
  }
  if (onlineDbPanel) {
    onlineDbPanel.hidden = !isOnlineDbMode;
  }
}

async function refreshOnlineDbCatalogInBackground() {
  if (!isOnlineDbMode || isOnlineDbLoading || isApplyingOnlineSave || isMacroRunning) return;
  try {
    const counts = await getStandardOperatorCountsFromStorage();
    const catalog = await fetchOnlineDbOperatorCatalog(counts, { timeoutMs: 3200 });
    if (!isOnlineDbMode || isOnlineDbLoading || isApplyingOnlineSave || isMacroRunning) return;

    const nextByOp = (catalog && catalog.byOperator) ? catalog.byOperator : {};
    const prevSig = buildCatalogSignature(onlineCatalogByOp);
    const nextSig = buildCatalogSignature(nextByOp);
    if (prevSig === nextSig) return;

    onlineCatalogByOp = nextByOp;
    if (selectedOnlineOp && (!onlineCatalogByOp[selectedOnlineOp] || !onlineCatalogByOp[selectedOnlineOp].hasData)) {
      selectedOnlineOp = '';
    }
    renderOnlineOperatorCards();

    if (selectedOnlineOp && onlineCatalogByOp[selectedOnlineOp]) {
      const sel = onlineCatalogByOp[selectedOnlineOp];
      const warnSuffix = sel.isIncomplete ? ' (data belum lengkap)' : '';
      setImportStatus(
        sel.isIncomplete ? 'warn' : 'info',
        sel.isIncomplete ? 'icon-amber' : 'icon-sky',
        `${getOperatorDisplayLabel(selectedOnlineOp)} diperbarui otomatis (${sel.totalCells} data${warnSuffix})`,
        sel.isIncomplete ? 'warn' : ''
      );
    }
  } catch (e) {}
}

async function loadOnlineDbCatalog(preselectedOp = '') {
  isOnlineDbLoading = true;
  syncImportLiveSyncState();
  renderOnlineOperatorCards();
  setImportStatus('loader', 'icon-sky', 'Mengambil data OPERATOR 1–3 dari ONLINE DB...', '');

  try {
    let counts = await getStandardOperatorCountsFromStorage();
    const hasAnyCounts = Number(counts.operator1) > 0 || Number(counts.operator2) > 0 || Number(counts.operator3) > 0;
    if (!hasAnyCounts && typeof syncMasterParametersFromFirestore === 'function') {
      const masterRes = await syncMasterParametersFromFirestore();
      if (masterRes && masterRes.counts) {
        counts = masterRes.counts;
      }
    }

    const catalog = await fetchOnlineDbOperatorCatalog(counts);
    onlineCatalogByOp = (catalog && catalog.byOperator) ? catalog.byOperator : {};
    isOnlineDbLoading = false;

    if (preselectedOp && onlineCatalogByOp[preselectedOp] && onlineCatalogByOp[preselectedOp].hasData) {
      selectedOnlineOp = preselectedOp;
    } else if (selectedOnlineOp && (!onlineCatalogByOp[selectedOnlineOp] || !onlineCatalogByOp[selectedOnlineOp].hasData)) {
      selectedOnlineOp = '';
    }

    renderOnlineOperatorCards();

    const availableCount = ONLINE_OPERATOR_KEYS.filter(k => onlineCatalogByOp[k] && onlineCatalogByOp[k].hasData).length;
    if (!catalog.ok && availableCount === 0) {
      setImportStatus('xCircle', 'icon-rose', `Gagal terhubung ke ONLINE DB (${catalog.error || 'cek koneksi'})`, 'error');
      return;
    }

    if (availableCount === 0) {
      setImportStatus('warn', 'icon-amber', 'Semua dokumen OPERATOR 1–3 di ONLINE DB masih kosong', 'warn');
      return;
    }

    if (selectedOnlineOp && onlineCatalogByOp[selectedOnlineOp]) {
      const sel = onlineCatalogByOp[selectedOnlineOp];
      const warnSuffix = sel.isIncomplete ? ' (data belum lengkap)' : '';
      setImportStatus(
        sel.isIncomplete ? 'warn' : 'info',
        sel.isIncomplete ? 'icon-amber' : 'icon-sky',
        `${getOperatorDisplayLabel(selectedOnlineOp)} dipilih (${sel.totalCells} data${warnSuffix})`,
        sel.isIncomplete ? 'warn' : ''
      );
    } else {
      setImportStatus('info', 'icon-sky', 'Klik salah satu Operator aktif, lalu tekan tombol pilih di bawah', '');
    }
  } catch (err) {
    isOnlineDbLoading = false;
    onlineCatalogByOp = {};
    renderOnlineOperatorCards();
    setImportStatus('xCircle', 'icon-rose', 'Gagal memuat daftar file ONLINE DB dari Firestore', 'error');
  } finally {
    syncImportLiveSyncState();
  }
}

async function activateOnlineDbAdminMode(preselectedOp = '') {
  applyImportModeUI(true);
  try {
    await chrome.storage.local.set({ onlineDbAdminMode: true });
  } catch (e) {}
  await loadOnlineDbCatalog(preselectedOp);
}

async function exitOnlineDbMode(e) {
  if (e && typeof e.stopPropagation === 'function') {
    e.stopPropagation();
  }
  if (onlineCatalogLiveSync) {
    onlineCatalogLiveSync.stop();
  }
  selectedOnlineOp = '';
  onlineCatalogByOp = {};
  unlockClickCount = 0;
  lastUnlockClickAt = 0;
  isOnlineDbLoading = false;
  isApplyingOnlineSave = false;
  applyImportModeUI(false);
  setImportStatus('', '', 'Pilih file .pmr / .json dari komputer Anda', '');
  try {
    await chrome.storage.local.set({ onlineDbAdminMode: false });
  } catch (err) {}
}

async function handleSelectOnlineSaveConfirm() {
  if (isOnlineDbLoading || isApplyingOnlineSave) return;

  if (!selectedOnlineOp) {
    setImportStatus('warn', 'icon-amber', 'Pilih salah satu kotak Operator (1–3) yang aktif terlebih dahulu', 'warn');
    return;
  }

  const entry = onlineCatalogByOp[selectedOnlineOp];
  if (!entry || !entry.hasData || entry.disabled || !entry.payload) {
    setImportStatus('warn', 'icon-amber', `${getOperatorDisplayLabel(selectedOnlineOp)} kosong atau tidak tersedia`, 'warn');
    return;
  }

  isApplyingOnlineSave = true;
  syncImportLiveSyncState();
  updateOnlineDbActionButtonState();

  try {
    const fileName = entry.fileName || `${getOperatorDisplayLabel(selectedOnlineOp)}.json`;
    const result = await persistImportedMacroFile(fileName, entry.payload, {
      isOnlineDbTemp: true,
      forcedOperatorKey: selectedOnlineOp,
      onlineUpdatedAt: entry.updatedAt || '',
      onlineSyncFingerprint: entry.fingerprint || ''
    });

    if (onlineCatalogLiveSync) {
      onlineCatalogLiveSync.stop();
    }

    const comp = result.completeness || {};
    if (comp.isIncomplete) {
      const detail = comp.expectedCount > 0 && result.totalCells !== comp.expectedCount
        ? `${result.totalCells}/${comp.expectedCount} kolom`
        : `${comp.emptyCellCount} sel kosong`;
      setImportStatus(
        'warn',
        'icon-amber',
        `${fileName} dimuat (${detail}). Menutup jendela...`,
        'warn'
      );
    } else {
      setImportStatus(
        'checkCircle',
        'icon-emerald',
        `${fileName} dimuat (${result.totalCells} data). Menutup jendela...`,
        'ok'
      );
    }

    setTimeout(() => {
      window.close();
    }, comp.isIncomplete ? 380 : 180);
  } catch (err) {
    const msg = (err && err.message) ? err.message : 'Gagal memuat file save dari ONLINE DB';
    setImportStatus('xCircle', 'icon-rose', msg, 'error');
  } finally {
    isApplyingOnlineSave = false;
    updateOnlineDbActionButtonState();
    syncImportLiveSyncState();
  }
}

function handleRobotLogoSecretClick() {
  const now = Date.now();
  if (lastUnlockClickAt > 0 && (now - lastUnlockClickAt) <= ROBOT_UNLOCK_MAX_GAP_MS) {
    unlockClickCount += 1;
  } else {
    unlockClickCount = 1;
  }
  lastUnlockClickAt = now;

  if (unlockClickCount >= ROBOT_UNLOCK_REQUIRED_CLICKS) {
    unlockClickCount = 0;
    lastUnlockClickAt = 0;
    if (!isOnlineDbMode) {
      activateOnlineDbAdminMode(selectedOnlineOp);
    } else if (!isOnlineDbLoading) {
      loadOnlineDbCatalog(selectedOnlineOp);
    }
  }
}

function handleSelectedFile(file) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const rawData = JSON.parse(event.target.result);
      const result = await persistImportedMacroFile(file.name, rawData);
      const restoredCount = Array.isArray(result.selectedCellIndices) ? result.selectedCellIndices.length : 0;
      const presetNote = result.isNativePreset && restoredCount > 0
        ? ` + ${restoredCount} centang`
        : '';
      setImportStatus(
        'checkCircle',
        'icon-emerald',
        `${file.name} dimuat (${result.totalCells} data${presetNote}). Menutup jendela...`,
        'ok'
      );
      setTimeout(() => {
        window.close();
      }, 160);
    } catch (err) {
      let msg = err && err.code === 'STRICT_OPERATOR_MISMATCH' && err.message
        ? err.message
        : '';
      if (!msg) {
        const standardCounts = await getStandardOperatorCountsFromStorage();
        msg = formatRejectedFileMessage(0, standardCounts);
      }
      setImportStatus('xCircle', 'icon-rose', msg, 'error');
    } finally {
      if (importFileInput) importFileInput.value = '';
    }
  };
  reader.onerror = async () => {
    const standardCounts = await getStandardOperatorCountsFromStorage();
    setImportStatus('xCircle', 'icon-rose', formatRejectedFileMessage(0, standardCounts), 'error');
    if (importFileInput) importFileInput.value = '';
  };
  reader.readAsText(file);
}

document.addEventListener('DOMContentLoaded', async () => {
  hydrateDataIcons();

  try {
    const data = await chrome.storage.local.get(['onlineDbAdminMode', 'savedMacro', 'activePreset', 'macroRunning']);
    isMacroRunning = Boolean(data && data.macroRunning);
    if (data && data.onlineDbAdminMode === true) {
      const preOp = (data.savedMacro && data.savedMacro.isOnlineDbTemp && data.savedMacro.onlineDbOperator)
        ? data.savedMacro.onlineDbOperator
        : ((data.activePreset && ONLINE_OPERATOR_KEYS.includes(data.activePreset)) ? data.activePreset : '');
      applyImportModeUI(true);
      await loadOnlineDbCatalog(preOp);
      return;
    }
  } catch (e) {}

  applyImportModeUI(false);
  syncImportLiveSyncState();
});

if (chrome.storage && chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === 'function') {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.macroRunning) {
      isMacroRunning = Boolean(changes.macroRunning.newValue);
      syncImportLiveSyncState();
    }
    if (changes.onlineDbAdminMode) {
      const nextAdmin = Boolean(changes.onlineDbAdminMode.newValue);
      if (!nextAdmin && isOnlineDbMode) {
        if (onlineCatalogLiveSync) onlineCatalogLiveSync.stop();
        selectedOnlineOp = '';
        onlineCatalogByOp = {};
        applyImportModeUI(false);
        setImportStatus('', '', 'Pilih file .pmr / .json dari komputer Anda', '');
      }
    }
    if (changes.savedMacro && !changes.savedMacro.newValue && !isOnlineDbMode) {
      setImportStatus('', '', 'Pilih file .pmr / .json dari komputer Anda', '');
    }
  });
}

window.addEventListener('beforeunload', () => {
  if (onlineCatalogLiveSync) {
    onlineCatalogLiveSync.stop();
  }
});

if (robotLogoBtn) {
  robotLogoBtn.addEventListener('click', handleRobotLogoSecretClick);
}

if (exitOnlineDbBtn) {
  exitOnlineDbBtn.addEventListener('click', exitOnlineDbMode);
}

if (onlineOpGrid) {
  onlineOpGrid.addEventListener('click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.online-op-card') : null;
    if (!card || card.disabled) return;
    const opKey = card.dataset.opKey || '';
    const entry = onlineCatalogByOp[opKey];
    if (!entry || !entry.hasData || entry.disabled) return;

    selectedOnlineOp = opKey;
    renderOnlineOperatorCards();

    if (entry.isIncomplete) {
      const detail = entry.expectedCount > 0 && entry.totalCells !== entry.expectedCount
        ? `${entry.totalCells}/${entry.expectedCount} data`
        : `${entry.totalCells} data · ${entry.emptyCellCount} sel kosong`;
      setImportStatus(
        'warn',
        'icon-amber',
        `${getOperatorDisplayLabel(opKey)} dipilih (${detail}). Klik tombol di bawah untuk memuat`,
        'warn'
      );
    } else {
      setImportStatus(
        'info',
        'icon-sky',
        `${getOperatorDisplayLabel(opKey)} dipilih (${entry.totalCells} data). Klik tombol di bawah untuk memuat`,
        ''
      );
    }
  });
}

if (selectOnlineSaveBtn) {
  selectOnlineSaveBtn.addEventListener('click', handleSelectOnlineSaveConfirm);
}

if (importFileInput) {
  importFileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    handleSelectedFile(file);
  });
}

if (dropZone) {
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (importFileInput) importFileInput.click();
    }
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    dropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'dragend'].forEach((evtName) => {
    dropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('is-dragover');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('is-dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    handleSelectedFile(file);
  });
}
