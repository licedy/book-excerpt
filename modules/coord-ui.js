// 笔记（楼层收藏 / 坐标）界面层：角色 → 聊天 → 收藏列表 → 全文 Shadow DOM 阅读 & 全屏 / 标签管理 / 收藏选标签弹窗

import { SPACE_NOTE_KIND, TAG_PALETTE, formatBytes } from './coord-schema.js';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTs(ts) {
  const n = Number(ts);
  if (!n) return '';
  const d = new Date(n);
  const pad = v => String(v).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderSpaceNoteHtml(text) {
  return esc(String(text || '')).replace(/\n/g, '<br>');
}

export function buildCoordStyle() {
  return `
    /* ===== 笔记（楼层收藏 / 坐标）模块样式，融入书摘日/夜间主题 ===== */
    .be-coord-wrap {
      display: flex; flex-direction: column; gap: 10px;
      color: var(--be-panel-fg);
    }
    .be-coord-head {
      display: flex; align-items: center; gap: 8px;
      padding: 2px 0 6px;
      border-bottom: 1px solid var(--be-panel-divider);
    }
    .be-coord-head-title {
      flex: 1; min-width: 0; font-size: 14px; font-weight: 600;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      color: var(--be-panel-fg);
    }
    .be-coord-head-sub { font-weight: 400; opacity: 0.65; font-size: 12px; }
    .be-coord-head-count { font-size: 12px; color: var(--be-panel-sub); opacity: 0.8; white-space: nowrap; }
    .be-coord-back, .be-coord-iconbtn {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 30px; height: 30px; padding: 0 8px;
      border-radius: 10px; border: 1px solid var(--be-panel-border);
      background: var(--be-panel-row-bg); color: var(--be-panel-fg);
      cursor: pointer; font-size: 12px; gap: 5px; font-family: inherit;
      transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
    }
    .be-coord-back:hover, .be-coord-iconbtn:hover {
      background: var(--be-panel-row-bg-hover); border-color: var(--be-accent); color: var(--be-accent);
    }
    .be-coord-iconbtn.danger:hover {
      border-color: rgba(230, 90, 90, 0.6); color: #e25858; background: rgba(230, 90, 90, 0.10);
    }
    .be-coord-head-acts { display: inline-flex; align-items: center; gap: 6px; }
    .be-coord-summary {
      font-size: 12px; color: var(--be-panel-sub); text-align: center;
      opacity: 0.72; letter-spacing: 0.06em; padding: 2px 0;
    }

    /* 标签筛选条 */
    .be-coord-filterbar {
      display: flex; flex-wrap: wrap; gap: 6px; padding: 2px 0 4px;
    }
    .be-coord-filter-chip {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 10px; border-radius: 10px; font-size: 12px;
      border: 1px solid var(--be-panel-border);
      background: var(--be-panel-row-bg); color: var(--be-panel-sub);
      cursor: pointer; font-family: inherit;
      transition: all 0.15s ease;
    }
    .be-coord-filter-chip:hover { background: var(--be-panel-row-bg-hover); color: var(--be-panel-fg); }
    .be-coord-filter-chip.on {
      border-color: var(--be-accent); background: var(--be-accent-soft); color: var(--be-accent); font-weight: 500;
    }
    .be-coord-filter-tag { padding: 3px 6px; }

    /* 8 色标签 */
    .be-coord-tagchip {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 2px 8px; border-radius: 7px; font-size: 11px; line-height: 1.45;
      font-weight: 500; white-space: nowrap;
      background: rgba(120, 130, 145, 0.16); color: var(--be-panel-fg);
    }
    .be-coord-tagchip[data-color="rose"]   { background: rgba(225, 107, 134, 0.18); color: #c44466; }
    .be-coord-tagchip[data-color="amber"]  { background: rgba(224, 162, 62, 0.20);  color: #a66c10; }
    .be-coord-tagchip[data-color="olive"]  { background: rgba(126, 160, 74, 0.20);  color: #567323; }
    .be-coord-tagchip[data-color="teal"]   { background: rgba(62, 166, 156, 0.18);  color: #1e7c73; }
    .be-coord-tagchip[data-color="indigo"] { background: rgba(98, 124, 214, 0.18);  color: #3f58b8; }
    .be-coord-tagchip[data-color="plum"]   { background: rgba(162, 106, 198, 0.18); color: #7e42a8; }
    .be-coord-tagchip[data-color="slate"]  { background: rgba(120, 132, 148, 0.18); color: #546170; }
    .be-coord-tagchip[data-color="clay"]   { background: rgba(188, 122, 88, 0.20);  color: #934e2c; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="rose"]   { color: #f49ab0; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="amber"]  { color: #f2c472; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="olive"]  { color: #b7d67e; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="teal"]   { color: #7fd6cd; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="indigo"] { color: #a3b6f7; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="plum"]   { color: #d4a6f2; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="slate"]  { color: #bac6d4; }
    body:not(.be-light-theme) .be-coord-tagchip[data-color="clay"]   { color: #e2aa8d; }

    /* 角色 / 聊天 / 收藏列表卡片 */
    .be-coord-list { display: flex; flex-direction: column; gap: 8px; }
    .be-coord-card {
      width: 100%; text-align: left;
      display: flex; align-items: center; gap: 12px;
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid transparent;
      background: var(--be-panel-row-bg); color: var(--be-panel-fg);
      cursor: pointer; font-family: inherit;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .be-coord-card:hover { background: var(--be-panel-row-bg-hover); border-color: var(--be-panel-border); }
    .be-coord-card-icon {
      width: 38px; height: 38px; border-radius: 11px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: var(--be-accent-soft); color: var(--be-accent); font-size: 16px;
    }
    .be-coord-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .be-coord-card-name {
      font-size: 14px; font-weight: 600; color: var(--be-panel-fg);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .be-coord-card-sub {
      font-size: 12px; color: var(--be-panel-sub); opacity: 0.78;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .be-coord-card-meta {
      display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0;
    }
    .be-coord-card-count {
      font-size: 12px; font-weight: 600; color: var(--be-accent);
      background: var(--be-accent-soft); padding: 2px 8px; border-radius: 8px;
    }
    .be-coord-card-ts { font-size: 11px; color: var(--be-panel-sub); opacity: 0.65; }

    /* 档备注（聊天卡片副标题）与楼层备注（楼层卡片顶栏中间） */
    .be-coord-remark {
      display: inline-flex; align-items: center; gap: 5px;
      max-width: 100%; min-width: 0;
      padding: 2px 7px 2px 0; border-radius: 6px;
      border: none; background: transparent;
      font-size: 12px; font-family: inherit; text-align: left;
      cursor: pointer; transition: color 0.15s ease, opacity 0.15s ease;
    }
    .be-coord-remark i { font-size: 11px; flex-shrink: 0; opacity: 0.7; }
    .be-coord-remark span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .be-coord-remark.has-val { color: var(--be-panel-fg); opacity: 0.86; font-weight: 500; }
    .be-coord-remark.is-empty { color: var(--be-panel-sub); opacity: 0.56; }
    .be-coord-remark:hover { color: var(--be-accent); opacity: 1; }

    /* 楼层收藏卡片 */
    .be-coord-item-card {
      width: 100%; text-align: left;
      display: flex; flex-direction: column; gap: 6px;
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid transparent;
      background: var(--be-panel-row-bg); color: var(--be-panel-fg);
      cursor: pointer; font-family: inherit;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .be-coord-item-card:hover { background: var(--be-panel-row-bg-hover); border-color: var(--be-panel-border); }
    .be-coord-item-top {
      display: flex; align-items: center; gap: 8px; min-width: 0;
    }
    .be-coord-item-floor {
      font-size: 12px; font-weight: 600; color: var(--be-accent); flex-shrink: 0;
    }
    .be-coord-inline-remark {
      flex: 1; min-width: 0;
      display: inline-flex; align-items: center; gap: 4px;
      padding: 2px 6px; border-radius: 7px;
      border: none; background: transparent;
      font-size: 12px; font-family: inherit; text-align: left;
      cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
    }
    .be-coord-inline-remark i { font-size: 10px; flex-shrink: 0; opacity: 0.65; }
    .be-coord-inline-remark span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .be-coord-inline-remark.has-val {
      color: var(--be-panel-fg); opacity: 0.85; font-weight: 500;
      background: var(--be-panel-divider);
    }
    .be-coord-inline-remark.is-empty { color: var(--be-panel-sub); opacity: 0.52; }
    .be-coord-inline-remark:hover {
      color: var(--be-accent); opacity: 1; background: var(--be-accent-soft);
    }
    .be-coord-item-tags { display: flex; flex-wrap: wrap; gap: 4px; }
    .be-coord-item-preview {
      font-size: 13px; line-height: 1.6; color: var(--be-panel-fg); opacity: 0.9;
      display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
      word-break: break-word;
    }
    .be-coord-item-ts { font-size: 11px; color: var(--be-panel-sub); opacity: 0.65; flex-shrink: 0; }
    .be-coord-chat-note-bar {
      display: flex; align-items: center; gap: 6px;
      padding: 6px 10px; border-radius: 10px;
      background: var(--be-panel-row-bg); border: 1px solid var(--be-panel-border);
      font-size: 12px; color: var(--be-panel-fg);
    }
    .be-coord-chat-note-bar .be-coord-remark { flex: 1; padding: 0; }
    .be-coord-full-note {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; border-radius: 10px;
      background: var(--be-panel-row-bg); border: 1px solid var(--be-panel-border);
      font-size: 12px; color: var(--be-panel-fg);
    }
    .be-coord-full-note-text {
      flex: 1; min-width: 0; word-break: break-word; line-height: 1.5;
    }
    .be-coord-full-note-text.is-empty { color: var(--be-panel-sub); opacity: 0.65; }

    /* 历史便签卡片（兼容构画 space-note） */
    .be-coord-note-card {
      display: flex; flex-direction: column; gap: 8px;
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid var(--be-panel-border);
      background: var(--be-panel-row-bg);
    }
    .be-coord-note-head { display: flex; align-items: center; gap: 8px; }
    .be-coord-note-badge {
      font-size: 11px; padding: 2px 7px; border-radius: 6px;
      background: var(--be-accent-soft); color: var(--be-accent); font-weight: 500;
    }
    .be-coord-note-text {
      font-size: 13px; line-height: 1.65; color: var(--be-panel-fg);
      word-break: break-word; white-space: normal;
    }
    .be-coord-note-acts { display: flex; gap: 6px; justify-content: flex-end; }

    /* 全文阅读页 */
    .be-coord-full-tags {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
    }
    .be-coord-full-tagedit {
      display: flex; flex-direction: column; gap: 8px;
      padding: 10px 12px; border-radius: 12px;
      background: var(--be-panel-row-bg); border: 1px solid var(--be-panel-border);
    }
    .be-coord-ftag-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .be-coord-ftag-chip {
      padding: 3px 5px; border-radius: 9px;
      border: 1px solid var(--be-panel-border); background: transparent; cursor: pointer;
    }
    .be-coord-ftag-chip.on {
      border-color: var(--be-accent); box-shadow: 0 0 0 1px var(--be-accent);
    }
    .be-coord-ftag-new { display: flex; gap: 6px; }
    .be-coord-input {
      flex: 1; min-width: 0; padding: 7px 10px; border-radius: 10px;
      border: 1px solid var(--be-panel-input-border);
      background: var(--be-panel-input-bg); color: var(--be-panel-fg);
      font-size: 13px; font-family: inherit; outline: none;
    }
    .be-coord-input:focus { border-color: var(--be-accent); }
    .be-coord-full-host {
      border-radius: 12px; border: 1px solid var(--be-panel-border);
      background: var(--be-panel-row-bg); overflow: hidden;
      min-height: 80px;
    }
    .be-coord-full-ts {
      font-size: 11px; color: var(--be-panel-sub); opacity: 0.7; text-align: right;
    }
    .be-coord-fs-resize { display: none; }

    /* 全屏阅读覆盖层 */
    #be-coord-fs-overlay {
      position: fixed; inset: 4vh 4vw;
      z-index: 2147483635;
      display: flex; flex-direction: column;
      background: var(--be-panel-bg); color: var(--be-panel-fg);
      border: 1px solid var(--be-panel-border); border-radius: 18px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
      overflow: hidden;
    }
    #be-coord-fs-overlay .be-coord-head {
      padding: 12px 16px; cursor: move; user-select: none;
    }
    #be-coord-fs-overlay .be-coord-fs-body {
      flex: 1; overflow-y: auto; padding: 14px 18px 24px;
      display: flex; flex-direction: column; gap: 12px;
    }
    #be-coord-fs-overlay .be-coord-fs-resize {
      display: block; position: absolute; right: 2px; bottom: 2px;
      width: 18px; height: 18px; cursor: nwse-resize;
      background: linear-gradient(135deg, transparent 50%, var(--be-panel-sub) 50%, transparent 62%, var(--be-panel-sub) 62%, transparent 74%);
      opacity: 0.45;
    }
    @media (max-width: 640px) {
      #be-coord-fs-overlay { inset: 0; border-radius: 0; border: none; }
      #be-coord-fs-overlay .be-coord-head { cursor: default; }
      #be-coord-fs-overlay .be-coord-fs-resize { display: none; }
    }

    /* 标签管理页 */
    .be-coord-tagmgr-new {
      display: flex; flex-direction: column; gap: 8px;
      padding: 12px; border-radius: 12px;
      background: var(--be-panel-row-bg); border: 1px solid var(--be-panel-border);
    }
    .be-coord-swatches { display: flex; flex-wrap: wrap; gap: 6px; }
    .be-coord-swatch {
      padding: 2px; border-radius: 9px; border: 1.5px solid transparent;
      background: transparent; cursor: pointer;
    }
    .be-coord-swatch.on { border-color: var(--be-accent); }
    .be-coord-tagmgr-row {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      padding: 10px 12px; border-radius: 12px;
      background: var(--be-panel-row-bg);
    }
    .be-coord-tagmgr-usage { font-size: 12px; color: var(--be-panel-sub); opacity: 0.75; margin-right: auto; }
    .be-coord-tagmgr-acts { display: flex; align-items: center; gap: 6px; margin-left: auto; }
    .be-coord-err {
      padding: 8px 12px; border-radius: 10px; font-size: 12px;
      background: rgba(230, 88, 88, 0.12); color: #d64545;
      border: 1px solid rgba(230, 88, 88, 0.28);
    }

    /* 楼层快捷收藏按钮 */
    .be-coord-btn {
      display: inline-flex; align-items: center; justify-content: center;
      cursor: pointer; background: transparent; border: none;
      color: inherit; opacity: 0.62; padding: 3px 5px;
      border-radius: 6px; font-size: 14px; line-height: 1;
      transition: opacity 0.15s ease, color 0.15s ease, transform 0.12s ease;
    }
    .be-coord-btn:hover { opacity: 1; }
    .be-coord-btn.be-coord-saved { opacity: 1; color: var(--be-accent, #4c7aa6); }
    .be-coord-btn.be-coord-busy { opacity: 0.35; pointer-events: none; }

    /* 收藏选标签弹窗 */
    #be-coord-tagpicker-mask {
      position: fixed; inset: 0; z-index: 2147483632;
      background: rgba(0, 0, 0, 0.42); backdrop-filter: blur(4px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    }
    .be-coord-tagpicker-box {
      width: min(380px, 94vw); max-height: 80dvh; overflow-y: auto;
      background: var(--be-panel-bg); color: var(--be-panel-fg);
      border: 1px solid var(--be-panel-border); border-radius: 18px;
      padding: 18px; display: flex; flex-direction: column; gap: 12px;
      box-shadow: 0 20px 56px rgba(0, 0, 0, 0.38);
      font-family: inherit;
    }
    .be-coord-tagpicker-head { display: flex; align-items: center; justify-content: space-between; }
    .be-coord-tagpicker-title { font-size: 15px; font-weight: 600; }
    .be-coord-tagpicker-sub { font-size: 12px; color: var(--be-panel-sub); opacity: 0.8; }
    .be-coord-tagpicker-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
  `;
}

export function createCoordUI({
  win = window,
  doc = document,
  repository,
  confirm,
  toast,
  onAfterDelete,
  getTheme,
} = {}) {
  const state = {
    level: 'chars', // chars | chats | items | full | tags
    charName: null,
    chatId: null,
    itemId: null,
    filter: null,
    fullTagEdit: false,
    tagEditId: null,
    tagEditColor: 'slate',
    tagNewColor: 'rose',
    tagDeleteId: null,
    error: '',
  };

  let mountEl = null;
  let renderSeq = 0;
  let fsOverlay = null;
  let fsEscHandler = null;
  let fsDragCleanup = null;

  const closeFullscreen = () => {
    if (fsDragCleanup) {
      fsDragCleanup();
      fsDragCleanup = null;
    }
    if (fsEscHandler) {
      doc.removeEventListener('keydown', fsEscHandler);
      fsEscHandler = null;
    }
    if (fsOverlay) {
      try { fsOverlay.remove(); } catch (e) {}
      fsOverlay = null;
    }
  };

  const renderShadowSnapshot = (host, html) => {
    if (!host) return;
    const isLight = getTheme ? getTheme() === 'light' : doc.body.classList.contains('be-light');
    const bg = isLight ? '#ffffff' : '#18181b';
    const fg = isLight ? '#242424' : '#e6e6e6';
    const link = isLight ? '#3b6ea5' : '#8ab4e8';
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>:host{all:initial;display:block}.be-coord-snap{display:block;color:${fg};background:${bg};padding:14px 16px !important;margin:0 !important;border:none !important;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.75;letter-spacing:normal;word-spacing:normal;text-indent:0;text-align:left;word-break:break-word}.be-coord-snap img{max-width:100%;height:auto}.be-coord-snap a{color:${link}}.be-coord-snap q:before,.be-coord-snap q:after{content:''}</style><div class="mes_text be-coord-snap">${html || ''}</div>`;
  };

  const openFullscreen = (item, tagsMap) => {
    closeFullscreen();
    const isNote = item.kind === SPACE_NOTE_KIND;
    const subtitle = isNote ? '便签' : `#${item.floorIndex ?? '?'}`;
    const overlay = doc.createElement('div');
    overlay.id = 'be-coord-fs-overlay';
    overlay.innerHTML = `
      <div class="be-coord-head" id="be-coord-fs-drag">
        <span class="be-coord-head-title">${esc(item.charName || '(未知角色)')}<span class="be-coord-head-sub"> · ${esc(subtitle)}</span></span>
        <span class="be-coord-head-acts">
          <button type="button" class="be-coord-iconbtn" id="be-coord-fs-close" title="退出全屏"><i class="fa-solid fa-compress"></i> 退出全屏</button>
        </span>
      </div>
      <div class="be-coord-fs-body">
        ${item.note ? `<div class="be-coord-full-note"><i class="fa-regular fa-note-sticky" style="opacity:0.7;"></i><span class="be-coord-full-note-text">${esc(item.note)}</span></div>` : ''}
        ${(item.tags || []).length ? `<div class="be-coord-full-tags">${tagChipsHtml(item.tags, tagsMap)}</div>` : ''}
        <div class="be-coord-full-host" id="be-coord-fs-host">${isNote ? `<div class="be-coord-note-text" style="padding:14px 16px;">${renderSpaceNoteHtml(item.text)}</div>` : ''}</div>
        <div class="be-coord-full-ts">收藏于 ${esc(formatTs(item.ts))}</div>
      </div>
      <div class="be-coord-fs-resize" id="be-coord-fs-resize" title="拖拽调整大小"></div>
    `;
    doc.body.appendChild(overlay);
    fsOverlay = overlay;
    if (!isNote) {
      renderShadowSnapshot(overlay.querySelector('#be-coord-fs-host'), item.html || '');
    }
    overlay.querySelector('#be-coord-fs-close')?.addEventListener('click', closeFullscreen);
    fsEscHandler = e => { if (e.key === 'Escape') closeFullscreen(); };
    doc.addEventListener('keydown', fsEscHandler);

    // 桌面端支持拖拽移动和右下角缩放
    let gesture = null;
    const onDown = e => {
      if ((win.innerWidth || 0) <= 640) return;
      const isResize = !!e.target.closest('#be-coord-fs-resize');
      const isHead = !!e.target.closest('#be-coord-fs-drag') && !e.target.closest('button');
      if (!isResize && !isHead) return;
      e.preventDefault();
      const rect = overlay.getBoundingClientRect();
      overlay.style.right = 'auto';
      overlay.style.bottom = 'auto';
      overlay.style.left = `${rect.left}px`;
      overlay.style.top = `${rect.top}px`;
      overlay.style.width = `${rect.width}px`;
      overlay.style.height = `${rect.height}px`;
      gesture = { mode: isResize ? 'resize' : 'move', x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    };
    const onMove = e => {
      if (!gesture) return;
      const dx = e.clientX - gesture.x;
      const dy = e.clientY - gesture.y;
      if (gesture.mode === 'move') {
        overlay.style.left = `${Math.max(0, gesture.left + dx)}px`;
        overlay.style.top = `${Math.max(0, gesture.top + dy)}px`;
      } else {
        overlay.style.width = `${Math.max(300, gesture.width + dx)}px`;
        overlay.style.height = `${Math.max(260, gesture.height + dy)}px`;
      }
    };
    const onUp = () => { gesture = null; };
    overlay.addEventListener('mousedown', onDown);
    doc.addEventListener('mousemove', onMove);
    doc.addEventListener('mouseup', onUp);
    fsDragCleanup = () => {
      overlay.removeEventListener('mousedown', onDown);
      doc.removeEventListener('mousemove', onMove);
      doc.removeEventListener('mouseup', onUp);
    };
  };

  const tagChipsHtml = (tagIds, tagsMap) => (tagIds || [])
    .map(id => tagsMap.get(id))
    .filter(Boolean)
    .map(tag => `<span class="be-coord-tagchip" data-color="${esc(tag.color || 'slate')}">${esc(tag.name)}</span>`)
    .join('');

  const filterBarHtml = (tags, activeId) => {
    if (!tags.length) return '';
    return `<div class="be-coord-filterbar">
      <button type="button" class="be-coord-filter-chip${!activeId ? ' on' : ''}" data-filter="">全部</button>
      ${tags.map(tag => `<button type="button" class="be-coord-filter-chip be-coord-filter-tag${tag.id === activeId ? ' on' : ''}" data-filter="${esc(tag.id)}"><span class="be-coord-tagchip" data-color="${esc(tag.color || 'slate')}">${esc(tag.name)}</span></button>`).join('')}
    </div>`;
  };

  const swatchesHtml = active => TAG_PALETTE
    .map(c => `<button type="button" class="be-coord-swatch${c === active ? ' on' : ''}" data-color="${c}"><span class="be-coord-tagchip" data-color="${c}">A</span></button>`)
    .join('');

  const visibleItems = (items, filterId) => (filterId ? items.filter(it => Array.isArray(it.tags) && it.tags.includes(filterId)) : items);

  const errBanner = () => (state.error ? `<div class="be-coord-err">${esc(state.error)}</div>` : '');

  async function renderChars(seq) {
    const [buckets, tags, usage] = await Promise.all([
      repository.listByChat(),
      repository.getTags(),
      repository.checkSize(),
    ]);
    if (seq !== renderSeq || !mountEl) return;
    const totalCount = buckets.reduce((sum, b) => sum + (b.items?.length || 0), 0);
    const groups = new Map();
    for (const bucket of buckets) {
      const items = visibleItems(bucket.items || [], state.filter);
      if (!items.length) continue;
      const name = bucket.charName || '(未知角色)';
      const g = groups.get(name) || { name, chatCount: 0, count: 0, latestTs: 0 };
      g.chatCount += 1;
      g.count += items.length;
      g.latestTs = Math.max(g.latestTs, ...items.map(i => i.ts || 0));
      groups.set(name, g);
    }
    const list = [...groups.values()].sort((a, b) => b.latestTs - a.latestTs);
    const cards = list.map(g => `
      <button type="button" class="be-coord-card" data-char="${esc(g.name)}">
        <span class="be-coord-card-icon"><i class="fa-solid fa-bookmark"></i></span>
        <span class="be-coord-card-main">
          <span class="be-coord-card-name">${esc(g.name)}</span>
          <span class="be-coord-card-sub">${g.chatCount} 个聊天</span>
        </span>
        <span class="be-coord-card-meta">
          <span class="be-coord-card-count">${g.count} 条</span>
          <span class="be-coord-card-ts">${esc(formatTs(g.latestTs))}</span>
        </span>
      </button>
    `).join('');

    const emptyHtml = totalCount === 0
      ? `<div class="be-empty">还没有楼层笔记<br><span style="font-size:11px;">点击 AI 回复旁的书签图标即可整楼收藏快照</span></div>`
      : `<div class="be-empty">没有包含此标签的笔记</div>`;

    mountEl.innerHTML = `<div class="be-coord-wrap">
      <div class="be-coord-head">
        <span class="be-coord-head-title">楼层笔记 <span class="be-coord-head-sub">· ${totalCount} 条（${esc(formatBytes(usage.bytes))}）</span></span>
        <span class="be-coord-head-acts">
          <button type="button" class="be-coord-iconbtn" data-act="open-tags" title="标签管理"><i class="fa-solid fa-tags"></i> 标签</button>
        </span>
      </div>
      ${errBanner()}
      ${filterBarHtml(tags, state.filter)}
      <div class="be-coord-list">${cards || emptyHtml}</div>
    </div>`;
  }

  async function renderChats(seq) {
    const [allBuckets, tags] = await Promise.all([repository.listByChat(), repository.getTags()]);
    if (seq !== renderSeq || !mountEl) return;
    const filtered = allBuckets
      .filter(b => !state.charName || (b.charName || '(未知角色)') === state.charName)
      .map(b => {
        const items = visibleItems(b.items || [], state.filter);
        return { ...b, items, count: items.length, latestTs: Math.max(0, ...items.map(i => i.ts || 0)) };
      })
      .filter(b => b.items.length);

    const cards = filtered.map(b => `
      <div class="be-coord-card" role="button" tabindex="0" data-chatid="${esc(b.chatId ?? '')}" data-bucket-key="${esc(b.bucketKey || '')}">
        <span class="be-coord-card-icon"><i class="fa-regular fa-comments"></i></span>
        <span class="be-coord-card-main">
          <span class="be-coord-card-name">${esc(b.chatName || '(未命名聊天)')}</span>
          <button type="button" class="be-coord-remark${b.chatNote ? ' has-val' : ' is-empty'}" data-act="edit-chat-note" data-bucket-key="${esc(b.bucketKey || '')}" data-chat-id="${esc(b.chatId ?? '')}" data-chat-name="${esc(b.chatName || '')}" data-note-val="${esc(b.chatNote || '')}" title="${b.chatNote ? '点击修改档备注' : '点击添加档备注'}">
            <i class="fa-regular fa-pen-to-square"></i>
            <span>${b.chatNote ? esc(b.chatNote) : '添加档备注…'}</span>
          </button>
        </span>
        <span class="be-coord-card-meta">
          <span class="be-coord-card-count">${b.count} 条</span>
          <span class="be-coord-card-ts">${esc(formatTs(b.latestTs))}</span>
        </span>
      </div>
    `).join('');

    mountEl.innerHTML = `<div class="be-coord-wrap">
      <div class="be-coord-head">
        <button type="button" class="be-coord-back" data-to="chars" title="返回角色列表"><i class="fa-solid fa-chevron-left"></i></button>
        <span class="be-coord-head-title">${esc(state.charName || '(未知角色)')}</span>
        <span class="be-coord-head-count">${filtered.length} 个聊天</span>
      </div>
      ${errBanner()}
      ${filterBarHtml(tags, state.filter)}
      <div class="be-coord-list">${cards || '<div class="be-empty">没有符合条件的聊天收藏</div>'}</div>
    </div>`;
  }

  async function renderItems(seq) {
    const [allBuckets, tags] = await Promise.all([repository.listByChat(), repository.getTags()]);
    if (seq !== renderSeq || !mountEl) return;
    const bucket = allBuckets.find(b => String(b.chatId) === String(state.chatId));
    if (!bucket) {
      state.level = 'chars';
      return renderChars(seq);
    }
    const tagsMap = new Map(tags.map(t => [t.id, t]));
    const list = visibleItems(bucket.items || [], state.filter);
    const notes = list.filter(it => it.kind === SPACE_NOTE_KIND).sort((a, b) => b.ts - a.ts);
    const floors = list.filter(it => it.kind !== SPACE_NOTE_KIND);

    const noteCards = notes.map(it => {
      const expandable = it.previewTruncated === true;
      return `<article class="be-coord-note-card" data-note-id="${esc(it.id)}">
        <div class="be-coord-note-head">
          <span class="be-coord-note-badge">便签</span>
          <button type="button" class="be-coord-inline-remark${it.note ? ' has-val' : ' is-empty'}" data-act="edit-item-note" data-item-id="${esc(it.id)}" data-item-label="便签" data-note-val="${esc(it.note || '')}" title="${it.note ? '点击修改备注' : '点击添加备注'}">
            <i class="fa-regular fa-pen-to-square"></i>
            <span>${it.note ? esc(it.note) : '添加备注…'}</span>
          </button>
          <span class="be-coord-item-ts">${esc(formatTs(it.ts))}</span>
        </div>
        ${(it.tags || []).length ? `<div class="be-coord-item-tags">${tagChipsHtml(it.tags, tagsMap)}</div>` : ''}
        <div class="be-coord-note-text" data-role="preview">${renderSpaceNoteHtml(it.textPreview + (expandable ? '…' : ''))}</div>
        ${expandable ? `<div class="be-coord-note-text" data-role="full" hidden></div>` : ''}
        <div class="be-coord-note-acts">
          ${expandable ? `<button type="button" class="be-mini-btn" data-act="expand-note" data-id="${esc(it.id)}">展开全文</button>` : ''}
          <button type="button" class="be-mini-btn" data-open-item="${esc(it.id)}">详情</button>
        </div>
      </article>`;
    });

    const floorCards = floors.map(it => `
      <div class="be-coord-item-card" role="button" tabindex="0" data-open-item="${esc(it.id)}">
        <div class="be-coord-item-top">
          <span class="be-coord-item-floor">#${it.floorIndex ?? '?'} 楼</span>
          <button type="button" class="be-coord-inline-remark${it.note ? ' has-val' : ' is-empty'}" data-act="edit-item-note" data-item-id="${esc(it.id)}" data-item-label="#${it.floorIndex ?? '?'} 楼" data-note-val="${esc(it.note || '')}" title="${it.note ? '点击修改备注' : '点击添加备注'}">
            <i class="fa-regular fa-pen-to-square"></i>
            <span>${it.note ? esc(it.note) : '添加备注…'}</span>
          </button>
          <span class="be-coord-item-ts">${esc(formatTs(it.ts))}</span>
        </div>
        ${(it.tags || []).length ? `<div class="be-coord-item-tags">${tagChipsHtml(it.tags, tagsMap)}</div>` : ''}
        <div class="be-coord-item-preview">${esc(it.textPreview || '(无正文预览)')}</div>
      </div>
    `);

    mountEl.innerHTML = `<div class="be-coord-wrap">
      <div class="be-coord-head">
        <button type="button" class="be-coord-back" data-to="chats" data-char="${esc(bucket.charName || '')}" title="返回聊天列表"><i class="fa-solid fa-chevron-left"></i></button>
        <span class="be-coord-head-title">${esc(bucket.chatName || bucket.charName || '收藏')}</span>
        <span class="be-coord-head-count">${list.length} 条</span>
      </div>
      <div class="be-coord-chat-note-bar">
        <button type="button" class="be-coord-remark${bucket.chatNote ? ' has-val' : ' is-empty'}" data-act="edit-chat-note" data-bucket-key="${esc(bucket.bucketKey || '')}" data-chat-id="${esc(bucket.chatId ?? '')}" data-chat-name="${esc(bucket.chatName || '')}" data-note-val="${esc(bucket.chatNote || '')}" title="${bucket.chatNote ? '点击修改档备注' : '点击添加档备注'}">
          <i class="fa-regular fa-pen-to-square"></i>
          <span>${bucket.chatNote ? esc(bucket.chatNote) : '给这个存档加个备注…'}</span>
        </button>
      </div>
      ${errBanner()}
      ${filterBarHtml(tags, state.filter)}
      <div class="be-coord-list">${[...noteCards, ...floorCards].join('') || '<div class="be-empty">没有包含此标签的收藏</div>'}</div>
    </div>`;
  }

  async function renderFull(seq) {
    const [item, tags] = await Promise.all([
      repository.getItem(state.itemId),
      repository.getTags(),
    ]);
    if (seq !== renderSeq || !mountEl) return;
    if (!item) {
      state.level = state.chatId ? 'items' : 'chars';
      state.itemId = null;
      return render();
    }
    const tagsMap = new Map(tags.map(t => [t.id, t]));
    const isNote = item.kind === SPACE_NOTE_KIND;
    const subtitle = isNote ? '便签' : `#${item.floorIndex ?? '?'} 楼`;

    const tagSection = state.fullTagEdit
      ? `<div class="be-coord-full-tagedit">
          <div class="be-coord-ftag-chips">
            ${tags.map(tag => `<button type="button" class="be-coord-ftag-chip${(item.tags || []).includes(tag.id) ? ' on' : ''}" data-toggle-tag="${esc(tag.id)}"><span class="be-coord-tagchip" data-color="${esc(tag.color || 'slate')}">${esc(tag.name)}</span></button>`).join('')}
          </div>
          <div class="be-coord-ftag-new">
            <input type="text" class="be-coord-input" id="be-coord-ftag-input" placeholder="新建标签名…" maxlength="20">
            <button type="button" class="be-mini-btn" data-act="ftag-add">新增</button>
            <button type="button" class="be-mini-btn" data-act="ftag-done">完成</button>
          </div>
        </div>`
      : `<div class="be-coord-full-tags">
          ${tagChipsHtml(item.tags, tagsMap)}
          <button type="button" class="be-mini-btn" data-act="ftag-open">编辑标签</button>
        </div>`;

    mountEl.innerHTML = `<div class="be-coord-wrap">
      <div class="be-coord-head">
        <button type="button" class="be-coord-back" data-to="items" data-chatid="${esc(item.chatId ?? '')}" title="返回收藏列表"><i class="fa-solid fa-arrow-left"></i></button>
        <span class="be-coord-head-title">${esc(item.charName || '(未知角色)')}<span class="be-coord-head-sub"> · ${esc(subtitle)}</span></span>
        <span class="be-coord-head-acts">
          <button type="button" class="be-coord-iconbtn" data-act="fullscreen" title="全屏阅读"><i class="fa-solid fa-expand"></i></button>
          <button type="button" class="be-coord-iconbtn danger" data-act="delete-item" title="删除此收藏"><i class="fa-solid fa-trash"></i></button>
        </span>
      </div>
      ${errBanner()}
      <div class="be-coord-full-note">
        <span class="be-coord-full-note-text${item.note ? '' : ' is-empty'}">${item.note ? esc(item.note) : '暂无备注'}</span>
        <button type="button" class="be-mini-btn" data-act="edit-item-note" data-item-id="${esc(item.id)}" data-item-label="${esc(subtitle)}" data-note-val="${esc(item.note || '')}">${item.note ? '改备注' : '加备注'}</button>
      </div>
      ${tagSection}
      <div class="be-coord-full-host" id="be-coord-full-host">${isNote ? `<div class="be-coord-note-text" style="padding:14px 16px;">${renderSpaceNoteHtml(item.text)}</div>` : ''}</div>
      <div class="be-coord-full-ts">收藏于 ${esc(formatTs(item.ts))}</div>
    </div>`;

    if (!isNote) {
      renderShadowSnapshot(mountEl.querySelector('#be-coord-full-host'), item.html || '');
    }
    // 暂存供全屏按钮使用
    mountEl._currentCoordItem = item;
    mountEl._currentCoordTagsMap = tagsMap;
  }

  async function renderTags(seq) {
    const [tags, buckets] = await Promise.all([repository.getTags(), repository.listByChat()]);
    if (seq !== renderSeq || !mountEl) return;
    const usage = new Map();
    for (const b of buckets) {
      for (const it of b.items || []) {
        for (const tid of it.tags || []) usage.set(tid, (usage.get(tid) || 0) + 1);
      }
    }

    const rows = tags.length
      ? tags.map(tag => {
        const count = usage.get(tag.id) || 0;
        if (state.tagEditId === tag.id) {
          return `<div class="be-coord-tagmgr-row" data-tid="${esc(tag.id)}">
            <input type="text" class="be-coord-input" data-role="edit-name" value="${esc(tag.name)}" maxlength="20">
            <div class="be-coord-swatches" data-scope="edit">${swatchesHtml(state.tagEditColor)}</div>
            <div class="be-coord-tagmgr-acts">
              <button type="button" class="be-mini-btn" data-act="tag-save">保存</button>
              <button type="button" class="be-mini-btn" data-act="tag-cancel">取消</button>
            </div>
          </div>`;
        }
        if (state.tagDeleteId === tag.id) {
          return `<div class="be-coord-tagmgr-row" data-tid="${esc(tag.id)}">
            <span style="font-size:12px;">删除「${esc(tag.name)}」？将从 ${count} 条笔记移除</span>
            <div class="be-coord-tagmgr-acts">
              <button type="button" class="be-mini-btn" style="color:#e25858;" data-act="tag-del-yes">删除</button>
              <button type="button" class="be-mini-btn" data-act="tag-del-no">取消</button>
            </div>
          </div>`;
        }
        return `<div class="be-coord-tagmgr-row" data-tid="${esc(tag.id)}">
          <span class="be-coord-tagchip" data-color="${esc(tag.color || 'slate')}">${esc(tag.name)}</span>
          <span class="be-coord-tagmgr-usage">${count} 条</span>
          <div class="be-coord-tagmgr-acts">
            <button type="button" class="be-coord-iconbtn" data-act="tag-edit" title="编辑"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="be-coord-iconbtn danger" data-act="tag-del" title="删除"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>`;
      }).join('')
      : `<div class="be-empty">还没有标签，可在上方新建</div>`;

    mountEl.innerHTML = `<div class="be-coord-wrap">
      <div class="be-coord-head">
        <button type="button" class="be-coord-back" data-to="chars" title="返回角色列表"><i class="fa-solid fa-chevron-left"></i></button>
        <span class="be-coord-head-title">标签管理</span>
        <span class="be-coord-head-count">${tags.length} 个</span>
      </div>
      ${errBanner()}
      <div class="be-coord-tagmgr-new">
        <div class="be-coord-ftag-new">
          <input type="text" class="be-coord-input" id="be-coord-newtag-input" placeholder="新建标签名…" maxlength="20">
          <button type="button" class="be-mini-btn" data-act="tag-new-add">新建</button>
        </div>
        <div class="be-coord-swatches" data-scope="new">${swatchesHtml(state.tagNewColor)}</div>
      </div>
      <div class="be-coord-list">${rows}</div>
    </div>`;
  }

  async function render() {
    if (!mountEl) return;
    const seq = ++renderSeq;
    try {
      state.error = '';
      if (state.level === 'full' && state.itemId) return await renderFull(seq);
      if (state.level === 'items' && state.chatId != null) return await renderItems(seq);
      if (state.level === 'chats') return await renderChats(seq);
      if (state.level === 'tags') return await renderTags(seq);
      return await renderChars(seq);
    } catch (error) {
      if (seq !== renderSeq || !mountEl) return;
      state.error = error?.message || String(error);
      mountEl.innerHTML = `<div class="be-coord-wrap">
        <div class="be-coord-head">
          <span class="be-coord-head-title">楼层笔记</span>
          <button type="button" class="be-coord-iconbtn" data-act="retry"><i class="fa-solid fa-rotate-right"></i> 重试</button>
        </div>
        ${errBanner()}
      </div>`;
    }
  }

  function handleClick(e) {
    if (!mountEl) return;
    const target = e.target;

    const filterBtn = target.closest('[data-filter]');
    if (filterBtn && mountEl.contains(filterBtn)) {
      const val = filterBtn.getAttribute('data-filter') || null;
      state.filter = state.filter === val ? null : val;
      return render();
    }

    const backBtn = target.closest('[data-to]');
    if (backBtn && mountEl.contains(backBtn)) {
      const to = backBtn.getAttribute('data-to');
      state.fullTagEdit = false;
      state.tagEditId = null;
      state.tagDeleteId = null;
      state.level = to || 'chars';
      if (to === 'chars') { state.charName = null; state.chatId = null; state.itemId = null; }
      else if (to === 'chats') { state.charName = backBtn.getAttribute('data-char') || state.charName; state.chatId = null; state.itemId = null; }
      else if (to === 'items') { state.chatId = backBtn.getAttribute('data-chatid') || state.chatId; state.itemId = null; }
      return render();
    }

    const actBtn = target.closest('[data-act]');
    if (actBtn && mountEl.contains(actBtn)) {
      e.stopPropagation();
      const act = actBtn.getAttribute('data-act');

      if (act === 'edit-chat-note') {
        const bucketKey = actBtn.getAttribute('data-bucket-key') || '';
        const chatId = actBtn.getAttribute('data-chat-id') || '';
        const chatName = actBtn.getAttribute('data-chat-name') || '';
        const current = actBtn.getAttribute('data-note-val') || '';
        openRemarkModal({
          title: '编辑档备注',
          subtitle: chatName || '这个存档的用途或剧情备注',
          value: current,
          placeholder: '例如：主线一刷 / 番外线 / 某剧情分支…',
        }).then(async nextVal => {
          if (nextVal == null) return;
          try {
            await repository.setChatNote(bucketKey || `c:${chatId}`, nextVal, chatId ? [`c:${chatId}`] : []);
            toast?.(nextVal ? '已保存档备注' : '已清空档备注', 'success');
            await render();
          } catch (err) {
            toast?.(`保存档备注失败：${err?.message || err}`, 'error');
          }
        });
        return;
      }

      if (act === 'edit-item-note') {
        const itemId = actBtn.getAttribute('data-item-id') || '';
        const label = actBtn.getAttribute('data-item-label') || '这条笔记';
        const current = actBtn.getAttribute('data-note-val') || '';
        if (!itemId) return;
        openRemarkModal({
          title: `编辑备注 · ${label}`,
          subtitle: '简短记一下这楼的剧情看点或内容摘要',
          value: current,
          placeholder: '例如：初次告白 / 关键伏笔 / 搞笑互动…',
        }).then(async nextVal => {
          if (nextVal == null) return;
          try {
            await repository.setItemNote(itemId, nextVal);
            toast?.(nextVal ? '已保存备注' : '已清空备注', 'success');
            await render();
          } catch (err) {
            toast?.(`保存备注失败：${err?.message || err}`, 'error');
          }
        });
        return;
      }

      if (act === 'retry') return render();
      if (act === 'open-tags') { state.level = 'tags'; state.tagEditId = null; state.tagDeleteId = null; return render(); }
      if (act === 'ftag-open') { state.fullTagEdit = true; return render(); }
      if (act === 'ftag-done') { state.fullTagEdit = false; return render(); }
      if (act === 'fullscreen') {
        if (mountEl._currentCoordItem) openFullscreen(mountEl._currentCoordItem, mountEl._currentCoordTagsMap || new Map());
        return;
      }
      if (act === 'expand-note') {
        const card = actBtn.closest('.be-coord-note-card');
        const preview = card?.querySelector('[data-role="preview"]');
        const fullEl = card?.querySelector('[data-role="full"]');
        if (!preview || !fullEl) return;
        const expanding = fullEl.hidden;
        if (expanding && !fullEl.dataset.loaded) {
          actBtn.disabled = true;
          actBtn.textContent = '读取中…';
          repository.getItem(actBtn.getAttribute('data-id')).then(note => {
            if (note && typeof note.text === 'string') {
              fullEl.innerHTML = renderSpaceNoteHtml(note.text);
              fullEl.dataset.loaded = '1';
              preview.hidden = true;
              fullEl.hidden = false;
              actBtn.textContent = '收起';
            }
          }).catch(() => toast?.('读取便签失败', 'error')).finally(() => { actBtn.disabled = false; });
        } else {
          preview.hidden = expanding;
          fullEl.hidden = !expanding;
          actBtn.textContent = expanding ? '收起' : '展开全文';
        }
        return;
      }
      if (act === 'ftag-add') {
        const input = mountEl.querySelector('#be-coord-ftag-input');
        const name = input?.value?.trim();
        const itemId = state.itemId;
        if (!name || !itemId) return;
        (async () => {
          try {
            const tag = await repository.addTag(name, 'slate');
            const item = await repository.getItem(itemId);
            if (tag && item) await repository.setItemTags(itemId, [...new Set([...(item.tags || []), tag.id])]);
            await render();
          } catch (err) { toast?.(`新建标签失败：${err?.message || err}`, 'error'); }
        })();
        return;
      }
      if (act === 'tag-new-add') {
        const input = mountEl.querySelector('#be-coord-newtag-input');
        const name = input?.value?.trim();
        if (!name) return;
        repository.addTag(name, state.tagNewColor)
          .then(() => render())
          .catch(err => toast?.(`新建标签失败：${err?.message || err}`, 'error'));
        return;
      }
      if (act === 'tag-edit') {
        const tid = actBtn.closest('[data-tid]')?.getAttribute('data-tid');
        if (!tid) return;
        repository.getTags().then(tags => {
          const found = tags.find(t => t.id === tid);
          state.tagEditId = tid;
          state.tagEditColor = found?.color || 'slate';
          state.tagDeleteId = null;
          render();
        });
        return;
      }
      if (act === 'tag-cancel') { state.tagEditId = null; return render(); }
      if (act === 'tag-save') {
        const row = actBtn.closest('[data-tid]');
        const tid = row?.getAttribute('data-tid');
        const name = row?.querySelector('[data-role="edit-name"]')?.value?.trim();
        if (!tid) return;
        repository.updateTag(tid, name, state.tagEditColor)
          .then(() => { state.tagEditId = null; return render(); })
          .catch(err => toast?.(`保存标签失败：${err?.message || err}`, 'error'));
        return;
      }
      if (act === 'tag-del') {
        state.tagDeleteId = actBtn.closest('[data-tid]')?.getAttribute('data-tid') || null;
        state.tagEditId = null;
        return render();
      }
      if (act === 'tag-del-no') { state.tagDeleteId = null; return render(); }
      if (act === 'tag-del-yes') {
        const tid = actBtn.closest('[data-tid]')?.getAttribute('data-tid');
        if (!tid) return;
        repository.deleteTag(tid)
          .then(() => {
            if (state.filter === tid) state.filter = null;
            state.tagDeleteId = null;
            return render();
          })
          .catch(err => toast?.(`删除标签失败：${err?.message || err}`, 'error'));
        return;
      }
      if (act === 'delete-item') {
        const itemId = state.itemId;
        if (!itemId) return;
        (async () => {
          const ok = confirm ? await confirm({ title: '笔记', text: '确定删除这条收藏？', okText: '删除' }) : { ok: true };
          if (!ok || !ok.ok) return;
          try {
            const item = await repository.getItem(itemId);
            const nextChatId = item?.chatId ?? state.chatId;
            await repository.deleteItem(itemId);
            closeFullscreen();
            state.itemId = null;
            state.level = nextChatId ? 'items' : 'chars';
            state.chatId = nextChatId || null;
            await onAfterDelete?.(itemId);
            toast?.('已删除收藏', 'success');
            await render();
          } catch (err) {
            toast?.(`删除失败：${err?.message || err}`, 'error');
          }
        })();
      }
      return;
    }

    const charCard = target.closest('.be-coord-card[data-char]');
    if (charCard && mountEl.contains(charCard)) {
      state.charName = charCard.getAttribute('data-char');
      state.level = 'chats';
      return render();
    }

    const chatCard = target.closest('.be-coord-card[data-chatid]');
    if (chatCard && mountEl.contains(chatCard)) {
      state.chatId = chatCard.getAttribute('data-chatid');
      state.level = 'items';
      return render();
    }

    const openItem = target.closest('[data-open-item]');
    if (openItem && mountEl.contains(openItem)) {
      state.itemId = openItem.getAttribute('data-open-item');
      state.fullTagEdit = false;
      state.level = 'full';
      return render();
    }

    const toggleTag = target.closest('[data-toggle-tag]');
    if (toggleTag && mountEl.contains(toggleTag)) {
      const tid = toggleTag.getAttribute('data-toggle-tag');
      const itemId = state.itemId;
      if (!itemId) return;
      (async () => {
        try {
          const item = await repository.getItem(itemId);
          if (!item) return;
          const next = new Set(item.tags || []);
          if (next.has(tid)) next.delete(tid); else next.add(tid);
          await repository.setItemTags(itemId, [...next]);
          await render();
        } catch (err) { toast?.(`更新标签失败：${err?.message || err}`, 'error'); }
      })();
      return;
    }

    const swatch = target.closest('.be-coord-swatch');
    if (swatch && mountEl.contains(swatch)) {
      const scope = swatch.closest('.be-coord-swatches')?.getAttribute('data-scope');
      const color = swatch.getAttribute('data-color') || 'slate';
      if (scope === 'new') state.tagNewColor = color;
      else state.tagEditColor = color;
      swatch.closest('.be-coord-swatches')?.querySelectorAll('.be-coord-swatch').forEach(b => b.classList.toggle('on', b === swatch));
      return;
    }
  }

  function handleKeydown(e) {
    if (e.key !== 'Enter' || !mountEl) return;
    if (e.target?.id === 'be-coord-newtag-input') {
      e.preventDefault();
      mountEl.querySelector('[data-act="tag-new-add"]')?.click();
    } else if (e.target?.id === 'be-coord-ftag-input') {
      e.preventDefault();
      mountEl.querySelector('[data-act="ftag-add"]')?.click();
    } else if (e.target?.getAttribute?.('data-role') === 'edit-name') {
      e.preventDefault();
      e.target.closest('[data-tid]')?.querySelector('[data-act="tag-save"]')?.click();
    }
  }

  // 通用备注编辑弹窗（用于档备注与楼层笔记备注，兼容桌面端与移动端 WebView）
  function openRemarkModal({ title = '编辑备注', subtitle = '', value = '', placeholder = '输入备注…', maxLength = 80 } = {}) {
    return new Promise(resolve => {
      doc.getElementById('be-coord-tagpicker-mask')?.remove();
      const mask = doc.createElement('div');
      mask.id = 'be-coord-tagpicker-mask';
      mask.innerHTML = `
        <div class="be-coord-tagpicker-box">
          <div class="be-coord-tagpicker-head">
            <span class="be-coord-tagpicker-title">${esc(title)}</span>
            <button type="button" class="be-btn" id="be-rm-close">×</button>
          </div>
          ${subtitle ? `<div class="be-coord-tagpicker-sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(subtitle)}</div>` : ''}
          <input type="text" class="be-coord-input" id="be-rm-input" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="${Number(maxLength) || 80}">
          <div class="be-coord-tagpicker-actions">
            ${value ? `<button type="button" class="be-btn" id="be-rm-clear" style="margin-right:auto;">清空</button>` : ''}
            <button type="button" class="be-btn" id="be-rm-cancel">取消</button>
            <button type="button" class="be-btn primary" id="be-rm-ok">保存</button>
          </div>
        </div>
      `;
      doc.body.appendChild(mask);

      const input = mask.querySelector('#be-rm-input');
      const onEsc = e => { if (e.key === 'Escape') finish(null); };
      const finish = (val) => {
        doc.removeEventListener('keydown', onEsc);
        try { mask.remove(); } catch (e) {}
        resolve(val);
      };
      doc.addEventListener('keydown', onEsc);
      mask.addEventListener('click', e => { if (e.target === mask) finish(null); });
      mask.querySelector('#be-rm-close')?.addEventListener('click', () => finish(null));
      mask.querySelector('#be-rm-cancel')?.addEventListener('click', () => finish(null));
      mask.querySelector('#be-rm-clear')?.addEventListener('click', () => finish(''));
      mask.querySelector('#be-rm-ok')?.addEventListener('click', () => finish(input?.value?.trim() || ''));
      input?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(input.value.trim());
        }
      });
      setTimeout(() => {
        try {
          input?.focus();
          const len = input?.value?.length || 0;
          input?.setSelectionRange?.(len, len);
        } catch (e) {}
      }, 30);
    });
  }

  // 收藏楼层时的多选标签与备注弹窗（支持跳过直接收藏，或点击遮罩/× 取消）
  function openTagPicker({ tags = [] } = {}) {
    return new Promise(resolve => {
      doc.getElementById('be-coord-tagpicker-mask')?.remove();
      const selected = new Set();
      const mask = doc.createElement('div');
      mask.id = 'be-coord-tagpicker-mask';
      mask.innerHTML = `
        <div class="be-coord-tagpicker-box">
          <div class="be-coord-tagpicker-head">
            <span class="be-coord-tagpicker-title">收藏此楼到笔记</span>
            <button type="button" class="be-btn" id="be-tp-close">×</button>
          </div>
          <div class="be-coord-tagpicker-sub">可顺手加一句备注或选标签；不填也可直接收藏。</div>
          <input type="text" class="be-coord-input" id="be-tp-note" placeholder="可选：给这楼加个备注（如：关键剧情 / 伏笔）…" maxlength="80">
          ${tags.length ? `<div class="be-coord-ftag-chips" id="be-tp-chips">
            ${tags.map(t => `<button type="button" class="be-coord-ftag-chip" data-tid="${esc(t.id)}"><span class="be-coord-tagchip" data-color="${esc(t.color || 'slate')}">${esc(t.name)}</span></button>`).join('')}
          </div>` : ''}
          <input type="text" class="be-coord-input" id="be-tp-new" placeholder="可选：顺手新建一个标签…" maxlength="20">
          <div class="be-coord-tagpicker-actions">
            <button type="button" class="be-btn" id="be-tp-skip">跳过直接收藏</button>
            <button type="button" class="be-btn primary" id="be-tp-ok">收藏</button>
          </div>
        </div>
      `;
      doc.body.appendChild(mask);

      const finish = (val) => {
        try { mask.remove(); } catch (e) {}
        resolve(val);
      };
      mask.addEventListener('click', e => { if (e.target === mask) finish(null); });
      mask.querySelector('#be-tp-close')?.addEventListener('click', () => finish(null));
      mask.querySelector('#be-tp-skip')?.addEventListener('click', () => finish({ tagIds: [], newTagName: '', note: '' }));
      mask.querySelector('#be-tp-ok')?.addEventListener('click', () => {
        const newTagName = mask.querySelector('#be-tp-new')?.value?.trim() || '';
        const note = mask.querySelector('#be-tp-note')?.value?.trim() || '';
        finish({ tagIds: [...selected], newTagName, note });
      });
      const onEnter = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          mask.querySelector('#be-tp-ok')?.click();
        }
      };
      mask.querySelector('#be-tp-new')?.addEventListener('keydown', onEnter);
      mask.querySelector('#be-tp-note')?.addEventListener('keydown', onEnter);
      mask.querySelectorAll('#be-tp-chips .be-coord-ftag-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const tid = btn.getAttribute('data-tid');
          if (selected.has(tid)) selected.delete(tid); else selected.add(tid);
          btn.classList.toggle('on', selected.has(tid));
        });
      });
    });
  }

  return {
    mount(container) {
      if (mountEl && mountEl !== container) {
        mountEl.removeEventListener('click', handleClick);
        mountEl.removeEventListener('keydown', handleKeydown);
      }
      mountEl = container;
      if (mountEl) {
        mountEl.addEventListener('click', handleClick);
        mountEl.addEventListener('keydown', handleKeydown);
        mountEl.innerHTML = `<div class="be-empty">正在读取酒馆数据目录…</div>`;
        render();
      }
    },
    unmount() {
      if (mountEl) {
        mountEl.removeEventListener('click', handleClick);
        mountEl.removeEventListener('keydown', handleKeydown);
        mountEl = null;
      }
      closeFullscreen();
    },
    refresh() {
      if (mountEl && mountEl.isConnected) return render();
    },
    refreshTheme() {
      if (mountEl && state.level === 'full' && mountEl._currentCoordItem && mountEl._currentCoordItem.kind !== SPACE_NOTE_KIND) {
        renderShadowSnapshot(mountEl.querySelector('#be-coord-full-host'), mountEl._currentCoordItem.html || '');
      }
      if (fsOverlay && mountEl?._currentCoordItem && mountEl._currentCoordItem.kind !== SPACE_NOTE_KIND) {
        renderShadowSnapshot(fsOverlay.querySelector('#be-coord-fs-host'), mountEl._currentCoordItem.html || '');
      }
    },
    openTagPicker,
    closeFullscreen,
  };
}
