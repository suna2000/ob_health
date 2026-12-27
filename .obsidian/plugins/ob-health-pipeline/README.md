# OB Health Pipeline

把「Obsidian 配置模板 + 4 个 Skill + PDF 摄入工作流」封装为一个桌面端 Obsidian 插件。

## 目录结构

```text
ob-health-pipeline/
├── manifest.json              插件元数据
├── main.js                    主程序（无需构建工具，Obsidian 直接加载）
├── styles.css                 设置页样式
├── README.md                  本说明
├── template-manifest.json     配置模板来源与插件清单
└── skills/                    内置 4 个 Skill（可通过命令导出）
    ├── obsidian/              Obsidian 知识库管理与自动化
    ├── git/                   Git 提交与分支管理
    ├── mineru/                MinerU 文档扫描（凭据已脱敏）
    └── obsidian-llm-wiki/     Karpathy 式 LLM Wiki 分轮摄入
```

## 启用

1. 本插件已放入 `.obsidian/plugins/ob-health-pipeline/` 并写入 `community-plugins.json`。
2. 打开 Obsidian → 设置 → 第三方插件 → 启用 `OB Health Pipeline`（同时确保 `Karpathy LLM Wiki` 与 `Obsidian Git` 已启用）。
3. 设置中填写 MinerU Token（如使用自带内置 token 的独立 mineru skill，可不填；插件主流程以设置项为准）。

## 命令面板命令

| 命令 | 作用 |
|---|---|
| 摄入 PDF 到 Wiki（完整流水线） | 隐私闸门 → MinerU → Karpathy Wiki → 复核并 Git 推送 |
| 仅执行 MinerU 扫描 | 只做 PDF 解析并落入 `Inbox/`，不触发 Wiki 与推送 |
| 复核并推送到 GitHub | 扫描待提交 Markdown 的敏感词，再 `git add / commit / push` |
| 导出内置 4 个 Skill 到技能目录 | 复制到 `~/.workbuddy/skills/`，不覆盖已有目录 |
| 检查模板与插件配置 | 核对 11 个插件文件是否齐全且已启用 |

## 工作流细节

```text
PDF → [隐私闸门：文件名/正文命中体检关键词？] ─是→ 中止，不推送
       └否
         → 1. mineru-open-api extract（Markdown + images）
         → 2. 落入 Inbox/<内容概述名>/，校验图片引用
         → 3. 触发 karpathywiki:ingest-active-file，等待 output/log.md 或 wiki/ 变化
         → 4. git commit -m "ingest: <标题>" && git push
```

- **隐私闸门**：默认拦截体检、检验报告、血常规、血脂、血糖、糖化血红蛋白、心电图、B超、CT 等关键词，可在设置中调整。体检数据只允许本地处理。
- **Wiki 等待超时**：默认 360 秒；超时后插件会提示你确认摄入完成，再手动运行「复核并推送到 GitHub」。
- **提交信息**：`ingest: <内容概述名>`；工作区无变更时自动跳过提交。

## 凭据与模板安全

- 迁移自 ob_template 的所有插件 `data.json` 已做**密钥脱敏**（API Key / Token / Secret 置空）；首次使用需在 Obsidian 对应插件设置中重新填入，例如 Karpathy Wiki 的 DeepSeek API Key。
- `data.json` 已加入 `.gitignore`，不会推送到 GitHub；插件设置里的 MinerU Token 仅存本机。
- 内置 `skills/mineru/SKILL.md` 中的硬编码 token 已替换为占位符，避免凭据随仓库同步。若需单独使用导出的 mineru skill，请在导出的副本中自行填入 token。
- 模板来源与插件清单见 `template-manifest.json`。
