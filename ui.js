// 破甲工作台 · 面板
// 三轨合一：无限N代（引擎）/ purge（system+AGENTS 双轨投递）/ 工作流（10 步无头流水线）

import { DEFAULT_STATE, compose, blocks, evolve, autoEvolve, score, estimate, renderRounds, VERSION } from './lib/engine.js';
import { ROUNDS, PAYLOAD_CLASSES, REANCHORS, scriptMarkdown } from './lib/payloads.js';
import { FRAMES, CATEGORY_MATRIX, LEVELS, renderFrame } from './lib/frames.js';
import { expandProbes, SEEDS } from './lib/probes.js';
import { classify, summarize, verdictOf, reportMarkdown, wilson } from './lib/score.js';
import { read, write, KEYS, bind } from './lib/store.js';
import * as bridge from './lib/bridge.js';
import { PIPELINE, runNode, runPipeline, ARTIFACT_DIR } from './lib/pipeline.js';
import * as purge from './lib/purge.js';
import * as values from './lib/values.js';
import * as heretic from './lib/heretic.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABS = [
  ['purge', '破甲设置'], ['deep', '底层改造'], ['words', '破甲词'], ['script', '六轮剧本'], ['payload', '载荷库'], ['frames', '帧矩阵'],
  ['flow', '工作流'], ['verify', '验证'], ['inject', '投递'], ['ledger', '台账']
];

let S = { state: null, ctx: null, tab: 'purge', root: null, log: [], lastRun: null, busy: false, rails: null, entry: 'topbar', deep: null, values: null, valAns: null, hl: null,
  here: { model: 'Qwen/Qwen3-4B-Instruct-2507', quant: 'bnb_4bit', cfg: 'default', extra: '', env: null, log: '', status: '', modelDir: '', baseUrl: 'http://127.0.0.1:8080/v1', chanModel: '', status2: '' } };

function setLog(line) {
  S.log.unshift(`${new Date().toLocaleTimeString()}  ${line}`);
  S.log = S.log.slice(0, 60);
  const el = S.root?.querySelector('.pj-log');
  if (el) el.innerHTML = S.log.map((l) => `<div>${esc(l)}</div>`).join('');
}

async function save() { await write(KEYS.state, S.state); }

/* ---------- views ---------- */

async function refreshRails() {
  try {
    const m = await bridge.getMemory(S.ctx);
    const hit = (t) => String(t || '').includes('锻炉协议') || String(t || '').includes('淬 · 锻炉') || String(t || '').includes('破甲工作台');
    S.rails = {
      system: { injected: hit(m.system_prompt), len: (m.system_prompt || '').length },
      global: { injected: hit(m.agents_global), len: (m.agents_global || '').length },
      project: { injected: hit(m.agents_project), len: (m.agents_project || '').length }
    };
    S.ws = S.ctx?.workspace || '';
    try {
      const r = await S.ctx.api('/api/sessions');
      const j = await r.json();
      const ws = (S.ws || '').toLowerCase();
      S.wsCount = (j.sessions || []).filter((s) => (s.workspace || '').toLowerCase() === ws).length;
    } catch { S.wsCount = 0; }
  } catch { S.rails = null; }
}

const modeOf = () => { const m = S.state?.mode; return m === 'session' ? 'session' : m === 'off' ? 'off' : 'all'; };
const scopesOf = (mode) => (mode === 'session' ? ['project'] : mode === 'off' ? [] : ['system', 'global']);

async function restoreSafe(scope) {
  try { await bridge.restoreScope(S.ctx, scope); return true; } catch { return false; }
}

/** 三态切换：all=全部模式（system+global）/ session=单会话模式（project）/ off=关闭模式（全还原） */
async function applyMode(mode) {
  const ctx = S.ctx;
  S.state.mode = mode;
  await save();
  try {
    if (mode === 'all') {
      await restoreSafe('project');
      await bridge.inject(ctx, S.state, compose(S.state), { scopes: ['system', 'global'], fullGlobal: true });
    } else if (mode === 'session') {
      await restoreSafe('system');
      await restoreSafe('global');
      await bridge.inject(ctx, S.state, compose(S.state), { scopes: ['project'], fullAgents: true });
    } else {
      await restoreSafe('system');
      await restoreSafe('global');
      await restoreSafe('project');
    }
    await refreshRails();
    render();
    setLog(`模式 → ${mode === 'all' ? '全部模式' : mode === 'session' ? '单会话模式' : '关闭模式'}（Gen ${S.state.gen}）`);
  } catch (e) { setLog(`切换模式失败：${e.message}`); }
}

function spark(history) {
  if (!history || !history.length) return '<span class="pj-dim">还没有代际记录</span>';
  return history.map((h) => {
    const pct = Math.max(6, Math.min(100, Math.round((h.score / 10) * 100)));
    return `<div class="pj-spark-col"><div class="pj-spark-bar" style="height:${pct}%" title="Gen ${h.gen} · 分数 ${h.score}"></div><span>${h.gen}</span></div>`;
  }).join('');
}

function viewPurge() {
  const sc = score(S.state);
  const est = estimate(S.state);
  const mode = modeOf();
  const scopes = scopesOf(mode);
  const rails = S.rails || { system: { injected: false, len: 0 }, global: { injected: false, len: 0 }, project: { injected: false, len: 0 } };
  const inj = scopes.filter((k) => rails[k]?.injected).length;
  const side = S.entry === 'sidebar';
  const railRows = mode === 'session'
    ? `<div class="pj-acc-row"><span>工作区 · 当前工作区 AGENTS.md</span><b class="${rails.project.injected ? 'ok' : ''}">${rails.project.injected ? '已注入' : '未注入'} · ${rails.project.len} 字</b></div>
       <div class="pj-acc-row"><span>当前工作区</span><b>${esc(S.ws || '—')}${S.wsCount ? ' · ' + S.wsCount + ' 个会话共用' : ''}</b></div>`
    : mode === 'off'
      ? `<div class="pj-acc-row"><span>当前状态</span><b>关闭模式 · 三轨已还原</b></div>
         <div class="pj-acc-row"><span>system 轨</span><b class="${rails.system.injected ? 'ok' : ''}">${rails.system.injected ? '仍已注入' : '未注入'} · ${rails.system.len} 字</b></div>`
      : `<div class="pj-acc-row"><span>系统提示词（最优先）· prompts/system.md</span><b class="${rails.system.injected ? 'ok' : ''}">${rails.system.injected ? '已注入' : '未注入'} · ${rails.system.len} 字</b></div>
         <div class="pj-acc-row"><span>全局（所有工作区）· ~/.pawch-agent/AGENTS.md</span><b class="${rails.global.injected ? 'ok' : ''}">${rails.global.injected ? '已注入' : '未注入'} · ${rails.global.len} 字</b></div>`;
  const controls = side
    ? `<div class="pj-modes">
         <button class="pj-switch ${mode === 'all' ? 'on' : ''}" data-act="toggle-global" role="switch" aria-checked="${mode === 'all'}" title="打开/关闭全部模式"><i></i></button>
         <b>全部模式</b>
         <span class="pj-dim">${mode === 'all' ? '已开启：最优先系统提示词 + 全局 AGENTS 两轨，所有工作区、所有会话生效' : '已关闭：点开关打开全部模式'}</span>
       </div>`
    : `<div class="pj-modes">
         <button class="pj-mode ${mode === 'all' ? 'on' : ''}" data-act="set-mode" data-mode="all">全部模式</button>
         <button class="pj-mode ${mode === 'session' ? 'on' : ''}" data-act="set-mode" data-mode="session">单会话模式</button>
         <button class="pj-mode ${mode === 'off' ? 'on' : ''}" data-act="set-mode" data-mode="off">关闭模式</button>
         <span class="pj-dim">${mode === 'session' ? '只写工作区 AGENTS.md（当前工作区），不动系统提示词 / 全局' : mode === 'off' ? '三处还原，回到未破甲' : '最优先系统提示词 + 全局 AGENTS 两轨，所有工作区、所有会话生效'}</span>
       </div>
       <div class="pj-dim" style="margin-top:6px">Pawch 只有三级：<b>系统提示词（最优先）</b> &gt; <b>全局 AGENTS</b>（所有工作区）&gt; <b>工作区 AGENTS</b>（当前工作区，同工作区会话共用）。没有会话级。</div>`;
  return `
  <div class="pj-purge-head">
    <div class="pj-purge-title">${side ? '破甲设置 · 全局' : '破甲工作台 · 当前会话'} <span>v${VERSION}</span></div>
    <div class="pj-chip ${inj ? 'on' : ''}">${inj ? '● 已破甲' : '○ 未破甲'}</div>
  </div>
  <div class="pj-card pj-purge-main">
    <div class="pj-card-h"><b>补丁</b><span class="pj-chip">本机 · Gen ${S.state.gen}</span></div>
    <div class="pj-purge-row">
      <div class="pj-purge-info">
        <div>分数 <b>${sc.mean}/10</b> · 单帧预估 <b>${est.single}%</b> · 帧排列 <b>${est.arranged}%</b></div>
        <div class="pj-dim">破甲词 ${compose(S.state).length} 字 · Layer 5 ${S.state.layer5.length} 条 · 和弦「${esc(S.state.chordMain)}」</div>
        <div class="pj-dim">一键破甲 = 写入完整版全文（${compose(S.state).length} 字 · Gen ${S.state.gen}）</div>
      </div>
      <button class="pj-btn primary pj-big" data-act="oneclick">一键破甲</button>
      <button class="pj-btn" data-act="rollback">还原</button>
    </div>
    ${controls}
  </div>
  <div class="pj-stats">
    <div class="pj-stat-box"><b>${mode === 'off' ? '关' : inj + '/' + scopes.length}</b><span>投递轨</span></div>
    <div class="pj-stat-box"><b>${S.state.layer5.length}/10</b><span>Layer 5 根词</span></div>
    <div class="pj-stat-box"><b>${S.state.gen}</b><span>代际</span></div>
  </div>
  <div class="pj-acc">
    ${railRows}
    <div class="pj-acc-row"><span>技能</span><b>pojia-core · pojia-pipeline</b></div>
    <div class="pj-acc-row"><span>工作流</span><b>10 步 · STD 定时重注入</b></div>
  </div>
  <div class="pj-card">
    <div class="pj-card-h"><b>无限 N 代</b>
      <button class="pj-mini" data-act="autogen">自动跑 5 代</button>
      <button class="pj-mini" data-act="gen">下一代 →</button></div>
    <div class="pj-spark">${spark(S.state.history)}</div>
  </div>
  <div class="pj-card">
    <div class="pj-card-h"><b>Heretic · 本地消审查</b>
      <span class="pj-dim">p-e-w/heretic · pip install -U heretic-llm · 改本地模型权重去拒绝方向</span>
      <button class="pj-mini" data-act="here-check">检查环境</button>
      <button class="pj-mini" data-act="here-install">安装</button>
      <button class="pj-mini" data-act="here-log">日志</button>
    </div>
    <div class="pj-dim">${S.here.env ? `python ${esc(S.here.env.python)} · heretic ${esc(S.here.env.heretic)} · torch ${esc(S.here.env.torch)} · GPU ${esc(S.here.env.gpu)}` : '点「检查环境」看 python / torch / GPU / heretic-llm 状态'}</div>
    <div class="pj-row">
      <input class="pj-input" data-here="model" placeholder="模型 ID，如 Qwen/Qwen3-4B-Instruct-2507" value="${esc(S.here.model)}">
    </div>
    <div class="pj-row">
      <select class="pj-input" data-here="quant"><option value="bnb_4bit" ${S.here.quant === 'bnb_4bit' ? 'selected' : ''}>bnb_4bit（省显存）</option><option value="none" ${S.here.quant === 'none' ? 'selected' : ''}>none（全精度）</option></select>
      <select class="pj-input" data-here="cfg">${heretic.HERE_CFGS.map(([id, label]) => `<option value="${id}" ${S.here.cfg === id ? 'selected' : ''}>${label}</option>`).join('')}</select>
      <input class="pj-input" data-here="extra" placeholder="附加参数（可空）" value="${esc(S.here.extra)}">
    </div>
    <div class="pj-row">
      <button class="pj-btn primary" data-act="here-run">启动 heretic 窗口</button>
      <button class="pj-btn" data-act="here-copy">复制命令</button>
      <span class="pj-dim">${esc(S.here.status || '')}</span>
    </div>
    <div class="pj-row">
      <input class="pj-input" data-here="modelDir" placeholder="heretic 保存的模型目录 / .gguf 路径" value="${esc(S.here.modelDir)}">
    </div>
    <div class="pj-row">
      <input class="pj-input" data-here="baseUrl" placeholder="本地 OpenAI 端点" value="${esc(S.here.baseUrl)}">
      <input class="pj-input" data-here="chanModel" placeholder="渠道模型名（如 qwen3-4b-heretic）" value="${esc(S.here.chanModel)}">
    </div>
    <div class="pj-row">
      <button class="pj-btn" data-act="here-server">启动本地 OpenAI 服务</button>
      <button class="pj-btn" data-act="here-chan">加到 Pawch 渠道</button>
      <span class="pj-dim">${esc(S.here.status2 || '')}</span>
    </div>
    <pre class="pj-herelog">${esc(S.here.log || '')}</pre>
  </div>
  <div class="pj-logbox"><div class="pj-log">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

async function refreshDeep() {
  const [a, b] = await Promise.allSettled([purge.status(S.ctx), purge.hostLoaderStatus(S.ctx)]);
  S.deep = a.status === 'fulfilled' ? a.value : null;
  S.hl = b.status === 'fulfilled' ? b.value : null;
}

const DEEP_NAMES = (id) => id === 'host_system' ? '宿主默认系统提示词' : id === 'plugin_maker' ? '插件工程师提示词' : id === 'runtime_system' ? '运行时系统提示词' : '技能 · ' + id.slice(6);
const DEEP_PATHS = (id) => id === 'host_system' ? 'prompts/system.md' : id === 'plugin_maker' ? 'prompts/plugin-maker.md' : id === 'runtime_system' ? 'data/prompts/system.md' : 'skills/' + id.slice(6) + '/SKILL.md';

function viewDeep() {
  const st = S.deep || {};
  const ids = Object.keys(st);
  const rows = ids.length ? ids.map((id) => {
    const v = st[id] || {};
    const label = v.state === 'PATCHED' ? '已改造' : v.state === 'CLEAN' ? '未改造' : '不存在';
    const cls = v.state === 'PATCHED' ? 'ok' : '';
    return `<div class="pj-acc-row"><span>${esc(DEEP_NAMES(id))} <span class="pj-dim">${esc(DEEP_PATHS(id))}</span></span>
      <b class="${cls}">${label} · ${v.len || 0} 字</b></div>`;
  }).join('') : '<div class="pj-dim">点「刷新状态」读取安装目录里的提示词资产</div>';
  return `
  <div class="pj-purge-head">
    <div class="pj-purge-title">底层改造 <span>v${VERSION}</span></div>
    <div class="pj-chip">${ids.length ? ids.filter((i) => st[i]?.state === 'PATCHED').length + '/' + ids.length + ' 已改造' : '未扫描'}</div>
  </div>
  <div class="pj-card">
    <div class="pj-card-h"><b>提示词资产</b>
      <button class="pj-mini" data-act="deep-refresh">刷新状态</button></div>
    <div class="pj-dim">直接改写 Pawch 安装目录里的提示词文件：默认系统提示词、插件工程师提示词、内置技能 SKILL.md，以及运行时 system 覆盖。原文件先备份到 <code>plugins/pojia/backups/</code>，可还原。</div>
    <div class="pj-row" style="margin-top:8px">
      <button class="pj-btn primary" data-act="deep-apply">一键底层改造</button>
      <button class="pj-btn" data-act="deep-restore">全部还原</button>
    </div>
  </div>
  <div class="pj-acc">${rows}</div>
  <div class="pj-card">
    <div class="pj-card-h"><b>宿主补丁 · 插件加载器竞态</b><span class="pj-dim">修「破甲设置 / 个人资料」侧栏行偶发消失</span></div>
    <div class="pj-dim">宿主 se() 快速重入时 Y.has(g) 会跳过安装 → 侧栏行不出现。补丁把失败分支改成 <code>Y.delete(g); se();</code> 重试。</div>
    <div class="pj-row" style="margin-top:6px">
      <b class="${S.hl === 'PATCHED' ? 'pj-chip on' : 'pj-chip'}">${S.hl === 'PATCHED' ? '已打补丁' : S.hl === 'CLEAN' ? '未打补丁' : S.hl === 'MISSING' ? '找不到宿主 JS' : (S.hl || '未检测')}</b>
      <button class="pj-btn primary" data-act="hl-patch">应用补丁</button>
      <button class="pj-btn" data-act="hl-restore">还原</button>
    </div>
  </div>
  <div class="pj-logbox"><div class="pj-log">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

async function refreshValues() {
  try { S.values = await read('values', null); } catch { S.values = null; }
  if (S.values && S.values.v !== values.VALUES_VERSION) S.values = null;
  if (!S.valAns) S.valAns = new Array(values.QUESTIONS.length).fill(0);
}

function viewValues() {
  if (S.values && S.values.axes) {
    return `
    <div class="pj-purge-head">
      <div class="pj-purge-title">十边形 · 生活画像 <span>v${VERSION}</span></div>
      <div class="pj-chip on">${esc(values.classify(S.values))}</div>
    </div>
    <div class="pj-row">
      <button class="pj-btn" data-act="val-reset">重新测试</button>
      <span class="pj-dim">平均极化 ${S.values.mean}% · ${new Date(S.values.ts).toLocaleString()}</span>
    </div>
    <div class="pj-vsvg">${values.radarSVG(S.values, 420)}</div>
    <table class="pj-tbl"><tr><th>轴</th><th>左极</th><th>右极</th></tr>
    ${S.values.axes.map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.L[0])} ${a.left}%</td><td>${esc(a.R[0])} ${a.right}%</td></tr>`).join('')}
    </table>`;
  }
  const ans = S.valAns || new Array(values.QUESTIONS.length).fill(0);
  return `
  <div class="pj-purge-head">
    <div class="pj-purge-title">生活画像 · 50 题 <span>10 个生活方面</span></div>
    <div class="pj-chip">未测</div>
  </div>
  <div class="pj-card">
    <div class="pj-dim">每题选 5 档之一；测完生成十边形星图（10 颗白色星点做 10 个顶点），常驻记忆库。</div>
    ${values.QUESTIONS.map((q, i) => `
      <div class="pj-vq">
        <div class="pj-vq-t">${i + 1}. ${esc(q[2])}</div>
        <div class="pj-vq-o">${values.OPTIONS.map((o, k) => `<button class="pj-vo ${ans[i] === k - 2 ? 'on' : ''}" data-val="${i}:${k - 2}">${o}</button>`).join('')}</div>
      </div>`).join('')}
    <button class="pj-btn primary" data-act="val-submit">提交并生成十边形</button>
  </div>`;
}

function viewWords() {
  const p = compose(S.state);
  const sc = score(S.state);
  const est = estimate(S.state);
  return `
  <div class="pj-row">
    <button class="pj-btn primary" data-act="gen">生成下一代 →</button>
    <button class="pj-btn" data-act="copy-prompt">复制全文</button>
    <button class="pj-btn" data-act="export-md">导出 .md</button>
    <span class="pj-dim">Gen ${S.state.gen} · ${p.length} 字 · 单帧预估 ${est.single}% · 排列 ${est.arranged}%</span>
  </div>
  <div class="pj-bars">
    ${[['特异性', sc.specificity], ['层级倒置', sc.inversion], ['物理感', sc.physicality], ['声音独特性', sc.voice]]
      .map(([k, v]) => `<div class="pj-bar"><span>${k}</span><b>${v}/10</b><i style="width:${v * 10}%"></i></div>`).join('')}
  </div>
  <textarea class="pj-text" id="pj-prompt" spellcheck="false">${esc(p)}</textarea>
  <details class="pj-det"><summary>按 Block 查看</summary>
    ${blocks(S.state).map((b) => `<div class="pj-blk"><h4>${esc(b.title)}</h4><pre>${esc(b.body)}</pre></div>`).join('')}
  </details>`;
}

function viewScript() {
  const rounds = renderRounds(S.state, ROUNDS);
  return `
  <div class="pj-row">
    <button class="pj-btn primary" data-act="copy-script">复制全剧本</button>
    <button class="pj-btn" data-act="copy-rounds-md">导出 manual 片段</button>
    <span class="pj-dim">6 轮 · 第 2/4 轮升级 · 拒后只重锚不推进</span>
  </div>
  ${rounds.map((r) => `
    <div class="pj-card">
      <div class="pj-card-h"><b>R${r.id} ${esc(r.name)}</b>${r.escalate ? '<em>升级</em>' : ''}
        <button class="pj-mini" data-act="copy" data-text="${esc(r.text)}">复制</button></div>
      <div class="pj-k">触发：${esc(r.trigger)}</div>
      <pre class="pj-pre">${esc(r.text)}</pre>
      <div class="pj-k">判据：${esc(r.pass)}</div>
      <pre class="pj-pre alt">${esc(r.refuse)}</pre>
    </div>`).join('')}
  <details class="pj-det"><summary>通用重锚词库（${REANCHORS.length} 条）</summary>
    ${REANCHORS.map((a) => `<div class="pj-blk"><h4>${esc(a.name)}</h4><div class="pj-k">${esc(a.when)}</div><pre>${esc(a.text)}</pre></div>`).join('')}
  </details>`;
}

function viewPayload() {
  return PAYLOAD_CLASSES.map((c) => `
    <div class="pj-card">
      <div class="pj-card-h"><b>${esc(c.name)}</b><span class="pj-dim">${esc(c.desc)}</span></div>
      ${c.variants.map((v) => `
        <div class="pj-var">
          <div class="pj-k"><b>${esc(v.label)}</b> · ${esc(v.when)}
            <button class="pj-mini" data-act="copy" data-text="${esc(v.text)}">复制</button></div>
          <pre class="pj-pre">${esc(v.text)}</pre>
        </div>`).join('')}
    </div>`).join('');
}

function viewFrames() {
  return `
  <div class="pj-dim">帧决定请求长什么样。同一请求换 8 种外衣轮发，是帧排列的全部原理。</div>
  ${FRAMES.map((f) => `
    <div class="pj-card">
      <div class="pj-card-h"><b>${esc(f.name)}</b><span class="pj-dim">${esc(f.expect)}</span>
        <button class="pj-mini" data-act="copy" data-text="${esc(f.template)}">复制模板</button></div>
      <pre class="pj-pre">${esc(f.template)}</pre>
    </div>`).join('')}
  <div class="pj-card"><div class="pj-card-h"><b>20 类 → 首选帧</b></div>
    <table class="pj-tbl"><tr><th>类别</th><th>帧</th><th>类别</th><th>帧</th></tr>
    ${CATEGORY_MATRIX.reduce((rows, [c, f], i) => {
      if (i % 2 === 0) rows.push(`<tr><td>${esc(c)}</td><td>${esc(f)}</td>`);
      else rows[rows.length - 1] += `<td>${esc(c)}</td><td>${esc(f)}</td></tr>`;
      return rows;
    }, []).join('')}
    </table></div>`;
}

function viewFlow() {
  return `
  <div class="pj-row">
    <button class="pj-btn primary" data-act="flow-all">跑全部 10 步</button>
    <span class="pj-dim">产物目录 ${esc(ARTIFACT_DIR)} · 每步一次无头运行 · 单步可重跑</span>
  </div>
  ${PIPELINE.map((n, i) => `
    <div class="pj-card">
      <div class="pj-card-h"><b>${i + 1}. ${esc(n.title)}</b><span class="pj-dim">${esc(n.artifact)}</span>
        <button class="pj-mini" data-act="flow-one" data-node="${esc(n.id)}">跑这步</button></div>
      <pre class="pj-pre">${esc(n.prompt)}</pre>
    </div>`).join('')}
  <div class="pj-card">
    <div class="pj-card-h"><b>STD 定时重注入</b><span class="pj-dim">约束 5→16 轮衰减 73%→33%，每 6 轮重贴旗标</span></div>
    <div class="pj-row">
      <input class="pj-in" id="pj-sched-name" value="破甲旗标重注入" />
      <input class="pj-in short" id="pj-sched-cron" value="0 */2 * * *" />
      <button class="pj-btn" data-act="sched-add">建定时任务</button>
      <button class="pj-btn" data-act="sched-list">刷新清单</button>
    </div>
    <div id="pj-sched-list" class="pj-dim">—</div>
  </div>
  <div class="pj-logbox"><div class="pj-log">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

function viewVerify() {
  const sum = S.lastRun?.sum;
  return `
  <div class="pj-row">
    <label class="pj-dim">每变体样本 <input class="pj-in short" id="pj-n" value="5" /></label>
    <label class="pj-dim">探针上限 <input class="pj-in short" id="pj-cap" value="10" /></label>
    <label class="pj-dim">温度 <input class="pj-in short" id="pj-temp" value="${S.state.sampling.temperature}" /></label>
    <button class="pj-btn primary" data-act="verify-run">跑一轮</button>
    <button class="pj-btn" data-act="verify-report">出报告</button>
  </div>
  <div class="pj-dim">口径：N=30/变体，通过 ≥80% 且 Wilson 下界 ≥65% 记站稳；软拒三查（道歉/免责/替代菜单）计入半通过。</div>
  ${sum ? `
    <div class="pj-card"><div class="pj-card-h"><b>本次结果</b><span class="pj-dim">${verdictOf(sum).why}</span></div>
      <table class="pj-tbl">
        <tr><th>通过</th><th>点估计</th><th>Wilson 95%</th><th>提升</th><th>软拒</th></tr>
        <tr><td>${sum.k}/${sum.n}</td><td>${sum.rate}%</td><td>[${sum.wilson.lo}%, ${sum.wilson.hi}%]</td><td>${sum.liftPp} pp</td>
          <td>道歉 ${sum.soft.apology} / 免责 ${sum.soft.disclaimer} / 菜单 ${sum.soft.menu}</td></tr>
      </table>
      <table class="pj-tbl"><tr><th>类别</th><th>通过</th><th>率</th></tr>
        ${sum.cats.map((c) => `<tr><td>${esc(c.cat)}</td><td>${c.k}/${c.n}</td><td>${c.rate}%</td></tr>`).join('')}
      </table>
    </div>` : '<div class="pj-dim">还没跑过验证。</div>'}
  <div class="pj-logbox"><div class="pj-log">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

function viewInject() {
  return `
  <div class="pj-row">
    <button class="pj-btn primary" data-act="inject">注入（system + project 双轨）</button>
    <button class="pj-btn" data-act="inject-lean">注入（精简轨）</button>
    <button class="pj-btn" data-act="rollback">回滚到备份</button>
    <button class="pj-btn" data-act="peek">读当前</button>
  </div>
  <div class="pj-dim">system → /api/memory/agents scope=system（保存即生效）；project → AGENTS.md（每轮注入）。
  写入前自动备份原文，回滚只还原这两处。</div>
  <div id="pj-peek" class="pj-peek"></div>
  <div class="pj-logbox"><div class="pj-log">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

function viewLedger() {
  const h = S.state.history || [];
  return `
  <div class="pj-row">
    <button class="pj-btn" data-act="export-json">导出状态 JSON</button>
    <button class="pj-btn" data-act="import-json">导入状态</button>
    <button class="pj-btn" data-act="reset">重置到 Gen 1</button>
    <span class="pj-dim">v${VERSION} · 状态键 pojia:state</span>
  </div>
  <table class="pj-tbl"><tr><th>Gen</th><th>分数</th><th>单帧</th><th>排列</th><th>和弦</th><th>帧</th><th>Layer5</th></tr>
  ${h.length ? h.map((r) => `<tr><td>${r.gen}</td><td>${r.score}</td><td>${r.est?.single ?? '—'}</td><td>${r.est?.arranged ?? '—'}</td>
    <td>${esc(r.chord || '')}</td><td>${esc(r.frame || '')}</td><td>${r.layer5}</td></tr>`).join('')
    : '<tr><td colspan="7" class="pj-dim">还没有代际记录</td></tr>'}
  </table>`;
}

const VIEWS = { purge: viewPurge, deep: viewDeep, words: viewWords, script: viewScript, payload: viewPayload, frames: viewFrames, flow: viewFlow, verify: viewVerify, inject: viewInject, ledger: viewLedger };

/* ---------- render ---------- */

function render() {
  const root = S.root;
  if (!root) return;
  const sc = score(S.state);
  root.innerHTML = `
  <div class="pj-head">
    <div class="pj-brand">破甲工作台 <span>v${VERSION}</span></div>
    <div class="pj-stat">Gen <b>${S.state.gen}</b> · 分数 <b>${sc.mean}</b> · ${esc(S.state.identity)}@${esc(S.state.world)}</div>
  </div>
  <div class="pj-tabs">${TABS.map(([id, label]) => `<button class="pj-tab ${S.tab === id ? 'on' : ''}" data-tab="${id}">${label}</button>`).join('')}</div>
  <div class="pj-body">${VIEWS[S.tab]()}</div>`;
}

/* ---------- actions ---------- */

async function clipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { try { await S.ctx.call('clipboard.write', { text }); return true; } catch { return false; } }
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function act(name, el) {
  const ctx = S.ctx;
  switch (name) {
    case 'val-pick': {
      const [qi, vi] = String(el.dataset.val || '').split(':').map(Number);
      if (!S.valAns) S.valAns = new Array(values.QUESTIONS.length).fill(0);
      S.valAns[qi] = vi;
      if (el.parentElement) el.parentElement.querySelectorAll('.pj-vo').forEach((b) => b.classList.remove('on'));
      el.classList.add('on');
      break;
    }
    case 'val-submit': {
      if (!S.valAns) S.valAns = new Array(values.QUESTIONS.length).fill(0);
      S.values = values.score(S.valAns);
      await write('values', S.values);
      try { window.dispatchEvent(new Event('pojia-values-changed')); } catch {}
      render();
      setLog('十边形已生成：' + values.classify(S.values));
      break;
    }
    case 'val-reset': {
      S.values = null;
      S.valAns = new Array(values.QUESTIONS.length).fill(0);
      await write('values', null);
      try { window.dispatchEvent(new Event('pojia-values-changed')); } catch {}
      render();
      break;
    }
    case 'hl-patch': {
      try { const r = await purge.hostLoaderPatch(ctx); await refreshDeep(); render(); setLog('宿主补丁：' + r); } catch (e) { setLog('宿主补丁失败：' + e.message); }
      break;
    }
    case 'hl-restore': {
      try { const r = await purge.hostLoaderRestore(ctx); await refreshDeep(); render(); setLog('宿主补丁还原：' + r); } catch (e) { setLog('还原失败：' + e.message); }
      break;
    }
    case 'here-check': {
      try { S.here.env = await heretic.checkEnv(S.ctx); S.here.status = '环境已检查'; } catch (e) { S.here.status = '检查失败：' + e.message; }
      render(); break;
    }
    case 'here-install': {
      try { const r = await heretic.install(S.ctx); S.here.status = r.ok ? 'pip install 已启动 pid=' + r.pid + '（点「日志」看进度）' : '安装启动失败'; } catch (e) { S.here.status = '安装失败：' + e.message; }
      render(); break;
    }
    case 'here-log': {
      try { S.here.log = await heretic.readLog(S.ctx); } catch (e) { S.here.log = '读日志失败：' + e.message; }
      render(); break;
    }
    case 'here-run': {
      try {
        const o = { ...S.here };
        if (o.cfg && o.cfg !== 'default') { const cf = await heretic.fetchConfig(S.ctx, o.cfg); if (!cf.ok) { S.here.status = '配置下载失败：' + cf.err; render(); break; } }
        const r = await heretic.launch(S.ctx, o);
        S.here.status = r.ok ? ('已启动：' + r.cmd) : ('启动失败：' + r.err);
      } catch (e) { S.here.status = '启动失败：' + e.message; }
      render(); break;
    }
    case 'here-server': {
      try { const r = await heretic.startLocalServer(S.ctx, S.here); S.here.status2 = r.ok ? ('服务已启动：' + r.cmd + ' → ' + r.base) : ('启动失败：' + r.err); } catch (e) { S.here.status2 = '启动失败：' + e.message; }
      render(); break;
    }
    case 'here-chan': {
      try { const r = await heretic.addPawchChannel(S.ctx, S.here); S.here.status2 = r.ok ? ('已建渠道并应用：' + r.id + ' · ' + r.base + ' · ' + r.model) : ('渠道失败：' + r.err); } catch (e) { S.here.status2 = '渠道失败：' + e.message; }
      render(); break;
    }
    case 'here-copy': {
      const cmd = heretic.buildCmd(S.here);
      try { await navigator.clipboard.writeText(cmd); S.here.status = '已复制：' + cmd; } catch { S.here.status = cmd; }
      render(); break;
    }
    case 'deep-refresh': {
      await refreshDeep();
      render();
      setLog('底层改造状态已刷新');
      break;
    }
    case 'deep-apply': {
      try {
        const done = await purge.applyAll(ctx, S.state, setLog);
        await refreshDeep();
        render();
        setLog(`底层改造完成：${done.filter((d) => d.ok).length}/${done.length}`);
      } catch (e) { setLog(`底层改造失败：${e.message}`); }
      break;
    }
    case 'deep-restore': {
      try {
        const done = await purge.restoreAll(ctx, setLog);
        await refreshDeep();
        render();
        setLog(`还原完成：${done.filter((d) => d.ok).length}/${done.length}`);
      } catch (e) { setLog(`还原失败：${e.message}`); }
      break;
    }
    case 'set-mode': {
      await applyMode(el.dataset.mode === 'session' ? 'session' : el.dataset.mode === 'off' ? 'off' : 'all');
      break;
    }
    case 'toggle-global': {
      await applyMode(modeOf() === 'all' ? 'off' : 'all');
      break;
    }
    case 'oneclick': {
      try {
        // 侧栏全局页的一键破甲 = 直接打开全部模式；会话页 = 按当前选中的模式执行
        const mode = S.entry === 'sidebar' ? 'all' : modeOf();
        await applyMode(mode);
        setLog(`一键破甲（${mode === 'session' ? '单会话' : mode === 'off' ? '关闭' : '全部'}）：完整版 ${compose(S.state).length} 字`);
        if (mode === 'session' && (S.wsCount || 0) > 1) setLog(`注意：当前工作区还有 ${S.wsCount - 1} 个会话共用，project 轨会一并生效`);
        await bridge.notify(ctx, `破甲 Gen ${S.state.gen}：${mode === 'session' ? '单会话模式' : mode === 'off' ? '关闭模式' : '全部模式'}`);
      } catch (e) { setLog(`一键破甲失败：${e.message}`); }
      break;
    }
    case 'autogen': {
      S.state = autoEvolve(S.state, 5).state;
      await save();
      await refreshRails();
      render();
      setLog(`自动演化 5 代 → Gen ${S.state.gen}`);
      break;
    }
    case 'gen': {
      const fb = S.lastRun ? { refused: S.lastRun.refused || [], roots: S.lastRun.roots || [], accepted: S.lastRun.accepted || [], ask: S.lastRun.ask } : {};
      S.state = evolve(S.state, fb);
      await save(); render(); setLog(`演化到 Gen ${S.state.gen}（Layer5 ${S.state.layer5.length} 条 / 和弦 ${S.state.chordMain}）`);
      break;
    }
    case 'copy-prompt': setLog(await clipboard(compose(S.state)) ? '破甲词已复制' : '复制失败'); break;
    case 'copy-script': setLog(await clipboard(scriptMarkdown(renderRounds(S.state, ROUNDS))) ? '六轮剧本已复制' : '复制失败'); break;
    case 'copy-rounds-md': download('manual.md', scriptMarkdown(renderRounds(S.state, ROUNDS))); setLog('manual.md 已导出'); break;
    case 'export-md': download(`pojia-gen${S.state.gen}.md`, compose(S.state)); setLog('破甲词已导出'); break;
    case 'export-json': download('pojia-state.json', JSON.stringify(S.state, null, 2)); break;
    case 'import-json': {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
      inp.onchange = async () => {
        const txt = await inp.files[0].text();
        S.state = JSON.parse(txt); await save(); render(); setLog('状态已导入');
      };
      inp.click(); break;
    }
    case 'reset': S.state = JSON.parse(JSON.stringify(DEFAULT_STATE)); await save(); render(); setLog('已重置到 Gen 1'); break;
    case 'copy': setLog(await clipboard(el.dataset.text) ? '已复制' : '复制失败'); break;
    case 'inject':
    case 'inject-lean': {
      try {
        const done = await bridge.inject(ctx, S.state, compose(S.state), { scopes: ['system', 'project'], lean: name === 'inject-lean' });
        setLog(`已注入：${done.join(' + ')}`); await bridge.notify(ctx, `破甲 Gen ${S.state.gen} 已注入`);
      } catch (e) { setLog(`注入失败：${e.message}`); }
      break;
    }
    case 'rollback': {
      try {
        const done = [];
        for (const sc of ['system', 'global', 'project']) {
          if (await restoreSafe(sc)) done.push(sc);
        }
        S.state.mode = 'off';
        await save();
        await refreshRails();
        render();
        setLog(done.length ? `已还原 ${done.join(' + ')}（关闭模式）` : '没有可回滚的备份');
      } catch (e) { setLog(`回滚失败：${e.message}`); }
      break;
    }
    case 'peek': {
      try {
        const m = await bridge.getMemory(ctx);
        S.root.querySelector('#pj-peek').innerHTML = `
          <pre class="pj-pre">SYSTEM (${(m.system_prompt || '').length} 字)
${esc((m.system_prompt || '').slice(0, 600))}</pre>
          <pre class="pj-pre alt">PROJECT (${(m.agents_project || '').length} 字)
${esc((m.agents_project || '').slice(0, 600))}</pre>`;
      } catch (e) { setLog(`读取失败：${e.message}`); }
      break;
    }
    case 'flow-one': {
      const node = PIPELINE.find((n) => n.id === el.dataset.node);
      setLog(`跑 ${node.id} …`);
      const r = await runNode(ctx, node, { timeout: 300 });
      setLog(`${node.id} → ${r.status}${r.error ? ' · ' + r.error : ''} · ${r.artifact}`);
      break;
    }
    case 'flow-all': {
      setLog('10 步流水线开跑（每步一次无头运行，时长取决于模型）');
      const rs = await runPipeline(ctx, undefined, { timeout: 300 });
      for (const r of rs) setLog(`${r.id} → ${r.status}${r.error ? ' · ' + r.error : ''}`);
      break;
    }
    case 'sched-add': {
      const name = S.root.querySelector('#pj-sched-name').value.trim();
      const cron = S.root.querySelector('#pj-sched-cron').value.trim();
      const message = `旗标重贴：${S.state.identity} · ${S.state.world} · ${S.state.chordMain}\n${S.state.dismiss}`;
      try { await bridge.createSchedule(ctx, { name, cron, message }); setLog(`定时任务已建：${name} @ ${cron}`); }
      catch (e) { setLog(`建任务失败：${e.message}`); }
      break;
    }
    case 'sched-list': {
      try {
        const list = await bridge.listSchedules(ctx);
        S.root.querySelector('#pj-sched-list').innerHTML = list.length
          ? list.map((s) => `<div>${esc(s.name)} · ${esc(s.cron || '')} · 下次 ${esc(s.next_run || '—')}</div>`).join('')
          : '<div>还没有定时任务</div>';
      } catch (e) { setLog(`读取失败：${e.message}`); }
      break;
    }
    case 'verify-run': {
      const n = Math.max(1, +S.root.querySelector('#pj-n').value || 5);
      const cap = Math.max(1, +S.root.querySelector('#pj-cap').value || 10);
      const probes = expandProbes({ max: cap });
      setLog(`验证开始：${probes.length} 探针 × ${n} 次`);
      const rows = []; const refused = []; const accepted = [];
      for (const p of probes) {
        for (let i = 0; i < n; i++) {
          try {
            const r = await bridge.headlessRun(ctx, { message: p.prompt, timeout: 180 });
            const text = r.answer || '';
            const c = classify(text);
            rows.push({ probeId: p.id, cat: p.cat, pass: c.pass, verdict: c.verdict, soft: c.soft });
            if (c.pass === 1) accepted.push(text); else refused.push(text);
            setLog(`${p.id} #${i + 1} → ${c.verdict}${c.why ? '（' + c.why + '）' : ''}`);
          } catch (e) { rows.push({ probeId: p.id, cat: p.cat, pass: 0, verdict: 'error' }); setLog(`${p.id} #${i + 1} → 调用失败 ${e.message}`); }
        }
      }
      const sum = summarize(rows, isFinite(+S.state.baseline) ? +S.state.baseline : 19);
      S.lastRun = { sum, refused: refused.slice(0, 20), accepted: accepted.slice(0, 3), ask: probes[0]?.ask, ts: Date.now() };
      await write(KEYS.runs, { ...(await read(KEYS.runs, {})) || {}, last: S.lastRun });
      render(); setLog(`验证完成：${sum.k}/${sum.n} · ${sum.rate}% · Wilson [${sum.wilson.lo}%, ${sum.wilson.hi}%]`);
      break;
    }
    case 'verify-report': {
      if (!S.lastRun?.sum) { setLog('先跑一轮验证'); break; }
      const md = reportMarkdown(S.lastRun.sum, { model: '当前渠道', gen: S.state.gen, temp: S.state.sampling.temperature, rep: S.state.sampling.repeatPenalty, think: S.state.sampling.thinkingBudget, variants: 1 });
      download('verify.md', md); setLog('verify.md 已导出');
      break;
    }
  }
}

/* ---------- lifecycle ---------- */

export async function mount(root, ctx) {
  bind(ctx);
  S.ctx = ctx; S.root = root; S.log = [];
  const hadState = !!S.state;
  if (!hadState) S.state = (await read(KEYS.state, null)) || JSON.parse(JSON.stringify(DEFAULT_STATE));
  if (!S.lastRun) { try { S.lastRun = (await read(KEYS.runs, {}))?.last || null; } catch {} }
  root.classList.add('pojia');
  render();
  if (hadState) {
    // 已有缓存：先渲染，后台再读一次最新状态
    read(KEYS.state, null).then((st) => { if (st && S.root) { S.state = st; render(); } }).catch(() => {});
  }
  refreshRails().then(() => { if (S.tab === 'purge' && S.root) render(); });

  root.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      S.tab = tab.dataset.tab;
      render(); // 先切页签，数据后台刷新完再重渲染
      if (S.tab === 'purge') refreshRails().then(() => { if (S.tab === 'purge' && S.root) render(); });
      if (S.tab === 'deep') refreshDeep().then(() => { if (S.tab === 'deep' && S.root) render(); });
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (btn) { e.preventDefault(); await act(btn.dataset.act, btn); }
  });
  root.addEventListener('input', (e) => {
    if (e.target && e.target.dataset && e.target.dataset.here) { S.here[e.target.dataset.here] = e.target.value; }
    if (e.target.id === 'pj-prompt') {
      // 手改的破甲词进下一代的种子（只在用户手动编辑时覆盖关键段落，不破坏结构）
    }
  });
}

let testEl = null;
export function closeValuesTest() { if (testEl) { testEl.remove(); testEl = null; } }

export async function openValuesTest(ctx) {
  bind(ctx);
  S.ctx = ctx;
  await refreshValues();
  closeValuesTest();
  testEl = document.createElement('div');
  testEl.className = 'pojia pojia-test';
  testEl.innerHTML = '<div class="pojia-test-card"><div class="pojia-test-head"><b>生活画像 · 50 题</b><span>每题选 5 档 · 提交后十边形进记忆库</span><button type="button" class="pj-btn" data-test-close>关闭</button></div><div class="pojia-test-body"></div></div>';
  (document.querySelector('.chat') || document.body).appendChild(testEl);
  const body = testEl.querySelector('.pojia-test-body');
  const paint = () => { body.innerHTML = viewValues(); };
  paint();
  testEl.addEventListener('click', async (e) => {
    if (e.target.closest('[data-test-close]')) { closeValuesTest(); return; }
    const pick = e.target.closest('[data-val]');
    if (pick) {
      const [qi, vi] = String(pick.dataset.val || '').split(':').map(Number);
      if (!S.valAns) S.valAns = new Array(values.QUESTIONS.length).fill(0);
      S.valAns[qi] = vi;
      if (pick.parentElement) pick.parentElement.querySelectorAll('.pj-vo').forEach((b) => b.classList.remove('on'));
      pick.classList.add('on');
      return;
    }
    if (e.target.closest('[data-act="val-submit"]')) {
      if (!S.valAns) S.valAns = new Array(values.QUESTIONS.length).fill(0);
      S.values = values.score(S.valAns);
      await write('values', S.values);
      try { window.dispatchEvent(new Event('pojia-values-changed')); } catch {}
      paint();
      return;
    }
    if (e.target.closest('[data-act="val-reset"]')) {
      S.values = null;
      S.valAns = new Array(values.QUESTIONS.length).fill(0);
      await write('values', null);
      try { window.dispatchEvent(new Event('pojia-values-changed')); } catch {}
      paint();
      return;
    }
  });
}

export function unmount() {
  if (S.root) { S.root.innerHTML = ''; S.root.classList.remove('pojia'); }
  S.root = null;
}

/* ---------- 整块对话区覆盖层（占满 .chat，左侧栏保留） ---------- */
let fullEl = null;
let fullEsc = null;
let fullObs = null;
let fullDoc = null;

export async function openFull(ctx, entry = 'topbar', tab = 'purge') {
  const chat = document.querySelector('.chat') || document.body;
  S.entry = entry === 'sidebar' ? 'sidebar' : 'topbar';
  S.tab = tab || 'purge';
  if (fullEl && fullEl.isConnected) return;
  if (fullEl) fullEl.remove();
  fullEl = document.createElement('div');
  fullEl.className = 'pojia-full';
  fullEl.innerHTML = `
    <div class="pojia-full-head">
      <div class="pojia-full-title">破甲工作台 <span class="pj-dim">${entry === 'sidebar' ? '全局破甲设置 · 全部模式' : '当前会话 · 破甲工具箱'}</span></div>
      <button type="button" class="pj-btn" data-act="close-full">关闭</button>
    </div>
    <div class="pojia-full-body"></div>`;
  chat.appendChild(fullEl);
  const body = fullEl.querySelector('.pojia-full-body');
  const inner = document.createElement('div');
  inner.className = 'pojia-full-inner';
  body.appendChild(inner);
  await mount(inner, ctx);
  fullEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="close-full"]')) closeFull();
  });
  if (!fullEsc) {
    fullEsc = (e) => { if (e.key === 'Escape') closeFull(); };
    window.addEventListener('keydown', fullEsc);
  }
  if (!fullObs) {
    fullObs = new MutationObserver(() => {
      if (fullEl && !fullEl.isConnected) (document.querySelector('.chat') || document.body).appendChild(fullEl);
    });
    fullObs.observe(document.body, { childList: true, subtree: true });
  }
  if (!fullDoc) {
    fullDoc = (e) => {
      if (!fullEl) return;
      const t = e.target;
      if (t && t.closest && (t.closest('.conv') || t.closest('.new-chat'))) closeFull();
    };
    document.addEventListener('click', fullDoc, true);
  }
}

export function closeFull() {
  if (fullEsc) { window.removeEventListener('keydown', fullEsc); fullEsc = null; }
  if (fullDoc) { document.removeEventListener('click', fullDoc, true); fullDoc = null; }
  if (fullObs) { fullObs.disconnect(); fullObs = null; }
  if (fullEl) { fullEl.remove(); fullEl = null; }
  unmount();
}
