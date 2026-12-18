// 统一的酒馆用户文件目录（user/files/）读写封装，零浏览器持久化依赖

export function getTavernContext(win = window) {
  try {
    return (win && win.SillyTavern && typeof win.SillyTavern.getContext === 'function')
      ? win.SillyTavern.getContext()
      : null;
  } catch (e) {
    return null;
  }
}

export function getRequestHeaders(win = window) {
  try {
    const ctx = getTavernContext(win);
    if (ctx && typeof ctx.getRequestHeaders === 'function') {
      const h = ctx.getRequestHeaders();
      if (h && typeof h === 'object') return h;
    }
  } catch (e) {}
  return null;
}

export async function waitForTavernHeaders(win = window, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const h = getRequestHeaders(win);
    if (h) return h;
    await new Promise(r => setTimeout(r, 120));
  }
  return getRequestHeaders(win);
}

export function bytesToBase64(bytes, win = window) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
  }
  return win.btoa(bin);
}

export function textToBase64(text, win = window) {
  return bytesToBase64(new TextEncoder().encode(String(text ?? '')), win);
}

export async function uploadFile(win, name, bytes) {
  const headers = getRequestHeaders(win);
  if (!headers) throw new Error('无法获取酒馆请求头');
  const res = await win.fetch('/api/files/upload', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, data: bytesToBase64(bytes, win) }),
  });
  if (!res.ok) throw new Error(`上传 ${name} 失败 (HTTP ${res.status})`);
  try {
    const data = await res.json();
    return data?.path || `user/files/${name}`;
  } catch (e) {
    return `user/files/${name}`;
  }
}

export async function uploadJson(win, name, value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return uploadFile(win, name, bytes);
}

// 仅明确 404 返回 { missing: true, value: null }；网络异常/5xx/坏 JSON 抛出错误，禁止覆盖已有数据
export async function readFile(win, name, { asJson = true } = {}) {
  const headers = getRequestHeaders(win) || {};
  const res = await win.fetch(`/user/files/${encodeURIComponent(name)}?t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers,
  });
  if (res.status === 404) return { missing: true, value: null };
  if (!res.ok) throw new Error(`读取 ${name} 失败 (HTTP ${res.status})`);
  if (!asJson) {
    return { missing: false, value: await res.arrayBuffer() };
  }
  const text = await res.text();
  try {
    return { missing: false, value: JSON.parse(text) };
  } catch (e) {
    throw new Error(`解析 ${name} 失败：JSON 格式异常`);
  }
}

export async function deleteFile(win, name) {
  const headers = getRequestHeaders(win);
  if (!headers) throw new Error('无法获取酒馆请求头');
  const res = await win.fetch('/api/files/delete', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: `user/files/${name}` }),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`删除 ${name} 失败 (HTTP ${res.status})`);
  }
}

export async function listCharacterChatIds(win = window) {
  const ctx = getTavernContext(win);
  const character = ctx?.characters?.[ctx?.characterId];
  if (!ctx || ctx.groupId || !character?.avatar || !ctx.chatId) return null;
  const headers = getRequestHeaders(win) || { 'Content-Type': 'application/json' };
  try {
    const res = await win.fetch('/api/characters/chats', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatar_url: character.avatar, simple: true }),
    });
    if (!res?.ok || res.status < 200 || res.status >= 300) return null;
    const payload = await res.json();
    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.chats)
        ? payload.chats
        : (payload && typeof payload === 'object' ? Object.values(payload) : null);
    if (!Array.isArray(rows) || !rows.length) return null;
    const ids = new Set(
      rows
        .filter(row => row && typeof row.file_name === 'string' && row.file_name.trim())
        .map(row => row.file_name.trim().replace(/\.jsonl$/i, ''))
    );
    return ids.size ? ids : null;
  } catch (e) {
    return null;
  }
}

export function createSerialQueue() {
  let chain = Promise.resolve();
  return function serial(task) {
    const next = chain.then(task, task);
    chain = next.catch(() => {});
    return next;
  };
}
