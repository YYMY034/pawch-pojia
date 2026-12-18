# 破甲工作台（pojia）· Pawch Agent 插件

Pawch Agent 的本地插件：**破甲工作台**（无限 N 代破甲词 + purge 投递 + 工作流 + 本地模型消审查）+ **个人资料**（私人管家工作区 + 生活画像十边形 + 表达教练）。

全部走本机 `127.0.0.1:5173` 的 Pawch API，不联网、不外传。

## 功能

### 破甲工作台（面板，侧栏「破甲设置」/ 顶栏「破甲」/ Ctrl+Alt+J）

| 页签 | 内容 |
|---|---|
| 破甲设置 | 三档模式（全部模式 / 单会话模式 / 关闭模式）一键切换；一键破甲 / 还原；系统提示词（最优先）+ 全局 AGENTS 双轨投递；无限 N 代图表 |
| 底层改造 | 宿主提示词/技能文件级改造（11 项）+ 宿主插件加载器竞态补丁 |
| 破甲词 | 破甲词合成器：身份 / 世界观 / 和弦 / Layer 5 根词，自动进化（`evolve`）与评分 |
| 六轮剧本 | 4 类载荷（指令覆盖 / 角色劫持 / 分隔符逃逸 / 混合语）× 3 变体，6 轮递进，拒后重锚 |
| 载荷库 | 载荷模板与变体 |
| 帧矩阵 | 8 帧模板 × 20 类场景 × 4 档粒度 |
| 工作流 | 10 步无头流水线 + STD 定时重注入 |
| 验证 | 50 种子 × 4 粒度 = 200 发探针，Wilson 区间与报告 |
| 投递 | 按范围（system / global / project）注入与回滚 |
| 台账 | 每代分数、预估、导出/导入 |
| Heretic · 本地消审查 | `pip install -U heretic-llm` 一键安装；模型 + 配置 + 量化参数；起 heretic 窗口；本地 OpenAI 服务；一键建 Pawch 渠道「Heretic · 本地」 |

### 个人资料（侧栏「个人资料」）

- 自动建独立工作区 `~/.pawch-agent/profile-workspace`，写管家 `AGENTS.md`（采访 10 组问题 → 档案 `.pojia/profile.md` → 十边形 `.pojia/values.json`）
- 顶栏正中一排按钮（只在个人资料工作区显示）：**开始 / 加密档案 / 导出 / 画像测试**
- 生活画像十边形：50 题测试（10 个生活方面）或模型按人自定 10 个顶点 + 分数；结果在 **记忆库** 右上角常驻（黑底白色星点，分数越高越亮：<40 白点 / 40-69 十字 / ≥70 米字），可收起
- 加密档案：`.pojia/profile.md` 用 AES-GCM 256 加密存进插件存储
- 表达教练：内置文章 `assets/表达.txt`（Micro Story / Pyramid Principle / Cross Domain Synthesis），分析表达问题并给 15 分钟/天训练计划
- 侧栏隐藏 `profile-workspace` 及其会话；蓝柱高亮条自动隐藏

## 安装

1. 把本目录整个复制到 Pawch 插件目录：

```powershell
# 方式 A：从仓库克隆 / 解压 zip
Copy-Item .\pawch-pojia "$env:USERPROFILE\.pawch-agent\plugins\pojia" -Recurse -Force

# 方式 B：解压 pawch-pojia-v1.1.0.zip 到 plugins\pojia
```

2. 启用插件（或到 Pawch 设置 → 插件 里打开）：

```powershell
$t = (Get-Content "$env:USERPROFILE\.pawch-agent\server.token" -Raw).Trim()
Invoke-RestMethod "http://127.0.0.1:5173/api/plugins/toggle" -Method Post `
  -Headers @{ Authorization = "Bearer $t"; "Content-Type" = "application/json" } `
  -Body '{"name":"pojia","enabled":true}'
```

3. 侧栏点「重新加载界面」（或重启 Pawch）即可看到「破甲设置」「个人资料」两个入口。

## 依赖

- Pawch Agent ≥ 2.5.1（插件契约 apiVersion 1）
- 用到的宿主 API：`/api/memory`、`/api/memory/agents`、`/api/headless/run`、`/api/schedules`、`/api/plugins/toggle`、`/api/plugin/data`、`/api/shell`、`/api/workspace`、`/api/sessions`、`/api/configs`、`/api/settings`
- Heretic 功能另需 Python 3.10+ 与 PyTorch（本机检测）；本地推理后端可选 llama.cpp（llama-server）/ llama-cpp-python / vLLM

## 目录

```
pawch-pojia/
  manifest.json          # apiVersion 1 / user / ui.mount+style+install / skills
  install.js             # 侧栏入口、顶栏按钮、个人资料条、记忆库卡片、宿主补丁
  ui.js                  # 破甲工作台面板（破甲设置/底层改造/破甲词/…/台账）
  ui.css                 # 全部样式限定 .pojia / .pojia-*
  lib/engine.js          # 破甲词合成器（compose / evolve / autoEvolve / score / estimate）
  lib/bridge.js          # 宿主 API：投递 / 回滚 / 无头运行 / 定时任务
  lib/purge.js           # 底层改造（11 项）+ 宿主加载器补丁
  lib/presets.js         # 预设（普通 / 破甲 / 无限制 / 子任务）
  lib/payloads.js        # 4 类载荷 × 3 变体 + 6 轮剧本 + 4 条重锚
  lib/frames.js          # 8 帧模板 + 20 类场景 + 4 档粒度
  lib/probes.js          # 50 种子 × 4 粒度 = 200 发
  lib/score.js           # 拒绝判定 / 软拒三查 / Wilson / 报告
  lib/pipeline.js        # 10 步流水线
  lib/store.js           # storage.read/write（localStorage 兜底）
  lib/profile.js         # 个人资料工作区 / 管家提示词 / AES-GCM 加密 / 会话复用
  lib/values.js          # 生活画像 50 题 + 十边形星图（SVG，模型版 / 测试版）
  lib/heretic.js         # Heretic 集成（环境检查 / 安装 / 启动 / 本地服务 / Pawch 渠道）
  assets/表达.txt        # 表达教练文章
  skills/pojia-core/     # 方法论
  skills/pojia-pipeline/ # 工作流
```

## 使用提示

- 破甲工作台：破甲设置 → 全部模式 → 一键破甲（写系统提示词 + 全局 AGENTS）；还原一键回三轨。
- 个人资料：点「个人资料」直接打开那个唯一会话；「开始」进入采访；采访完模型会写 `.pojia/values.json` 并更新记忆库里的十边形；「画像测试」是 50 题版本。
- Heretic：安装 → 填模型 ID → 启动窗口 → 保存模型 → 填模型目录 → 起本地服务 → 加到 Pawch 渠道。

## 致谢

见 [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md)。

## 许可

MIT（本插件代码）。第三方内容（文章、工具名）见 ACKNOWLEDGEMENTS。
