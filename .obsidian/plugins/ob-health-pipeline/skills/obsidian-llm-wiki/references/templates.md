# 页面模板

小节标题用 Wiki 语言。下面给出中文版，英文 Wiki 对应 Description / Related Entities / Related Concepts / Definition / Key Characteristics / Applications / Core Content / Key Entities / Key Concepts / Main Points。

## 实体页 `entities/<名称>.md`

```markdown
---
type: entity
created: 2026-01-01
updated: 2026-01-01
sources: ["[[源笔记名]]"]
tags: [organization]
aliases: ["别名或缩写"]
---

# 名称

## 描述
3–6 句，核心定义与意义，带双链。

## 相关实体
- [[实体A]]

## 相关概念
- [[概念B]]
```

`tags` 取值：person、organization、project、product、event、location、other。若启用了 schema，以 `schema/config.md` 的词表为准。

## 概念页 `concepts/<名称>.md`

```markdown
---
type: concept
created: 2026-01-01
updated: 2026-01-01
sources: ["[[源笔记名]]"]
tags: [method]
aliases: ["别名或缩写"]
---

# 名称

## 定义
清晰定义。

## 关键特征
- 特征 1
- 特征 2

## 应用场景
……

## 相关概念
- [[概念A]]

## 相关实体
- [[实体B]]

## 源文提及
> "源文中逐字引用的句子。" — [[源笔记名]]
```

`tags` 取值：theory、method、technology、term。「源文提及」仅在有真实原文引用时才写。

## 源页 `sources/<源笔记名>.md`

```markdown
---
type: source
created: 2026-01-01
updated: 2026-01-01
tags: []
aliases: ["源标题的别称或文件名"]
---

## 核心内容
100–200 字摘要，带双链。

## 关键实体
- [[实体A]]

## 关键概念
- [[概念B]]

## 主要观点
- 要点 1
- 要点 2

## 覆盖清单
> 分轮摄入的进度表。每轮结束后更新状态；没有「待处理」时才算摄入完成。

| 章节 | 状态 | 对应页面 / 原因 |
|---|---|---|
| 1 概述 | 已覆盖(第 1 轮) | [[页面A]] |
| 4.15 SPI | 已覆盖(第 2 轮) | [[SPI]] |
| 5 电气特性 | 待处理 | |
| 8 订购信息 | 跳过 | 仅型号与 MOQ,已写入实体页 |
```

## reviewed 页追加格式

在原文末尾追加，原文不动：

```markdown
## 新增信息（源笔记名）
只写真正新增的事实，风格与原文一致。
```

## 矛盾记录 `contradictions/<简短描述>.md`

```markdown
---
type: contradiction
created: 2026-01-01
---

# Contradiction: 被质疑的说法（≤60 字）

- 页面：[[被影响的页面]]
- 现有说法（来源 [[旧源]]）：……
- 新说法（来源 [[新源]]）：……
- 状态：待确认
```

## index.md（路径 `<vault>/output/index.md`）

```markdown
# Wiki Index

## Entities
- [[实体A]] — 一句话描述

## Concepts
- [[概念B]] — 一句话描述

## Sources
- [[源笔记名]] — 一句话描述
```

## log.md（路径 `<vault>/output/log.md`）

```markdown
# Wiki Log

## [2026-01-01 10:30] ingest 第 1 轮 | 源笔记名
- 新建：[[实体A]]、[[概念B]]、[[源笔记名]]
- 更新：[[概念C]]（补充 2 条事实）
- 矛盾：无
```
