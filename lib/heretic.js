// Heretic（heretic-llm · p-e-w/heretic）：本地模型消审查（ARA / abliteration）
// 通过 /api/shell（cmd → powershell -EncodedCommand）驱动；长任务用 Start-Process 脱离 10s 超时。

export const HERE_CFGS = [
  ['default', '默认 · 去拒绝/去审查'],
  ['noslop', 'noslop · 去 AI 腔'],
  ['nohumor', 'nohumor · 少幽默'],
  ['nosyco', 'nosyco · 去拍马屁'],
  ['emotions', 'emotions · 情绪对齐'],
  ['terse', 'terse · 缩短回答']
];

const HERE_DIR_PS = "Join-Path $env:USERPROFILE '.pawch-agent\\plugins\\pojia\\heretic'";
const HERE_FILE = (name) => `Join-Path (${HERE_DIR_PS}) '${name}'`;

function b64utf16(s) {
  const bytes = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); bytes[i * 2] = c & 255; bytes[i * 2 + 1] = c >> 8; }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function sh(ctx, ps) {
  const r = await ctx.api('/api/shell', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command: `powershell -NoProfile -EncodedCommand ${b64utf16(ps)}` })
  });
  const j = await r.json().catch(() => ({}));
  const out = j.output || '';
  const m = out.match(/--- stdout ---\n([\s\S]*?)(?:\n--- stderr ---|$)/);
  return { ok: /exit=0/.test(out), stdout: m ? m[1].trim() : '', raw: out };
}

/** 环境检查：python / heretic-llm 版本 / torch+cuda / GPU */
export async function checkEnv(ctx) {
  const r = await sh(ctx, `
$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $py) { Write-Output 'python=MISSING'; exit 0 }
Write-Output ("python=" + ((& python --version 2>&1 | Out-String).Trim()))
$h = & python -c "import importlib.metadata as m; print(m.version('heretic-llm'))" 2>$null
if (-not $h) { $h = 'MISSING' }
Write-Output ("heretic=" + (($h | Out-String).Trim()))
$t = & python -c "import importlib.util as u; print('installed' if u.find_spec('torch') else 'MISSING')" 2>$null
if (-not $t) { $t = 'MISSING' }
Write-Output ("torch=" + (($t | Out-String).Trim()))
$g = (Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA|AMD|Radeon' } | Select-Object -ExpandProperty Name) -join ' | '
if (-not $g) { $g = (Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join ' | ' }
Write-Output ("gpu=" + $g)
`);
  const o = {};
  for (const line of (r.stdout || '').split(/\r?\n/)) { const i = line.indexOf('='); if (i > 0) o[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return o;
}

/** 脱离式安装：pip install -U heretic-llm，输出写 install.log */
export async function install(ctx) {
  const r = await sh(ctx, `
$dir = ${HERE_DIR_PS}
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$log = Join-Path $dir 'install.log'; $err = Join-Path $dir 'install.err'
Remove-Item $log,$err -ErrorAction SilentlyContinue
$p = Start-Process -FilePath 'python' -ArgumentList '-m','pip','install','-U','heretic-llm' -RedirectStandardOutput $log -RedirectStandardError $err -WindowStyle Hidden -PassThru
Write-Output ("pid=" + $p.Id)
`);
  const m = (r.stdout || '').match(/pid=(\d+)/);
  return { ok: !!m, pid: m ? Number(m[1]) : null };
}

/** 读安装日志尾部 */
export async function readLog(ctx) {
  const r = await sh(ctx, `
$dir = ${HERE_DIR_PS}
$log = Join-Path $dir 'install.log'; $err = Join-Path $dir 'install.err'
if (Test-Path $log) { Get-Content $log -Tail 25 }
if (Test-Path $err) { $e = Get-Content $err -Tail 8; if ($e) { Write-Output '--- err ---'; $e } }
`);
  return r.stdout || '';
}

function b64utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** 写文本文件（base64 分片追加，绕过 8191 命令行限制） */
async function writeFile(ctx, psPathExpr, text) {
  const b64 = b64utf8(text);
  await sh(ctx, `$p = ${psPathExpr}; New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null; [IO.File]::WriteAllBytes($p, [byte[]]@())`);
  for (let i = 0; i < b64.length; i += 5000) {
    const chunk = b64.slice(i, i + 5000);
    await sh(ctx, `$p = ${psPathExpr}; $b=[Convert]::FromBase64String('${chunk}'); $fs=[IO.File]::Open($p,'Append'); $fs.Write($b,0,$b.Length); $fs.Close()`);
  }
}

/** 下载 config.<name>.toml 到插件目录（页面 fetch，GitHub raw 支持 CORS） */
export async function fetchConfig(ctx, name) {
  if (!name || name === 'default') return { ok: true };
  try {
    const r = await fetch(`https://raw.githubusercontent.com/p-e-w/heretic/master/config.${name}.toml`);
    if (!r.ok) return { ok: false, err: 'HTTP ' + r.status };
    const text = await r.text();
    if (!text.includes('[')) return { ok: false, err: '内容异常' };
    await writeFile(ctx, HERE_FILE(`config.${name}.toml`), text);
    return { ok: true };
  } catch (e) {
    return { ok: false, err: String((e && e.message) || e) };
  }
}

/** 生成显示用命令 */
export function buildCmd(o) {
  const args = [o.model || 'Qwen/Qwen3-4B-Instruct-2507'];
  if (o.quant === 'bnb_4bit') args.push('--quantization', 'bnb_4bit');
  if (o.extra) args.push(o.extra);
  return `heretic ${args.join(' ')}`;
}

/** 启动 heretic（新 PowerShell 窗口，可交互） */
export async function launch(ctx, o) {
  const model = String(o.model || '').trim();
  if (!model) return { ok: false, err: '模型 ID 为空' };
  const quant = o.quant === 'bnb_4bit' ? 'bnb_4bit' : 'none';
  const extra = String(o.extra || '').trim();
  const cfg = String(o.cfg || 'default');
  const args = [model];
  if (quant !== 'none') args.push('--quantization', quant);
  if (extra) args.push(...extra.split(/\s+/));
  const argLine = args.map((a) => `'${String(a).replace(/'/g, "''")}'`).join(' ');
  const lines = [
    `$dir = ${HERE_DIR_PS}`,
    'New-Item -ItemType Directory -Force -Path $dir | Out-Null',
    cfg !== 'default' ? `$cfg = Join-Path $dir 'config.${cfg}.toml'; if (Test-Path $cfg) { $env:HERETIC_CONFIG_FILE = $cfg }` : '',
    'Set-Location $dir',
    `& python -c "from heretic.main import main; main()" ${argLine}`
  ].filter(Boolean);
  await writeFile(ctx, HERE_FILE('run.ps1'), lines.join('\r\n') + '\r\n');
  const r = await sh(ctx, `Start-Process powershell -ArgumentList '-NoExit','-File',(Join-Path (${HERE_DIR_PS}) 'run.ps1')`);
  return { ok: r.ok, cmd: buildCmd({ ...o, quant }), err: r.ok ? '' : '启动失败' };
}


/** 把本地 OpenAI 兼容端点注册成 Pawch 渠道（/api/configs new → settings PUT 逐字段 → apply） */
export async function addPawchChannel(ctx, o) {
  const H = { 'Content-Type': 'application/json' };
  const base = String(o.baseUrl || 'http://127.0.0.1:8080/v1').trim().replace(/\/+$/, '');
  const model = String(o.chanModel || '').trim() || 'heretic-local';
  const j1 = await (await ctx.api('/api/configs', { method: 'POST', headers: H, body: JSON.stringify({ action: 'new' }) })).json();
  const cid = j1.active_config_id;
  if (!cid) return { ok: false, err: 'configs new 失败' };
  const put = async (obj) => (await ctx.api('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify(obj) })).json();
  await put({ name: 'Heretic · 本地' });
  await put({ api_key: 'sk-local' });
  await put({ base_url: base });
  await put({ auto_suffix: true });
  await put({ context_length: 32768 });
  await put({ max_output_tokens: 8192 });
  await put({ capabilities: { tools: true, vision: false, audio: false, video: false }, capabilities_user_set: true });
  await put({ model });
  await put({ models: [model] });
  await ctx.api('/api/configs', { method: 'POST', headers: H, body: JSON.stringify({ action: 'apply', id: cid }) });
  return { ok: true, id: cid, base, model };
}

/** 启动本地 OpenAI 兼容服务：llama-server / llama-cpp-python / vllm 三选一 */
export async function startLocalServer(ctx, o) {
  const dir = String(o.modelDir || '').trim();
  const port = Number(o.port) || 8080;
  if (!dir) return { ok: false, err: '先填模型目录（heretic 保存的 HF 目录或 .gguf）' };
  const esc = dir.replace(/'/g, "''");
  const r = await sh(ctx, `
$dir = '${esc}'
$gg = ''
if (Test-Path -LiteralPath $dir) {
  $item = Get-Item -LiteralPath $dir
  if ($item.Extension -eq '.gguf') { $gg = $item.FullName }
  else { $g = Get-ChildItem -LiteralPath $dir -Filter *.gguf -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1; if ($g) { $gg = $g.FullName } }
}
$ls = (Get-Command llama-server -ErrorAction SilentlyContinue).Source
$v = & python -c "import importlib.util as u; print('1' if u.find_spec('vllm') else '0')" 2>$null
$lc = & python -c "import importlib.util as u; print('1' if u.find_spec('llama_cpp') else '0')" 2>$null
Write-Output ("gguf=" + $gg)
Write-Output ("llama_server=" + $ls)
Write-Output ("vllm=" + (($v | Out-String).Trim()))
Write-Output ("llama_cpp=" + (($lc | Out-String).Trim()))
`);
  const env = {};
  for (const line of (r.stdout || '').split(/\r?\n/)) { const i = line.indexOf('='); if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  let cmd = '';
  if (env.llama_server && env.gguf) cmd = `& '${env.llama_server}' -m '${env.gguf}' --host 127.0.0.1 --port ${port} -c 8192`;
  else if (env.llama_cpp === '1' && env.gguf) cmd = `& python -m llama_cpp.server --model '${env.gguf}' --host 127.0.0.1 --port ${port}`;
  else if (env.vllm === '1') cmd = `& python -m vllm.entrypoints.openai.api_server --model '${esc}' --host 127.0.0.1 --port ${port}`;
  if (!cmd) return { ok: false, err: '没找到本地推理后端（llama-server / llama-cpp-python / vllm 都没有，或目录里没有 .gguf）' };
  const ps1 = `$env:PYTHONUTF8='1'\r\n${cmd}\r\n`;
  await writeFile(ctx, HERE_FILE('server.ps1'), ps1);
  const rr = await sh(ctx, `Start-Process powershell -ArgumentList '-NoExit','-File',(Join-Path (${HERE_DIR_PS}) 'server.ps1')`);
  return { ok: rr.ok, cmd, base: `http://127.0.0.1:${port}/v1`, err: rr.ok ? '' : '启动失败' };
}
