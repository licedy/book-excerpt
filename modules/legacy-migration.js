// ============================================================================
// 一次性无感迁移模块（独立单文件，后续可整体干净剥离）
// 职责：
//   1. 将构画插件的旧「坐标」数据（user/files/sp-anchor-*.json 及早期 sp-anchor IDB）
//      无损复制到新书摘的「笔记」（user/files/be-coord-*.json），绝不删除构画原文件；
//   2. 扫描聊天楼层时无感承接构画旧楼层标记（sp_coordinate_anchor → be_coord_anchor）；
//   3. 将原版书摘遗留在浏览器 localStorage / IndexedDB 中的旧数据一次性迁至酒馆数据目录。
//
// 剥离方式：
//   删除本文件 + 删除 index.js 中 // [LEGACY-MIGRATION:START] ~ [LEGACY-MIGRATION:END] 区块即可。
// ============================================================================

import { readFile, uploadFile, uploadJson } from './tavern-storage.js';
import { readReplyMarker, writeReplyMarker, normalizeId } from './coord-schema.js';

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

async function readLegacyCoordIdb(win) {
  const idb = win.indexedDB;
  if (!idb || typeof idb.open !== 'function') return [];
  try {
    const db = await new Promise(resolve => {
      let req;
      try { req = idb.open(LEGACY_COORD_IDB); } catch (e) { resolve(null); return; }
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onupgradeneeded = () => {};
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
  try {
    const db = await new Promise(resolve => {
      let req;
      try { req = idb.open(LEGACY_BE_IMG_DB); } catch (e) { resolve(null); return; }
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onupgradeneeded = () => {};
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

// 4. 设置页内的临时一次性迁移控制区（剥离本文件后自动消失）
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
    <h4>一次性数据迁移（迁移完成后可整模块移除）</h4>
    <div class="be-row" style="gap:6px;flex-wrap:wrap;">
      <button type="button" class="be-btn" id="be-mig-coord-btn">从构画导入坐标</button>
      <button type="button" class="be-btn" id="be-mig-browser-btn">从本机浏览器导入旧书摘</button>
    </div>
    <div class="be-hint">只复制不删除原数据；在电脑或手机任意一端迁移完成后，另一端打开即自动同步生效。</div>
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
}
