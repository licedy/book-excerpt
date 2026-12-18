// 笔记（楼层收藏 / 坐标）楼层按钮挂载、回复版本绑定与聊天自愈控制器

import {
  normalizeId,
  captureMesText,
  replyVersion,
  readReplyMarker,
  writeReplyMarker,
  clearReplyMarker,
} from './coord-schema.js';
import { getTavernContext, listCharacterChatIds } from './tavern-storage.js';

export function createCoordFeature({
  win = window,
  doc = document,
  repository,
  ui,
  getSettings,
  toast,
} = {}) {
  let savedItems = new Map();
  let initialized = false;
  let chatRev = 0;
  let mo = null;
  let scanTimer = null;
  const busyReplies = new WeakSet();
  const buttonSources = new WeakMap();
  const buttonClicks = new WeakMap();

  // 可选外部标记适配器（仅由独立迁移模块挂载，剥离后零残留）
  let legacyMarkerAdapter = null;

  const isTauriTavern = () => (win.__TAURITAVERN__?.abiVersion >= 1) || (globalThis.__TAURITAVERN__?.abiVersion >= 1);

  const getChatName = (ctx) => {
    const raw = ctx?.chatId || '';
    return String(raw).replace(/\.jsonl$/i, '');
  };

  const messageAt = (ctx, mid) => {
    const id = Number(mid);
    return Number.isInteger(id) && id >= 0 ? ctx?.chat?.[id] : null;
  };

  const sourceFor = (ctx, mes) => {
    const mid = mes?.getAttribute?.('mesid');
    const message = messageAt(ctx, mid);
    const version = replyVersion(message);
    return message && version ? { chatId: ctx?.chatId ?? null, mid: String(mid), message, version } : null;
  };

  const sameSource = (a, b) => !!a && !!b
    && normalizeId(a.chatId) === normalizeId(b.chatId)
    && a.mid === b.mid
    && a.message === b.message
    && a.version === b.version;

  const persistChat = async () => {
    const ctx = getTavernContext(win);
    try {
      if (typeof ctx?.saveChatDebounced === 'function') return await ctx.saveChatDebounced();
      if (typeof ctx?.saveChat === 'function') return await ctx.saveChat();
    } catch (e) {
      console.warn('[书摘·笔记] 保存楼层关联标记失败', e);
    }
  };

  const savedItemFor = (message, chatId) => {
    let marker = readReplyMarker(message);
    if (!marker && typeof legacyMarkerAdapter === 'function') {
      marker = legacyMarkerAdapter(message, savedItems, persistChat);
    }
    if (!marker) return null;
    const item = savedItems.get(marker.itemId);
    return item && normalizeId(item.chatId) === normalizeId(chatId) ? item : null;
  };

  const setButtonState = (btn, saved) => {
    if (!btn) return;
    const active = Boolean(saved);
    const title = active ? '已存入笔记 · 点击取消收藏' : '收藏此楼到笔记';
    btn.classList.toggle('be-coord-saved', active);
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.setAttribute('aria-pressed', String(active));
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = active ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark';
    }
  };

  const buttonsFor = mes => Array.from(mes?.querySelectorAll?.('.be-coord-btn') || []);
  const mountedButtons = () => Array.from(doc.querySelectorAll('#chat .be-coord-btn'));

  const removeButton = btn => {
    const click = buttonClicks.get(btn);
    if (click) btn.removeEventListener('click', click);
    buttonClicks.delete(btn);
    buttonSources.delete(btn);
    btn.remove();
  };

  const refreshButton = (mes, btn, { trusted = false, ctx = undefined } = {}) => {
    const context = ctx === undefined ? (getTavernContext(win) || {}) : ctx;
    const source = sourceFor(context, mes);
    const bound = buttonSources.get(btn);
    const sameMsg = bound && source && normalizeId(bound.chatId) === normalizeId(source.chatId) && bound.message === source.message;
    if (!bound || trusted || sameMsg) {
      if (source) buttonSources.set(btn, source);
    }
    const active = buttonSources.get(btn);
    if (!sameSource(active, source)) return false;
    setButtonState(btn, savedItemFor(source.message, source.chatId));
    btn.classList.toggle('be-coord-busy', busyReplies.has(source.message));
    return true;
  };

  const setReplyVisual = (mes, source, { saved, busy } = {}) => {
    buttonsFor(mes)
      .filter(b => sameSource(buttonSources.get(b), source))
      .forEach(b => {
        if (saved !== undefined) setButtonState(b, saved);
        if (busy !== undefined) b.classList.toggle('be-coord-busy', busy);
      });
  };

  async function onFloorButtonClick(mes, btn) {
    const ctx = getTavernContext(win) || {};
    const source = sourceFor(ctx, mes);
    if (!source) return;
    if (busyReplies.has(source.message)) return;
    const rev = chatRev;
    busyReplies.add(source.message);
    setReplyVisual(mes, source, { busy: true });

    const finish = () => {
      busyReplies.delete(source.message);
      setReplyVisual(mes, source, { busy: false });
    };

    try {
      const existing = savedItemFor(source.message, source.chatId);
      if (existing) {
        await repository.deleteItem(existing.id);
        savedItems.delete(normalizeId(existing.id));
        if (rev === chatRev) {
          clearReplyMarker(source.message, existing.id);
          await persistChat();
          setReplyVisual(mes, source, { saved: false });
          toast?.('已取消收藏此楼', 'info');
          ui?.refresh?.();
        }
        return;
      }

      const textEl = mes.querySelector('.mes_text');
      if (!textEl) {
        toast?.('找不到楼层正文内容', 'error');
        return;
      }
      const { html, preview } = captureMesText(textEl, { doc, DOMPurify: win.DOMPurify });
      const tags = await repository.getTags().catch(() => []);
      const picked = ui?.openTagPicker ? await ui.openTagPicker({ tags }) : { tagIds: [], newTagName: '' };
      if (!picked) return; // 用户点 × 或遮罩取消

      const tagIds = new Set(picked.tagIds || []);
      if (picked.newTagName) {
        const created = await repository.addTag(picked.newTagName, 'slate');
        if (created?.id) tagIds.add(created.id);
      }

      const item = {
        id: win.crypto?.randomUUID?.() || `c-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        chatId: source.chatId,
        chatIdHash: ctx.chatMetadata?.chat_id_hash ?? null,
        chatName: getChatName(ctx),
        charName: mes.getAttribute('ch_name') || ctx.name2 || '角色',
        messageId: source.mid,
        floorIndex: Number.isFinite(+source.mid) ? +source.mid : null,
        html,
        textPreview: preview,
        note: String(picked.note || '').trim(),
        ts: Date.now(),
        tags: [...tagIds],
      };

      const saved = await repository.addItem(item);
      savedItems.set(normalizeId(saved.id), saved);
      if (rev === chatRev) {
        writeReplyMarker(source.message, saved.id);
        await persistChat();
        setReplyVisual(mes, source, { saved: true });
        toast?.('已收藏此楼到笔记', 'success');
        ui?.refresh?.();
      }
    } catch (error) {
      toast?.(`操作失败：${error?.message || error}`, 'error');
    } finally {
      finish();
    }
  }

  function createButtonEl(entry, asMenuBtn) {
    const btn = doc.createElement('div');
    btn.className = asMenuBtn ? 'mes_button be-coord-btn interactable' : 'mes_button be-coord-btn interactable';
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('data-be-coord-entry', entry);
    btn.innerHTML = `<i class="fa-regular fa-bookmark"></i>`;
    return btn;
  }

  function scanButtons({ rebindMessageId = null } = {}) {
    const s = getSettings?.() || {};
    const inlineEnabled = s.coordInlineBtn !== false;
    const menuEnabled = s.coordMenuBtn === true;
    if (!inlineEnabled && !menuEnabled) {
      mountedButtons().forEach(removeButton);
      return;
    }

    const ctx = getTavernContext(win) || {};
    const messages = Array.from(doc.querySelectorAll('#chat .mes[is_user="false"]'));
    const tt = isTauriTavern();

    messages.forEach(mes => {
      const inlineTarget = tt
        ? (mes.querySelector('.mes_buttons') || mes.querySelector('.extraMesButtons'))
        : (mes.querySelector('.mes_buttons, .extraMesButtons, .name_text') || mes.querySelector('.mes_block'));
      const menuTarget = mes.querySelector('.extraMesButtons');
      const trusted = rebindMessageId != null && Number(mes.getAttribute('mesid')) === Number(rebindMessageId);

      const ensure = (entry, enabled, target, asMenu) => {
        const matches = buttonsFor(mes).filter(b => b.getAttribute('data-be-coord-entry') === entry);
        const existing = matches.shift();
        matches.forEach(removeButton);
        if (!enabled) {
          if (existing) removeButton(existing);
          return;
        }
        if (!existing && !target) return;
        const btn = existing || createButtonEl(entry, asMenu);
        if (!existing) {
          const handler = (e) => {
            e.preventDefault();
            e.stopPropagation();
            onFloorButtonClick(mes, btn);
          };
          buttonClicks.set(btn, handler);
          btn.addEventListener('click', handler);
          target.appendChild(btn);
        }
        refreshButton(mes, btn, { trusted, ctx });
      };

      ensure('inline', inlineEnabled, inlineTarget, false);
      ensure('menu', menuEnabled && menuTarget && menuTarget !== inlineTarget, menuTarget, true);
    });
  }

  function scheduleScan(delay = 180) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => scanButtons(), delay);
  }

  async function refreshSavedKeys({ force = false } = {}) {
    try {
      if (force) repository.invalidate();
      const items = await repository.getAllItems();
      savedItems = new Map(items.map(it => [normalizeId(it.id), it]));
      scanButtons();
    } catch (e) {
      console.warn('[书摘·笔记] 刷新已收藏索引失败', e);
    }
    return savedItems;
  }

  async function onChatChanged() {
    chatRev++;
    ui?.closeFullscreen?.();
    const rev = chatRev;
    const ctx = getTavernContext(win) || {};
    const currentId = ctx.chatId;
    const hash = ctx.chatMetadata?.chat_id_hash ?? null;
    const name = getChatName(ctx);
    const charName = ctx.name2 || '';
    try {
      if (currentId != null) {
        await repository.healChatByHash(currentId, name, hash);
        if (rev !== chatRev) return;
        const existing = await listCharacterChatIds(win);
        if (rev === chatRev && existing && (getTavernContext(win)?.chatId ?? currentId) === currentId) {
          await repository.adoptOrphans(charName, existing, currentId, name, hash);
        }
      }
      await refreshSavedKeys();
    } catch (e) {
      console.warn('[书摘·笔记] 切聊天同步失败', e);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const eventSource = win.eventSource;
    const eventTypes = win.event_types;
    if (eventSource && eventTypes) {
      const bindEvt = (name, fn) => {
        const t = eventTypes[name];
        if (t) eventSource.on(t, fn);
      };
      bindEvt('CHAT_CHANGED', () => onChatChanged());
      bindEvt('CHAT_LOADED', () => { refreshSavedKeys(); scheduleScan(300); });
      bindEvt('CHARACTER_MESSAGE_RENDERED', (mid) => scanButtons({ rebindMessageId: mid }));
      bindEvt('MESSAGE_SWIPED', (mid) => scanButtons({ rebindMessageId: mid }));
      bindEvt('MESSAGE_UPDATED', (mid) => scanButtons({ rebindMessageId: mid }));
      bindEvt('MESSAGE_EDITED', (mid) => scanButtons({ rebindMessageId: mid }));
      bindEvt('MESSAGE_DELETED', () => scheduleScan(200));
    }

    const chatRoot = doc.querySelector('#chat') || doc.body;
    if (chatRoot) {
      mo = new MutationObserver(muts => {
        for (const m of muts) {
          if (m.addedNodes && m.addedNodes.length) {
            for (const n of m.addedNodes) {
              if (n.nodeType !== 1) continue;
              if (n.classList?.contains('mes') || n.querySelector?.('.mes')) {
                scheduleScan(180);
                return;
              }
            }
          }
        }
      });
      mo.observe(chatRoot, { childList: true, subtree: true });
    }
  }

  return {
    init,
    scanButtons,
    refreshSavedKeys,
    onChatChanged,
    setLegacyMarkerAdapter(fn) { legacyMarkerAdapter = fn; },
    async clearMarkerForDeletedItem(itemId) {
      savedItems.delete(normalizeId(itemId));
      const ctx = getTavernContext(win) || {};
      let changed = false;
      if (Array.isArray(ctx.chat)) {
        for (const msg of ctx.chat) {
          if (clearReplyMarker(msg, itemId)) changed = true;
        }
      }
      if (changed) await persistChat();
      scanButtons();
    },
    destroy() {
      clearTimeout(scanTimer);
      mo?.disconnect();
      mo = null;
      mountedButtons().forEach(removeButton);
      initialized = false;
    },
  };
}
