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
      operator1: String(adminDocMap.operator1 || 'oplap_1').trim(),
      operator2: String(adminDocMap.operator2 || 'oplap_2').trim(),
      operator3: String(adminDocMap.operator3 || 'oplap_3').trim()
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

function isNumericMeta(meta) {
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
  return !/^(select|dropdown|status|teks|text|boolean|opsi|pilihan)$/.test(rawUnit);
}

function getCellKind(cell, meta) {
  if (cell.isDropdownArrow || /(select|dropdown|option|enum)/i.test(String((meta && meta.type) || ''))) {
    return 'dropdown';
  }
  return cell.isNumeric && isNumericMeta(meta) ? 'number' : 'text';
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

// DILOC Editor mengirim "DD/MM/YY HH:mm" (WIB), yang salah dibaca new Date() sebagai MM/DD.
function parseTimestamp(input) {
  if (input === null || input === undefined || input === '') return null;
  let dateObj;
  if (input instanceof Date || typeof input === 'number') {
    dateObj = new Date(input);
  } else {
    const rawStr = String(input).trim();
    const local = rawStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})[ ,]+(\d{1,2})[:.](\d{2})/);
    if (local) {
      const [, dd, mm, yy, hh, min] = local;
      const pad = v => v.padStart(2, '0');
      dateObj = new Date(`${yy.length === 2 ? `20${yy}` : yy}-${pad(mm)}-${pad(dd)}T${pad(hh)}:${min}:00+07:00`);
    } else if (/^\d{10,13}$/.test(rawStr)) {
      dateObj = new Date(rawStr.length === 10 ? Number(rawStr) * 1000 : Number(rawStr));
    } else {
      dateObj = new Date(rawStr);
    }
  }
  return Number.isNaN(dateObj.getTime()) ? null : dateObj;
}

const ONLINE_DATA_STALE_MINUTES = 60;

// Umur data ONLINE DB untuk ditampilkan. isStale juga true jika waktunya tidak diketahui.
function describeOnlineDataAge(updatedAt, now = Date.now()) {
  const dateObj = parseTimestamp(updatedAt);
  if (!dateObj) return { text: 'Waktu data tidak diketahui', isStale: true };

  const minutes = Math.floor((now - dateObj.getTime()) / 60000);
  const stamp = formatWibTimestamp(dateObj);
  if (minutes < -5) return { text: `${stamp} (jam HP/PC tidak cocok)`, isStale: true };

  let age = 'baru saja';
  if (minutes >= 1440) age = `${Math.floor(minutes / 1440)} hari lalu`;
  else if (minutes >= 60) age = `${Math.floor(minutes / 60)} jam lalu`;
  else if (minutes >= 1) age = `${minutes} menit lalu`;
  return { text: `${stamp} (${age})`, isStale: minutes > ONLINE_DATA_STALE_MINUTES };
}

// Waktu isi per sel dari DILOC Editor v1.15.0+. null = tidak perlu dicek (kosong atau
// teks/dropdown), '' = waktunya tidak diketahui. Editor lama tidak mengirim filledAt: [].
function extractOnlineFilledAt(payload) {
  const cells = payload && Array.isArray(payload.cells) ? payload.cells : [];
  if (!cells.some(c => c && c.filledAt !== undefined)) return [];
  return cells.map(c => (
    !c || c.type === 'text' || String(c.value ?? '').trim() === '' ? null : String(c.filledAt || '')
  ));
}

// Nomor kolom (mulai 1) yang angkanya belum diperbarui di Editor
function getOldOnlineColumns(filledAtList, now = Date.now()) {
  return (Array.isArray(filledAtList) ? filledAtList : []).reduce((columns, filledAt, idx) => {
    if (filledAt === null) return columns;
    const ms = Date.parse(filledAt);
    if (Number.isNaN(ms) || now - ms > ONLINE_DATA_STALE_MINUTES * 60000) columns.push(idx + 1);
    return columns;
  }, []);
}

function formatWibTimestamp(isoOrDate, fallback = '') {
  const dateObj = parseTimestamp(isoOrDate);
  if (!dateObj) return fallback;

  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = fmt.formatToParts(dateObj);
    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    if (map.day && map.month && map.year && map.hour && map.minute) {
      const hh = map.hour === '24' ? '00' : map.hour;
      return `${map.day}/${map.month}/${map.year} ${hh}:${map.minute} WIB`;
    }
  } catch (e) {}

  const wibMs = dateObj.getTime() + (7 * 60 * 60 * 1000);
  const wibDate = new Date(wibMs);
  const dd = String(wibDate.getUTCDate()).padStart(2, '0');
  const mm = String(wibDate.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(wibDate.getUTCFullYear());
  const hh = String(wibDate.getUTCHours()).padStart(2, '0');
  const min = String(wibDate.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min} WIB`;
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
    decodedRoot.exportedAt || decodedRoot.updatedAt || decodedRoot.lastUpdated || docJson.updateTime || ''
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
      const innerUpdatedAt = (inner && typeof inner === 'object' && !Array.isArray(inner))
        ? String(inner.exportedAt || inner.updatedAt || '').trim()
        : '';
      return {
        payload: normalized,
        fileName: rootFileName || innerFileName || defaultFileName,
        updatedAt: rootUpdatedAt || innerUpdatedAt
      };
    }
  }

  return {
    payload: null,
    fileName: rootFileName || defaultFileName,
    updatedAt: rootUpdatedAt
  };
}

function hashFnv1a32(str, seed = 2166136261) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function buildOnlinePayloadFingerprint(payload, updatedAt = '', fileName = '') {
  if (!payload || typeof payload !== 'object') return '';
  let serialized = '';
  try {
    if (Array.isArray(payload)) {
      serialized = JSON.stringify(payload);
    } else if (Array.isArray(payload.cells)) {
      serialized = JSON.stringify(payload.cells.map(c => (
        c && typeof c === 'object'
          ? { v: c.value ?? c.val ?? '', a: c.arrowIndex ?? null }
          : String(c ?? '')
      )));
    } else if (Array.isArray(payload.values)) {
      serialized = JSON.stringify(payload.values);
    } else if (Array.isArray(payload.data)) {
      serialized = JSON.stringify(payload.data);
    } else if (Array.isArray(payload.sequence)) {
      serialized = JSON.stringify(payload.sequence);
    } else if (Array.isArray(payload.events)) {
      serialized = JSON.stringify(payload.events);
    } else if (Array.isArray(payload.actions)) {
      serialized = JSON.stringify(payload.actions);
    } else {
      serialized = JSON.stringify(payload);
    }
  } catch (e) {
    serialized = String(payload);
  }
  const h1 = hashFnv1a32(serialized, 2166136261);
  const h2 = hashFnv1a32(serialized, 3735928559);
  return `${String(fileName || '')}|${String(updatedAt || '')}|${serialized.length}|${h1}${h2}`;
}

async function fetchSingleOnlineDbOperatorDoc(opKey, expectedCount = 0, options = {}) {
  const cfg = getFirebaseConfigSafe();
  const docId = cfg.adminDocMap[opKey];
  const displayLabel = opKey === 'operator2' ? 'OPERATOR 2' : (opKey === 'operator3' ? 'OPERATOR 3' : 'OPERATOR 1');

  if (!docId) {
    return {
      opKey,
      docId: '',
      label: displayLabel,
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
      fingerprint: '',
      payload: null,
      networkError: false,
      error: 'Document ID belum dikonfigurasi.'
    };
  }

  const url = buildFirestoreCollectionDocumentUrl(cfg.adminCollectionName, docId);
  const timeoutMs = Number(options && options.timeoutMs) > 0 ? Number(options.timeoutMs) : 0;
  let controller = null;
  let timeoutId = null;

  try {
    const fetchOpts = { method: 'GET', cache: 'no-store' };
    if (timeoutMs > 0 && typeof AbortController === 'function') {
      controller = new AbortController();
      fetchOpts.signal = controller.signal;
    }

    const fetchPromise = fetch(url, fetchOpts);
    const resp = timeoutMs > 0
      ? await Promise.race([
          fetchPromise,
          new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
              if (controller) {
                try { controller.abort(); } catch (e) {}
              }
              reject(new Error(`Timeout mengambil ${displayLabel}`));
            }, timeoutMs);
          })
        ])
      : await fetchPromise;

    if (resp.status === 404) {
      return {
        opKey,
        docId,
        label: displayLabel,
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
        fingerprint: '',
        payload: null,
        networkError: false,
        error: ''
      };
    }
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} (${displayLabel})`);
    }
    const docJson = await resp.json();
    const extracted = extractAdminSavePayloadFromFirestoreDoc(docJson, opKey);
    const stats = inspectOnlinePayloadStats(extracted.payload, expectedCount);
    const fingerprint = stats.hasData
      ? buildOnlinePayloadFingerprint(extracted.payload, extracted.updatedAt, extracted.fileName)
      : '';

    return {
      opKey,
      docId,
      label: displayLabel,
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
      fingerprint,
      payload: stats.hasData ? extracted.payload : null,
      networkError: false,
      error: ''
    };
  } catch (err) {
    return {
      opKey,
      docId,
      label: displayLabel,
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
      fingerprint: '',
      payload: null,
      networkError: true,
      error: err && err.message ? err.message : `Gagal memuat ${displayLabel}`
    };
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  }
}

async function fetchOnlineDbOperatorCatalog(expectedCounts = null, options = {}) {
  let counts = expectedCounts;
  if (!counts) {
    const state = await getMasterCacheAndCountsFromStorage();
    counts = state.counts || { operator1: 0, operator2: 0, operator3: 0 };
  }

  const entries = await Promise.all(
    MASTER_OPERATOR_KEYS.map(opKey => fetchSingleOnlineDbOperatorDoc(opKey, Number(counts[opKey]) || 0, options))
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

async function syncOnlineDbOperatorUpdateToStorage(opKey = '', options = {}) {
  const forcePrePlay = Boolean(options && options.forcePrePlay);
  const timeoutMs = Number(options && options.timeoutMs) > 0 ? Number(options.timeoutMs) : 3500;

  let current;
  try {
    current = await chrome.storage.local.get([
      'onlineDbAdminMode',
      'savedMacro',
      'macroRunning',
      'operatorStandardCounts',
      'activePreset'
    ]);
  } catch (err) {
    return { ok: false, fallbackUsed: true, updated: false, error: 'Gagal membaca storage lokal.' };
  }

  const saved = current && current.savedMacro;
  if (!current || current.onlineDbAdminMode !== true || !saved || saved.isOnlineDbTemp !== true) {
    return { ok: false, skipped: true, updated: false, reason: 'inactive' };
  }

  if (!forcePrePlay && current.macroRunning === true) {
    return { ok: false, skipped: true, updated: false, reason: 'running' };
  }

  const targetOp = (opKey && MASTER_OPERATOR_KEYS.includes(opKey))
    ? opKey
    : ((saved.onlineDbOperator && MASTER_OPERATOR_KEYS.includes(saved.onlineDbOperator))
      ? saved.onlineDbOperator
      : ((saved.operatorKey && MASTER_OPERATOR_KEYS.includes(saved.operatorKey))
        ? saved.operatorKey
        : ((current.activePreset && MASTER_OPERATOR_KEYS.includes(current.activePreset)) ? current.activePreset : '')));

  if (!targetOp) {
    return { ok: false, skipped: true, updated: false, reason: 'no_operator' };
  }

  const expectedCount = Number(current.operatorStandardCounts && current.operatorStandardCounts[targetOp]) || 0;
  const entry = await fetchSingleOnlineDbOperatorDoc(targetOp, expectedCount, { timeoutMs });

  if (!entry || entry.networkError || !entry.hasData || !entry.payload) {
    return {
      ok: false,
      fallbackUsed: true,
      updated: false,
      entry,
      error: (entry && entry.error) ? entry.error : `Data ${targetOp} kosong atau tidak terhubung.`
    };
  }

  let latestCheck;
  try {
    latestCheck = await chrome.storage.local.get(['onlineDbAdminMode', 'savedMacro', 'macroRunning']);
  } catch (err) {
    return { ok: false, skipped: true, updated: false, reason: 'storage_error' };
  }

  const latestSaved = latestCheck && latestCheck.savedMacro;
  if (!latestCheck || latestCheck.onlineDbAdminMode !== true || !latestSaved || latestSaved.isOnlineDbTemp !== true) {
    return { ok: false, skipped: true, updated: false, reason: 'cancelled' };
  }

  if (!forcePrePlay && latestCheck.macroRunning === true) {
    return { ok: false, skipped: true, updated: false, reason: 'running' };
  }

  const existingFp = String(latestSaved.onlineSyncFingerprint || '');
  const existingTs = String(latestSaved.onlineUpdatedAt || '');
  if (existingFp && entry.fingerprint && existingFp === entry.fingerprint) {
    return { ok: true, updated: false, entry, savedMacro: latestSaved };
  }
  if (!existingFp && existingTs && entry.updatedAt && existingTs === entry.updatedAt) {
    return { ok: true, updated: false, entry, savedMacro: latestSaved };
  }

  if (typeof persistImportedMacroFile !== 'function') {
    return { ok: false, fallbackUsed: true, updated: false, error: 'Parser belum siap.' };
  }

  try {
    const result = await persistImportedMacroFile(
      entry.fileName || latestSaved.fileName || `${targetOp}_Online.json`,
      entry.payload,
      {
        isOnlineDbTemp: true,
        forcedOperatorKey: targetOp,
        onlineUpdatedAt: entry.updatedAt,
        onlineSyncFingerprint: entry.fingerprint,
        keepRunningState: true
      }
    );
    return {
      ok: true,
      updated: true,
      entry,
      result,
      savedMacro: result.savedMacro,
      headerMeta: result.headerMeta
    };
  } catch (err) {
    return {
      ok: false,
      fallbackUsed: true,
      updated: false,
      entry,
      error: err && err.message ? err.message : 'Gagal memperbarui data ONLINE DB.'
    };
  }
}

function createOnlineDbLiveSyncController(options = {}) {
  const getContext = typeof options.getContext === 'function'
    ? options.getContext
    : (() => ({ active: false, paused: false }));
  const onTick = typeof options.onTick === 'function'
    ? options.onTick
    : (async () => {});
  const intervalMs = Math.max(1500, Number(options.intervalMs) || 4000);

  let timerId = null;
  let active = false;
  let paused = false;
  let epoch = 0;
  let inFlightPromise = null;

  const clearScheduledTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleNext = (expectedEpoch) => {
    clearScheduledTimer();
    if (!active || paused || expectedEpoch !== epoch) return;
    timerId = setTimeout(() => {
      timerId = null;
      runTick(expectedEpoch);
    }, intervalMs);
  };

  const runTick = async (expectedEpoch) => {
    if (!active || paused || expectedEpoch !== epoch) return;
    const ctx = getContext() || {};
    if (!ctx.active || ctx.paused) {
      if (!ctx.active) {
        stop();
      } else {
        pause();
      }
      return;
    }

    if (inFlightPromise) {
      scheduleNext(expectedEpoch);
      return;
    }

    inFlightPromise = (async () => {
      try {
        await onTick(ctx);
      } catch (e) {}
    })();

    try {
      await inFlightPromise;
    } finally {
      inFlightPromise = null;
      if (active && !paused && expectedEpoch === epoch) {
        const afterCtx = getContext() || {};
        if (afterCtx.active && !afterCtx.paused) {
          scheduleNext(expectedEpoch);
        } else if (!afterCtx.active) {
          stop();
        } else {
          pause();
        }
      }
    }
  };

  const start = (runImmediate = false) => {
    active = true;
    paused = false;
    epoch += 1;
    const myEpoch = epoch;
    clearScheduledTimer();
    if (runImmediate) {
      runTick(myEpoch);
    } else {
      scheduleNext(myEpoch);
    }
  };

  const pause = () => {
    paused = true;
    epoch += 1;
    clearScheduledTimer();
  };

  const resume = (runImmediate = false) => {
    if (!active) {
      start(runImmediate);
      return;
    }
    if (!paused) return;
    paused = false;
    epoch += 1;
    const myEpoch = epoch;
    clearScheduledTimer();
    if (runImmediate) {
      runTick(myEpoch);
    } else {
      scheduleNext(myEpoch);
    }
  };

  const stop = () => {
    active = false;
    paused = false;
    epoch += 1;
    clearScheduledTimer();
  };

  const syncState = (shouldRun, isPaused, runImmediateOnActivate = false) => {
    if (!shouldRun) {
      stop();
      return;
    }
    if (isPaused) {
      if (!active) active = true;
      pause();
      return;
    }
    if (!active || paused) {
      start(runImmediateOnActivate);
    }
  };

  return {
    start,
    pause,
    resume,
    stop,
    syncState,
    isActive: () => active,
    isPaused: () => paused,
    isInFlight: () => Boolean(inFlightPromise)
  };
}

