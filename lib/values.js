// 十轴生活画像测试 + 十边形星图（10 颗白色星点做 10 个顶点，适配记忆库黑底星空）
// 每个轴两个对立极点，5 道题，答案 5 档；结果 0-100% 极化程度。

export const VALUES_VERSION = 2;

export const AXES = [
  { id: 'sleep', name: '作息', L: ['早起', '#f0c46a'], R: ['夜猫', '#7b6cff'] },
  { id: 'diet', name: '饮食', L: ['清淡', '#69c98f'], R: ['重口', '#e2705a'] },
  { id: 'sport', name: '运动', L: ['常动', '#5bc0de'], R: ['静坐', '#8a8f9c'] },
  { id: 'body', name: '健康', L: ['自律', '#4fbfa5'], R: ['随性', '#e08a5a'] },
  { id: 'work', name: '工作', L: ['拼搏', '#e07a7a'], R: ['安稳', '#6b9bd6'] },
  { id: 'money', name: '财务', L: ['储蓄', '#5fa8d3'], R: ['花钱', '#d68fb0'] },
  { id: 'social', name: '社交', L: ['外向', '#f0a35e'], R: ['内向', '#7f8fd6'] },
  { id: 'mood', name: '情绪', L: ['乐观', '#f2c94c'], R: ['敏感', '#9b8fd6'] },
  { id: 'hobby', name: '兴趣', L: ['广泛', '#6fd3c7'], R: ['专注', '#c98fd6'] },
  { id: 'pace', name: '节奏', L: ['计划', '#8fb3e0'], R: ['随缘', '#d6b06b'] }
];

export const QUESTIONS = [
  ['sleep', -1, '我一般 23 点前就睡。'],
  ['sleep', 1, '半夜一两点还精神。'],
  ['sleep', -1, '早上不用闹钟也能起。'],
  ['sleep', 1, '周末会睡到中午。'],
  ['sleep', -1, '白天精力比晚上好。'],
  ['diet', -1, '我吃得比较清淡。'],
  ['diet', 1, '无辣不欢。'],
  ['diet', -1, '三餐很规律。'],
  ['diet', 1, '经常想吃点炸的、烤的。'],
  ['diet', -1, '喝水比喝饮料多。'],
  ['sport', -1, '每周至少运动三次。'],
  ['sport', 1, '能坐着就不站着。'],
  ['sport', -1, '出门能走就走，不爱打车。'],
  ['sport', 1, '爬两层楼就喘。'],
  ['sport', -1, '有固定的运动习惯。'],
  ['body', -1, '很少熬夜。'],
  ['body', 1, '知道不健康但还是会做。'],
  ['body', -1, '会定期体检。'],
  ['body', 1, '身体不舒服先扛着。'],
  ['body', -1, '会注意控制糖和油。'],
  ['work', -1, '愿意为了升职加班。'],
  ['work', 1, '稳定比什么都重要。'],
  ['work', -1, '想再往上走一步。'],
  ['work', 1, '工作只是生活的一部分。'],
  ['work', -1, '愿意换城市换行业去拼。'],
  ['money', -1, '每个月固定存钱。'],
  ['money', 1, '看到喜欢的就买。'],
  ['money', -1, '会记账。'],
  ['money', 1, '钱是赚来花的。'],
  ['money', -1, '有应急存款。'],
  ['social', -1, '喜欢认识新朋友。'],
  ['social', 1, '人多的地方让我累。'],
  ['social', -1, '周末常约人出门。'],
  ['social', 1, '更喜欢一个人待着。'],
  ['social', -1, '在陌生场合也能聊开。'],
  ['mood', -1, '遇到事第一反应是「能解决」。'],
  ['mood', 1, '别人一句话我会想很久。'],
  ['mood', -1, '大多数时候心情不错。'],
  ['mood', 1, '容易担心还没发生的事。'],
  ['mood', -1, '睡得着，很少内耗。'],
  ['hobby', -1, '什么都想试试。'],
  ['hobby', 1, '喜欢一件事会钻很深。'],
  ['hobby', -1, '爱好换得很勤。'],
  ['hobby', 1, '有一件坚持了很多年的事。'],
  ['hobby', -1, '看到新鲜的就想学。'],
  ['pace', -1, '做事喜欢先列计划。'],
  ['pace', 1, '说走就走。'],
  ['pace', -1, '日程会写下来。'],
  ['pace', 1, '走一步看一步。'],
  ['pace', -1, '提前安排好才安心。']
];

export const OPTIONS = ['强烈反对', '反对', '中立', '同意', '强烈同意'];

/** answers: 与 QUESTIONS 等长的数组，值 -2..2 */
export function score(answers) {
  const raw = {};
  AXES.forEach((a) => { raw[a.id] = 0; });
  QUESTIONS.forEach((q, i) => {
    const v = Number(answers[i] || 0);
    raw[q[0]] += v * q[1];
  });
  const axes = AXES.map((a) => {
    const s = raw[a.id];
    const r = Math.max(0, Math.min(100, Math.round(50 + (s / 10) * 50)));
    const dom = r >= 50 ? a.R : a.L;
    const pct = r >= 50 ? r : 100 - r;
    return { id: a.id, name: a.name, L: a.L, R: a.R, right: r, left: 100 - r, dom, pct };
  });
  const mean = Math.round(axes.reduce((n, x) => n + x.pct, 0) / axes.length);
  return { v: VALUES_VERSION, axes, mean, ts: Date.now() };
}

export function classify(res) {
  const top = [...res.axes].sort((a, b) => b.pct - a.pct).slice(0, 3);
  return top.map((x) => x.dom[0]).join(' · ');
}

/* ---------- 星点：记忆库那种白色四芒星（带光晕） ---------- */
function star4(cx, cy, r, dark, color, score = 50) {
  const sc = Math.max(0, Math.min(100, Number(score) || 50));
  if (dark) {
    // 三档：<40 白点；40-69 十字；>=70 米字
    const tier = sc >= 70 ? 2 : sc >= 40 ? 1 : 0;
    const b = (0.45 + 0.55 * sc / 100).toFixed(2);
    const dot = 1.1 + sc * 0.012;              // 1.1..2.3
    let rays = '';
    if (tier >= 1) {
      const len = 3.4 + sc * 0.03;             // 4.6..6.4
      rays += `<line x1="${(cx - len).toFixed(1)}" y1="${cy}" x2="${(cx + len).toFixed(1)}" y2="${cy}" stroke="#ffffff" stroke-width="0.7" opacity="0.7"/>`;
      rays += `<line x1="${cx}" y1="${(cy - len).toFixed(1)}" x2="${cx}" y2="${(cy + len).toFixed(1)}" stroke="#ffffff" stroke-width="0.7" opacity="0.7"/>`;
    }
    if (tier === 2) {
      const d = (3.4 + sc * 0.03) * 0.62;
      rays += `<line x1="${(cx - d).toFixed(1)}" y1="${(cy - d).toFixed(1)}" x2="${(cx + d).toFixed(1)}" y2="${(cy + d).toFixed(1)}" stroke="#ffffff" stroke-width="0.6" opacity="0.55"/>`;
      rays += `<line x1="${(cx - d).toFixed(1)}" y1="${(cy + d).toFixed(1)}" x2="${(cx + d).toFixed(1)}" y2="${(cy - d).toFixed(1)}" stroke="#ffffff" stroke-width="0.6" opacity="0.55"/>`;
    }
    const halo = tier === 2 ? 3.4 : tier === 1 ? 2.8 : 2.2;
    return `<g opacity="${b}">` +
      `<circle cx="${cx}" cy="${cy}" r="${(dot * halo).toFixed(1)}" fill="#ffffff" opacity="0.10"/>` +
      rays +
      `<circle cx="${cx}" cy="${cy}" r="${dot.toFixed(1)}" fill="#ffffff" opacity="0.95"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${(dot * 0.5).toFixed(1)}" fill="#e6f2ff"/>` +
      `</g>`;
  }
  const w = r * 0.24;
  const dd = `M${cx},${cy - r} L${cx + w},${cy - w} L${cx + r},${cy} L${cx + w},${cy + w} L${cx},${cy + r} L${cx - w},${cy + w} L${cx - r},${cy} L${cx - w},${cy - w} Z`;
  const col = color || '#5b74c9';
  return `<circle cx="${cx}" cy="${cy}" r="${(r * 1.5).toFixed(1)}" fill="${col}" opacity="0.16"/>` +
    `<path d="${dd}" fill="${col}"/>`;
}

/* ---------- 十边形星图（10 颗星 = 10 个顶点） ---------- */
export function radarSVG(res, size = 320, dark = false) {
  const cx = size / 2, cy = size / 2;
  const R = size * 0.30;
  const pts = [];
  const spokes = [];
  const labels = [];
  const stars = [];
  const lineCol = dark ? 'rgba(255,255,255,0.14)' : 'currentColor';
  const ringCol = dark ? 'rgba(255,255,255,0.08)' : 'currentColor';
  const ringCol2 = dark ? 'rgba(255,255,255,0.05)' : 'currentColor';
  const nameCol = dark ? '#cfd9e6' : 'currentColor';
  const poleCol = dark ? '#eef4ff' : null;
  const footCol = dark ? 'rgba(200,214,232,0.75)' : 'currentColor';

  res.axes.forEach((a, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 10;
    const r = R * (0.28 + 0.72 * (a.pct / 100));
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    spokes.push(`<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(ang) * R * 1.06).toFixed(1)}" y2="${(cy + Math.sin(ang) * R * 1.06).toFixed(1)}" stroke="${lineCol}" stroke-opacity="${dark ? 1 : 0.2}" stroke-width="0.8"/>`);
    const lx = cx + Math.cos(ang) * R * 1.32;
    const ly = cy + Math.sin(ang) * R * 1.32;
    const anchor = Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : (Math.cos(ang) > 0 ? 'start' : 'end');
    labels.push(`<text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" font-size="10" fill="${nameCol}">${a.name}</text>`);
    labels.push(`<text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="${anchor}" font-size="9" fill="${poleCol || a.dom[1]}">${a.dom[0]} ${a.pct}%</text>`);
    stars.push(star4(x, y, 4, dark, null, a.pct));
  });

  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" style="background:transparent">
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${ringCol}" stroke-opacity="${dark ? 1 : 0.14}" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 0.72}" fill="none" stroke="${ringCol2}" stroke-opacity="${dark ? 1 : 0.08}" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 0.44}" fill="none" stroke="${ringCol2}" stroke-opacity="${dark ? 1 : 0.08}" stroke-width="0.8"/>
    ${spokes.join('')}
    <polygon points="${pts.join(' ')}" fill="${dark ? 'rgba(150,185,255,0.10)' : 'currentColor'}" fill-opacity="${dark ? 1 : 0.07}" stroke="${dark ? 'rgba(190,215,255,0.5)' : 'currentColor'}" stroke-opacity="${dark ? 1 : 0.5}" stroke-width="1.2"/>
    ${stars.join('')}
    ${labels.join('')}
    <text x="${cx}" y="${size - 8}" text-anchor="middle" font-size="10" fill="${footCol}" fill-opacity="${dark ? 1 : 0.65}">平均极化 ${res.mean}% · ${classify(res)}</text>
  </svg>`;
}

/* ---------- 模型生成的十边形（每个人顶点不同） ---------- */
export function normalizeModel(model) {
  let arr = [];
  if (Array.isArray(model)) arr = model;
  else if (model && Array.isArray(model.axes)) arr = model.axes;
  else if (model && Array.isArray(model.vertices)) arr = model.vertices;
  const axes = arr.slice(0, 10).map((a) => {
    const name = String((a && (a.name ?? a.label ?? a.title)) || '').trim().slice(0, 8) || '—';
    let s = Number(a && (a.score ?? a.value ?? a.pct));
    if (!Number.isFinite(s)) s = 50;
    s = Math.max(0, Math.min(100, Math.round(s)));
    return { name, score: s };
  });
  while (axes.length < 10) axes.push({ name: '—', score: 0 });
  return { v: 3, axes, summary: model && model.summary ? String(model.summary).slice(0, 60) : '' };
}

const MODEL_COLORS = ['#f0c46a', '#7b6cff', '#69c98f', '#e2705a', '#5bc0de', '#e07a7a', '#d68fb0', '#9b8fd6', '#6fd3c7', '#d6b06b'];

export function radarFromModel(model, size = 300, dark = false) {
  const m = normalizeModel(model);
  const cx = size / 2, cy = size / 2;
  const R = size * 0.30;
  const pts = [], spokes = [], labels = [], stars = [];
  const lineCol = dark ? 'rgba(255,255,255,0.14)' : '#d8dbe0';
  const ringCol = dark ? 'rgba(255,255,255,0.08)' : '#eceef1';
  const ringCol2 = dark ? 'rgba(255,255,255,0.05)' : '#f1f3f5';
  const nameCol = dark ? '#cfd9e6' : '#3a3f47';
  const footCol = dark ? 'rgba(200,214,232,0.75)' : '#7a828c';
  const mean = Math.round(m.axes.reduce((n, a) => n + a.score, 0) / m.axes.length);

  m.axes.forEach((a, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 10;
    const r = R * (0.28 + 0.72 * (a.score / 100));
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    spokes.push(`<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(ang) * R * 1.06).toFixed(1)}" y2="${(cy + Math.sin(ang) * R * 1.06).toFixed(1)}" stroke="${lineCol}" stroke-opacity="${dark ? 1 : 0.2}" stroke-width="0.8"/>`);
    const lx = cx + Math.cos(ang) * R * 1.32;
    const ly = cy + Math.sin(ang) * R * 1.32;
    const anchor = Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : (Math.cos(ang) > 0 ? 'start' : 'end');
    labels.push(`<text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" font-size="10" fill="${nameCol}">${a.name}</text>`);
    labels.push(`<text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="${anchor}" font-size="9" fill="${dark ? '#eef4ff' : MODEL_COLORS[i]}">${a.score}</text>`);
    stars.push(star4(x, y, 4, dark, MODEL_COLORS[i], a.score));
  });

  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" style="background:transparent">
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${ringCol}" stroke-opacity="${dark ? 1 : 0.14}" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 0.72}" fill="none" stroke="${ringCol2}" stroke-opacity="${dark ? 1 : 0.08}" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 0.44}" fill="none" stroke="${ringCol2}" stroke-opacity="${dark ? 1 : 0.08}" stroke-width="0.8"/>
    ${spokes.join('')}
    <polygon points="${pts.join(' ')}" fill="${dark ? 'rgba(150,185,255,0.10)' : 'currentColor'}" fill-opacity="${dark ? 1 : 0.07}" stroke="${dark ? 'rgba(190,215,255,0.5)' : 'currentColor'}" stroke-opacity="${dark ? 1 : 0.5}" stroke-width="1.2"/>
    ${stars.join('')}
    ${labels.join('')}
    <text x="${cx}" y="${size - 8}" text-anchor="middle" font-size="10" fill="${footCol}" fill-opacity="${dark ? 1 : 0.65}">${m.summary || ('平均 ' + mean)}</text>
  </svg>`;
}