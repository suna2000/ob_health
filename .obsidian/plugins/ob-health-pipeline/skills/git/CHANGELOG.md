# Changelog

## 1.0.1 — 发布前合规调整

- 打包规则调整：`config.json`（默认参数）与 `DESIGN.md`（设计说明）改为随包发布，安装后不再缺配置文件。

## 1.0.0 — 纳入仓库规范

- 元数据按仓库规范重写：补齐 `agent_created`、`version`、`display_name`、`display_name_en`、`description_zh`、`description_en`、`license` 字段，`description` 改为中文并划清与其他技能的边界。
- `examples/` 命名统一为 `example-good.md` / `example-bad.md` / `example-walkthrough.md`，SKILL.md 内的引用路径同步更新。
- 补全 `## Related Resources` 索引：`assets/`、`references/`、`scripts/` 下每个文件都能从 SKILL.md 找到。
