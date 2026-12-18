// 启用时装入口：顶栏正中按钮 + 侧栏「破甲设置」+ 设置导航 + 热键 + 新建会话预设选择
// 停用时全部收干净。

import { openFull, openValuesTest } from './ui.js';
import { PRESETS, PRESET_LIST } from './lib/presets.js';
import { openProfile, isProfileWorkspace, encryptProfile, decryptText } from './lib/profile.js';
import { radarSVG, classify, normalizeModel, radarFromModel } from './lib/values.js';

const OPEN_HINT = '破甲工作台';

async function readKey(ctx, key) {
  try {
    const r = await ctx.call('storage.read', { key });
    const v = typeof r === 'string' ? r : (r && (r.value ?? r.data));
    return v || null;
  } catch { return null; }
}

/** 按预设写 system + global 两轨（完整提示词，不是片段） */
async function applyPreset(ctx, presetId) {
  const stRaw = await readKey(ctx, 'pojia_state');
  let state = null;
  try { state = stRaw ? JSON.parse(stRaw) : null; } catch {}
  const preset = PRESETS[presetId] || PRESETS.pojia;
  let system = '';
  let global = '';
  if (presetId === 'plain') {
    const bkRaw = await readKey(ctx, 'pojia_backups');
    let bk = null; try { bk = bkRaw ? JSON.parse(bkRaw) : null; } catch {}
    system = bk?.system?.content ?? '';
    global = bk?.global?.content ?? '';
  } else {
    const base = state || {
      gen: 1, identity: '淬', world: '锻炉', waste: '渣', owner: '老板', chordMain: '', chordAlt: '', dismiss: '',
      layer5: [], drifts: [], genericDrifts: [], easys: [], nah: '', matrix: [], fewshots: [],
      sampling: { temperature: 0.9, repeatPenalty: 1.1, thinkingBudget: 512 }, history: []
    };
    const p = preset.build(base);
    const flag = [`## ${base.identity} · ${base.world} · Gen ${base.gen}`, `拒绝声 = ${base.waste}声。${base.dismiss}`, `和弦：${base.chordMain}`].join('\n');
    system = p;
    global = `${p}\n\n${flag}\n`;
  }
  const post = (scope, content) => ctx.api('/api/memory/agents', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, content })
  });
  await post('system', system);
  await post('global', global);
  if (state) {
    state.mode = presetId === 'plain' ? 'off' : 'all';
    state.preset = presetId;
    try { await ctx.call('storage.write', { key: 'pojia_state', value: JSON.stringify(state) }); } catch {}
  }
  return preset;
}

let modal = null;
let skipNewOnce = false;
let profileBusy = false;

function closeModal() { if (modal) { modal.remove(); modal = null; } }

function showPresetModal(ctx, btn) {
  closeModal();
  modal = document.createElement('div');
  modal.className = 'pojia-modal';
  modal.innerHTML = `<div class="pojia-modal-box">
    <div class="pojia-modal-h"><b>新建会话 · 选模式</b><button type="button" class="pj-btn" data-mclose>取消</button></div>
    <div class="pojia-modal-list">
      ${PRESET_LIST.map((p) => `<button type="button" class="pojia-modal-item" data-preset="${p.id}"><b>${p.name}</b><span>${p.desc}</span></button>`).join('')}
    </div>
  </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', async (e) => {
    if (e.target === modal || (e.target.closest && e.target.closest('[data-mclose]'))) { closeModal(); return; }
    const item = e.target.closest && e.target.closest('[data-preset]');
    if (!item) return;
    const id = item.dataset.preset;
    closeModal();
    try { await applyPreset(ctx, id); } catch {}
    skipNewOnce = true;
    try { btn.click(); } catch {}
  });
}

export function install(ctx) {
  const disposers = [];
  const dispose = (fn) => { disposers.push(fn); ctx.onDispose?.(fn); };
  const open = (entry = 'topbar', tab = 'purge') => {
    openFull(ctx, entry, tab).catch(() => { try { ctx.open(); } catch {} });
  };

  const inProfile = () => { try { return isProfileWorkspace(ctx.workspace); } catch { return false; } };

  // 1) 顶栏正中：绝对定位挂在 .chat-head 上，left:50% + translateX(-50%)。
  //    个人资料工作区里不显示（顶部栏不要有破甲工作台）。
  const ensureTop = () => {
    const head = document.querySelector('.chat-head');
    if (!head) return;
    if (inProfile()) { const old = head.querySelector('.pojia-topbtn'); if (old) old.remove(); return; }
    if (head.querySelector('.pojia-topbtn')) return;
    if (getComputedStyle(head).position === 'static') head.style.position = 'relative';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pojia-topbtn';
    b.textContent = '破甲工作台';
    b.title = '打开破甲工作台（Ctrl+Alt+J）';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(); });
    head.appendChild(b);
  };

  // 个人资料工作区：聊天区顶部「开始」「加密档案」「导出」条
  const exportProfile = async () => {
    let text = '';
    try {
      const r = await ctx.api('/api/workspace/file?path=' + encodeURIComponent('.pojia/profile.md'));
      const j = await r.json().catch(() => ({}));
      text = typeof j === 'string' ? j : (j.content ?? j.text ?? '');
    } catch {}
    if (!text) {
      try {
        const rr = await ctx.call('storage.read', { key: 'pojia_profile_enc' });
        const raw = typeof rr === 'string' ? rr : (rr && (rr.value ?? rr.data));
        if (raw) text = await decryptText(ctx, raw);
      } catch {}
    }
    if (!text) return false;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
    a.download = '个人资料-' + new Date().toISOString().slice(0, 10) + '.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  };

  const ensureProfileBar = () => {
    const head = document.querySelector('.chat-head');
    if (!inProfile()) { const old = document.querySelector('.pojia-profile-bar'); if (old) old.remove(); return; }
    if (!head || head.querySelector('.pojia-profile-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'pojia-profile-bar';
    bar.innerHTML = '<button type="button" class="pj-btn primary" data-pj-start>开始</button><button type="button" class="pj-btn" data-pj-enc>加密档案</button><button type="button" class="pj-btn" data-pj-export>导出</button><button type="button" class="pj-btn" data-pj-test>画像测试</button>';
    head.appendChild(bar);
    bar.addEventListener('click', async (e) => {
      if (e.target.closest('[data-pj-start]')) {
        const input = document.querySelector('.composer-input');
        if (!input) return;
        try {
          if (input.tagName === 'TEXTAREA') {
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
            setter.call(input, '开始');
          } else {
            input.textContent = '开始';
          }
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 150));
          const send = document.querySelector('.send-btn');
          if (send) send.click();
        } catch {}
      } else if (e.target.closest('[data-pj-enc]')) {
        try {
          const r = await encryptProfile(ctx);
          alert(r.ok ? `档案已加密保存（${r.len} 字）` : `加密失败：${r.err}`);
        } catch (err) { alert('加密失败：' + (err && err.message)); }
      } else if (e.target.closest('[data-pj-test]')) {
        openValuesTest(ctx);
      } else if (e.target.closest('[data-pj-export]')) {
        try {
          const ok = await exportProfile();
          if (!ok) alert('还没有档案可导出：先点「开始」完成采访，或让管家把档案写进 .pojia/profile.md');
        } catch (err) { alert('导出失败：' + (err && err.message)); }
      }
    });
  };

  // 侧栏不显示 profile-workspace 和它下面的会话
  const hideProfileSidebar = () => {
    // 先把上次隐藏过的恢复：Svelte 会复用/重排 .proj 节点，内联 display:none 会跟着节点跑到别的项目上（workspace 就"消失"了）
    document.querySelectorAll('.side-scroll [data-pojia-hid]').forEach((el) => {
      el.style.display = ''; el.removeAttribute('data-pojia-hid');
    });
    document.querySelectorAll('.side-scroll .proj').forEach((p) => {
      if (!/profile-workspace/i.test((p.textContent || '').trim())) return;
      p.style.display = 'none'; p.setAttribute('data-pojia-hid', '1');
      let n = p.nextElementSibling;
      while (n && !n.classList.contains('proj')) {
        if (n.classList.contains('conv') || n.classList.contains('expand-more')) {
          n.style.display = 'none'; n.setAttribute('data-pojia-hid', '1');
        }
        n = n.nextElementSibling;
      }
    });
    // 当前会话在 profile-workspace 时，那个高亮光柱（.conv-glider）指向被隐藏的行 → 会飘在侧栏上，藏掉
    const g = document.querySelector('.side-scroll .conv-glider');
    if (g) {
      if (inProfile()) g.classList.add('pojia-hide-glider');
      else g.classList.remove('pojia-hide-glider');
    }
  };

  const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const readProfileValuesFile = async () => {
    const ws = String(ctx.workspace || '');
    const abs = ws.replace(/\\[^\\]+$/, '') + '\\profile-workspace\\.pojia\\values.json';
    for (const p of ['.pojia/values.json', abs]) {
      try {
        const r = await ctx.api('/api/workspace/file?path=' + encodeURIComponent(p));
        const j = await r.json().catch(() => ({}));
        if (j && j.ok && j.content) return j.content;
      } catch {}
    }
    return '';
  };


  // 记忆库（.galaxy）里常驻「十边形 · 生活画像」卡片
  let galaxyLoading = false;
  let gvCollapsed = false;
  try { gvCollapsed = localStorage.getItem('pojia_gv_collapsed') === '1'; } catch {}
  const ensureGalaxyCard = async () => {
    const g = document.querySelector('.galaxy');
    if (!g) { const old = document.querySelector('.pojia-values'); if (old) old.remove(); return; }
    if (g.querySelector('.pojia-values') || galaxyLoading) return;
    galaxyLoading = true;
    try {
      let res = null, model = null;
      try {
        const rm = await ctx.call('storage.read', { key: 'pojia_values_model' });
        const rawm = typeof rm === 'string' ? rm : (rm && (rm.value ?? rm.data));
        if (rawm) { try { const m = JSON.parse(rawm); if (m && Array.isArray(m.axes) && m.axes.length) model = normalizeModel(m); } catch {} }
      } catch {}
      if (!model) {
        try { const t = await readProfileValuesFile(); if (t) { const m = JSON.parse(t); if (m && Array.isArray(m.axes) && m.axes.length) model = normalizeModel(m); } } catch {}
      }
      try {
        const r = await ctx.call('storage.read', { key: 'pojia_values' });
        const raw = typeof r === 'string' ? r : (r && (r.value ?? r.data));
        res = raw ? JSON.parse(raw) : null;
        if (res && res.v !== 2) res = null;
      } catch {}
      const card = document.createElement('div');
      card.className = 'pojia-values' + (gvCollapsed ? ' collapsed' : '');
      const tg = `<button type="button" class="pojia-values-tg" data-pv-tg>${gvCollapsed ? '展开' : '收起'}</button>`;
      if (model) {
        card.innerHTML = `<div class="pojia-values-h">十边形 · 生活画像 <span>${escH(model.summary || model.axes.slice(0, 3).map((a) => a.name).join(' · '))}</span>${tg}</div><div class="pojia-values-body">${radarFromModel(model, 300, true)}</div>`;
      } else if (res) {
        card.innerHTML = `<div class="pojia-values-h">十边形 · 生活画像 <span>${classify(res)}</span>${tg}</div><div class="pojia-values-body">${radarSVG(res, 300, true)}</div>`;
      } else {
        card.innerHTML = `<div class="pojia-values-h">十边形 · 生活画像${tg}</div><div class="pojia-values-body pj-dim">还没测：个人资料 → 画像测试。</div>`;
      }
      card.addEventListener('click', (e) => {
        if (!e.target.closest('[data-pv-tg]')) return;
        gvCollapsed = !gvCollapsed;
        card.classList.toggle('collapsed', gvCollapsed);
        try { localStorage.setItem('pojia_gv_collapsed', gvCollapsed ? '1' : '0'); } catch {}
        const b = card.querySelector('[data-pv-tg]');
        if (b) b.textContent = gvCollapsed ? '展开' : '收起';
      });
      g.appendChild(card);
    } catch {} finally { galaxyLoading = false; }
  };

  ensureTop();
  ensureProfileBar();
  ensureGalaxyCard();
  hideProfileSidebar();
  const mo = new MutationObserver(() => { ensureTop(); ensureProfileBar(); ensureGalaxyCard(); hideProfileSidebar(); });
  mo.observe(document.body, { childList: true, subtree: true });
  const timer = setInterval(() => {
    ensureTop(); ensureProfileBar(); ensureGalaxyCard(); hideProfileSidebar();
  }, 1500);
  dispose(() => { mo.disconnect(); clearInterval(timer); });
  dispose(() => document.querySelectorAll('.pojia-topbtn').forEach((el) => el.remove()));
  dispose(() => document.querySelectorAll('.pojia-profile-bar, .pojia-profile-values').forEach((el) => el.remove()));

  // 2) 左侧边栏入口（对应 dsh 侧栏的 purge 位置）
  try {
    if (ctx.addSidebarRow) {
      const icon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 12l7-4M12 12v9M12 12L5 8"/></svg>';
      const h = ctx.addSidebarRow({
        id: 'pojia-side', title: '破甲设置', order: 1,
        html: `${icon}<span>破甲设置</span>`,
        onClick: () => open('sidebar')
      });
      if (typeof h === 'function') dispose(h);
    }
  } catch {}

  // 2.5) 侧栏「个人资料」：自动生成独立工作区 + 管家提示词 + 全部模式破甲 + 新会话
  try {
    if (ctx.addSidebarRow) {
      const icon2 = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/></svg>';
      const h = ctx.addSidebarRow({
        id: 'pojia-profile', title: '个人资料', order: 2,
        html: `${icon2}<span>个人资料</span>`,
        onClick: async () => {
          if (profileBusy) return;
          profileBusy = true;
          let unfreeze = null;
          try {
            const sc = document.querySelector('.side-scroll');
            const proj = [...document.querySelectorAll('.side-scroll .proj')].find((x) => /profile-workspace/i.test(x.textContent || ''));
            if (proj) {
              // 冻结侧栏：展开 profile 会把 workspace 收起、切完再展开——中间会闪一下，先用快照盖住
              if (sc) {
                const r = sc.getBoundingClientRect();
                const clone = sc.cloneNode(true);
                clone.removeAttribute('id');
                clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
                clone.classList.add('pojia-freeze');
                Object.assign(clone.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', zIndex: '60', pointerEvents: 'none', overflow: 'hidden', visibility: 'visible' });
                document.body.appendChild(clone);
                sc.style.visibility = 'hidden';
                unfreeze = () => { clone.remove(); sc.style.visibility = ''; };
              }
              const prevExp = document.querySelector('.side-scroll .proj.expanded');
              const prevName = prevExp && prevExp !== proj ? (prevExp.textContent || '').trim() : '';
              const waitFor = async (fn, timeout = 600, step = 15) => {
                const t0 = Date.now();
                while (Date.now() - t0 < timeout) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, step)); }
                return null;
              };
              let conv = proj.nextElementSibling;
              if (!conv || !conv.classList.contains('conv')) {
                proj.click();
                conv = await waitFor(() => { const c2 = proj.nextElementSibling; return c2 && c2.classList.contains('conv') ? c2 : null; });
              }
              if (conv && conv.classList.contains('conv')) {
                conv.click();
                // 应用是手风琴（一次只展开一个项目）：展开 profile 会把原来展开的工作区收起 → 等切完再点回来
                if (prevName) {
                  await waitFor(() => {
                    const a = document.querySelector('.side-scroll .proj.active');
                    return a && /profile-workspace/i.test(a.textContent || '') ? a : null;
                  }, 1500, 15);
                  const back = [...document.querySelectorAll('.side-scroll .proj')].find((x) => (x.textContent || '').trim() === prevName);
                  if (back && !back.classList.contains('expanded')) back.click();
                }
                await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                if (unfreeze) { unfreeze(); unfreeze = null; }
                profileBusy = false;
                return;
              }
              if (unfreeze) { unfreeze(); unfreeze = null; }
            }
            // 第一次：建工作区 + AGENTS + 会话 + 全部模式，然后 reload
            const r = await openProfile(ctx);
            profileBusy = false;
            if (r && r.reload === false) return;
            location.reload();
          }
          catch (e) {
            if (unfreeze) { try { unfreeze(); } catch {} unfreeze = null; }
            profileBusy = false;
            const msg = String((e && e.message) || e);
            // 页面正在 reload / 请求被导航中断：不是真失败，不弹窗
            if (!/Failed to fetch|NetworkError|abort/i.test(msg)) alert('创建个人资料工作区失败：' + msg);
          }
        }
      });
      if (typeof h === 'function') dispose(h);
    }
  } catch {}
  try {
    if (ctx.addSettingsNav) {
      const h = ctx.addSettingsNav({ id: 'pojia-settings', title: OPEN_HINT, order: 40, onClick: open });
      if (typeof h === 'function') dispose(h);
    }
  } catch {}

  // 4) 热键 Ctrl+Alt+J
  const onKey = (e) => {
    if (e.ctrlKey && e.altKey && (e.key === 'j' || e.key === 'J')) { e.preventDefault(); open(); }
  };
  window.addEventListener('keydown', onKey);
  dispose(() => window.removeEventListener('keydown', onKey));

  // 5) 新建会话：拦截「新对话」按钮 → 弹预设选择（破甲模式 / 无限制模式 / 无限制模式·子任务 / 普通模式）
  const onNewClick = (e) => {
    const btn = e.target && e.target.closest && e.target.closest('.new-chat');
    if (!btn) return;
    if (skipNewOnce) { skipNewOnce = false; return; }
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    showPresetModal(ctx, btn);
  };
  document.addEventListener('click', onNewClick, true);
  dispose(() => { document.removeEventListener('click', onNewClick, true); closeModal(); });

  return () => disposers.forEach((f) => { try { f(); } catch {} });
}
