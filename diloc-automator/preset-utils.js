/**
 * Metadata preset operator, nilai Export JSON, dan daftar key chrome.storage.local.
 */

function resolveCleanExportValue(cell, meta = null) {
  if (!cell) return '';
  if (cell.isDropdownArrow) {
    const rawOpts = meta && Array.isArray(meta.options) ? meta.options : [];
    const validOpts = rawOpts
      .map(o => String(o ?? '').trim())
      .filter(txt => txt !== '' && !/^(select\.{0,3}|pilih\.{0,3}|-+|--.*)?$/i.test(txt));
    if (validOpts.length > 0) {
      const picked = validOpts[Math.max(0, (Number(cell.arrowStepIndex) || 1) - 1)];
      // Urutan di luar daftar tetap diekspor sebagai token, jangan ditebak ke opsi terakhir
      return picked ?? String(cell.rawValue ?? '');
    }
    return String(cell.rawValue ?? '');
  }
  return String(cell.rawValue ?? '');
}

function normalizeHeaderMetadata(rawJson) {
  const list = Array.isArray(rawJson)
    ? rawJson
    : (rawJson.parameters || rawJson.items || rawJson.data || []);

  if (!Array.isArray(list) || list.length === 0) return [];

  return list.map((item, idx) => {
    const rawOptions = Array.isArray(item.options)
      ? item.options
      : (Array.isArray(item.choices) ? item.choices : (Array.isArray(item.values) ? item.values : null));
    const entry = {
      index: typeof item.index === 'number' ? item.index : idx,
      equipment: String(item.equipment || item.group || item.area || '-').trim(),
      tag: String(item.tag || item.code || item.id || `Sel #${idx + 1}`).trim(),
      label: String(item.label || item.name || item.nama || '').trim(),
      unit: String(item.unit || item.satuan || '-').trim(),
      type: String(item.type || '').trim().toLowerCase()
    };
    if (rawOptions) {
      entry.options = rawOptions.map(o => String(o ?? '').trim()).filter(Boolean);
    }
    return entry;
  });
}

async function fetchBuiltInPreset(presetKey) {
  if (!presetKey || !['operator1', 'operator2', 'operator3'].includes(presetKey)) return null;

  try {
    const data = await chrome.storage.local.get(['masterParametersCache']);
    const cache = data && data.masterParametersCache && typeof data.masterParametersCache === 'object'
      ? data.masterParametersCache
      : null;
    if (cache && Array.isArray(cache[presetKey]) && cache[presetKey].length > 0) {
      return normalizeHeaderMetadata(cache[presetKey]);
    }
  } catch (e) {}

  if (typeof syncMasterParametersFromFirestore === 'function') {
    const syncRes = await syncMasterParametersFromFirestore();
    if (syncRes && syncRes.cache && Array.isArray(syncRes.cache[presetKey]) && syncRes.cache[presetKey].length > 0) {
      return normalizeHeaderMetadata(syncRes.cache[presetKey]);
    }
  }

  return null;
}

const UNIFIED_STORAGE_KEYS = [
  'savedMacro',
  'macrosByPreset',
  'activePreset',
  'headerMeta',
  'masterParametersCache',
  'operatorStandardCounts',
  'lastMasterSyncAt',
  'typingSpeedMs',
  'rowCount',
  'allowOutsideShift',
  'macroRunning',
  'onlineDbAdminMode',
  'optionsTheme'
];

// Sisa fitur Randomize (dihapus di v2.5.0)
function removeLegacyRandomizeStorage() {
  return chrome.storage.local
    .remove(['randomMode', 'randomRange', 'selectedCellsByPreset', 'selectedCellIndices'])
    .catch(() => {});
}
