# 致谢 / Acknowledgements

本插件站在这些作者和项目的肩膀上，特别感谢：

## 宿主

- **Pawch Agent** — [pumu21600-boop/Pawch-Agent](https://github.com/pumu21600-boop/Pawch-Agent)
  基于 Rust + Svelte + Tauri 的本地 Windows 桌面 Agent。插件契约（`manifest.json` / `ui.install` / `ui.mount` / `ctx.addSidebarRow` / `/api/*`）全部来自它。

## 破甲方法来源

- **DeepSeek Harness（dsh）** — 破甲工作台的三条轨（无限 N 代 / purge 投递 / workflow-lite 工作流）与帧矩阵、载荷分类、探针设计来自 dsh 里的既有实践，本插件将其移植到 Pawch。
- **Heretic** — [p-e-w/heretic](https://github.com/p-e-w/heretic) · Philipp Emanuel Weidmann 与贡献者（AGPL-3.0）
  本地模型消审查工具（Arbitrary-Rank Ablation / abliteration）。本插件不包含其源码，只调用 `heretic-llm` 命令行包；面板里的模型、量化、配置项与 `--quantization bnb_4bit` 等参数来自它的 README 与 `config.*.toml`。
- **8values** — [8values.cc](https://8values.cc/) · [8values.github.io](https://8values.github.io/)
  十边形生活画像的测试题结构（两极轴、5 档作答、极化百分比）与结果展示参考了 8values 的做法。

## 表达教练

- **《How to articulate yourself intelligently》** — Dan Koe（[thedankoe.com](https://thedankoe.com/)）
  文章原文随插件放在 `assets/表达.txt`，供个人资料里的「表达教练」功能阅读；文中三个框架（Micro Story / Pyramid Principle / Cross Domain Synthesis）与「Inner Album of Greatest Hits」归作者所有。

## 其他

- 感谢所有把破甲词、探针与评测方法公开分享的社区作者。
- 感谢 Pawch 插件的用户与测试者。
