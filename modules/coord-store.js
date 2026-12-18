// 笔记（楼层收藏 / 坐标）纯酒馆数据目录仓库（be-coord-index.json + be-coord-<id>.json）

import {
  COORD_INDEX_NAME,
  COORD_SIZE_WARN_BYTES,
  SPACE_NOTE_KIND,
  TAG_PALETTE,
  emptyIndex,
  normalizeIndex,
  fileNameOf,
  toMeta,
  formatBytes,
  strHash,
} from './coord-schema.js';
import {
  uploadJson,
  readFile,
  deleteFile,
  createSerialQueue,
} from './tavern-storage.js';

export function createCoordStore({ win = window, warnBytes = COORD_SIZE_WARN_BYTES } = {}) {
  let cache = null;
  let readPromise = null;
  const serial = createSerialQueue();

  const cloneIndex = value => JSON.parse(JSON.stringify(value));

  const readIndex = async (force = false) => {
    if (cache && !force) return cache;
    if (readPromise && !force) return readPromise;
    readPromise = (async () => {
      const result = await readFile(win, COORD_INDEX_NAME, { asJson: true });
      const next = result.missing ? emptyIndex() : normalizeIndex(result.value);
      if (!next) throw new Error(`笔记索引格式无效：${COORD_INDEX_NAME}`);
      cache = next;
      return cache;
    })();
    try {
      return await readPromise;
    } finally {
      readPromise = null;
    }
  };

  const saveIndex = async (candidate) => {
    const next = candidate || cache;
    if (!next) throw new Error('笔记索引尚未加载');
    try {
      await uploadJson(win, COORD_INDEX_NAME, next);
    } catch (error) {
      cache = null;
      throw error;
    }
    cache = next;
  };

  const safeColor = color => (TAG_PALETTE.includes(String(color)) ? String(color) : 'slate');

  const ensureTag = (index, name, color, forcedId = null) => {
    const existing = index.tags.find(t => (forcedId && t.id === forcedId) || t.name === name);
    if (existing) return existing;
    const id = forcedId || win.crypto?.randomUUID?.() || `t-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const tag = { id: String(id), name: String(name), color: safeColor(color) };
    index.tags.push(tag);
    return tag;
  };

  const addItemUnlocked = async (source) => {
    const idx = cloneIndex(await readIndex());
    const id = String(source?.id || win.crypto?.randomUUID?.() || `c-${Date.now()}-${Math.floor(Math.random() * 100000)}`);
    const item = { ...source, id, tags: Array.isArray(source?.tags) ? [...new Set(source.tags.map(String))] : [] };
    const meta = toMeta(item);
    const pos = idx.items.findIndex(x => x.id === id);
    if (pos < 0) idx.items.push(meta);
    else idx.items[pos] = meta;
    await uploadJson(win, fileNameOf(id), item);
    await saveIndex(idx);
    return item;
  };

  const api = {
    async indexExists() {
      const result = await readFile(win, COORD_INDEX_NAME, { asJson: true });
      return !result.missing && !!normalizeIndex(result.value);
    },
    loadIndex: readIndex,
    invalidate() {
      cache = null;
    },
    async getItem(id) {
      if (!id) return null;
      const result = await readFile(win, fileNameOf(id), { asJson: true });
      return result.missing ? null : result.value;
    },
    async getAllItems() {
      return (await readIndex()).items.map(item => ({ ...item, html: '' }));
    },
    async countItems() {
      return (await readIndex()).items.length;
    },
    async getTags() {
      return [...(await readIndex()).tags];
    },
    async estimateBytes() {
      return (await readIndex()).items.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0);
    },
    formatBytes,
    async checkSize(customWarn = warnBytes) {
      const bytes = await api.estimateBytes();
      return { bytes, over: bytes > customWarn, warnBytes: customWarn };
    },
    addItem: (item) => serial(() => addItemUnlocked(item)),
    deleteItem: (id) => serial(async () => {
      if (!id) return null;
      const current = await readIndex();
      const removed = current.items.find(x => x.id === id);
      const original = await api.getItem(id).catch(() => null);
      const idx = cloneIndex(current);
      await deleteFile(win, fileNameOf(id));
      const before = idx.items.length;
      idx.items = idx.items.filter(x => x.id !== id);
      if (before !== idx.items.length) {
        try {
          await saveIndex(idx);
        } catch (error) {
          if (original) {
            try { await uploadJson(win, fileNameOf(id), original); } catch (e2) { cache = null; }
          }
          throw error;
        }
      }
      return removed ? { ...removed } : null;
    }),
    addTag: (name, color = 'slate', forcedId = null) => serial(async () => {
      const nm = String(name || '').trim();
      if (!nm) return null;
      const current = await readIndex();
      const old = current.tags.find(t => (forcedId && t.id === forcedId) || t.name === nm);
      if (old) return old;
      const idx = cloneIndex(current);
      const tag = ensureTag(idx, nm, color, forcedId);
      await saveIndex(idx);
      return tag;
    }),
    updateTag: (id, name, color) => serial(async () => {
      const idx = cloneIndex(await readIndex());
      const tag = idx.tags.find(t => t.id === id);
      if (!tag) return;
      const nextName = String(name || '').trim() || tag.name;
      const nextColor = safeColor(color || tag.color);
      if (tag.name === nextName && tag.color === nextColor) return;
      tag.name = nextName;
      tag.color = nextColor;
      await saveIndex(idx);
    }),
    deleteTag: (id) => serial(async () => {
      const idx = cloneIndex(await readIndex());
      const affected = idx.items.filter(item => item.tags?.includes(id));
      for (const meta of affected) {
        const item = await api.getItem(meta.id);
        if (!item) continue;
        item.tags = (item.tags || []).filter(t => t !== id);
        await uploadJson(win, fileNameOf(item.id), item);
        meta.tags = (meta.tags || []).filter(t => t !== id);
      }
      idx.tags = idx.tags.filter(t => t.id !== id);
      await saveIndex(idx);
      return affected.length;
    }),
    setItemTags: (id, tags) => serial(async () => {
      const item = await api.getItem(id);
      if (!item) return;
      item.tags = Array.isArray(tags) ? [...new Set(tags.map(String))] : [];
      await addItemUnlocked(item);
    }),
    setItemNote: (id, note) => serial(async () => {
      const item = await api.getItem(id);
      if (!item) return null;
      item.note = String(note ?? '').trim();
      return await addItemUnlocked(item);
    }),
    setChatNote: (bucketKey, note, fallbackKeys = []) => serial(async () => {
      const key = String(bucketKey || '').trim();
      if (!key) return '';
      const idx = cloneIndex(await readIndex());
      if (!idx.chatNotes || typeof idx.chatNotes !== 'object') idx.chatNotes = {};
      const val = String(note ?? '').trim();
      for (const fk of fallbackKeys || []) {
        if (fk && fk !== key) delete idx.chatNotes[String(fk)];
      }
      if (val) idx.chatNotes[key] = val;
      else delete idx.chatNotes[key];
      await saveIndex(idx);
      return val;
    }),
    async findItemIdsByFloor(chatId, floor) {
      return (await readIndex()).items
        .filter(item => item.kind !== SPACE_NOTE_KIND && String(item.chatId) === String(chatId) && (Number(item.messageId) === Number(floor) || Number(item.floorIndex) === Number(floor)))
        .map(item => item.id);
    },
    async listByChat() {
      const idx = await readIndex();
      const chatNotes = idx.chatNotes || {};
      const items = idx.items.map(item => ({ ...item, html: '' }));
      const noteChats = new Set(items.filter(item => item.kind === SPACE_NOTE_KIND).map(item => String(item.chatId)));
      const buckets = new Map();
      for (const item of items) {
        const key = (item.chatIdHash != null && !noteChats.has(String(item.chatId)))
          ? `h:${item.chatIdHash}`
          : `c:${item.chatId || '(unknown)'}`;
        const bucket = buckets.get(key) || {
          bucketKey: key,
          chatId: item.chatId,
          chatIdHash: item.chatIdHash ?? null,
          chatName: item.chatName || '(未命名聊天)',
          charName: item.charName || '',
          chatNote: '',
          items: [],
          latestTs: 0,
        };
        bucket.items.push(item);
        if (item.ts >= bucket.latestTs) {
          bucket.latestTs = item.ts;
          bucket.chatId = item.chatId ?? bucket.chatId;
          bucket.chatName = item.chatName || bucket.chatName;
          bucket.charName = item.charName || bucket.charName;
        }
        buckets.set(key, bucket);
      }
      return [...buckets.values()]
        .map(bucket => ({
          ...bucket,
          chatNote: chatNotes[bucket.bucketKey] || chatNotes[`c:${bucket.chatId || '(unknown)'}`] || '',
          count: bucket.items.length,
          items: bucket.items.sort((a, b) => (Number(b.floorIndex) || 0) - (Number(a.floorIndex) || 0) || b.ts - a.ts),
        }))
        .sort((a, b) => b.latestTs - a.latestTs);
    },
    renameChatId: (oldId, newId, name = '', hash = null) => serial(async () => {
      const idx = cloneIndex(await readIndex());
      const hit = idx.items.filter(item => String(item.chatId) === String(oldId));
      if (!hit.length) return 0;
      for (const meta of hit) {
        meta.chatId = String(newId);
        meta.chatName = String(name || newId);
        if (hash != null) meta.chatIdHash = hash;
      }
      await saveIndex(idx);
      for (const meta of hit) {
        const item = await api.getItem(meta.id);
        if (item) {
          item.chatId = String(newId);
          item.chatName = String(name || newId);
          if (hash != null) item.chatIdHash = hash;
          await addItemUnlocked(item);
        }
      }
      return hit.length;
    }),
    healChatByHash: (currentId, name, hash) => serial(async () => {
      if (currentId == null || hash == null) return 0;
      const want = Number(hash);
      const idx = cloneIndex(await readIndex());
      const hit = idx.items.filter(item => item.kind !== SPACE_NOTE_KIND && (
        (item.chatIdHash != null && Number(item.chatIdHash) === want) ||
        (item.chatIdHash == null && strHash(item.chatId) === want) ||
        String(item.chatId) === String(currentId)
      ));
      let changed = 0;
      for (const meta of hit) {
        if (String(meta.chatId) !== String(currentId) || meta.chatName !== String(name || currentId) || Number(meta.chatIdHash) !== want) {
          meta.chatId = String(currentId);
          meta.chatName = String(name || currentId);
          meta.chatIdHash = hash;
          changed++;
        }
      }
      if (changed) await saveIndex(idx);
      for (const meta of hit) {
        const item = await api.getItem(meta.id);
        if (item && (String(item.chatId) !== String(currentId) || Number(item.chatIdHash) !== want)) {
          item.chatId = String(currentId);
          item.chatName = String(name || currentId);
          item.chatIdHash = hash;
          await addItemUnlocked(item);
        }
      }
      return changed;
    }),
    adoptOrphans: (charName, existingIds, currentId, name, hash = null) => serial(async () => {
      if (!String(charName || '').trim() || !String(currentId || '').trim()) return 0;
      if (!(existingIds instanceof Set || Array.isArray(existingIds))) return 0;
      const allowed = new Set(Array.from(existingIds, v => String(v || '').replace(/\.jsonl$/i, '')).filter(Boolean));
      if (allowed.size !== 1 || !allowed.has(String(currentId).replace(/\.jsonl$/i, ''))) return 0;
      const idx = cloneIndex(await readIndex());
      const hit = idx.items.filter(item => item.kind !== SPACE_NOTE_KIND && String(item.charName || '') === String(charName) && !allowed.has(String(item.chatId)));
      if (!hit.length) return 0;
      for (const meta of hit) {
        meta.chatId = String(currentId);
        meta.chatName = String(name || currentId);
        if (hash != null) meta.chatIdHash = hash;
      }
      await saveIndex(idx);
      for (const meta of hit) {
        const item = await api.getItem(meta.id);
        if (item) {
          item.chatId = String(currentId);
          item.chatName = String(name || currentId);
          if (hash != null) item.chatIdHash = hash;
          await addItemUnlocked(item);
        }
      }
      return hit.length;
    }),
    // 批量导入（供 JSON 导入和一次性迁移模块复用，原子化合并标签、档备注和条目）
    importBatch: ({ tags = [], items = [], chatNotes = {}, overwrite = false } = {}) => serial(async () => {
      const idx = cloneIndex(await readIndex());
      if (!idx.chatNotes || typeof idx.chatNotes !== 'object') idx.chatNotes = {};
      if (chatNotes && typeof chatNotes === 'object') {
        for (const [k, v] of Object.entries(chatNotes)) {
          const val = String(v ?? '').trim();
          if (k && val && (overwrite || !idx.chatNotes[k])) idx.chatNotes[k] = val;
        }
      }
      const tagIdMap = new Map();
      let importedTags = 0;
      for (const t of tags) {
        if (!t || !String(t.name || '').trim()) continue;
        const origId = String(t.id || '');
        const existing = idx.tags.find(x => (origId && x.id === origId) || x.name === String(t.name).trim());
        if (existing) {
          if (origId) tagIdMap.set(origId, existing.id);
        } else {
          const created = ensureTag(idx, String(t.name).trim(), t.color, origId || null);
          if (origId) tagIdMap.set(origId, created.id);
          importedTags++;
        }
      }
      let importedItems = 0;
      let skippedItems = 0;
      for (const raw of items) {
        if (!raw || !raw.id) continue;
        const id = String(raw.id);
        const existingPos = idx.items.findIndex(x => x.id === id);
        if (existingPos >= 0 && !overwrite) {
          skippedItems++;
          continue;
        }
        const mappedTags = Array.isArray(raw.tags)
          ? [...new Set(raw.tags.map(tid => tagIdMap.get(String(tid)) || String(tid)).filter(Boolean))]
          : [];
        const nextItem = { ...raw, id, tags: mappedTags, note: String(raw.note || '') };
        await uploadJson(win, fileNameOf(id), nextItem);
        const meta = toMeta(nextItem);
        if (existingPos < 0) idx.items.push(meta);
        else idx.items[existingPos] = meta;
        importedItems++;
      }
      await saveIndex(idx);
      return { importedItems, skippedItems, importedTags };
    }),
    async exportBundle() {
      const idx = await readIndex(true);
      const items = [];
      for (const meta of idx.items) {
        const full = await api.getItem(meta.id).catch(() => null);
        if (full) items.push(full);
      }
      return {
        app: 'book-excerpt-coord',
        version: idx.version || 1,
        exportedAt: Date.now(),
        tags: idx.tags,
        chatNotes: idx.chatNotes || {},
        items,
      };
    },
    clearAll: () => serial(async () => {
      const idx = cloneIndex(await readIndex());
      for (const meta of idx.items) {
        await deleteFile(win, fileNameOf(meta.id)).catch(() => {});
      }
      await saveIndex(emptyIndex());
    }),
  };

  return api;
}
