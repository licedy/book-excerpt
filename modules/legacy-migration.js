// ============================================================================
// 旧数据导入与空间清理模块（独立单文件，平时几乎零开销，也可随时整体移除）
// 职责：
//   1. 将构画插件的旧「坐标」数据（user/files/sp-anchor-*.json 及早期 sp-anchor IDB）
//      无损复制到新书摘的「笔记」（user/files/be-coord-*.json）；
//   2. 扫描聊天楼层时无感承接构画旧楼层标记（sp_coordinate_anchor → be_coord_anchor）；
//   3. 将原版书摘遗留在浏览器 localStorage / IndexedDB 中的旧数据迁至酒馆数据目录；
//   4. 在用户确认导入无误后，提供安全清理构画旧坐标文件与本机旧版书摘浏览器缓存的功能。
// ============================================================================

import { readFile, uploadFile, uploadJson, deleteFile } from './tavern-storage.js';
import { readReplyMarker, writeReplyMarker, normalizeId, formatBytes } from './coord-schema.js';

const LEGACY_COORD_INDEX = 'sp-anchor-index.json';
const LEGACY_COORD_PREFIX = 'sp-anchor-';
const LEGACY_COORD_IDB = 'sp-anchor';
const LEGACY_MARKER_KEY = 'sp_coordinate_anchor';

const LEGACY_BE_LS_SETTINGS = 'book-excerpt:settings';
const LEGACY_BE_LS_NOTES = 'book-excerpt:notes';
const LEGACY_BE_IMG_DB = 'book-excerpt-images';
const LEGACY_BE_IMG_STORE = 'images';

function legacyCoordFileName(id) {
  return `${LEGACY_COORD_PREFIX}${String(id).replace(/[^a-zA-Z0-9_.-]/g, '')}.json`;
}

async function idbExists(win, dbName) {
  const idb = win.indexedDB;
  if (!idb) return false;
  if (typeof idb.databases === 'function') {
    try {
      const list = await idb.databases();
      if (Array.isArray(list)) return list.some(d => d && d.name === dbName);
    } catch (e) {}
  }
  return true;
}

async function readLegacyCoordIdb(win) {
  const idb = win.indexedDB;
  if (!idb || typeof idb.open !== 'function') return [];
  if (!(await idbExists(win, LEGACY_COORD_IDB))) return [];
  try {
    let createdFresh = false;
    const db = await new Promise(resolve => {
      let req;
      try { req = idb.open(LEGACY_COORD_IDB); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => {
        createdFresh = true;
        try { req.transaction?.abort?.(); } catch (e) {}
      };
      req.onsuccess = () => resolve(createdFresh ? null : req.result);
      req.onerror = () => resolve(null);
    });
    if (!db) return [];
    try {
      if (!db.objectStoreNames?.contains?.('items')) return [];
      const rows = await new Promise(resolve => {
        try {
          const req = db.transaction('items', 'readonly').objectStore('items').getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (e) {
          resolve([]);
        }
      });
      return rows.filter(x => x && x.id);
    } finally {
      try { db.close(); } catch (e) {}
    }
  } catch (e) {
    return [];
  }
}

async function readLegacyBookExcerptImagesIdb(win) {
  const idb = win.indexedDB;
  if (!idb || typeof idb.open !== 'function') return new Map();
  const map = new Map();
  if (!(await idbExists(win, LEGACY_BE_IMG_DB))) return map;
  try {
    let createdFresh = false;
    const db = await new Promise(resolve => {
      let req;
      try { req = idb.open(LEGACY_BE_IMG_DB); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => {
        createdFresh = true;
        try { req.transaction?.abort?.(); } catch (e) {}
      };
      req.onsuccess = () => resolve(createdFresh ? null : req.result);
      req.onerror = () => resolve(null);
    });
    if (!db) return map;
    try {
      if (!db.objectStoreNames?.contains?.(LEGACY_BE_IMG_STORE)) return map;
      await new Promise(resolve => {
        try {
          const tx = db.transaction(LEGACY_BE_IMG_STORE, 'readonly');
          const store = tx.objectStore(LEGACY_BE_IMG_STORE);
          const req = store.openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (cursor) {
              if (cursor.value && cursor.value.data) {
                map.set(String(cursor.key), cursor.value);
              }
              cursor.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    } finally {
      try { db.close(); } catch (e) {}
    }
  } catch (e) {}
  return map;
}

// 1. 构画「坐标」 → 新书摘「笔记」一次性无感迁移（只读构画，不删源文件）
export async function migrateLegacyCoordinates({ win = window, coordStore, force = false } = {}) {
  if (!coordStore) return { skipped: true, importedItems: 0, importedTags: 0 };
  if (!force) {
    const already = await coordStore.indexExists().catch(() => false);
    if (already) return { skipped: true, importedItems: 0, importedTags: 0 };
  }

  let legacyTags = [];
  const legacyItems = [];
  const seenIds = new Set();

  // 来源 A：酒馆用户目录 user/files/sp-anchor-index.json + sp-anchor-<id>.json
  const idxRes = await readFile(win, LEGACY_COORD_INDEX, { asJson: true }).catch(() => ({ missing: true, value: null }));
  if (!idxRes.missing && idxRes.value && Array.isArray(idxRes.value.items)) {
    legacyTags = Array.isArray(idxRes.value.tags) ? idxRes.value.tags : [];
    for (const meta of idxRes.value.items) {
      if (!meta || !meta.id) continue;
      const itemRes = await readFile(win, legacyCoordFileName(meta.id), { asJson: true }).catch(() => ({ missing: true, value: null }));
      const full = (!itemRes.missing && itemRes.value) ? itemRes.value : meta;
      if (full && full.id && !seenIds.has(String(full.id))) {
        seenIds.add(String(full.id));
        legacyItems.push(full);
      }
    }
  }

  // 来源 B：极早期浏览器 IndexedDB sp-anchor（如有）
  const idbRows = await readLegacyCoordIdb(win);
  for (const row of idbRows) {
    if (row && row.id && !seenIds.has(String(row.id))) {
      seenIds.add(String(row.id));
      legacyItems.push(row);
    }
  }

  if (!legacyItems.length && !legacyTags.length) {
    return { skipped: false, empty: true, importedItems: 0, importedTags: 0 };
  }

  const res = await coordStore.importBatch({
    tags: legacyTags,
    items: legacyItems,
    overwrite: false,
  });
  return { skipped: false, empty: false, ...res };
}

// 2. 楼层旧标记无感承接适配器（sp_coordinate_anchor → be_coord_anchor）
export function createLegacyMarkerAdapter() {
  const upgraded = new WeakSet();
  return function readOrUpgradeLegacyMarker(message, savedItems, persistChat) {
    const legacy = readReplyMarker(message, LEGACY_MARKER_KEY);
    if (!legacy) return null;
    if (!savedItems.has(normalizeId(legacy.itemId))) return null;
    if (!upgraded.has(message)) {
      upgraded.add(message);
      writeReplyMarker(message, legacy.itemId);
      if (typeof persistChat === 'function') {
        try { persistChat(); } catch (e) {}
      }
    }
    return legacy;
  };
}

// 3. 原版书摘浏览器旧数据 → 酒馆数据目录一次性兜底迁移
export async function migrateLegacyBookExcerptBrowserData({
  win = window,
  version,
  files,
  imgPrefix,
  force = false,
} = {}) {
  let rawSettings = null;
  let rawNotes = null;
  try {
    const s = win.localStorage?.getItem(LEGACY_BE_LS_SETTINGS);
    if (s) rawSettings = JSON.parse(s);
  } catch (e) {}
  try {
    const n = win.localStorage?.getItem(LEGACY_BE_LS_NOTES);
    if (n && n !== '{}') rawNotes = JSON.parse(n);
  } catch (e) {}

  if (!rawSettings && !rawNotes) {
    return { skipped: true, migratedSettings: false, migratedNotes: false, migratedImages: 0 };
  }

  let migratedSettings = false;
  let migratedNotes = false;
  let migratedImages = 0;

  // 若强制导入，或酒馆数据目录尚无对应文件（404）才写入，避免误覆盖已有新数据
  const [remoteSettings, remoteNotes] = await Promise.all([
    readFile(win, files.settings, { asJson: true }).catch(() => ({ missing: false, value: null })),
    readFile(win, files.notes, { asJson: true }).catch(() => ({ missing: false, value: null })),
  ]);

  if (rawSettings && (force || remoteSettings.missing)) {
    const imagesMap = {};
    const idbImages = await readLegacyBookExcerptImagesIdb(win);
    for (const [key, rec] of idbImages.entries()) {
      try {
        const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' })[rec.type] || 'png';
        const fileName = `${imgPrefix}${String(key).replace(/[^a-zA-Z0-9_\-.]/g, '_')}.${ext}`;
        await uploadFile(win, fileName, new Uint8Array(rec.data));
        imagesMap[key] = fileName;
        migratedImages++;
      } catch (e) {}
    }
    await uploadJson(win, files.settings, {
      app: 'book-excerpt',
      kind: 'settings',
      v: 1,
      version: version || '1.7.0',
      savedAt: Date.now(),
      data: rawSettings,
      images: imagesMap,
    });
    migratedSettings = true;
  }

  if (rawNotes && Object.keys(rawNotes).length && (force || remoteNotes.missing)) {
    await uploadJson(win, files.notes, {
      app: 'book-excerpt',
      kind: 'notes',
      v: 1,
      version: version || '1.7.0',
      savedAt: Date.now(),
      data: rawNotes,
    });
    migratedNotes = true;
  }

  return {
    skipped: !migratedSettings && !migratedNotes,
    migratedSettings,
    migratedNotes,
    migratedImages,
  };
}

function deleteIndexedDb(win, dbName) {
  const idb = win.indexedDB;
  if (!idb || typeof idb.deleteDatabase !== 'function') return Promise.resolve(false);
  return new Promise(resolve => {
    try {
      const req = idb.deleteDatabase(dbName);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

function listLegacyBookExcerptLsKeys(win) {
  const keys = [];
  let bytes = 0;
  try {
    const ls = win.localStorage;
    if (!ls) return { keys, bytes };
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (!k) continue;
      if (k.startsWith('book-excerpt:') || k.startsWith('book-excerpt-')) {
        const val = ls.getItem(k) || '';
        keys.push(k);
        bytes += (k.length + val.length) * 2;
      }
    }
  } catch (e) {}
  return { keys, bytes };
}

// 4. 探测与清理：构画旧坐标占用（user/files/sp-anchor-*.json + 浏览器 sp-anchor IDB）
export async function inspectLegacyCoordinates(win = window) {
  const idxRes = await readFile(win, LEGACY_COORD_INDEX, { asJson: true }).catch(() => ({ missing: true, value: null }));
  const hasIndex = !idxRes.missing && !!idxRes.value;
  const itemIds = hasIndex && Array.isArray(idxRes.value.items)
    ? [...new Set(idxRes.value.items.map(x => x?.id).filter(Boolean).map(String))]
    : [];
  const fileCount = (hasIndex ? 1 : 0) + itemIds.length;
  const idbRows = await readLegacyCoordIdb(win);
  return { hasIndex, itemIds, fileCount, idbCount: idbRows.length };
}

export async function cleanupLegacyCoordinates(win = window) {
  const info = await inspectLegacyCoordinates(win);
  let deletedFiles = 0;
  for (const id of info.itemIds) {
    try {
      await deleteFile(win, legacyCoordFileName(id));
      deletedFiles++;
    } catch (e) {}
  }
  if (info.hasIndex) {
    try {
      await deleteFile(win, LEGACY_COORD_INDEX);
      deletedFiles++;
    } catch (e) {}
  }
  const deletedIdb = info.idbCount > 0 ? await deleteIndexedDb(win, LEGACY_COORD_IDB) : false;
  return { deletedFiles, deletedIdb, idbCount: info.idbCount };
}

// 5. 探测与清理：本机旧版书摘浏览器缓存（localStorage + IndexedDB book-excerpt-images）
export async function inspectLegacyBookExcerptBrowserCache(win = window) {
  const { keys, bytes: lsBytes } = listLegacyBookExcerptLsKeys(win);
  const idbImages = await readLegacyBookExcerptImagesIdb(win);
  let imgBytes = 0;
  for (const rec of idbImages.values()) {
    imgBytes += Number(rec?.data?.byteLength) || 0;
  }
  return {
    lsKeys: keys,
    lsCount: keys.length,
    lsBytes,
    imgCount: idbImages.size,
    imgBytes,
    totalBytes: lsBytes + imgBytes,
  };
}

export async function cleanupLegacyBookExcerptBrowserCache(win = window) {
  const info = await inspectLegacyBookExcerptBrowserCache(win);
  let removedKeys = 0;
  for (const k of info.lsKeys) {
    try {
      win.localStorage?.removeItem(k);
      removedKeys++;
    } catch (e) {}
  }
  const deletedIdb = await deleteIndexedDb(win, LEGACY_BE_IMG_DB);
  return {
    removedKeys,
    deletedIdb,
    imgCount: info.imgCount,
    freedBytes: info.totalBytes,
  };
}

// 6. 设置页内的旧数据导入与空间清理控制区
export function renderLegacyMigrationSection({
  container,
  win,
  coordStore,
  coordFeature,
  coordUI,
  version,
  files,
  imgPrefix,
  onReloadRemote,
  confirm,
  toast,
}) {
  if (!container) return;
  const block = win.document.createElement('div');
  block.className = 'be-sec';
  block.id = 'be-legacy-migration-sec';
  block.innerHTML = `
    <h4>旧数据导入与空间清理</h4>
    <div class="be-row" style="gap:6px;flex-wrap:wrap;">
      <button type="button" class="be-btn" id="be-mig-coord-btn">从构画导入坐标</button>
      <button type="button" class="be-btn" id="be-mig-browser-btn">从本机浏览器导入旧书摘</button>
    </div>
    <div class="be-row" style="gap:6px;flex-wrap:wrap;margin-top:6px;">
      <button type="button" class="be-btn danger" id="be-clean-coord-btn">清理构画旧坐标占用</button>
      <button type="button" class="be-btn danger" id="be-clean-browser-btn">清理本机旧书摘浏览器缓存</button>
    </div>
    <div class="be-hint">导入只复制不删原数据；确认新「摘抄 / 笔记」完整无误后，可用下方清理按钮释放构画旧坐标文件（sp-anchor-*）与本机浏览器旧缓存（不影响酒馆数据目录中的新数据）。</div>
  `;
  container.appendChild(block);

  block.querySelector('#be-mig-coord-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await migrateLegacyCoordinates({ win, coordStore, force: true });
      if (res.empty) {
        toast?.('未在酒馆数据目录或本机发现构画坐标数据', 'info');
      } else {
        await coordFeature?.refreshSavedKeys?.({ force: true });
        coordUI?.refresh?.();
        toast?.(`已导入 ${res.importedItems} 条坐标笔记、${res.importedTags} 个标签（跳过已存在 ${res.skippedItems || 0} 条）`, 'success');
      }
    } catch (err) {
      toast?.(`导入构画坐标失败：${err?.message || err}`, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  block.querySelector('#be-mig-browser-btn')?.addEventListener('click', async (e) => {
    const ok = confirm ? await confirm({ title: '导入本机旧书摘', text: '将当前浏览器缓存中的旧版书摘设置、摘抄与图片导入并覆盖酒馆数据目录，是否继续？', okText: '导入' }) : { ok: true };
    if (!ok || !ok.ok) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await migrateLegacyBookExcerptBrowserData({ win, version, files, imgPrefix, force: true });
      if (res.skipped) {
        toast?.('当前浏览器里没有发现旧版书摘数据', 'info');
      } else {
        await onReloadRemote?.();
        toast?.(`已导入本机旧书摘（设置:${res.migratedSettings ? '是' : '否'} / 摘抄:${res.migratedNotes ? '是' : '否'} / 图片:${res.migratedImages}张）`, 'success');
      }
    } catch (err) {
      toast?.(`导入旧书摘失败：${err?.message || err}`, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  block.querySelector('#be-clean-coord-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const info = await inspectLegacyCoordinates(win);
      if (info.fileCount === 0 && info.idbCount === 0) {
        toast?.('没有发现可清理的构画旧坐标文件或缓存', 'info');
        return;
      }
      const desc = `检测到酒馆数据目录中有 ${info.fileCount} 个构画旧坐标文件（sp-anchor-*）${info.idbCount ? `，以及本机浏览器缓存 ${info.idbCount} 条` : ''}。\n\n仅清理构画的旧坐标文件与旧缓存，不会影响新「笔记」数据。请确认新「笔记」内容完整后再删除，是否继续？`;
      const ok = confirm ? await confirm({ title: '清理构画旧坐标占用', text: desc, okText: '确认清理' }) : { ok: true };
      if (!ok || !ok.ok) return;
      const res = await cleanupLegacyCoordinates(win);
      toast?.(`已清理 ${res.deletedFiles} 个构画旧坐标文件${res.deletedIdb ? '及本机旧缓存' : ''}`, 'success');
    } catch (err) {
      toast?.(`清理构画旧坐标失败：${err?.message || err}`, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  block.querySelector('#be-clean-browser-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const info = await inspectLegacyBookExcerptBrowserCache(win);
      if (info.lsCount === 0 && info.imgCount === 0) {
        toast?.('当前浏览器里没有残留的旧版书摘缓存', 'info');
        return;
      }
      const desc = `检测到当前浏览器中残留旧版书摘数据：${info.lsCount} 项本地存储、${info.imgCount} 张缓存图片（约 ${formatBytes(info.totalBytes)}）。\n\n清理后仅释放当前设备的浏览器缓存，不会影响酒馆数据目录中的正式数据。如电脑与手机都用过旧版，可在另一端也点一次清理。`;
      const ok = confirm ? await confirm({ title: '清理本机旧书摘浏览器缓存', text: desc, okText: '确认清理' }) : { ok: true };
      if (!ok || !ok.ok) return;
      const res = await cleanupLegacyBookExcerptBrowserCache(win);
      toast?.(`已清理本机旧缓存（${res.removedKeys} 项存储、${res.imgCount} 张图片，释放约 ${formatBytes(res.freedBytes)}）`, 'success');
    } catch (err) {
      toast?.(`清理本机浏览器缓存失败：${err?.message || err}`, 'error');
    } finally {
      btn.disabled = false;
    }
  });
}
