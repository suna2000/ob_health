# Git 工作流模板

## Feature Branch Workflow

```bash
# 1. 更新 main
git checkout main && git pull origin main

# 2. 创建功能分支
git checkout -b feat/new-feature

# 3. 开发...
# 4. 提交
git add -A && git commit -m "feat: implement new feature"

# 5. 推送
git push -u origin feat/new-feature
```

## Merge Conflict Resolution

1. 查看冲突文件：`git status`
2. 用 `read_file` 读取冲突标记
3. 用 `edit_file` 精确编辑
4. 确认无冲突后：`git add <files> && git commit`

## PR Review

```bash
git fetch origin pull/42/head:pr-42
git checkout pr-42
git log --oneline main..pr-42    # PR 中的提交
git diff main..pr-42 --stat      # 变更文件
git diff main..pr-42             # 完整 diff
```
