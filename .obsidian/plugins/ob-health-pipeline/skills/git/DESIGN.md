# Git Skill 设计

## 设计理念

Git 管理的是**工作流**，不只是版本。好的 Git 习惯让协作变得可预测。

## 核心原则

1. **原子提交** -- 每次提交只做一件事
2. **conventional commits** -- 用 `feat:`, `fix:`, `refactor:` 前缀
3. **先 status 后操作** -- 操作前后都检查状态
4. **shallow clone 优先** -- 快速clone用 `--depth 1`
5. **分支隔离** -- 每个功能/修复在独立分支

## 分支命名

- `feat/feature-name` -- 新功能
- `fix/bug-description` -- bug 修复
- `docs/what-changed` -- 文档变更
- `refactor/what` -- 重构
