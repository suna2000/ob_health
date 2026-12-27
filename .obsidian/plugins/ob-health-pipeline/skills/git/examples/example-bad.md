# Git 反模式

## ❌ 大提交

一次提交改了 50 个文件，混合了重构、新功能、bug 修复。

## ❌ 模糊提交信息

```
fix
updated
wip
```

## ❌ 不在 main 上直接修改

```bash
git checkout main
# 直接改代码...
git commit -m "fix stuff"
```

应该：先 create branch，修完 merge 回来。

## ❌ 忽略 git status

操作前后都不检查状态，不知道改了什么。
