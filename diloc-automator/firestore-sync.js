/**
 * Modul sinkronisasi master parameter Cloud Firestore (Read-Only REST API v1)
 * + cache lokal chrome.storage.local & helper format timestamp lokal.
 */

const MASTER_OPERATOR_KEYS = ['operator1', 'operator2', 'operator3'];
let activeMasterSyncPromise = null;

function getFirebaseConfigSafe() {
  const cfg = (typeof DILOC_FIREBASE_CONFIG === 'object' && DILOC_FIREBASE_CONFIG)
    ? DILOC_FIREBASE_CONFIG
    : {};
  const docMap = (cfg.docMap && typeof cfg.docMap === 'object') ? cfg.docMap : {};
  const adminDocMap = (cfg.adminDocMap && typeof cfg.adminDocMap === 'object') ? cfg.adminDocMap : {};
  return {
    projectId: String(cfg.projectId || 'urea1b-project-database').trim(),
    apiKey: String(cfg.apiKey || '').trim(),
    collectionName: String(cfg.collectionName || 'diloc_master_parameter').trim(),
    docMap: {
      operator1: String(docMap.operator1 || 'oplap_1').trim(),
      operator2: String(docMap.operator2 || 'oplap_2').trim(),
      operator3: String(docMap.operator3 || 'oplap_3').trim()
    },
    adminCollectionName: String(cfg.adminCollectionName || 'diloc_admin_mode').trim(),
    adminDocMap: {
      operator1: String(adminDocMap.operator1 || 'OPERATOR 1').trim(),
      operator2: String(adminDocMap.operator2 || 'OPERATOR 2').trim(),
      operator3: String(adminDocMap.operator3 || 'OPERATOR 3').trim()
    }
  };
}

function buildFirestoreCollectionDocumentUrl(collectionName, docId) {
  const cfg = getFirebaseConfigSafe();
  const project = encodeURIComponent(cfg.projectId);
  const collection = encodeURIComponent(String(collectionName || '').trim());
  const documentId = encodeURIComponent(String(docId || '').trim());
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${collection}/${documentId}`;
  return cfg.apiKey ? `${baseUrl}?key=${encodeURIComponent(cfg.apiKey)}` : baseUrl;
}

function buildFirestoreDocumentUrl(docId) {
  const cfg = getFirebaseConfigSafe();
  return buildFirestoreCollectionDocumentUrl(cfg.collectionName, docId);
}

function decodeFirestoreValue(valueNode) {
  if (!valueNode || typeof valueNode !== 'object') return valueNode;

  if (Object.prototype.hasOwnProperty.call(valueNode, 'nullValue')) {
    return null;
  }
  if (Object.prototype.hasOwnProperty.call(valueNode, 'stringValue')) {
    return String(valueNode.stringValue);
  }
  if (Object.prototype.hasOwnProperty.call(valueNode, 'booleanValue')) {
    return Boolean(valueNode.booleanValue);
  }
  if (Object.prototype.hasOwnProperty.call(valueNode, 'integerValue')) {
    const n = Number(valueNode.integerValue);
    return Number.isNaN(n) ? 0 : n;
  }
  if (Object.prototype.hasOwnProperty.call(valueNode, 'doubleValue')) {
    const n = Number(valueNode.doubleValue);
    return Number.isNaN(n) ? 0 : n;
  }
  if (Object.prototype.hasOwnProperty.call(valueNode, 'timestampValue')) {
    return String(valueNode.timestampValue);
  }
  if (valueNode.arrayValue && typeof valueNode.arrayValue === 'object') {
    const vals = Array.isArray(valueNode.arrayValue.values) ? valueNode.arrayValue.values : [];
    return vals.map(decodeFirestoreValue);
  }
  if (valueNode.mapValue && typeof valueNode.mapValue === 'object') {
    const fields = (valueNode.mapValue.fields && typeof valueNode.mapValue.fields === 'object')
      ? valueNode.mapValue.fields
      : {};
    const obj = {};
    for (const key of Object.keys(fields)) {
      obj[key] = decodeFirestoreValue(fields[key]);
    }
    return obj;
  }

  return valueNode;
}

function normalizeMasterParameterList(rawList) {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];

  const normalized = rawList
    .filter(item => item && typeof item === 'object')
    .map((item, idx) => {
      const rawIdx = typeof item.index === 'number' && Number.isFinite(item.index)
        ? item.index
        : (typeof item.index === 'string' && /^\d+$/.test(item.index.trim()) ? parseInt(item.index.trim(), 10) : idx);
      const rawOptions = Array.isArray(item.options)
        ? item.options
        : (Array.isArray(item.choices) ? item.choices : (Array.isArray(item.values) ? item.values : null));

      const entry = {
        index: rawIdx,
        equipment: String(item.equipment ?? item.group ?? item.area ?? '-').trim() || '-',
        tag: String(item.tag ?? item.code ?? item.id ?? `Sel #${idx + 1}`).trim() || `Sel #${idx + 1}`,
        unit: String(item.unit ?? item.satuan ?? '-').trim() || '-',
        type: String(item.type ?? item.inputType ?? 'number').trim().toLowerCase() || 'number'
      };

      const rawLabel = String(item.label ?? item.name ?? item.nama ?? '').trim();
      if (rawLabel) {
        entry.label = rawLabel;
      }
      if (rawOptions) {
        const cleanOpts = rawOptions.map(o => String(o ?? '').trim()).filter(Boolean);
        if (cleanOpts.length > 0) {
          entry.options = cleanOpts;
        }
      }
      return entry;
    });

  if (normalized.length > 1) {
    normalized.sort((a, b) => a.index - b.index);
  }

  return normalized.map((entry, idx) => ({
    ...entry,
    index: idx
  }));
}

function extractParametersFromFirestoreDoc(docJson) {
  if (!docJson) return [];

  if (Array.isArray(docJson)) {
    return normalizeMasterParameterList(docJson);
  }

  if (typeof docJson !== 'object') return [];

  if (docJson.fields && typeof docJson.fields === 'object') {
    const fields = docJson.fields;
    const candidateField =
      fields.parameters ||
      fields.items ||
      fields.data ||
      fields.columns ||
      fields.list ||
      null;

    if (candidateField) {
      const decoded = decodeFirestoreValue(candidateField);
      if (typeof decoded === 'string') {
        try {
          const parsed = JSON.parse(decoded);
          return normalizeMasterParameterList(
            Array.isArray(parsed) ? parsed : (parsed && (parsed.parameters || parsed.items || parsed.data || []))
          );
        } catch (err) {
          return [];
        }
      }
      if (Array.isArray(decoded)) {
        return normalizeMasterParameterList(decoded);
      }
      if (decoded && typeof decoded === 'object') {
        return normalizeMasterParameterList(decoded.parameters || decoded.items || decoded.data || []);
      }
    }

    const decodedFields = {};
    for (const k of Object.keys(fields)) {
      decodedFields[k] = decodeFirestoreValue(fields[k]);
    }
    const directArr = decodedFields.parameters || decodedFields.items || decodedFields.data || decodedFields.columns;
    if (Array.isArray(directArr)) {
      return normalizeMasterParameterList(directArr);
    }
  }

  const plainArr = docJson.parameters || docJson.items || docJson.data || docJson.columns;
  if (Array.isArray(plainArr)) {
    return normalizeMasterParameterList(plainArr);
  }

  return [];
}

function isMetaRandomizableAllowed(meta) {
  if (!meta || typeof meta !== 'object') return true;
  const rawType = String(meta.type || '').trim().toLowerCase();
  if (rawType) {
    if (/(select|dropdown|text|string|status|bool|checkbox|label|readonly|locked|option|enum|note|catatan)/.test(rawType)) {
      return false;
    }
    if (/(number|numeric|float|int|integer|decimal)/.test(rawType)) {
      return true;
    }
  }
  const rawUnit = String(meta.unit || '').trim().toLowerCase();
  if (/^(select|dropdown|status|teks|text|boolean|opsi|pilihan)$/.test(rawUnit)) {
    return false;
  }
  return true;
}

function getCellRandomizeLockReason(cell, meta) {
  if (!cell) return 'text';
  if (cell.isDropdownArrow) return 'dropdown';
  if (meta && /(select|dropdown|option|enum)/i.test(String(meta.type || ''))) return 'dropdown';
  if (cell.isPureZero) return 'zero';
  if (!cell.isNumeric) return 'text';
  if (meta && !isMetaRandomizableAllowed(meta)) return 'text';
  return '';
}

function formatLocalTimestamp(isoOrDate, fallback = '') {
  if (!isoOrDate) return fallback;
  const dateObj = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) {
    return fallback;
  }
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yy = String(dateObj.getFullYear() % 100).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

function formatExportTimestampParts(dateInput) {
  const candidate = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  const d = Number.isNaN(candidate.getTime()) ? new Date() : candidate;
  return {
    yyyy: String(d.getFullYear()),
    mm: String(d.getMonth() + 1).padStart(2, '0'),
    dd: String(d.getDate()).padStart(2, '0'),
    hh: String(d.getHours()).padStart(2, '0'),
    min: String(d.getMinutes()).padStart(2, '0')
  };
}

function computeCountsFromCacheAndStorage(cacheObj, storedCounts, macrosByPreset) {
  const next = { operator1: 0, operator2: 0, operator3: 0 };
  for (const opKey of MASTER_OPERATOR_KEYS) {
    if (cacheObj && Array.isArray(cacheObj[opKey]) && cacheObj[opKey].length > 0) {
      next[opKey] = cacheObj[opKey].length;
    } else if (storedCounts && typeof storedCounts === 'object') {
      const n = parseInt(storedCounts[opKey], 10);
      if (Number.isInteger(n) && n > 0) {
        next[opKey] = n;
      }
    }
    if (next[opKey] === 0 && macrosByPreset && macrosByPreset[opKey]) {
      const mCount = parseInt(macrosByPreset[opKey].totalCells, 10);
      if (Number.isInteger(mCount) && mCount > 0) {
        next[opKey] = mCount;
      }
    }
  }
  return next;
}

async function getMasterCacheAndCountsFromStorage() {
  try {
    const data = await chrome.storage.local.get([
      'masterParametersCache',
      'operatorStandardCounts',
      'lastMasterSyncAt',
      'macrosByPreset'
    ]);
    const cache = (data && data.masterParametersCache && typeof data.masterParametersCache === 'object')
      ? data.masterParametersCache
      : {};
    const counts = computeCountsFromCacheAndStorage(
      cache,
      data ? data.operatorStandardCounts : null,
      data ? data.macrosByPreset : null
    );
    const lastMasterSyncAt = (data && typeof data.lastMasterSyncAt === 'string') ? data.lastMasterSyncAt : '';
    return { cache, counts, lastMasterSyncAt };
  } catch (err) {
    return {
      cache: {},
      counts: { operator1: 0, operator2: 0, operator3: 0 },
      lastMasterSyncAt: ''
    };
  }
}

async function fetchSingleFirestoreMasterDoc(opKey) {
  const cfg = getFirebaseConfigSafe();
  const docId = cfg.docMap[opKey];
  if (!docId) {
    throw new Error(`Document ID untuk ${opKey} tidak dikonfigurasi.`);
  }
  const url = buildFirestoreDocumentUrl(docId);
  const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} (${docId})`);
  }
  const docJson = await resp.json();
  const params = extractParametersFromFirestoreDoc(docJson);
  if (!Array.isArray(params) || params.length === 0) {
    throw new Error(`Parameter ${docId} kosong atau tidak valid.`);
  }
  return params;
}

async function syncMasterParametersFromFirestore() {
  if (activeMasterSyncPromise) {
    return activeMasterSyncPromise;
  }

  activeMasterSyncPromise = (async () => {
    const existingState = await getMasterCacheAndCountsFromStorage();
    const existingCache = (existingState.cache && typeof existingState.cache === 'object')
      ? { ...existingState.cache }
      : {};

    try {
      const results = await Promise.all(
        MASTER_OPERATOR_KEYS.map(async (opKey) => {
          const params = await fetchSingleFirestoreMasterDoc(opKey);
          return [opKey, params];
        })
      );

      const nextCache = {};
      const nextCounts = {};
      for (const [opKey, params] of results) {
        nextCache[opKey] = params;
        nextCounts[opKey] = params.length;
      }

      const syncedAt = new Date().toISOString();
      const storageUpdate = {
        masterParametersCache: nextCache,
        operatorStandardCounts: nextCounts,
        lastMasterSyncAt: syncedAt
      };

      try {
        const cur = await chrome.storage.local.get(['activePreset']);
        if (cur && cur.activePreset && Array.isArray(nextCache[cur.activePreset])) {
          storageUpdate.headerMeta = nextCache[cur.activePreset];
        }
      } catch (e) {}

      await chrome.storage.local.set(storageUpdate);

      return {
        ok: true,
        cache: nextCache,
        counts: nextCounts,
        lastMasterSyncAt: syncedAt,
        error: ''
      };
    } catch (err) {
      return {
        ok: false,
        cache: existingCache,
        counts: existingState.counts,
        lastMasterSyncAt: existingState.lastMasterSyncAt,
        error: err && err.message ? err.message : 'Gagal terhubung ke Firestore.'
      };
    } finally {
      activeMasterSyncPromise = null;
    }
  })();

  return activeMasterSyncPromise;
}

function tryParseJsonCandidate(val) {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return null;
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    return null;
  }
}

function isRawPmrEventList(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.some(item => item && typeof item === 'object' && ('key' in item || 'event_type' in item));
}

function sanitizeOnlineCellEntries(list) {
  return list.map((item, idx) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const copy = { ...item };
      if (typeof copy.arrowIndex === 'number' && !Number.isNaN(copy.arrowIndex) && copy.arrowIndex >= 1) {
        return copy;
      }
      if (Object.prototype.hasOwnProperty.call(copy, 'value')) {
        copy.value = (copy.value === null || copy.value === undefined) ? '' : String(copy.value);
      } else if (Object.prototype.hasOwnProperty.call(copy, 'val')) {
        copy.val = (copy.val === null || copy.val === undefined) ? '' : String(copy.val);
      } else {
        copy.value = '';
      }
      if (copy.index === undefined) {
        copy.index = idx;
      }
      return copy;
    }
    if (item === null || item === undefined) {
      return '';
    }
    return String(item);
  });
}

function inspectOnlinePayloadStats(payload, expectedCount = 0) {
  if (!payload || typeof payload !== 'object') {
    return {
      hasData: false,
      totalCells: 0,
      nonEmptyCellCount: 0,
      emptyCellCount: 0,
      expectedCount: Number(expectedCount) || 0,
      isIncomplete: false
    };
  }

  let rawList = null;
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (Array.isArray(payload.cells)) {
    rawList = payload.cells;
  } else if (Array.isArray(payload.values)) {
    rawList = payload.values;
  } else if (Array.isArray(payload.data)) {
    rawList = payload.data;
  } else if (Array.isArray(payload.sequence)) {
    rawList = payload.sequence;
  } else if (Array.isArray(payload.events)) {
    rawList = payload.events;
  } else if (Array.isArray(payload.actions)) {
    rawList = payload.actions;
  }

  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      hasData: false,
      totalCells: 0,
      nonEmptyCellCount: 0,
      emptyCellCount: 0,
      expectedCount: Number(expectedCount) || 0,
      isIncomplete: false
    };
  }

  if (isRawPmrEventList(rawList)) {
    if (typeof parsePMRData === 'function' && typeof groupSequenceIntoCells === 'function') {
      const seq = parsePMRData(payload);
      const grouped = groupSequenceIntoCells(seq);
      const totalCells = grouped.length;
      const nonEmptyCellCount = grouped.filter(c => c.isDropdownArrow || String(c.rawValue ?? '').trim() !== '').length;
      const emptyCellCount = Math.max(0, totalCells - nonEmptyCellCount);
      const hasData = totalCells > 0 && nonEmptyCellCount > 0;
      const exp = Number(expectedCount) || 0;
      const isIncomplete = hasData && (emptyCellCount > 0 || (exp > 0 && totalCells !== exp));
      return {
        hasData,
        totalCells,
        nonEmptyCellCount,
        emptyCellCount,
        expectedCount: exp,
        isIncomplete
      };
    }
    return {
      hasData: true,
      totalCells: rawList.length,
      nonEmptyCellCount: rawList.length,
      emptyCellCount: 0,
      expectedCount: Number(expectedCount) || 0,
      isIncomplete: false
    };
  }

  let nonEmptyCellCount = 0;
  for (const item of rawList) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      if (typeof item.arrowIndex === 'number' && !Number.isNaN(item.arrowIndex) && item.arrowIndex >= 1) {
        nonEmptyCellCount += 1;
        continue;
      }
      const raw = Object.prototype.hasOwnProperty.call(item, 'value') ? item.value : item.val;
      if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
        nonEmptyCellCount += 1;
      }
    } else if (item !== null && item !== undefined && String(item).trim() !== '') {
      nonEmptyCellCount += 1;
    }
  }

  const totalCells = rawList.length;
  const emptyCellCount = Math.max(0, totalCells - nonEmptyCellCount);
  const hasData = totalCells > 0 && nonEmptyCellCount > 0;
  const exp = Number(expectedCount) || 0;
  const isIncomplete = hasData && (emptyCellCount > 0 || (exp > 0 && totalCells !== exp));

  return {
    hasData,
    totalCells,
    nonEmptyCellCount,
    emptyCellCount,
    expectedCount: exp,
    isIncomplete
  };
}

function normalizeOnlinePayloadObject(candidate, opKey) {
  if (!candidate) return null;
  const opNum = opKey === 'operator2' ? 2 : (opKey === 'operator3' ? 3 : 1);

  if (Array.isArray(candidate)) {
    if (candidate.length === 0) return null;
    if (isRawPmrEventList(candidate)) {
      return candidate;
    }
    return {
      format: 'diloc-automator-preset',
      opLap: opNum,
      cells: sanitizeOnlineCellEntries(candidate)
    };
  }

  if (typeof candidate !== 'object') return null;

  if (Array.isArray(candidate.cells)) {
    return {
      ...candidate,
      format: candidate.format || 'diloc-automator-preset',
      opLap: candidate.opLap || opNum,
      cells: sanitizeOnlineCellEntries(candidate.cells)
    };
  }

  if (Array.isArray(candidate.values) && !isRawPmrEventList(candidate.values)) {
    return {
      ...candidate,
      values: sanitizeOnlineCellEntries(candidate.values)
    };
  }

  if (Array.isArray(candidate.data) && !isRawPmrEventList(candidate.data)) {
    return {
      ...candidate,
      data: sanitizeOnlineCellEntries(candidate.data)
    };
  }

  if (Array.isArray(candidate.sequence) || Array.isArray(candidate.events) || Array.isArray(candidate.actions)) {
    return candidate;
  }

  return null;
}

function extractAdminSavePayloadFromFirestoreDoc(docJson, opKey) {
  if (!docJson || typeof docJson !== 'object') {
    return { payload: null, fileName: '', updatedAt: '' };
  }

  let decodedRoot = docJson;
  if (docJson.fields && typeof docJson.fields === 'object') {
    decodedRoot = decodeFirestoreValue({ mapValue: { fields: docJson.fields } });
  }

  if (!decodedRoot || typeof decodedRoot !== 'object') {
    return { payload: null, fileName: '', updatedAt: '' };
  }

  const opNum = opKey === 'operator2' ? 2 : (opKey === 'operator3' ? 3 : 1);
  const defaultFileName = `DILOC_OpLap${opNum}_Online.json`;
  const rootFileName = String(
    decodedRoot.fileName || decodedRoot.filename || decodedRoot.name || ''
  ).trim();
  const rootUpdatedAt = String(
    decodedRoot.exportedAt || decodedRoot.updatedAt || docJson.updateTime || ''
  ).trim();

  // 1. Cek jika dokumen langsung menyimpan struktur cells/values/events di root fields
  const directNormalized = normalizeOnlinePayloadObject(decodedRoot, opKey);
  if (directNormalized) {
    return {
      payload: directNormalized,
      fileName: rootFileName || defaultFileName,
      updatedAt: rootUpdatedAt
    };
  }

  // 2. Cek wrapper field (payload, json, data, preset, save, content, file, macro, saveData)
  const wrapperKeys = ['payload', 'json', 'data', 'preset', 'save', 'saveData', 'content', 'file', 'macro', 'macroData'];
  for (const wKey of wrapperKeys) {
    if (!Object.prototype.hasOwnProperty.call(decodedRoot, wKey) || decodedRoot[wKey] === null || decodedRoot[wKey] === undefined) {
      continue;
    }
    let inner = decodedRoot[wKey];
    if (typeof inner === 'string') {
      inner = tryParseJsonCandidate(inner);
    }
    const normalized = normalizeOnlinePayloadObject(inner, opKey);
    if (normalized) {
      const innerFileName = (inner && typeof inner === 'object' && !Array.isArray(inner))
        ? String(inner.fileName || inner.filename || '').trim()
        : '';
      return {
        payload: normalized,
        fileName: rootFileName || innerFileName || defaultFileName,
        updatedAt: rootUpdatedAt
      };
    }
  }

  return {
    payload: null,
    fileName: rootFileName || defaultFileName,
    updatedAt: rootUpdatedAt
  };
}

async function fetchSingleOnlineDbOperatorDoc(opKey, expectedCount = 0) {
  const cfg = getFirebaseConfigSafe();
  const docId = cfg.adminDocMap[opKey];
  const label = docId || (opKey === 'operator2' ? 'OPERATOR 2' : (opKey === 'operator3' ? 'OPERATOR 3' : 'OPERATOR 1'));

  if (!docId) {
    return {
      opKey,
      docId: label,
      exists: false,
      hasData: false,
      disabled: true,
      isIncomplete: false,
      totalCells: 0,
      nonEmptyCellCount: 0,
      emptyCellCount: 0,
      expectedCount: Number(expectedCount) || 0,
      fileName: '',
      updatedAt: '',
      payload: null,
      networkError: false,
      error: 'Document ID belum dikonfigurasi.'
    };
  }

  const url = buildFirestoreCollectionDocumentUrl(cfg.adminCollectionName, docId);
  try {
    const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (resp.status === 404) {
      return {
        opKey,
        docId: label,
        exists: false,
        hasData: false,
        disabled: true,
        isIncomplete: false,
        totalCells: 0,
        nonEmptyCellCount: 0,
        emptyCellCount: 0,
        expectedCount: Number(expectedCount) || 0,
        fileName: '',
        updatedAt: '',
        payload: null,
        networkError: false,
        error: ''
      };
    }
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} (${label})`);
    }
    const docJson = await resp.json();
    const extracted = extractAdminSavePayloadFromFirestoreDoc(docJson, opKey);
    const stats = inspectOnlinePayloadStats(extracted.payload, expectedCount);

    return {
      opKey,
      docId: label,
      exists: true,
      hasData: stats.hasData,
      disabled: !stats.hasData,
      isIncomplete: stats.isIncomplete,
      totalCells: stats.totalCells,
      nonEmptyCellCount: stats.nonEmptyCellCount,
      emptyCellCount: stats.emptyCellCount,
      expectedCount: stats.expectedCount,
      fileName: extracted.fileName,
      updatedAt: extracted.updatedAt,
      payload: stats.hasData ? extracted.payload : null,
      networkError: false,
      error: ''
    };
  } catch (err) {
    return {
      opKey,
      docId: label,
      exists: false,
      hasData: false,
      disabled: true,
      isIncomplete: false,
      totalCells: 0,
      nonEmptyCellCount: 0,
      emptyCellCount: 0,
      expectedCount: Number(expectedCount) || 0,
      fileName: '',
      updatedAt: '',
      payload: null,
      networkError: true,
      error: err && err.message ? err.message : `Gagal memuat ${label}`
    };
  }
}

async function fetchOnlineDbOperatorCatalog(expectedCounts = null) {
  let counts = expectedCounts;
  if (!counts) {
    const state = await getMasterCacheAndCountsFromStorage();
    counts = state.counts || { operator1: 0, operator2: 0, operator3: 0 };
  }

  const entries = await Promise.all(
    MASTER_OPERATOR_KEYS.map(opKey => fetchSingleOnlineDbOperatorDoc(opKey, Number(counts[opKey]) || 0))
  );

  const byOperator = {};
  let anyNetworkError = false;
  let firstError = '';
  for (const item of entries) {
    byOperator[item.opKey] = item;
    if (item.networkError && !anyNetworkError) {
      anyNetworkError = true;
      firstError = item.error;
    }
  }

  return {
    ok: !anyNetworkError,
    entries,
    byOperator,
    error: firstError
  };
}

