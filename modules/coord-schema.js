// 笔记（楼层收藏 / 坐标）数据结构、HTML 快照净化与回复版本指纹

export const COORD_INDEX_NAME = 'be-coord-index.json';
export const COORD_FILE_PREFIX = 'be-coord-';
export const COORD_SCHEMA_VERSION = 1;
export const COORD_SIZE_WARN_BYTES = 8 * 1024 * 1024;
export const SPACE_NOTE_KIND = 'space-note';
export const REPLY_MARKER_KEY = 'be_coord_anchor';
export const TAG_PALETTE = ['rose', 'amber', 'olive', 'teal', 'indigo', 'plum', 'slate', 'clay'];

const DANGEROUS_URL = /^\s*(?:javascript|vbscript|data\s*:\s*text\/html)/i;

export function normalizeId(value) {
  return value == null ? '' : String(value);
}

export function emptyIndex() {
  return { version: COORD_SCHEMA_VERSION, items: [], tags: [], chatNotes: {} };
}

export function normalizeMeta(item) {
  return {
    id: String(item.id || ''),
    chatId: item.chatId ?? null,
    chatIdHash: item.chatIdHash ?? null,
    chatName: String(item.chatName || ''),
    charName: String(item.charName || ''),
    messageId: item.messageId ?? null,
    floorIndex: item.floorIndex ?? null,
    textPreview: String(item.textPreview || ''),
    note: String(item.note || ''),
    ts: Number(item.ts) || 0,
    bytes: Number(item.bytes) || 0,
    tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
    ...(item.kind === SPACE_NOTE_KIND ? {
      kind: SPACE_NOTE_KIND,
      role: item.role === 'user' ? 'user' : 'assistant',
      previewTruncated: item.previewTruncated === true,
    } : {}),
  };
}

export function normalizeIndex(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.items)) return null;
  const rawChatNotes = value.chatNotes && typeof value.chatNotes === 'object' ? value.chatNotes : {};
  const chatNotes = {};
  for (const [k, v] of Object.entries(rawChatNotes)) {
    const val = String(v ?? '').trim();
    if (k && val) chatNotes[String(k)] = val;
  }
  return {
    ...value,
    version: Number(value.version) || COORD_SCHEMA_VERSION,
    items: value.items.filter(item => item && typeof item === 'object' && item.id).map(normalizeMeta),
    tags: Array.isArray(value.tags)
      ? value.tags.filter(tag => tag && tag.id).map(tag => ({
        id: String(tag.id),
        name: String(tag.name || ''),
        color: TAG_PALETTE.includes(String(tag.color)) ? String(tag.color) : 'slate',
      }))
      : [],
    chatNotes,
  };
}

export function itemBytes(item) {
  let bytes = 0;
  for (const [key, value] of Object.entries(item || {})) {
    bytes += (key.length + String(value == null ? '' : value).length) * 2;
  }
  return bytes;
}

export function toMeta(item) {
  return normalizeMeta({
    id: item?.id,
    chatId: item?.chatId,
    chatIdHash: item?.chatIdHash,
    chatName: item?.chatName,
    charName: item?.charName,
    messageId: item?.messageId,
    floorIndex: item?.floorIndex,
    textPreview: item?.textPreview,
    note: item?.note,
    ts: item?.ts,
    bytes: itemBytes(item),
    tags: item?.tags,
    kind: item?.kind,
    role: item?.role,
    previewTruncated: item?.previewTruncated,
  });
}

export function fileNameOf(id) {
  return `${COORD_FILE_PREFIX}${String(id).replace(/[^a-zA-Z0-9_.-]/g, '')}.json`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function strHash(input) {
  const s = String(input ?? '');
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

// 净化楼层 HTML 快照：移除脚本、内联事件与危险协议，剥离外挂注入壳，保留正文与样式
export function sanitizeSnapshot(rawHtml, { doc = globalThis.document, DOMPurify = globalThis.DOMPurify } = {}) {
  let html = String(rawHtml ?? '');
  if (!html) return '';
  if (DOMPurify && typeof DOMPurify.sanitize === 'function') {
    try {
      html = DOMPurify.sanitize(html, {
        ADD_TAGS: ['style'],
        ADD_ATTR: ['style', 'class', 'data-color'],
        FORBID_TAGS: ['script'],
        FORBID_ATTR: [/^on/i],
      });
    } catch (e) {}
  }
  if (!doc || typeof doc.createElement !== 'function') {
    return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  }
  const tpl = doc.createElement('template');
  tpl.innerHTML = html;
  tpl.content.querySelectorAll('script, .be-coord-btn, .sp-anchor-btn, [data-sp-render-box], .sp-render-box, .sp-inline-box').forEach(node => node.remove());
  for (const el of tpl.content.querySelectorAll('*')) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name) || DANGEROUS_URL.test(String(attr.value).trim())) {
        el.removeAttribute(attr.name);
      }
    }
  }
  return tpl.innerHTML;
}

export function makePreview(html, max = 140, doc = globalThis.document) {
  const cleanText = value => String(value ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(?:\.[\w-]+\s*)?\{[^}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let text = '';
  const raw = String(html ?? '');
  try {
    if (doc && typeof doc.createElement === 'function') {
      const tpl = doc.createElement('template');
      tpl.innerHTML = raw;
      tpl.content.querySelectorAll('style, script').forEach(node => node.remove());
      text = cleanText(tpl.content.textContent || '');
    }
  } catch (e) {}
  if (!text) {
    text = cleanText(
      raw
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
    );
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function captureMesText(mesText, options = {}) {
  if (!mesText) return { html: '', preview: '' };
  const html = sanitizeSnapshot(mesText.innerHTML || '', options);
  return { html, preview: makePreview(html, options.previewMax || 140, options.doc) };
}

function versionValue(value) {
  if (value == null) return '';
  if (typeof value?.toJSON === 'function') {
    try { return String(value.toJSON()); } catch (e) {}
  }
  return String(value);
}

function hashReply(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function replyVersion(message) {
  if (!message || typeof message !== 'object') return '';
  const source = JSON.stringify([
    versionValue(message.mes),
    versionValue(message.send_date),
    versionValue(message.gen_started),
    versionValue(message.gen_finished),
  ]);
  return `v1-${source.length.toString(36)}-${hashReply(source)}`;
}

function markerFrom(extra, version, key) {
  const marker = extra?.[key];
  const itemId = normalizeId(marker?.itemId);
  return itemId && marker?.version === version ? { itemId, version } : null;
}

export function readReplyMarker(message, key = REPLY_MARKER_KEY) {
  const version = replyVersion(message);
  if (!version) return null;
  const direct = markerFrom(message?.extra, version, key);
  if (direct) return direct;
  const swipeId = Number(message?.swipe_id);
  if (!Number.isInteger(swipeId) || swipeId < 0) return null;
  return markerFrom(message?.swipe_info?.[swipeId]?.extra, version, key);
}

export function writeReplyMarker(message, itemId, key = REPLY_MARKER_KEY) {
  const normalizedId = normalizeId(itemId);
  const version = replyVersion(message);
  if (!message || !normalizedId || !version) return null;
  const marker = { itemId: normalizedId, version };
  if (!message.extra || typeof message.extra !== 'object') message.extra = {};
  message.extra[key] = marker;
  const swipeId = Number(message.swipe_id);
  const swipeInfo = Number.isInteger(swipeId) && swipeId >= 0 ? message.swipe_info?.[swipeId] : null;
  if (swipeInfo && typeof swipeInfo === 'object') {
    if (!swipeInfo.extra || typeof swipeInfo.extra !== 'object') swipeInfo.extra = {};
    swipeInfo.extra[key] = { ...marker };
  }
  return marker;
}

export function clearReplyMarker(message, itemId, key = REPLY_MARKER_KEY) {
  const normalizedId = normalizeId(itemId);
  if (!message || !normalizedId) return false;
  let changed = false;
  const clear = extra => {
    if (normalizeId(extra?.[key]?.itemId) !== normalizedId) return;
    delete extra[key];
    changed = true;
  };
  clear(message.extra);
  const swipeId = Number(message.swipe_id);
  if (Number.isInteger(swipeId) && swipeId >= 0) clear(message.swipe_info?.[swipeId]?.extra);
  return changed;
}
