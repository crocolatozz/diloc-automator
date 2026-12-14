(function (global) {
  'use strict';

  const sims = global.__WORKBENCH_SIMS__;
  const EXT_FOLDER = 'diloc-automator';
  const EXT_ID = 'mock-ext-' + EXT_FOLDER;

  const OPERATOR_COLUMN_COUNTS = {
    operator1: 167,
    operator2: 51,
    operator3: 44
  };

  const DILOC_URLS = {
    operator1: 'https://diloc.local/elogsheet/160',
    operator2: 'https://diloc.local/elogsheet/161',
    operator3: 'https://diloc.local/elogsheet/162'
  };

  const SELECT_PARAM_INDICES = {
    operator1: [7, 8, 21, 78, 145, 147],
    operator2: [25, 36],
    operator3: [2, 16, 26, 30, 42]
  };

  const SVG_GLOBE =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"></circle>' +
      '<line x1="2" y1="12" x2="22" y2="12"></line>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>' +
    '</svg>';

  const SVG_EXT =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>' +
    '</svg>';

  const SVG_NEWTAB =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="3" width="18" height="18" rx="3"></rect>' +
      '<line x1="12" y1="8" x2="12" y2="16"></line>' +
      '<line x1="8" y1="12" x2="16" y2="12"></line>' +
    '</svg>';

  const state = {
    manifest: null,
    tabs: [],
    activeTabId: null,
    nextTabId: 1,

    popupOpen: false,
    popupOpenGuardUntil: 0,
    filePickerGuardUntil: 0,
    popupResizeObserver: null,
    popupAutoLoaded: false,
    popupLoadSeq: 0,
    manifestLoadSeq: 0,

    devtoolsOpen: true,
    inspectorTab: 'console',
    activeDragCleanup: null,
    logs: [],
    presetCache: {},
    presetCacheSource: {},
    mountedDummy: null,

    miniWindows: new Map(),
    nextMiniWinId: 100,
    nextMiniWinZ: 9010,

    swFrame: null,

    runtimeListeners: new Set(),
    storageListeners: new Set(),
    tabActivatedListeners: new Set(),
    tabUpdatedListeners: new Set(),
    tabRemovedListeners: new Set(),
    windowRemovedListeners: new Set(),
    alarmListeners: new Set(),
    notificationClickListeners: new Set(),
    contextMenuListeners: new Set(),

    alarmsMap: new Map(),
    contextMenusMap: new Map(),

    actionState: {
      badgeText: '',
      badgeColor: '#ef4444',
      title: 'DILOC Automator',
      popup: 'popup.html'
    }
  };

  function getEl(id) {
    return document.getElementById(id);
  }

  function formatTimeHms(date) {
    const d = date instanceof Date ? date : new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return hh + ':' + mm + ':' + ss;
  }

  function formatWibTimestamp(date) {
    const d = date instanceof Date ? date : new Date();
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      const map = {};
      for (let i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      return map.day + '/' + map.month + '/' + map.year + ' ' + map.hour + ':' + map.minute + ' WIB';
    } catch (err) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const yy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return dd + '/' + mo + '/' + yy + ' ' + hh + ':' + mi + ' WIB';
    }
  }

  function safeStringify(value) {
    if (value === undefined) return '';
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value, null, 2);
    } catch (err) {
      return String(value);
    }
  }

  function copyTextSafe(text, triggerBtn) {
    const raw = String(text == null ? '' : text);
    const markCopied = function () {
      if (!triggerBtn) return;
      const orig = triggerBtn.dataset.origLabel || triggerBtn.textContent;
      triggerBtn.dataset.origLabel = orig;
      triggerBtn.textContent = 'Copied!';
      triggerBtn.classList.add('is-copied');
      setTimeout(function () {
        if (triggerBtn.isConnected) {
          triggerBtn.textContent = orig;
          triggerBtn.classList.remove('is-copied');
        }
      }, 1400);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && global.isSecureContext) {
      return navigator.clipboard.writeText(raw).then(function () {
        markCopied();
        return true;
      }).catch(function () {
        return fallbackCopy(raw, markCopied);
      });
    }
    return Promise.resolve(fallbackCopy(raw, markCopied));
  }

  function fallbackCopy(raw, onSuccess) {
    try {
      const ta = document.createElement('textarea');
      ta.value = raw;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok && typeof onSuccess === 'function') {
        onSuccess();
      }
      return ok;
    } catch (err) {
      return false;
    }
  }

  function addLog(category, source, summary, payload) {
    const now = new Date();
    const entry = {
      id: Date.now() + '-' + Math.random().toString(16).slice(2, 7),
      time: formatTimeHms(now),
      wib: formatWibTimestamp(now),
      category: String(category || 'message'),
      source: String(source || 'workbench'),
      summary: String(summary || ''),
      payloadText: payload !== undefined ? safeStringify(payload) : ''
    };
    state.logs.unshift(entry);
    if (state.logs.length > 250) {
      state.logs.length = 250;
    }
    renderLogs();
  }

  function getLogLevelClass(cat) {
    switch (cat) {
      case 'storage': return 'level-storage';
      case 'tabs': return 'level-tabs';
      case 'alarms': return 'level-alarms';
      case 'asset': return 'level-asset';
      case 'warn': return 'level-warn';
      case 'error': return 'level-error';
      default: return 'level-message';
    }
  }

  function renderLogs() {
    const elCount = getEl('console-count');
    const elEmpty = getEl('log-empty');
    const elList = getEl('log-list');
    if (elCount) {
      elCount.textContent = String(state.logs.length) + ' event';
    }
    if (!elList || !elEmpty) return;

    if (state.logs.length === 0) {
      elEmpty.style.display = 'block';
      elList.replaceChildren();
      return;
    }

    elEmpty.style.display = 'none';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < state.logs.length; i++) {
      const item = state.logs[i];
      const row = document.createElement('div');
      row.className = 'log-entry';

      const metaCol = document.createElement('div');
      metaCol.className = 'log-meta-col';

      const timeEl = document.createElement('span');
      timeEl.className = 'log-time';
      timeEl.title = item.wib;
      timeEl.textContent = item.time;

      const lvlEl = document.createElement('span');
      lvlEl.className = 'log-level ' + getLogLevelClass(item.category);
      lvlEl.textContent = item.source;

      metaCol.appendChild(timeEl);
      metaCol.appendChild(lvlEl);

      const contentEl = document.createElement('div');
      contentEl.className = 'log-content';

      const sumEl = document.createElement('div');
      sumEl.className = 'log-summary';
      sumEl.textContent = item.summary;
      contentEl.appendChild(sumEl);

      if (item.payloadText) {
        const wrap = document.createElement('div');
        wrap.className = 'log-payload-wrap';

        const pre = document.createElement('pre');
        pre.className = 'log-payload';
        pre.textContent = item.payloadText;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'log-copy-btn';
        copyBtn.textContent = 'Copy';
        copyBtn.dataset.logIndex = String(i);

        wrap.appendChild(pre);
        wrap.appendChild(copyBtn);
        contentEl.appendChild(wrap);
      }

      row.appendChild(metaCol);
      row.appendChild(contentEl);
      frag.appendChild(row);
    }

    elList.replaceChildren(frag);
  }

  // Storage Engine (localStorage-backed per area)
  function getStorageKey(folder, area) {
    return 'chrome_ext_sim::' + folder + '::' + (area || 'local');
  }

  function readStorageMap(folder, area) {
    try {
      const raw = global.localStorage.getItem(getStorageKey(folder, area));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function writeStorageMap(folder, map, area) {
    try {
      global.localStorage.setItem(getStorageKey(folder, area), JSON.stringify(map));
    } catch (err) {
      addLog('error', 'storage.write', 'Gagal menyimpan mock storage: ' + err.message);
    }
  }

  function cloneVal(v) {
    if (v === undefined) return undefined;
    try {
      return JSON.parse(JSON.stringify(v));
    } catch (err) {
      return v;
    }
  }

  function isWindowAlive(win) {
    if (!win) return false;
    try {
      return Boolean(win.closed === false && win.document);
    } catch (err) {
      return false;
    }
  }

  function pruneDisconnectedListeners() {
    const pools = [
      state.runtimeListeners,
      state.storageListeners,
      state.tabActivatedListeners,
      state.tabUpdatedListeners,
      state.tabRemovedListeners,
      state.windowRemovedListeners,
      state.alarmListeners,
      state.notificationClickListeners,
      state.contextMenuListeners
    ];
    for (let i = 0; i < pools.length; i++) {
      const pool = pools[i];
      for (const entry of Array.from(pool)) {
        if (entry.win && !isWindowAlive(entry.win)) {
          pool.delete(entry);
        }
      }
    }
  }

  function pruneWindowListeners(targetWin) {
    if (!targetWin) return;
    const pools = [
      state.runtimeListeners,
      state.storageListeners,
      state.tabActivatedListeners,
      state.tabUpdatedListeners,
      state.tabRemovedListeners,
      state.windowRemovedListeners,
      state.alarmListeners,
      state.notificationClickListeners,
      state.contextMenuListeners
    ];
    for (let i = 0; i < pools.length; i++) {
      const pool = pools[i];
      for (const entry of Array.from(pool)) {
        if (entry.win === targetWin) {
          pool.delete(entry);
        }
      }
    }
  }

  // Broadcast storage.onChanged without silently deleting throwing listeners
  function broadcastStorageChange(folder, changes, areaName) {
    if (!changes || Object.keys(changes).length === 0) return;
    pruneDisconnectedListeners();
    const snapshot = Array.from(state.storageListeners);
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.folder !== folder) continue;
      if (entry.win && !isWindowAlive(entry.win)) {
        state.storageListeners.delete(entry);
        continue;
      }
      try {
        entry.fn(cloneVal(changes), areaName || 'local');
      } catch (err) {
        addLog('error', 'storage.onChanged', 'Listener error pada ' + (entry.contextType || 'context') + ': ' + (err && err.message ? err.message : String(err)));
      }
    }
    renderStorageInspector();
  }

  function renderStorageInspector() {
    const elSummary = getEl('state-summary-grid');
    const elContent = getEl('storage-inspector-content');
    if (!elSummary || !elContent) return;

    const store = readStorageMap(EXT_FOLDER, 'local');
    const keys = Object.keys(store);

    const activePreset = store.activePreset || 'operator1';
    const savedMacro = store.savedMacro && typeof store.savedMacro === 'object' ? store.savedMacro : null;
    const isRunning = Boolean(store.macroRunning);
    const randomMode = store.randomMode || 'off';
    const selectedByPreset = (store.selectedCellsByPreset && typeof store.selectedCellsByPreset === 'object')
      ? store.selectedCellsByPreset
      : {};
    const selectedCount = Array.isArray(selectedByPreset[activePreset])
      ? selectedByPreset[activePreset].length
      : (Array.isArray(store.selectedCellIndices) ? store.selectedCellIndices.length : 0);

    const cards = [
      { label: 'Active Preset', value: String(activePreset) },
      { label: 'Saved Macro', value: savedMacro ? (savedMacro.fileName + ' (' + (savedMacro.totalCells || 0) + ' sel)') : 'Kosong' },
      { label: 'Randomize / Selected', value: randomMode + ' · ' + selectedCount + ' sel' },
      { label: 'Status Eksekusi', value: isRunning ? 'RUNNING' : 'IDLE' }
    ];

    const cardFrag = document.createDocumentFragment();
    for (let i = 0; i < cards.length; i++) {
      const card = document.createElement('div');
      card.className = 'state-card';

      const lbl = document.createElement('div');
      lbl.className = 'state-card-label';
      lbl.textContent = cards[i].label;

      const val = document.createElement('div');
      val.className = 'state-card-value';
      val.textContent = cards[i].value;

      card.appendChild(lbl);
      card.appendChild(val);
      cardFrag.appendChild(card);
    }
    elSummary.replaceChildren(cardFrag);

    if (keys.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'log-empty';
      emptyEl.textContent = 'chrome.storage.local masih kosong.';
      elContent.replaceChildren(emptyEl);
      return;
    }

    const listWrap = document.createElement('div');
    listWrap.className = 'storage-inspector-list';

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const row = document.createElement('div');
      row.className = 'storage-row';

      const kEl = document.createElement('div');
      kEl.className = 'storage-key';
      kEl.textContent = k;

      const vEl = document.createElement('div');
      vEl.className = 'storage-val';
      const rawVal = store[k];
      let previewText = safeStringify(rawVal);
      if (k === 'savedMacro' && rawVal && Array.isArray(rawVal.sequence) && rawVal.sequence.length > 40) {
        previewText = safeStringify({
          fileName: rawVal.fileName,
          totalCells: rawVal.totalCells,
          operatorKey: rawVal.operatorKey,
          importedAt: rawVal.importedAt,
          sequenceLength: rawVal.sequence.length
        });
      } else if (previewText.length > 1600) {
        previewText = previewText.slice(0, 1600) + '\n... (' + previewText.length + ' chars)';
      }
      vEl.textContent = previewText;

      row.appendChild(kEl);
      row.appendChild(vEl);
      listWrap.appendChild(row);
    }

    elContent.replaceChildren(listWrap);
  }

  // Unified MV3 Message Dispatcher (NEVER stops on `return false`, never silently deletes throwing listeners)
  function dispatchMessageToListeners(options) {
    const opts = options || {};
    const pool = opts.pool || state.runtimeListeners;
    const message = opts.message;
    const sender = opts.sender || { id: EXT_ID };
    const filterFn = typeof opts.filter === 'function' ? opts.filter : function () { return true; };
    const onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : function () {};

    pruneDisconnectedListeners();

    const snapshot = Array.from(pool).filter(filterFn);
    let responseSent = false;
    let lastResponse = undefined;
    let asyncPendingCount = 0;
    let completedOnce = false;

    function maybeFinish() {
      if (completedOnce) return;
      if (asyncPendingCount === 0) {
        completedOnce = true;
        onComplete({
          matchedCount: snapshot.length,
          responseSent: responseSent,
          lastResponse: lastResponse
        });
      }
    }

    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.win && !isWindowAlive(entry.win)) {
        pool.delete(entry);
        continue;
      }

      let listenerSettled = false;
      let listenerMarkedAsync = false;

      const sendResponse = function (resp) {
        if (!responseSent) {
          responseSent = true;
          lastResponse = cloneVal(resp);
        }
        if (listenerMarkedAsync && !listenerSettled) {
          listenerSettled = true;
          asyncPendingCount = Math.max(0, asyncPendingCount - 1);
          maybeFinish();
        }
      };

      try {
        const ret = entry.fn(cloneVal(message), sender, sendResponse);
        if (ret === true && !listenerSettled) {
          listenerMarkedAsync = true;
          asyncPendingCount += 1;
        }
        // Notice: returning `false` or `undefined` simply continues to all remaining listeners!
      } catch (err) {
        addLog(
          'error',
          'runtime.onMessage',
          'Listener error pada ' + (entry.contextType || 'context') + ': ' + (err && err.message ? err.message : String(err))
        );
      }
    }

    if (asyncPendingCount > 0) {
      setTimeout(function () {
        if (!completedOnce) {
          completedOnce = true;
          onComplete({
            matchedCount: snapshot.length,
            responseSent: responseSent,
            lastResponse: lastResponse
          });
        }
      }, 4500);
    } else {
      maybeFinish();
    }

    return {
      matchedCount: snapshot.length,
      responseSent: responseSent,
      lastResponse: lastResponse
    };
  }

  // Browser Tab Engine
  function tabToChromeObject(tab, idx) {
    return {
      id: tab.id,
      index: typeof idx === 'number' ? idx : state.tabs.indexOf(tab),
      windowId: 1,
      active: tab.id === state.activeTabId,
      highlighted: tab.id === state.activeTabId,
      pinned: false,
      incognito: false,
      selected: tab.id === state.activeTabId,
      url: tab.url,
      title: tab.title,
      status: tab.status || 'complete',
      favIconUrl: tab.favIconUrl || ''
    };
  }

  function getActiveTab() {
    for (let i = 0; i < state.tabs.length; i++) {
      if (state.tabs[i].id === state.activeTabId) {
        return state.tabs[i];
      }
    }
    return state.tabs[0] || null;
  }

  function broadcastTabActivated(tab) {
    if (!tab) return;
    pruneDisconnectedListeners();
    const snapshot = Array.from(state.tabActivatedListeners);
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.win && !isWindowAlive(entry.win)) {
        state.tabActivatedListeners.delete(entry);
        continue;
      }
      try {
        entry.fn({ tabId: tab.id, windowId: 1 });
      } catch (err) {
        addLog('error', 'tabs.onActivated', 'Listener error: ' + (err && err.message ? err.message : String(err)));
      }
    }
  }

  function broadcastTabUpdated(tab, changeInfo) {
    if (!tab) return;
    pruneDisconnectedListeners();
    const chromeTab = tabToChromeObject(tab);
    const snapshot = Array.from(state.tabUpdatedListeners);
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.win && !isWindowAlive(entry.win)) {
        state.tabUpdatedListeners.delete(entry);
        continue;
      }
      try {
        entry.fn(tab.id, changeInfo || { status: tab.status || 'complete', url: tab.url }, chromeTab);
      } catch (err) {
        addLog('error', 'tabs.onUpdated', 'Listener error: ' + (err && err.message ? err.message : String(err)));
      }
    }
  }

  function broadcastTabRemoved(tabId) {
    pruneDisconnectedListeners();
    const snapshot = Array.from(state.tabRemovedListeners);
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.win && !isWindowAlive(entry.win)) {
        state.tabRemovedListeners.delete(entry);
        continue;
      }
      try {
        entry.fn(tabId, { windowId: 1, isWindowClosing: false });
      } catch (err) {
        addLog('error', 'tabs.onRemoved', 'Listener error: ' + (err && err.message ? err.message : String(err)));
      }
    }
  }

  function flashTargetHighlight() {
    const stage = getEl('browser-tabs-stage');
    if (!stage) return;
    stage.classList.add('is-highlighted');
    setTimeout(function () {
      stage.classList.remove('is-highlighted');
    }, 650);
  }

  function renderTabsBar() {
    const elList = getEl('chrome-tabs-list');
    if (!elList) return;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < state.tabs.length; i++) {
      const tab = state.tabs[i];
      const isActive = tab.id === state.activeTabId;

      const tabBtn = document.createElement('div');
      tabBtn.className = 'chrome-tab' + (isActive ? ' is-active' : '');
      tabBtn.setAttribute('role', 'tab');
      tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      tabBtn.setAttribute('tabindex', '0');
      tabBtn.dataset.tabId = String(tab.id);
      tabBtn.title = tab.title + ' — ' + tab.url;

      const fav = document.createElement('span');
      fav.className = 'chrome-tab-favicon';
      if (tab.type === 'ext') {
        fav.innerHTML = SVG_EXT;
      } else if (tab.type === 'newtab') {
        fav.innerHTML = SVG_NEWTAB;
      } else {
        fav.innerHTML = SVG_GLOBE;
      }

      const titleSpan = document.createElement('span');
      titleSpan.className = 'chrome-tab-title';
      titleSpan.textContent = tab.title || 'New Tab';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'chrome-tab-close';
      closeBtn.setAttribute('aria-label', 'Tutup tab ' + (tab.title || ''));
      closeBtn.dataset.closeTabId = String(tab.id);
      closeBtn.textContent = '×';

      tabBtn.appendChild(fav);
      tabBtn.appendChild(titleSpan);
      tabBtn.appendChild(closeBtn);
      frag.appendChild(tabBtn);
    }

    elList.replaceChildren(frag);
  }

  function syncActiveTabChromeUi() {
    const tab = getActiveTab();
    const elInput = getEl('omnibox-input');
    const elChip = getEl('omnibox-chip');
    const elBack = getEl('nav-back-btn');
    const elFwd = getEl('nav-forward-btn');
    const elQuickbar = getEl('diloc-quickbar');
    const elOpSelect = getEl('target-operator-select');
    const elFallback = getEl('tab-fallback-overlay');
    const elFallbackTitle = getEl('tab-fallback-title');
    const elFallbackDesc = getEl('tab-fallback-desc');
    const elFallbackOpen = getEl('tab-fallback-open-btn');

    renderTabsBar();

    for (let i = 0; i < state.tabs.length; i++) {
      const t = state.tabs[i];
      if (t.frameEl) {
        t.frameEl.classList.toggle('is-active', Boolean(tab && t.id === tab.id));
      }
    }

    if (!tab) return;

    if (elInput) {
      elInput.value = tab.url;
    }

    if (elChip) {
      elChip.className = 'omnibox-chip';
      if (tab.type === 'ext') {
        elChip.classList.add('is-ext');
        elChip.textContent = 'EXTENSION';
      } else if (tab.type === 'newtab') {
        elChip.classList.add('is-neutral');
        elChip.textContent = 'CHROME';
      } else if (tab.type === 'diloc') {
        elChip.textContent = 'HTTPS';
      } else {
        elChip.classList.add('is-neutral');
        elChip.textContent = 'WEB';
      }
    }

    if (elBack) {
      elBack.disabled = tab.historyIndex <= 0;
    }
    if (elFwd) {
      elFwd.disabled = tab.historyIndex >= tab.history.length - 1;
    }

    if (elQuickbar) {
      const isDiloc = tab.type === 'diloc';
      elQuickbar.classList.toggle('is-hidden', !isDiloc);
      if (isDiloc && elOpSelect && tab.operatorKey) {
        elOpSelect.value = tab.operatorKey;
      }
    }

    if (elFallback) {
      if (tab.failedOverlay) {
        elFallback.classList.remove('is-hidden');
        if (elFallbackTitle) {
          elFallbackTitle.textContent = tab.fallbackTitle || 'Halaman memblokir tampilan iframe';
        }
        if (elFallbackDesc) {
          elFallbackDesc.textContent = tab.fallbackDesc || ('Situs "' + tab.url + '" menolak X-Frame-Options atau CSP frame-ancestors di sandbox.');
        }
        if (elFallbackOpen) {
          elFallbackOpen.href = /^https?:\/\//i.test(tab.url) ? tab.url : 'https://example.com';
        }
      } else {
        elFallback.classList.add('is-hidden');
      }
    }
  }

  function decodeSimFirestoreVal(node) {
    if (!node || typeof node !== 'object') return node;
    if ('nullValue' in node) return null;
    if ('stringValue' in node) return String(node.stringValue);
    if ('booleanValue' in node) return Boolean(node.booleanValue);
    if ('integerValue' in node) return Number(node.integerValue);
    if ('doubleValue' in node) return Number(node.doubleValue);
    if (node.arrayValue) return (node.arrayValue.values || []).map(decodeSimFirestoreVal);
    if (node.mapValue && node.mapValue.fields) {
      const out = {};
      const fKeys = Object.keys(node.mapValue.fields);
      for (let i = 0; i < fKeys.length; i++) {
        const k = fKeys[i];
        out[k] = decodeSimFirestoreVal(node.mapValue.fields[k]);
      }
      return out;
    }
    return node;
  }

  function buildFallbackColumns(operatorKey) {
    const expectedCount = OPERATOR_COLUMN_COUNTS[operatorKey] || 44;
    const fallback = [];
    for (let i = 0; i < expectedCount; i++) {
      fallback.push({
        index: i,
        equipment: 'Logsheet ' + operatorKey.toUpperCase(),
        tag: 'Col #' + (i + 1),
        unit: '-',
        type: 'number'
      });
    }
    return fallback;
  }

  function getCachedMasterColumnsFromStorage(operatorKey) {
    const store = readStorageMap(EXT_FOLDER, 'local');
    const cache = store.masterParametersCache && typeof store.masterParametersCache === 'object'
      ? store.masterParametersCache[operatorKey]
      : null;
    if (!Array.isArray(cache) || cache.length === 0) return null;
    return cache.map(function (item, idx) {
      return {
        index: typeof item.index === 'number' ? item.index : idx,
        equipment: String(item.equipment || '-'),
        tag: String(item.tag || 'Col #' + (idx + 1)),
        unit: String(item.unit || '-'),
        type: String(item.type || 'number').toLowerCase()
      };
    });
  }

  function getInstantOperatorColumns(operatorKey) {
    if (state.presetCache[operatorKey] && state.presetCache[operatorKey].length > 0) {
      return state.presetCache[operatorKey];
    }
    const fromStorage = getCachedMasterColumnsFromStorage(operatorKey);
    if (fromStorage && fromStorage.length > 0) {
      state.presetCache[operatorKey] = fromStorage;
      state.presetCacheSource[operatorKey] = 'storage';
      return fromStorage;
    }
    const fallback = buildFallbackColumns(operatorKey);
    state.presetCache[operatorKey] = fallback;
    state.presetCacheSource[operatorKey] = 'fallback';
    return fallback;
  }

  async function fetchOperatorColumns(operatorKey, opts) {
    const options = opts || {};
    if (state.presetCache[operatorKey] && state.presetCacheSource[operatorKey] === 'firestore') {
      return state.presetCache[operatorKey];
    }
    const fromStorage = getCachedMasterColumnsFromStorage(operatorKey);
    if (!options.forceNetwork && fromStorage && fromStorage.length > 0) {
      state.presetCache[operatorKey] = fromStorage;
      state.presetCacheSource[operatorKey] = 'storage';
      return fromStorage;
    }

    const docMap = { operator1: 'oplap_1', operator2: 'oplap_2', operator3: 'oplap_3' };
    const docId = docMap[operatorKey] || 'oplap_1';
    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 3000;

    try {
      const url = 'https://firestore.googleapis.com/v1/projects/urea1b-project-database/databases/(default)/documents/diloc_master_parameter/' + docId;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { try { controller.abort(); } catch (e) {} }, timeoutMs) : null;
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const docJson = await res.json();
      let rawList = null;
      if (docJson && docJson.fields) {
        const candidate = docJson.fields.parameters || docJson.fields.items || docJson.fields.data || null;
        const decoded = candidate ? decodeSimFirestoreVal(candidate) : null;
        if (typeof decoded === 'string') {
          const parsed = JSON.parse(decoded);
          rawList = Array.isArray(parsed) ? parsed : (parsed && (parsed.parameters || parsed.items || parsed.data));
        } else if (Array.isArray(decoded)) {
          rawList = decoded;
        }
      }
      if (Array.isArray(rawList) && rawList.length > 0) {
        state.presetCache[operatorKey] = rawList.map(function (item, idx) {
          return {
            index: typeof item.index === 'number' ? item.index : idx,
            equipment: String(item.equipment || '-'),
            tag: String(item.tag || 'Col #' + (idx + 1)),
            unit: String(item.unit || '-'),
            type: String(item.type || 'number').toLowerCase()
          };
        });
        state.presetCacheSource[operatorKey] = 'firestore';
        return state.presetCache[operatorKey];
      }
    } catch (err) {
      if (!options.silent) {
        addLog('warn', 'preset', 'Fallback kolom bernomor untuk ' + operatorKey + ' (' + err.message + ')');
      }
    }

    const fallback = getInstantOperatorColumns(operatorKey);
    return fallback;
  }

  function classifyTabUrl(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed || trimmed === 'chrome://newtab' || trimmed === 'about:blank') {
      return {
        type: 'newtab',
        url: 'chrome://newtab',
        title: 'New Tab'
      };
    }

    if (/^https?:\/\/diloc\.local\/elogsheet\/(160|161|162)/i.test(trimmed)) {
      const m = trimmed.match(/elogsheet\/(160|161|162)/i);
      const code = m ? m[1] : '160';
      const opKey = code === '161' ? 'operator2' : (code === '162' ? 'operator3' : 'operator1');
      const opNum = opKey.replace('operator', '');
      return {
        type: 'diloc',
        operatorKey: opKey,
        url: DILOC_URLS[opKey],
        title: 'E-LOGSHEET Op. Lap ' + opNum
      };
    }

    const extPrefix = 'chrome-extension://' + EXT_ID + '/';
    if (trimmed.toLowerCase().indexOf(extPrefix.toLowerCase()) === 0) {
      const pagePath = trimmed.slice(extPrefix.length).split('?')[0].split('#')[0] || 'options.html';
      return {
        type: 'ext',
        extPage: pagePath,
        url: extPrefix + pagePath,
        title: pagePath + ' — ' + ((state.manifest && state.manifest.name) || 'DILOC Automator')
      };
    }

    if (/^(?:options\.html|popup\.html|import\.html)(?:[?#].*)?$/i.test(trimmed) || trimmed.indexOf('./' + EXT_FOLDER + '/') === 0) {
      let cleanPage = trimmed.replace(new RegExp('^\\.?\\/' + EXT_FOLDER + '\\/'), '').split('?')[0].split('#')[0];
      if (!cleanPage) cleanPage = 'options.html';
      return {
        type: 'ext',
        extPage: cleanPage,
        url: extPrefix + cleanPage,
        title: cleanPage + ' — ' + ((state.manifest && state.manifest.name) || 'DILOC Automator')
      };
    }

    let webUrl = trimmed;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(webUrl)) {
      webUrl = 'https://' + webUrl;
    }

    let hostTitle = webUrl;
    try {
      hostTitle = new URL(webUrl).hostname || webUrl;
    } catch (err) {}

    return {
      type: 'web',
      url: webUrl,
      title: hostTitle
    };
  }

  function clearTabLoadTimer(tab) {
    if (tab && tab.loadTimer) {
      clearTimeout(tab.loadTimer);
      tab.loadTimer = null;
    }
  }

  async function renderTabContent(tab) {
    if (!tab || !tab.frameEl) return;
    clearTabLoadTimer(tab);
    tab.failedOverlay = false;

    try {
      if (tab.frameEl.contentWindow) {
        pruneWindowListeners(tab.frameEl.contentWindow);
      }
    } catch (err) {}

    tab.status = 'loading';
    broadcastTabUpdated(tab, { status: 'loading', url: tab.url });

    const rootHref = new URL('./', global.location.href).href;

    if (tab.type === 'newtab') {
      tab.frameEl.removeAttribute('src');
      tab.frameEl.srcdoc = sims.buildNewTabHtml({
        extName: (state.manifest && state.manifest.name) || 'DILOC Automator',
        extVersion: (state.manifest && state.manifest.version) || '2.3.1'
      });
      syncActiveTabChromeUi();
      return;
    }

    if (tab.type === 'diloc') {
      const seq = ++tab.renderSeq;
      const columns = await fetchOperatorColumns(tab.operatorKey || 'operator1');
      if (seq !== tab.renderSeq) return;

      const elMeta = getEl('diloc-grid-meta');
      if (elMeta && tab.id === state.activeTabId) {
        elMeta.textContent = '4 baris × ' + columns.length + ' kolom (' + tab.operatorKey + ')';
      }

      tab.frameEl.removeAttribute('src');
      tab.frameEl.srcdoc = sims.buildTargetDilocHtml({
        operatorKey: tab.operatorKey || 'operator1',
        columns: columns,
        folder: EXT_FOLDER,
        rootHref: rootHref,
        selectParamIndices: SELECT_PARAM_INDICES
      });
      syncActiveTabChromeUi();
      return;
    }

    if (tab.type === 'ext') {
      const seq = ++tab.renderSeq;
      const targetFile = './' + EXT_FOLDER + '/' + (tab.extPage || 'options.html');
      try {
        const res = await fetch(targetFile + '?_ts=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const rawHtml = await res.text();
        if (seq !== tab.renderSeq) return;

        tab.frameEl.removeAttribute('src');
        tab.frameEl.srcdoc = sims.buildInjectedExtensionHtml(rawHtml, {
          folder: EXT_FOLDER,
          contextType: tab.extPage === 'options.html' ? 'options' : 'tab',
          extId: EXT_ID,
          rootHref: rootHref
        });
      } catch (err) {
        if (seq !== tab.renderSeq) return;
        tab.failedOverlay = true;
        tab.fallbackTitle = 'Gagal memuat halaman ekstensi';
        tab.fallbackDesc = 'Tidak dapat membaca ' + targetFile + ' (' + err.message + ').';
        addLog('error', 'tab.ext', 'Gagal memuat ' + targetFile + ': ' + err.message);
      }
      syncActiveTabChromeUi();
      return;
    }

    // External URL loading with X-Frame-Options / CSP fallback overlay detection
    tab.frameEl.removeAttribute('srcdoc');
    tab.frameEl.src = tab.url;

    tab.loadTimer = setTimeout(function () {
      if (tab.status === 'loading') {
        tab.failedOverlay = true;
        tab.fallbackTitle = 'Timeout / Diblokir oleh X-Frame-Options';
        tab.fallbackDesc = 'Situs "' + tab.url + '" tidak merespons atau memblokir embedding iframe (CSP / X-Frame-Options).';
        tab.status = 'complete';
        syncActiveTabChromeUi();
        addLog('warn', 'tabs.web', 'Iframe fallback aktif untuk ' + tab.url);
      }
    }, 4500);

    syncActiveTabChromeUi();
  }

  function createTab(rawUrl, options) {
    const opts = options || {};
    const stage = getEl('browser-tabs-stage');
    if (!stage) return null;

    const info = classifyTabUrl(rawUrl);
    const id = state.nextTabId++;

    const frame = document.createElement('iframe');
    frame.className = 'browser-tab-frame';
    frame.setAttribute('title', info.title || 'Tab ' + id);
    stage.appendChild(frame);

    const tab = {
      id: id,
      type: info.type,
      operatorKey: info.operatorKey || null,
      extPage: info.extPage || null,
      url: info.url,
      title: info.title,
      status: 'complete',
      favIconUrl: '',
      history: [info.url],
      historyIndex: 0,
      frameEl: frame,
      loadTimer: null,
      failedOverlay: false,
      fallbackTitle: '',
      fallbackDesc: '',
      renderSeq: 0
    };

    frame.addEventListener('load', function () {
      clearTabLoadTimer(tab);
      tab.status = 'complete';

      if (tab.type === 'web') {
        // Detect blank chrome-error or CSP frame denial when possible
        try {
          const doc = frame.contentDocument;
          if (!doc || (!doc.body && !doc.documentElement)) {
            tab.failedOverlay = true;
          } else if (doc.body && doc.body.innerHTML === '' && frame.src && frame.src !== 'about:blank') {
            tab.failedOverlay = true;
          }
        } catch (crossOriginErr) {
          // Cross-origin frame loaded normally (no error thrown unless blocked before commit)
        }
      } else {
        try {
          const doc = frame.contentDocument;
          if (doc && doc.title) {
            tab.title = doc.title;
          }
        } catch (err) {}
      }

      if (tab.type === 'diloc') {
        const elMeta = getEl('diloc-grid-meta');
        const cached = state.presetCache[tab.operatorKey || 'operator1'];
        if (elMeta && cached && tab.id === state.activeTabId) {
          elMeta.textContent = '4 baris × ' + cached.length + ' kolom (' + tab.operatorKey + ')';
        }
      }

      syncActiveTabChromeUi();
      broadcastTabUpdated(tab, { status: 'complete', url: tab.url });

      const popupFrame = getEl('popup-frame');
      if (state.popupOpen && popupFrame && popupFrame.contentWindow) {
        try {
          popupFrame.contentWindow.dispatchEvent(new Event('focus'));
        } catch (err) {}
      }
    });

    frame.addEventListener('error', function () {
      clearTabLoadTimer(tab);
      if (tab.type === 'web') {
        tab.failedOverlay = true;
        tab.fallbackTitle = 'Gagal memuat URL di sandbox';
        tab.fallbackDesc = 'Alamat "' + tab.url + '" gagal dimuat atau diblokir oleh kebijakan keamanan.';
        syncActiveTabChromeUi();
      }
    });

    state.tabs.push(tab);

    if (opts.active !== false || !state.activeTabId) {
      state.activeTabId = tab.id;
      broadcastTabActivated(tab);
    }

    renderTabContent(tab);
    return tab;
  }

  function switchTab(tabId) {
    let target = null;
    for (let i = 0; i < state.tabs.length; i++) {
      if (state.tabs[i].id === tabId) {
        target = state.tabs[i];
        break;
      }
    }
    if (!target) return;

    state.activeTabId = target.id;
    syncActiveTabChromeUi();

    if (target.type === 'diloc') {
      const cached = state.presetCache[target.operatorKey || 'operator1'];
      const elMeta = getEl('diloc-grid-meta');
      if (elMeta && cached) {
        elMeta.textContent = '4 baris × ' + cached.length + ' kolom (' + target.operatorKey + ')';
      }
    }

    broadcastTabActivated(target);
    const popupFrame = getEl('popup-frame');
    if (state.popupOpen && popupFrame && popupFrame.contentWindow) {
      try {
        popupFrame.contentWindow.dispatchEvent(new Event('focus'));
      } catch (err) {}
    }
  }

  function closeTab(tabId) {
    const idx = state.tabs.findIndex(function (t) { return t.id === tabId; });
    if (idx === -1) return;

    const tab = state.tabs[idx];
    clearTabLoadTimer(tab);

    try {
      if (tab.frameEl && tab.frameEl.contentWindow) {
        pruneWindowListeners(tab.frameEl.contentWindow);
      }
    } catch (err) {}

    if (tab.frameEl && tab.frameEl.parentNode) {
      tab.frameEl.parentNode.removeChild(tab.frameEl);
    }

    state.tabs.splice(idx, 1);
    broadcastTabRemoved(tabId);

    if (state.tabs.length === 0) {
      createTab('chrome://newtab', { active: true });
      return;
    }

    if (state.activeTabId === tabId) {
      const nextIdx = Math.min(idx, state.tabs.length - 1);
      switchTab(state.tabs[nextIdx].id);
    } else {
      syncActiveTabChromeUi();
    }
  }

  function navigateTab(tabId, rawUrl, opts) {
    const options = opts || {};
    const tab = state.tabs.find(function (t) { return t.id === tabId; });
    if (!tab) return createTab(rawUrl, { active: true });

    const info = classifyTabUrl(rawUrl);
    tab.type = info.type;
    tab.operatorKey = info.operatorKey || null;
    tab.extPage = info.extPage || null;
    tab.url = info.url;
    tab.title = info.title;

    if (!options.skipHistory) {
      tab.history = tab.history.slice(0, tab.historyIndex + 1);
      if (tab.history[tab.history.length - 1] !== info.url) {
        tab.history.push(info.url);
        tab.historyIndex = tab.history.length - 1;
      }
    }

    renderTabContent(tab);
    return tab;
  }

  function openTabUrl(rawUrl, opts) {
    const options = opts || {};
    const info = classifyTabUrl(rawUrl);

    if (options.inCurrentTab) {
      const active = getActiveTab();
      if (active) {
        return navigateTab(active.id, info.url);
      }
    }

    // Reuse existing extension options tab if requested from extension
    if (info.type === 'ext' && options.reuseIfOpen) {
      const existing = state.tabs.find(function (t) {
        return t.type === 'ext' && t.extPage === info.extPage;
      });
      if (existing) {
        switchTab(existing.id);
        return existing;
      }
    }

    return createTab(info.url, { active: options.active !== false });
  }

  function goBack() {
    const tab = getActiveTab();
    if (!tab || tab.historyIndex <= 0) return;
    tab.historyIndex -= 1;
    navigateTab(tab.id, tab.history[tab.historyIndex], { skipHistory: true });
  }

  function goForward() {
    const tab = getActiveTab();
    if (!tab || tab.historyIndex >= tab.history.length - 1) return;
    tab.historyIndex += 1;
    navigateTab(tab.id, tab.history[tab.historyIndex], { skipHistory: true });
  }

  function cleanupActiveDrag() {
    if (typeof state.activeDragCleanup === 'function') {
      const fn = state.activeDragCleanup;
      state.activeDragCleanup = null;
      try {
        fn();
      } catch (err) {}
    }
  }

  function reloadCurrentTab() {
    const tab = getActiveTab();
    if (!tab) return;
    renderTabContent(tab);
  }

  function reloadWorkbenchAll() {
    cleanupActiveDrag();
    ensureMountedDummyHydrated();
    addLog('tabs', 'workbench', 'Memuat ulang ekstensi & tab aktif (' + EXT_FOLDER + ')');
    loadManifest();
    reloadCurrentTab();
    if (state.popupOpen) {
      loadPopupIntoPopover();
    }
  }

  // Popup Popover Manager (with timestamp-guarded auto-dismiss & tight 300px fit)
  function positionPopupPopover() {
    const pop = getEl('ext-popup-popover');
    const btn = getEl('ext-action-btn');
    if (!pop || !btn || !state.popupOpen) return;

    const btnRect = btn.getBoundingClientRect();
    const vw = global.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = global.innerHeight || document.documentElement.clientHeight || 768;
    const popWidth = Math.min(300, Math.max(220, vw - 16));

    let left = btnRect.left;
    if (left + popWidth > vw - 8) {
      left = vw - popWidth - 8;
    }
    if (left < 8) {
      left = 8;
    }

    let top = btnRect.bottom + 8;
    if (top > vh - 180) {
      top = Math.max(8, vh - 220);
    }

    pop.style.width = popWidth + 'px';
    pop.style.right = 'auto';
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function syncPopupActionUi() {
    const btn = getEl('ext-action-btn');
    const badge = getEl('ext-action-badge');
    if (btn) {
      btn.classList.toggle('is-open', state.popupOpen);
      btn.setAttribute('aria-expanded', state.popupOpen ? 'true' : 'false');
      btn.title = state.actionState.title || ((state.manifest && state.manifest.name) || 'DILOC Automator');
    }
    if (badge) {
      const txt = String(state.actionState.badgeText || '');
      badge.textContent = txt;
      badge.classList.toggle('is-hidden', txt.length === 0);
      if (state.actionState.badgeColor) {
        badge.style.backgroundColor = state.actionState.badgeColor;
      }
    }
  }

  async function loadPopupIntoPopover() {
    const iframe = getEl('popup-frame');
    const errBox = getEl('popup-error');
    const errText = getEl('popup-error-text');
    if (!iframe || !errBox || !errText) return;

    const seq = ++state.popupLoadSeq;
    errBox.classList.add('is-hidden');
    const popupFile = (state.actionState.popup || 'popup.html').replace(/^\.\//, '');
    const targetUrl = './' + EXT_FOLDER + '/' + popupFile;
    const rootHref = new URL('./', global.location.href).href;

    try {
      if (iframe.contentWindow) {
        pruneWindowListeners(iframe.contentWindow);
      }
    } catch (err) {}

    try {
      const res = await fetch(targetUrl + '?_ts=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const html = await res.text();
      if (!state.popupOpen || seq !== state.popupLoadSeq) return;

      const closeHook =
        '(function(){window.close=function(){try{if(window.parent&&window.parent.__CHROME_WORKBENCH__){window.parent.__CHROME_WORKBENCH__.closePopup("window-close");}}catch(e){}};})();';

      iframe.srcdoc = sims.buildInjectedExtensionHtml(html, {
        folder: EXT_FOLDER,
        contextType: 'popup',
        extId: EXT_ID,
        rootHref: rootHref,
        extraHeadScripts: [closeHook]
      });
      state.popupAutoLoaded = true;
    } catch (err) {
      if (!state.popupOpen || seq !== state.popupLoadSeq) return;
      iframe.srcdoc = '';
      errText.textContent = 'Gagal memuat ' + targetUrl + ': ' + err.message;
      errBox.classList.remove('is-hidden');
      addLog('error', 'popup', 'Gagal memuat popup: ' + err.message);
    }
  }

  function openPopup(reason) {
    const pop = getEl('ext-popup-popover');
    if (!pop) return;

    ensureMountedDummyHydrated();
    state.popupOpen = true;
    state.popupOpenGuardUntil = Date.now() + 260;
    pop.classList.remove('is-hidden');
    positionPopupPopover();
    syncPopupActionUi();

    loadPopupIntoPopover();
    addLog('tabs', 'action.popup', 'Popup dibuka (' + (reason || 'toolbar-click') + ')');
  }

  function closePopup(reason) {
    if (!state.popupOpen) return;
    const pop = getEl('ext-popup-popover');
    const iframe = getEl('popup-frame');

    state.popupOpen = false;
    state.popupLoadSeq += 1;
    if (pop) {
      pop.classList.add('is-hidden');
    }

    if (state.popupResizeObserver) {
      try {
        state.popupResizeObserver.disconnect();
      } catch (err) {}
      state.popupResizeObserver = null;
    }

    try {
      if (iframe && iframe.contentWindow) {
        pruneWindowListeners(iframe.contentWindow);
      }
    } catch (err) {}

    if (iframe) {
      iframe.srcdoc = '';
    }

    syncPopupActionUi();
    addLog('tabs', 'action.popup', 'Popup ditutup (' + (reason || 'dismiss') + ')');
  }

  function togglePopup() {
    if (state.popupOpen) {
      closePopup('button-toggle');
    } else {
      openPopup('button-toggle');
    }
  }

  function setupPopupFrameHeightSync() {
    const iframe = getEl('popup-frame');
    if (!iframe) return;

    iframe.addEventListener('load', function () {
      if (!state.popupOpen) return;
      try {
        const doc = iframe.contentDocument;
        if (!doc || !doc.body) return;
        const shell = doc.querySelector('.popup-shell') || doc.body;
        const dimsEl = getEl('popup-popover-dims');

        const syncHeight = function () {
          try {
            const popEl = getEl('ext-popup-popover');
            const popTop = popEl && typeof popEl.getBoundingClientRect === 'function'
              ? Math.max(8, Math.round(popEl.getBoundingClientRect().top))
              : 96;
            const rectH = shell && typeof shell.getBoundingClientRect === 'function'
              ? Math.ceil(shell.getBoundingClientRect().height)
              : 0;
            const offsetH = shell ? Math.ceil(shell.offsetHeight || 0) : 0;
            const vh = global.innerHeight || document.documentElement.clientHeight || 720;
            const maxH = Math.max(220, vh - popTop - 44);
            const rawH = Math.max(rectH, offsetH, 240);
            const finalH = Math.min(rawH, maxH);
            iframe.style.height = finalH + 'px';
            if (dimsEl) {
              dimsEl.textContent = '300 × ' + rawH + ' px';
            }
          } catch (err) {}
        };

        syncHeight();

        if (state.popupResizeObserver) {
          state.popupResizeObserver.disconnect();
        }
        if (typeof ResizeObserver === 'function') {
          state.popupResizeObserver = new ResizeObserver(syncHeight);
          state.popupResizeObserver.observe(shell);
        }
      } catch (err) {}
    });
  }

  function notifyFilePickerOpening(durationMs) {
    const ms = typeof durationMs === 'number' && durationMs > 0 ? durationMs : 3000;
    state.filePickerGuardUntil = Math.max(state.filePickerGuardUntil, Date.now() + ms);
  }

  // Floating Mini Window Manager (chrome.windows.create & window.open)
  function normalizeExtRelativePath(rawUrl) {
    let clean = String(rawUrl || 'import.html').trim();
    clean = clean.replace(/^chrome-extension:\/\/[^/]+\//i, '');
    clean = clean.split('?')[0].split('#')[0];
    clean = clean.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
    const folderPrefix = EXT_FOLDER + '/';
    while (clean.indexOf(folderPrefix) === 0) {
      clean = clean.slice(folderPrefix.length);
      clean = clean.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
    }
    return clean || 'import.html';
  }

  function clampFloatingWindowToViewport(winEl) {
    if (!winEl) return;
    const vw = global.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = global.innerHeight || document.documentElement.clientHeight || 768;

    const minW = Math.min(260, Math.max(200, vw - 16));
    const minH = Math.min(200, Math.max(160, vh - 16));
    const maxW = Math.max(minW, vw - 16);
    const maxH = Math.max(minH, vh - 16);

    const parsedW = parseFloat(winEl.style.width);
    const parsedH = parseFloat(winEl.style.height);
    const curW = Number.isFinite(parsedW) && parsedW > 0 ? parsedW : (winEl.offsetWidth || 420);
    const curH = Number.isFinite(parsedH) && parsedH > 0 ? parsedH : (winEl.offsetHeight || 354);

    const width = Math.min(Math.max(curW, minW), maxW);
    const height = Math.min(Math.max(curH, minH), maxH);
    winEl.style.width = Math.round(width) + 'px';
    winEl.style.height = Math.round(height) + 'px';

    const rect = winEl.getBoundingClientRect();
    let left = Number.isFinite(parseFloat(winEl.style.left)) ? parseFloat(winEl.style.left) : rect.left;
    let top = Number.isFinite(parseFloat(winEl.style.top)) ? parseFloat(winEl.style.top) : rect.top;

    left = Math.min(Math.max(8, left), Math.max(8, vw - width - 8));
    top = Math.min(Math.max(8, top), Math.max(8, vh - height - 8));

    winEl.style.left = Math.round(left) + 'px';
    winEl.style.top = Math.round(top) + 'px';
  }

  function closeMiniWindow(winId) {
    const entry = state.miniWindows.get(winId);
    if (!entry) return;

    if (typeof entry.cleanupDrag === 'function') {
      try {
        entry.cleanupDrag();
      } catch (err) {}
      entry.cleanupDrag = null;
    }

    try {
      if (entry.iframeEl && entry.iframeEl.contentWindow) {
        pruneWindowListeners(entry.iframeEl.contentWindow);
      }
    } catch (err) {}

    if (entry.el && entry.el.parentNode) {
      entry.el.parentNode.removeChild(entry.el);
    }
    state.miniWindows.delete(winId);

    // Fire windows.onRemoved without silently deleting throwing listeners
    pruneDisconnectedListeners();
    const snapshot = Array.from(state.windowRemovedListeners);
    for (let i = 0; i < snapshot.length; i++) {
      const l = snapshot[i];
      if (l.win && !isWindowAlive(l.win)) {
        state.windowRemovedListeners.delete(l);
        continue;
      }
      try {
        l.fn(winId);
      } catch (err) {
        addLog('error', 'windows.onRemoved', 'Listener error: ' + (err && err.message ? err.message : String(err)));
      }
    }

    const popupFrame = getEl('popup-frame');
    if (state.popupOpen && popupFrame && popupFrame.contentWindow) {
      try {
        popupFrame.contentWindow.dispatchEvent(new Event('focus'));
      } catch (err) {}
    }
  }

  function parseWindowFeatures(featuresStr, opts) {
    const o = opts || {};
    let width = Number(o.width) || 420;
    let height = Number(o.height) || 354;
    const f = String(featuresStr || '');
    const wm = f.match(/width\s*=\s*(\d+)/i);
    const hm = f.match(/height\s*=\s*(\d+)/i);
    if (wm) width = Number(wm[1]) || width;
    if (hm) height = Number(hm[1]) || height;
    return {
      width: Math.max(260, width),
      height: Math.max(200, height + 34)
    };
  }

  function openMiniWindow(rawUrl, options) {
    const opts = options || {};
    const layer = getEl('mini-windows-layer');
    if (!layer) return null;

    // Guard popup against premature outside-click/blur dismissal when mini window opens
    state.popupOpenGuardUntil = Math.max(state.popupOpenGuardUntil, Date.now() + 500);

    const rawTrimmed = String(rawUrl || 'import.html').trim();
    const isExternal = /^(?:http:|https:)/i.test(rawTrimmed);
    const cleanName = isExternal ? rawTrimmed : normalizeExtRelativePath(rawTrimmed);

    const winId = state.nextMiniWinId++;
    const dims = parseWindowFeatures(opts.features, opts);
    const vw = global.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = global.innerHeight || document.documentElement.clientHeight || 768;
    const offset = (state.miniWindows.size % 5) * 24;

    const el = document.createElement('div');
    el.className = 'mini-window-floating';
    el.style.width = dims.width + 'px';
    el.style.height = dims.height + 'px';
    el.style.left = Math.round(Math.max(8, (vw - dims.width) / 2 + offset)) + 'px';
    el.style.top = Math.round(Math.max(8, (vh - dims.height) / 2 + offset)) + 'px';
    el.style.zIndex = String(++state.nextMiniWinZ);
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', cleanName);

    const bar = document.createElement('div');
    bar.className = 'mini-window-bar';

    const titleEl = document.createElement('span');
    titleEl.className = 'mini-window-title';
    titleEl.textContent = cleanName.indexOf('import.html') !== -1
      ? 'Import File — DILOC Automator'
      : cleanName;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mini-window-close';
    closeBtn.textContent = 'Tutup';

    bar.appendChild(titleEl);
    bar.appendChild(closeBtn);

    const iframe = document.createElement('iframe');
    iframe.className = 'mini-window-iframe';
    iframe.setAttribute('title', cleanName);

    const resizer = document.createElement('div');
    resizer.className = 'mini-window-resizer';
    resizer.setAttribute('aria-hidden', 'true');

    el.appendChild(bar);
    el.appendChild(iframe);
    el.appendChild(resizer);
    layer.appendChild(el);
    clampFloatingWindowToViewport(el);

    const winRecord = {
      id: winId,
      el: el,
      iframeEl: iframe,
      cleanupDrag: null,
      close: function () { closeMiniWindow(winId); },
      closed: false
    };
    state.miniWindows.set(winId, winRecord);

    el.addEventListener('pointerdown', function () {
      el.style.zIndex = String(++state.nextMiniWinZ);
    });

    closeBtn.addEventListener('click', function () {
      closeMiniWindow(winId);
    });

    // Drag bar
    bar.addEventListener('pointerdown', function (e) {
      if (e.target === closeBtn) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = parseFloat(el.style.left) || 0;
      const origTop = parseFloat(el.style.top) || 0;

      function onMove(ev) {
        el.style.left = (origLeft + (ev.clientX - startX)) + 'px';
        el.style.top = (origTop + (ev.clientY - startY)) + 'px';
        clampFloatingWindowToViewport(el);
      }

      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        if (winRecord.cleanupDrag === onUp) {
          winRecord.cleanupDrag = null;
        }
      }

      winRecord.cleanupDrag = onUp;
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });

    // Resize handle
    resizer.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origW = el.offsetWidth;
      const origH = el.offsetHeight;

      function onMove(ev) {
        el.style.width = Math.max(240, origW + (ev.clientX - startX)) + 'px';
        el.style.height = Math.max(180, origH + (ev.clientY - startY)) + 'px';
        clampFloatingWindowToViewport(el);
      }

      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        if (winRecord.cleanupDrag === onUp) {
          winRecord.cleanupDrag = null;
        }
      }

      winRecord.cleanupDrag = onUp;
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });

    if (!isExternal) {
      const targetUrl = './' + EXT_FOLDER + '/' + cleanName;
      const rootHref = new URL('./', global.location.href).href;
      fetch(targetUrl + '?_ts=' + Date.now(), { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        })
        .then(function (html) {
          if (!state.miniWindows.has(winId)) return;
          const closeHook =
            '(function(){window.close=function(){try{if(window.parent&&window.parent.__CHROME_WORKBENCH__){window.parent.__CHROME_WORKBENCH__.closeMiniWindow(' + winId + ');}}catch(e){}};})();';
          iframe.srcdoc = sims.buildInjectedExtensionHtml(html, {
            folder: EXT_FOLDER,
            contextType: cleanName.indexOf('import') !== -1 ? 'import' : 'window',
            extId: EXT_ID,
            rootHref: rootHref,
            extraHeadScripts: [closeHook]
          });
        })
        .catch(function (err) {
          addLog('error', 'windows.create', 'Gagal memuat Mini Window ' + cleanName + ' (' + targetUrl + '): ' + err.message);
          closeMiniWindow(winId);
        });
    } else {
      iframe.src = rawTrimmed;
    }

    return {
      id: winId,
      focused: true,
      type: opts.type || 'popup',
      get closed() {
        return !state.miniWindows.has(winId);
      },
      close: function () { closeMiniWindow(winId); }
    };
  }

  // DevTools Drawer Toggle & Resizer
  function setDevtoolsOpen(nextOpen) {
    const drawer = getEl('devtools-drawer');
    const btn = getEl('devtools-toggle-btn');
    state.devtoolsOpen = Boolean(nextOpen);
    if (!state.devtoolsOpen) {
      cleanupActiveDrag();
    }
    if (drawer) {
      drawer.classList.toggle('is-hidden', !state.devtoolsOpen);
    }
    if (btn) {
      btn.classList.toggle('btn-primary', state.devtoolsOpen);
      btn.setAttribute('aria-expanded', state.devtoolsOpen ? 'true' : 'false');
    }
  }

  function setInspectorTab(tabName) {
    state.inspectorTab = tabName === 'storage' ? 'storage' : 'console';
    const subConsole = getEl('subtab-console');
    const subStorage = getEl('subtab-storage');
    const panelConsole = getEl('console-log-panel');
    const panelStorage = getEl('storage-inspector-panel');

    if (subConsole) subConsole.classList.toggle('is-active', state.inspectorTab === 'console');
    if (subStorage) subStorage.classList.toggle('is-active', state.inspectorTab === 'storage');
    if (panelConsole) panelConsole.classList.toggle('is-hidden', state.inspectorTab !== 'console');
    if (panelStorage) panelStorage.classList.toggle('is-hidden', state.inspectorTab !== 'storage');
    if (state.inspectorTab === 'storage') {
      renderStorageInspector();
    }
  }

  // Manifest & Optional Background Service Worker Sandbox
  function loadServiceWorkerSandbox(swRelPath) {
    const oldFrame = state.swFrame;
    if (oldFrame) {
      try {
        if (oldFrame.contentWindow) pruneWindowListeners(oldFrame.contentWindow);
      } catch (err) {}
      if (oldFrame.parentNode) oldFrame.parentNode.removeChild(oldFrame);
      state.swFrame = null;
    }

    if (!swRelPath) return;

    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = 'Service Worker Sandbox';
    document.body.appendChild(iframe);
    state.swFrame = iframe;

    const rootHref = new URL('./', global.location.href).href;
    const swHtml =
      '<!doctype html><html><head><title>SW</title></head><body>' +
      '<script src="' + sims.escapeHtml(swRelPath) + '"></scr' + 'ipt>' +
      '</body></html>';

    iframe.srcdoc = sims.buildInjectedExtensionHtml(swHtml, {
      folder: EXT_FOLDER,
      contextType: 'background',
      extId: EXT_ID,
      rootHref: rootHref
    });
  }

  async function loadManifest() {
    const seq = ++state.manifestLoadSeq;
    const manifestPath = './' + EXT_FOLDER + '/manifest.json';
    const elMeta = getEl('manifest-meta');
    const elTitle = getEl('popup-popover-title');
    const elIcon = getEl('ext-action-icon');

    try {
      const res = await fetch(manifestPath + '?_ts=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (seq !== state.manifestLoadSeq) return;
      state.manifest = json;

      const name = json.name || EXT_FOLDER;
      const ver = json.version ? 'v' + json.version : 'MV' + (json.manifest_version || 3);
      if (elMeta) {
        elMeta.textContent = name + ' · ' + ver;
        elMeta.classList.remove('is-error');
      }

      state.actionState.title = (json.action && json.action.default_title) || name;
      state.actionState.popup = (json.action && json.action.default_popup) || 'popup.html';
      if (elTitle) {
        elTitle.textContent = state.actionState.title;
      }

      if (elIcon) {
        const iconObj = (json.action && json.action.default_icon) || json.icons || {};
        const iconPath = typeof iconObj === 'string'
          ? iconObj
          : (iconObj['48'] || iconObj['128'] || iconObj['16'] || '');
        if (iconPath) {
          elIcon.src = './' + EXT_FOLDER + '/' + iconPath.replace(/^\.\//, '');
        }
      }

      if (json.background && json.background.service_worker) {
        loadServiceWorkerSandbox(json.background.service_worker);
      }

      syncPopupActionUi();
    } catch (err) {
      state.manifest = null;
      if (elMeta) {
        elMeta.textContent = 'manifest.json tidak ditemukan di ./' + EXT_FOLDER;
        elMeta.classList.add('is-error');
      }
      addLog('warn', 'manifest', 'Gagal membaca ' + manifestPath + ': ' + err.message);
    }
  }

  // MV3 Chrome API Factory
  function urlMatchesPattern(url, pattern) {
    if (!pattern) return true;
    const p = String(pattern);
    if (p === '<all_urls>') return true;
    const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    try {
      return new RegExp('^' + escaped + '$', 'i').test(String(url || ''));
    } catch (err) {
      return String(url || '').indexOf(p) !== -1;
    }
  }

  function createChromeApi(folder, contextType, iframeWin) {
    const extId = 'mock-ext-' + folder;
    let lastError = null;

    function wrapAsync(executor, callback) {
      return new Promise(function (resolve, reject) {
        try {
          const result = executor();
          lastError = null;
          if (typeof callback === 'function') {
            try {
              callback(result);
            } catch (cbErr) {
              addLog('error', 'chrome.callback', 'Callback error: ' + cbErr.message);
            }
          }
          resolve(result);
        } catch (err) {
          lastError = { message: err && err.message ? err.message : String(err) };
          if (typeof callback === 'function') {
            try {
              callback(undefined);
            } catch (cbErr) {}
            resolve(undefined);
          } else {
            reject(err);
          }
        }
      });
    }

    function makeStorageArea(areaName) {
      return {
        get: function (keys, callback) {
          if (typeof keys === 'function') {
            callback = keys;
            keys = null;
          }
          return wrapAsync(function () {
            const store = readStorageMap(folder, areaName);
            const result = {};
            if (keys === null || keys === undefined) {
              const allKeys = Object.keys(store);
              for (let i = 0; i < allKeys.length; i++) {
                result[allKeys[i]] = cloneVal(store[allKeys[i]]);
              }
            } else if (typeof keys === 'string') {
              if (Object.prototype.hasOwnProperty.call(store, keys)) {
                result[keys] = cloneVal(store[keys]);
              }
            } else if (Array.isArray(keys)) {
              for (let i = 0; i < keys.length; i++) {
                const k = keys[i];
                if (Object.prototype.hasOwnProperty.call(store, k)) {
                  result[k] = cloneVal(store[k]);
                }
              }
            } else if (typeof keys === 'object') {
              const defKeys = Object.keys(keys);
              for (let i = 0; i < defKeys.length; i++) {
                const k = defKeys[i];
                result[k] = Object.prototype.hasOwnProperty.call(store, k)
                  ? cloneVal(store[k])
                  : cloneVal(keys[k]);
              }
            }
            return result;
          }, callback);
        },

        set: function (items, callback) {
          return wrapAsync(function () {
            const store = readStorageMap(folder, areaName);
            const changes = {};
            if (items && typeof items === 'object') {
              const keys = Object.keys(items);
              for (let i = 0; i < keys.length; i++) {
                const k = keys[i];
                const oldVal = Object.prototype.hasOwnProperty.call(store, k) ? cloneVal(store[k]) : undefined;
                const newVal = cloneVal(items[k]);
                store[k] = newVal;
                changes[k] = { oldValue: oldVal, newValue: newVal };
              }
              // Release mounted dummy marker only if user/extension replaces or removes savedMacro
              if (areaName === 'local' && Object.prototype.hasOwnProperty.call(items, 'savedMacro') && state.mountedDummy) {
                const nextMacro = items.savedMacro;
                if (!nextMacro || nextMacro.fileName !== state.mountedDummy.fileName) {
                  state.mountedDummy = null;
                  syncDummyButtonsUi();
                }
              }
            }
            writeStorageMap(folder, store, areaName);
            broadcastStorageChange(folder, changes, areaName);
            return undefined;
          }, callback);
        },

        remove: function (keys, callback) {
          return wrapAsync(function () {
            const store = readStorageMap(folder, areaName);
            const list = Array.isArray(keys) ? keys : [keys];
            const changes = {};
            for (let i = 0; i < list.length; i++) {
              const k = list[i];
              if (Object.prototype.hasOwnProperty.call(store, k)) {
                changes[k] = { oldValue: cloneVal(store[k]) };
                delete store[k];
              }
              if (areaName === 'local' && k === 'savedMacro' && state.mountedDummy) {
                state.mountedDummy = null;
                syncDummyButtonsUi();
              }
            }
            writeStorageMap(folder, store, areaName);
            broadcastStorageChange(folder, changes, areaName);
            return undefined;
          }, callback);
        },

        clear: function (callback) {
          return wrapAsync(function () {
            const store = readStorageMap(folder, areaName);
            const changes = {};
            const keys = Object.keys(store);
            for (let i = 0; i < keys.length; i++) {
              changes[keys[i]] = { oldValue: cloneVal(store[keys[i]]) };
            }
            if (areaName === 'local' && state.mountedDummy) {
              state.mountedDummy = null;
              syncDummyButtonsUi();
            }
            writeStorageMap(folder, {}, areaName);
            broadcastStorageChange(folder, changes, areaName);
            return undefined;
          }, callback);
        }
      };
    }

    function createListenerBag(pool) {
      return {
        addListener: function (fn) {
          if (typeof fn !== 'function') return;
          pool.add({ win: iframeWin, folder: folder, contextType: contextType, fn: fn });
        },
        removeListener: function (fn) {
          for (const entry of Array.from(pool)) {
            if (entry.win === iframeWin && entry.fn === fn) {
              pool.delete(entry);
            }
          }
        },
        hasListener: function (fn) {
          for (const entry of pool) {
            if (entry.win === iframeWin && entry.fn === fn) return true;
          }
          return false;
        }
      };
    }

    return {
      runtime: {
        id: extId,
        get lastError() {
          return lastError;
        },
        getURL: function (path) {
          const clean = String(path || '').replace(/^\/+/, '');
          return './' + folder + '/' + clean;
        },
        getManifest: function () {
          return cloneVal(state.manifest || { manifest_version: 3, name: folder, version: '2.3.1' });
        },
        openOptionsPage: function (callback) {
          return wrapAsync(function () {
            openTabUrl('options.html', { reuseIfOpen: true, active: true });
            closePopup('openOptionsPage');
            addLog('tabs', 'runtime.openOptionsPage', 'Membuka halaman Options dari ' + contextType);
            return undefined;
          }, callback);
        },
        sendMessage: function (message, options, responseCallback) {
          if (typeof options === 'function') {
            responseCallback = options;
          }
          return new Promise(function (resolve) {
            const sender = { id: extId, origin: contextType };
            addLog('message', 'runtime.sendMessage', 'Pesan runtime dari ' + contextType, message);

            dispatchMessageToListeners({
              pool: state.runtimeListeners,
              message: message,
              sender: sender,
              filter: function (entry) {
                return entry.folder === folder && entry.win !== iframeWin && entry.contextType !== 'target';
              },
              onComplete: function (res) {
                const payload = res.responseSent ? res.lastResponse : { ok: true };
                lastError = null;
                if (typeof responseCallback === 'function') {
                  try {
                    responseCallback(payload);
                  } catch (cbErr) {
                    addLog('error', 'runtime.sendMessage', 'Callback error: ' + cbErr.message);
                  }
                }
                resolve(payload);
              }
            });
          });
        },
        onMessage: createListenerBag(state.runtimeListeners)
      },

      storage: {
        local: makeStorageArea('local'),
        sync: makeStorageArea('sync'),
        session: makeStorageArea('session'),
        onChanged: createListenerBag(state.storageListeners)
      },

      tabs: {
        query: function (queryInfo, callback) {
          if (typeof queryInfo === 'function') {
            callback = queryInfo;
            queryInfo = {};
          }
          const q = queryInfo || {};
          return wrapAsync(function () {
            const matched = [];
            for (let i = 0; i < state.tabs.length; i++) {
              const t = state.tabs[i];
              const isAct = t.id === state.activeTabId;
              if (q.active === true && !isAct) continue;
              if (q.active === false && isAct) continue;
              if (q.url) {
                const patterns = Array.isArray(q.url) ? q.url : [q.url];
                let anyMatch = false;
                for (let p = 0; p < patterns.length; p++) {
                  if (urlMatchesPattern(t.url, patterns[p])) {
                    anyMatch = true;
                    break;
                  }
                }
                if (!anyMatch) continue;
              }
              matched.push(tabToChromeObject(t, i));
            }
            return matched;
          }, callback);
        },

        sendMessage: function (tabId, message, options, responseCallback) {
          if (typeof options === 'function') {
            responseCallback = options;
          }
          return new Promise(function (resolve) {
            const targetTab = state.tabs.find(function (t) { return t.id === tabId; }) || getActiveTab();
            if (!targetTab || !targetTab.frameEl) {
              lastError = { message: 'Could not establish connection. Receiving end does not exist.' };
              if (typeof responseCallback === 'function') responseCallback(undefined);
              resolve(undefined);
              return;
            }

            let targetWin = null;
            try {
              targetWin = targetTab.frameEl.contentWindow;
            } catch (err) {}

            flashTargetHighlight();
            const summaryPayload = message && message.action === 'START_MACRO' && Array.isArray(message.sequence)
              ? { action: 'START_MACRO', sequenceLength: message.sequence.length }
              : message;
            addLog(
              'message',
              'tabs.sendMessage',
              'Mengirim ' + ((message && message.action) || 'pesan') + ' ke Tab #' + targetTab.id + ' dari ' + contextType,
              summaryPayload
            );

            const sender = { id: extId, origin: contextType, tab: tabToChromeObject(targetTab) };
            dispatchMessageToListeners({
              pool: state.runtimeListeners,
              message: message,
              sender: sender,
              filter: function (entry) {
                return entry.folder === folder && entry.win === targetWin;
              },
              onComplete: function (doneRes) {
                if (doneRes.matchedCount === 0) {
                  lastError = { message: 'Could not establish connection. Receiving end does not exist.' };
                  if (typeof responseCallback === 'function') {
                    try {
                      responseCallback(undefined);
                    } catch (cbErr) {
                      addLog('error', 'tabs.sendMessage', 'Callback error: ' + cbErr.message);
                    }
                  }
                  resolve(undefined);
                  return;
                }

                const reply = doneRes.responseSent ? doneRes.lastResponse : { ok: true, forwarded: true };
                lastError = null;
                if (typeof responseCallback === 'function') {
                  try {
                    responseCallback(reply);
                  } catch (cbErr) {
                    addLog('error', 'tabs.sendMessage', 'Callback error: ' + cbErr.message);
                  }
                }
                resolve(reply);
              }
            });
          });
        },

        create: function (createProperties, callback) {
          return wrapAsync(function () {
            const url = createProperties && createProperties.url ? String(createProperties.url) : 'chrome://newtab';
            addLog('tabs', 'tabs.create', 'Membuka tab baru dari ' + contextType, { url: url });
            const created = openTabUrl(url, {
              active: createProperties ? createProperties.active !== false : true,
              reuseIfOpen: url.indexOf('options.html') !== -1
            });
            return tabToChromeObject(created);
          }, callback);
        },

        update: function (tabId, updateProperties, callback) {
          if (typeof tabId === 'object') {
            callback = updateProperties;
            updateProperties = tabId;
            tabId = state.activeTabId;
          }
          return wrapAsync(function () {
            const props = updateProperties || {};
            const tab = state.tabs.find(function (t) { return t.id === tabId; }) || getActiveTab();
            if (!tab) return null;
            if (props.url) {
              navigateTab(tab.id, props.url);
            }
            if (props.active === true) {
              switchTab(tab.id);
            }
            return tabToChromeObject(tab);
          }, callback);
        },

        remove: function (tabIds, callback) {
          return wrapAsync(function () {
            const ids = Array.isArray(tabIds) ? tabIds : [tabIds];
            for (let i = 0; i < ids.length; i++) {
              closeTab(ids[i]);
            }
            return undefined;
          }, callback);
        },

        reload: function (tabId, reloadProperties, callback) {
          if (typeof tabId === 'function') {
            callback = tabId;
            tabId = state.activeTabId;
          } else if (typeof reloadProperties === 'function') {
            callback = reloadProperties;
          }
          return wrapAsync(function () {
            const tab = state.tabs.find(function (t) { return t.id === tabId; }) || getActiveTab();
            if (tab) renderTabContent(tab);
            return undefined;
          }, callback);
        },

        onActivated: createListenerBag(state.tabActivatedListeners),
        onUpdated: createListenerBag(state.tabUpdatedListeners),
        onRemoved: createListenerBag(state.tabRemovedListeners)
      },

      windows: {
        create: function (createData, callback) {
          return wrapAsync(function () {
            const data = createData || {};
            const rawUrl = data.url ? String(data.url) : 'import.html';
            addLog('tabs', 'windows.create', 'Membuka Mini Window dari ' + contextType, { url: rawUrl });
            const win = openMiniWindow(rawUrl, data);
            return win || { id: 99, focused: true, type: 'popup' };
          }, callback);
        },
        remove: function (windowId, callback) {
          return wrapAsync(function () {
            closeMiniWindow(windowId);
            return undefined;
          }, callback);
        },
        getCurrent: function (callback) {
          return wrapAsync(function () {
            return { id: 1, focused: true, type: 'normal', state: 'normal' };
          }, callback);
        },
        onRemoved: createListenerBag(state.windowRemovedListeners)
      },

      action: {
        setBadgeText: function (details, callback) {
          return wrapAsync(function () {
            state.actionState.badgeText = details && details.text != null ? String(details.text) : '';
            syncPopupActionUi();
            return undefined;
          }, callback);
        },
        getBadgeText: function (details, callback) {
          if (typeof details === 'function') callback = details;
          return wrapAsync(function () {
            return state.actionState.badgeText;
          }, callback);
        },
        setBadgeBackgroundColor: function (details, callback) {
          return wrapAsync(function () {
            if (details && details.color) {
              state.actionState.badgeColor = String(details.color);
              syncPopupActionUi();
            }
            return undefined;
          }, callback);
        },
        setTitle: function (details, callback) {
          return wrapAsync(function () {
            if (details && details.title != null) {
              state.actionState.title = String(details.title);
              syncPopupActionUi();
            }
            return undefined;
          }, callback);
        },
        setPopup: function (details, callback) {
          return wrapAsync(function () {
            if (details && details.popup) {
              state.actionState.popup = String(details.popup);
            }
            return undefined;
          }, callback);
        }
      },

      alarms: {
        create: function (name, alarmInfo) {
          const alarmName = typeof name === 'string' ? name : '';
          const info = (typeof name === 'object' ? name : alarmInfo) || {};
          const delayMs = info.delayInMinutes ? Math.max(50, info.delayInMinutes * 60000) : (info.when ? Math.max(50, info.when - Date.now()) : 1000);
          if (state.alarmsMap.has(alarmName)) {
            clearTimeout(state.alarmsMap.get(alarmName).timerId);
          }
          const fireAlarm = function () {
            pruneDisconnectedListeners();
            const alarmObj = { name: alarmName, scheduledTime: Date.now(), periodInMinutes: info.periodInMinutes };
            const snapshot = Array.from(state.alarmListeners);
            for (let i = 0; i < snapshot.length; i++) {
              const entry = snapshot[i];
              if (entry.win && !isWindowAlive(entry.win)) {
                state.alarmListeners.delete(entry);
                continue;
              }
              try {
                entry.fn(alarmObj);
              } catch (err) {
                addLog('error', 'alarms.onAlarm', 'Listener error: ' + (err && err.message ? err.message : String(err)));
              }
            }
          };
          const timerId = setTimeout(fireAlarm, Math.min(delayMs, 60000));
          state.alarmsMap.set(alarmName, { name: alarmName, scheduledTime: Date.now() + delayMs, timerId: timerId });
          addLog('alarms', 'alarms.create', 'Alarm "' + (alarmName || 'default') + '" dibuat');
        },
        get: function (name, callback) {
          if (typeof name === 'function') { callback = name; name = ''; }
          return wrapAsync(function () {
            return state.alarmsMap.get(name || '') || null;
          }, callback);
        },
        getAll: function (callback) {
          return wrapAsync(function () {
            return Array.from(state.alarmsMap.values());
          }, callback);
        },
        clear: function (name, callback) {
          if (typeof name === 'function') { callback = name; name = ''; }
          return wrapAsync(function () {
            const item = state.alarmsMap.get(name || '');
            if (!item) return false;
            clearTimeout(item.timerId);
            state.alarmsMap.delete(name || '');
            return true;
          }, callback);
        },
        clearAll: function (callback) {
          return wrapAsync(function () {
            for (const item of state.alarmsMap.values()) {
              clearTimeout(item.timerId);
            }
            state.alarmsMap.clear();
            return true;
          }, callback);
        },
        onAlarm: createListenerBag(state.alarmListeners)
      },

      notifications: {
        create: function (notificationId, options, callback) {
          if (typeof notificationId === 'object') {
            callback = options;
            options = notificationId;
            notificationId = 'notif-' + Date.now();
          }
          return wrapAsync(function () {
            addLog('message', 'notifications.create', (options && options.title ? options.title + ': ' : '') + (options && options.message ? options.message : ''), options);
            return String(notificationId);
          }, callback);
        },
        clear: function (notificationId, callback) {
          return wrapAsync(function () { return true; }, callback);
        },
        onClicked: createListenerBag(state.notificationClickListeners)
      },

      contextMenus: {
        create: function (createProperties, callback) {
          const id = (createProperties && createProperties.id) || ('menu-' + Date.now());
          state.contextMenusMap.set(id, cloneVal(createProperties));
          if (typeof callback === 'function') callback();
          return id;
        },
        removeAll: function (callback) {
          return wrapAsync(function () {
            state.contextMenusMap.clear();
            return undefined;
          }, callback);
        },
        onClicked: createListenerBag(state.contextMenuListeners)
      },

      sidePanel: {
        setOptions: function (options, callback) {
          return wrapAsync(function () {
            return undefined;
          }, callback);
        },
        open: function (options, callback) {
          return wrapAsync(function () {
            return undefined;
          }, callback);
        }
      },

      scripting: {
        executeScript: function (injection, callback) {
          return wrapAsync(function () {
            addLog('tabs', 'scripting.executeScript', 'Eksekusi skrip simulasi', {
              target: injection && injection.target,
              files: injection && injection.files
            });
            return [{ result: true }];
          }, callback);
        }
      }
    };
  }

  // Dummy .pmr Sequence Builder & 1-Click Injector
  function buildSequenceFromCellValues(values) {
    const seq = [];
    for (let i = 0; i < values.length; i++) {
      const val = String(values[i]);
      for (let c = 0; c < val.length; c++) {
        seq.push({ key: val[c], delay: 25 });
      }
      if (i < values.length - 1) {
        seq.push({ key: 'Key.tab', delay: 25 });
      }
    }
    return seq;
  }

  function syncDummyButtonsUi() {
    const activeMode = state.mountedDummy ? state.mountedDummy.modeType : '';
    const pairs = [
      ['167', getEl('inject-dummy-167')],
      ['51', getEl('inject-dummy-51')],
      ['44', getEl('inject-dummy-44')]
    ];
    for (let i = 0; i < pairs.length; i++) {
      const mode = pairs[i][0];
      const btn = pairs[i][1];
      if (!btn) continue;
      const isAct = activeMode === mode;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }
  }

  function hydrateOpenExtensionViews() {
    const popupFrame = getEl('popup-frame');
    if (state.popupOpen && popupFrame && popupFrame.contentWindow) {
      try {
        popupFrame.contentWindow.dispatchEvent(new Event('focus'));
      } catch (err) {}
    }
    for (let i = 0; i < state.tabs.length; i++) {
      const t = state.tabs[i];
      if (t.type === 'ext' && t.frameEl && t.frameEl.contentWindow) {
        try {
          t.frameEl.contentWindow.dispatchEvent(new Event('focus'));
        } catch (err) {}
      }
    }
  }

  function detectMountedDummyFromStorage() {
    const store = readStorageMap(EXT_FOLDER, 'local');
    const saved = store && store.savedMacro;
    if (!saved || typeof saved !== 'object' || !saved.fileName) return;
    const m = String(saved.fileName).match(/^dummy_(operator[123])_(\d+)\.pmr$/i);
    if (!m) return;
    const presetKey = m[1].toLowerCase();
    const modeType = presetKey === 'operator2' ? '51' : (presetKey === 'operator3' ? '44' : '167');
    state.mountedDummy = {
      modeType: modeType,
      presetKey: presetKey,
      fileName: saved.fileName,
      cellCount: Number(saved.totalCells) || Number(m[2]) || 0,
      snapshot: cloneVal({
        savedMacro: store.savedMacro,
        macrosByPreset: store.macrosByPreset,
        operatorStandardCounts: store.operatorStandardCounts,
        headerMeta: store.headerMeta,
        activePreset: store.activePreset || presetKey,
        selectedCellsByPreset: store.selectedCellsByPreset || {},
        selectedCellIndices: Array.isArray(store.selectedCellIndices) ? store.selectedCellIndices : [],
        macroRunning: false,
        onlineDbAdminMode: false
      })
    };
    syncDummyButtonsUi();
  }

  function ensureMountedDummyHydrated() {
    if (!state.mountedDummy || !state.mountedDummy.snapshot) return;
    const store = readStorageMap(EXT_FOLDER, 'local');
    if (store.savedMacro && store.savedMacro.fileName === state.mountedDummy.fileName) {
      return;
    }
    const snap = cloneVal(state.mountedDummy.snapshot);
    const changes = {};
    const keys = Object.keys(snap);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      changes[k] = { oldValue: store[k], newValue: snap[k] };
      store[k] = snap[k];
    }
    writeStorageMap(EXT_FOLDER, store, 'local');
    broadcastStorageChange(EXT_FOLDER, changes, 'local');
  }

  function injectDummyPreset(modeType) {
    const store = readStorageMap(EXT_FOLDER, 'local');
    const existingByPreset = (store.selectedCellsByPreset && typeof store.selectedCellsByPreset === 'object')
      ? Object.assign({}, store.selectedCellsByPreset)
      : {};

    let presetKey = 'operator1';
    if (modeType === '51') presetKey = 'operator2';
    else if (modeType === '44') presetKey = 'operator3';

    const selectSet = new Set(SELECT_PARAM_INDICES[presetKey] || []);
    const selectDummyPool = ['AUTO', 'ON', 'RUN', 'MANUAL'];
    // Synchronous instant column resolution (zero blocking wait on remote Firestore)
    const columns = getInstantOperatorColumns(presetKey);
    const cellCount = columns.length;
    const fileName = 'dummy_' + presetKey + '_' + cellCount + '.pmr';
    const values = [];

    for (let i = 0; i < cellCount; i++) {
      const col = columns[i];
      if (selectSet.has(i + 1)) {
        values.push(selectDummyPool[i % selectDummyPool.length]);
      } else if (col && col.type === 'text') {
        values.push(i % 2 === 0 ? 'A' : 'ON');
      } else if (col && col.unit === '%') {
        values.push(i % 9 === 0 ? '100' : String(45 + (i % 50)) + '.0');
      } else if (i % 13 === 0) {
        values.push('0');
      } else {
        values.push(String(12 + (i % 75)) + '.' + String(i % 10));
      }
    }

    const sequence = buildSequenceFromCellValues(values);
    const headerMeta = columns.slice();
    const restoredSelected = Array.isArray(existingByPreset[presetKey])
      ? existingByPreset[presetKey].filter(function (idx) { return idx >= 0 && idx < cellCount; })
      : [];
    const existingMacrosByPreset = (store.macrosByPreset && typeof store.macrosByPreset === 'object')
      ? Object.assign({}, store.macrosByPreset)
      : {};
    const importedAt = new Date().toISOString();
    existingMacrosByPreset[presetKey] = {
      fileName: fileName,
      sequence: sequence,
      totalCells: cellCount,
      operatorKey: presetKey,
      importedAt: importedAt
    };

    const existingCounts = (store.operatorStandardCounts && typeof store.operatorStandardCounts === 'object')
      ? Object.assign({}, store.operatorStandardCounts)
      : { operator1: 167, operator2: 51, operator3: 44 };
    existingCounts[presetKey] = cellCount;

    const nextItems = {
      savedMacro: {
        fileName: fileName,
        sequence: sequence,
        totalCells: cellCount,
        operatorKey: presetKey,
        importedAt: importedAt
      },
      macrosByPreset: existingMacrosByPreset,
      operatorStandardCounts: existingCounts,
      headerMeta: headerMeta,
      activePreset: presetKey,
      selectedCellsByPreset: existingByPreset,
      selectedCellIndices: restoredSelected,
      macroRunning: false,
      onlineDbAdminMode: false
    };

    state.mountedDummy = {
      modeType: String(modeType || '167'),
      presetKey: presetKey,
      fileName: fileName,
      cellCount: cellCount,
      snapshot: cloneVal(nextItems)
    };
    syncDummyButtonsUi();

    const changes = {};
    const nextKeys = Object.keys(nextItems);
    for (let i = 0; i < nextKeys.length; i++) {
      const k = nextKeys[i];
      changes[k] = { oldValue: store[k], newValue: nextItems[k] };
      store[k] = nextItems[k];
    }
    if (Object.prototype.hasOwnProperty.call(store, 'fileSourceType')) {
      changes.fileSourceType = { oldValue: store.fileSourceType };
      delete store.fileSourceType;
    }

    writeStorageMap(EXT_FOLDER, store, 'local');
    broadcastStorageChange(EXT_FOLDER, changes, 'local');
    hydrateOpenExtensionViews();

    // Update/open DILOC tab matching presetKey without pulling user away from Options if Options is active
    const targetUrl = DILOC_URLS[presetKey] || DILOC_URLS.operator1;
    const activeTab = getActiveTab();
    const keepCurrentExtTab = Boolean(activeTab && activeTab.type === 'ext');
    const existingDiloc = state.tabs.find(function (t) { return t.type === 'diloc'; });
    if (existingDiloc) {
      if (!keepCurrentExtTab) {
        switchTab(existingDiloc.id);
      }
      if (existingDiloc.operatorKey !== presetKey) {
        navigateTab(existingDiloc.id, targetUrl);
      }
    } else {
      createTab(targetUrl, { active: !keepCurrentExtTab });
    }

    // Warm Firestore column metadata silently in background for future renders without blocking
    if (state.presetCacheSource[presetKey] !== 'firestore') {
      fetchOperatorColumns(presetKey, { silent: true, timeoutMs: 2500 }).catch(function () {});
    }

    addLog('storage', 'dummy.inject', 'Stay-mounted ' + fileName + ' (' + cellCount + ' data, preset: ' + presetKey + ')');
    return state.mountedDummy;
  }

  // Resizer (DevTools Drawer with tracked cleanup)
  function setupResizers() {
    const dtResizer = getEl('devtools-resizer');
    const dtDrawer = getEl('devtools-drawer');
    if (dtResizer && dtDrawer) {
      dtResizer.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        cleanupActiveDrag();
        const startY = e.clientY;
        const startH = dtDrawer.offsetHeight || 220;
        const maxH = Math.round((global.innerHeight || 800) * 0.6);
        function onMove(ev) {
          const nextH = Math.min(maxH, Math.max(110, startH + (startY - ev.clientY)));
          dtDrawer.style.height = nextH + 'px';
        }
        function onUp() {
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          if (state.activeDragCleanup === onUp) {
            state.activeDragCleanup = null;
          }
        }
        state.activeDragCleanup = onUp;
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
      });
    }
  }

  function setupDomEvents() {
    // Topbar actions
    const elInject167 = getEl('inject-dummy-167');
    const elInject51 = getEl('inject-dummy-51');
    const elInject44 = getEl('inject-dummy-44');
    const elDevtoolsBtn = getEl('devtools-toggle-btn');
    const elResetBtn = getEl('reset-storage-btn');

    if (elInject167) elInject167.addEventListener('click', function () { injectDummyPreset('167'); });
    if (elInject51) elInject51.addEventListener('click', function () { injectDummyPreset('51'); });
    if (elInject44) elInject44.addEventListener('click', function () { injectDummyPreset('44'); });

    if (elDevtoolsBtn) {
      elDevtoolsBtn.addEventListener('click', function () {
        setDevtoolsOpen(!state.devtoolsOpen);
      });
    }

    if (elResetBtn) {
      elResetBtn.addEventListener('click', function () {
        for (const item of state.alarmsMap.values()) {
          clearTimeout(item.timerId);
        }
        state.alarmsMap.clear();
        state.mountedDummy = null;
        syncDummyButtonsUi();

        const prevStore = readStorageMap(EXT_FOLDER, 'local');
        const removedChanges = {};
        const prevKeys = Object.keys(prevStore);
        for (let i = 0; i < prevKeys.length; i++) {
          removedChanges[prevKeys[i]] = { oldValue: cloneVal(prevStore[prevKeys[i]]) };
        }

        global.localStorage.removeItem(getStorageKey(EXT_FOLDER, 'local'));
        global.localStorage.removeItem(getStorageKey(EXT_FOLDER, 'sync'));
        global.localStorage.removeItem(getStorageKey(EXT_FOLDER, 'session'));
        global.localStorage.removeItem('pmr_options_theme');

        if (prevKeys.length > 0) {
          broadcastStorageChange(EXT_FOLDER, removedChanges, 'local');
        } else {
          renderStorageInspector();
        }
        addLog('storage', 'reset', 'Mock storage, dummy mount, & tema untuk "' + EXT_FOLDER + '" dihapus.');
        reloadCurrentTab();
        if (state.popupOpen) loadPopupIntoPopover();
      });
    }

    // Chrome Tab Strip events (delegated)
    const elTabsList = getEl('chrome-tabs-list');
    if (elTabsList) {
      elTabsList.addEventListener('click', function (e) {
        const closeBtn = e.target && e.target.closest ? e.target.closest('[data-close-tab-id]') : null;
        if (closeBtn) {
          e.stopPropagation();
          closeTab(Number(closeBtn.dataset.closeTabId));
          return;
        }
        const tabBtn = e.target && e.target.closest ? e.target.closest('[data-tab-id]') : null;
        if (tabBtn) {
          switchTab(Number(tabBtn.dataset.tabId));
        }
      });

      elTabsList.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          const tabBtn = e.target && e.target.closest ? e.target.closest('[data-tab-id]') : null;
          if (tabBtn && e.target === tabBtn) {
            e.preventDefault();
            switchTab(Number(tabBtn.dataset.tabId));
          }
        }
      });
    }

    const elNewTab = getEl('new-tab-btn');
    if (elNewTab) {
      elNewTab.addEventListener('click', function () {
        createTab('chrome://newtab', { active: true });
      });
    }

    // Navigation & Extension Action Button
    const elBack = getEl('nav-back-btn');
    const elFwd = getEl('nav-forward-btn');
    const elNavReload = getEl('nav-reload-btn');
    const elExtBtn = getEl('ext-action-btn');
    const elOmniboxForm = getEl('omnibox-form');
    const elOmniboxInput = getEl('omnibox-input');
    const elOpenOptions = getEl('open-options-btn');

    if (elBack) elBack.addEventListener('click', goBack);
    if (elFwd) elFwd.addEventListener('click', goForward);
    if (elNavReload) elNavReload.addEventListener('click', reloadWorkbenchAll);

    if (elExtBtn) {
      elExtBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        togglePopup();
      });
    }

    if (elOmniboxForm && elOmniboxInput) {
      elOmniboxForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const active = getActiveTab();
        if (active) {
          navigateTab(active.id, elOmniboxInput.value);
        } else {
          createTab(elOmniboxInput.value, { active: true });
        }
      });
    }

    if (elOpenOptions) {
      elOpenOptions.addEventListener('click', function () {
        openTabUrl('options.html', { reuseIfOpen: true, active: true });
      });
    }

    // DILOC Quickbar controls
    const elOpSelect = getEl('target-operator-select');
    const elClearTarget = getEl('target-clear-btn');

    if (elOpSelect) {
      elOpSelect.addEventListener('change', function () {
        const active = getActiveTab();
        const targetUrl = DILOC_URLS[elOpSelect.value] || DILOC_URLS.operator1;
        if (active && active.type === 'diloc') {
          navigateTab(active.id, targetUrl);
        } else {
          openTabUrl(targetUrl, { inCurrentTab: true });
        }
      });
    }

    if (elClearTarget) {
      elClearTarget.addEventListener('click', function () {
        const active = getActiveTab();
        if (!active || active.type !== 'diloc' || !active.frameEl) return;
        try {
          const doc = active.frameEl.contentDocument;
          if (!doc) return;
          const inputs = doc.querySelectorAll('.diloc-cell-input');
          let count = 0;
          inputs.forEach(function (inp) {
            if (inp.dataset && inp.dataset.pmrStatusSelect === 'true') return;
            inp.value = '';
            count += 1;
          });
          addLog('tabs', 'target.clear', 'Membersihkan ' + count + ' input sel di grid DILOC (' + active.operatorKey + ')');
        } catch (err) {}
      });
    }

    // Fallback overlay DILOC button
    const elFallbackDiloc = getEl('tab-fallback-diloc-btn');
    if (elFallbackDiloc) {
      elFallbackDiloc.addEventListener('click', function () {
        const active = getActiveTab();
        if (active) {
          navigateTab(active.id, DILOC_URLS.operator1);
        }
      });
    }

    // Popup retry
    const elPopupRetry = getEl('popup-retry-btn');
    if (elPopupRetry) {
      elPopupRetry.addEventListener('click', loadPopupIntoPopover);
    }

    // DevTools tabs & log controls
    const elSubConsole = getEl('subtab-console');
    const elSubStorage = getEl('subtab-storage');
    const elCopyAll = getEl('copy-all-logs-btn');
    const elClearLogs = getEl('clear-console-btn');
    const elCloseDevtools = getEl('close-devtools-btn');
    const elLogList = getEl('log-list');

    if (elSubConsole) elSubConsole.addEventListener('click', function () { setInspectorTab('console'); });
    if (elSubStorage) elSubStorage.addEventListener('click', function () { setInspectorTab('storage'); });

    if (elCopyAll) {
      elCopyAll.addEventListener('click', function () {
        if (state.logs.length === 0) return;
        const lines = state.logs.map(function (item) {
          const base = '[' + item.wib + '] [' + item.source + '] ' + item.summary;
          return item.payloadText ? (base + '\n' + item.payloadText) : base;
        }).join('\n\n');
        copyTextSafe(lines, elCopyAll);
      });
    }

    if (elClearLogs) {
      elClearLogs.addEventListener('click', function () {
        state.logs = [];
        renderLogs();
      });
    }

    if (elCloseDevtools) {
      elCloseDevtools.addEventListener('click', function () {
        setDevtoolsOpen(false);
      });
    }

    if (elLogList) {
      elLogList.addEventListener('click', function (e) {
        const btn = e.target && e.target.closest ? e.target.closest('.log-copy-btn') : null;
        if (!btn) return;
        const idx = Number(btn.dataset.logIndex);
        const entry = state.logs[idx];
        if (entry && entry.payloadText) {
          copyTextSafe(entry.payloadText, btn);
        }
      });
    }

    // Guarded Popup Auto-Dismiss on outside click, tab-iframe focus, & Escape
    document.addEventListener('pointerdown', function (e) {
      if (!state.popupOpen) return;
      const now = Date.now();
      if (now < state.popupOpenGuardUntil) return;
      if (now < state.filePickerGuardUntil) return;

      const t = e.target;
      const pop = getEl('ext-popup-popover');
      const extBtn = getEl('ext-action-btn');
      if (pop && pop.contains(t)) return;
      if (extBtn && extBtn.contains(t)) return;
      if (t && t.closest && t.closest('.mini-window-floating')) return;

      closePopup('outside-click');
    }, true);

    global.addEventListener('blur', function () {
      if (!state.popupOpen) return;
      const now = Date.now();
      if (now < state.popupOpenGuardUntil) return;
      if (now < state.filePickerGuardUntil) return;

      setTimeout(function () {
        if (!state.popupOpen) return;
        const tNow = Date.now();
        if (tNow < state.popupOpenGuardUntil || tNow < state.filePickerGuardUntil) return;
        const activeEl = document.activeElement;
        if (activeEl && activeEl.classList && activeEl.classList.contains('mini-window-iframe')) {
          return;
        }
        if (activeEl && activeEl.classList && activeEl.classList.contains('browser-tab-frame')) {
          closePopup('tab-iframe-click');
        }
      }, 0);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.popupOpen) {
        if (Date.now() < state.filePickerGuardUntil) return;
        closePopup('escape-key');
      }
    });

    global.addEventListener('resize', function () {
      if (state.popupOpen) {
        positionPopupPopover();
      }
      for (const rec of state.miniWindows.values()) {
        clampFloatingWindowToViewport(rec.el);
      }
    });
  }

  // Public Workbench Bridge exposed for injected iframe scripts
  global.__CHROME_WORKBENCH__ = {
    createChromeApi: createChromeApi,
    normalizeExtRelativePath: normalizeExtRelativePath,
    openMiniWindow: openMiniWindow,
    closeMiniWindow: closeMiniWindow,
    closePopup: closePopup,
    openTabUrl: openTabUrl,
    reloadWorkbenchAll: reloadWorkbenchAll,
    setDevtoolsOpen: setDevtoolsOpen,
    injectDummyPreset: injectDummyPreset,
    getMountedDummy: function () { return state.mountedDummy ? cloneVal(state.mountedDummy) : null; },
    notifyFilePickerOpening: notifyFilePickerOpening,
    copyTextSafe: copyTextSafe,
    dispatchMessageToListeners: dispatchMessageToListeners,
    broadcastStorageChange: broadcastStorageChange,
    logAssetError: function (ctx, tag, src) {
      addLog('asset', 'asset.' + (ctx || 'frame'), 'Gagal memuat <' + tag + '> asset: ' + (src || '(unknown)'));
    },
    navigateRelative: function (href) {
      const clean = String(href || '').trim();
      if (!clean) return false;
      if (clean.indexOf('options.html') !== -1 || clean.indexOf('popup.html') !== -1 || clean.indexOf('import.html') !== -1) {
        openTabUrl(clean, { reuseIfOpen: true, active: true });
        return true;
      }
      return false;
    }
  };

  function boot() {
    detectMountedDummyFromStorage();
    renderLogs();
    renderStorageInspector();
    setupPopupFrameHeightSync();
    setupResizers();
    setupDomEvents();
    setDevtoolsOpen(true);

    loadManifest().then(function () {
      createTab(DILOC_URLS.operator1, { active: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
