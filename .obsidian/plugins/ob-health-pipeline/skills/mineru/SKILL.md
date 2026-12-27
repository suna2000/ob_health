---
name: mineru
description: >
  MinerU 文档扫描技能。当用户说“scan / 扫描 + 文件(或多个文件、文件夹)”时触发，支持批量。
  用 mineru-open-api 把 PDF、图片、Word、PPT、Excel 解析成 Markdown，
  并为每个文件生成一个以内容概述命名的文件夹（含 images 附图、源文件、源文件.md），
  把文件夹放回源文件所在目录，最后打印扫描报告。
  Triggers on "scan <file(s)>" / "扫描 <文件>" / "批量扫描"; also handles plain requests to convert documents to Markdown with MinerU.
metadata: {"openclaw":{"privacy":"文档内容会上传到 MinerU API (mineru.net) 做服务端解析。","requires":{"bins":["mineru-open-api"]},"optional":{"env":["MINERU_TOKEN"],"config":["~/.mineru/config.yaml"]},"install":[{"id":"npm","kind":"node","package":"mineru-open-api","bins":["mineru-open-api"],"label":"Install via npm"}]}}
allowed-tools: Bash(mineru-open-api:*)
---

# MinerU 扫描技能（scan）

## 1. 触发条件

用户消息里出现 `scan` / `扫描` 加一个或多个目标时触发，例如：

- `scan a.pdf`
- `扫描 供应商物料库 下这三个文件`
- `scan D:\docs\*.pdf`（通配符、文件夹都算批量）

目标展开规则：

- 文件夹：取其中支持格式的文件，默认不递归；用户说“递归”才递归。
- 通配符：先展开再处理。
- 支持格式：pdf、png、jpg、jpeg、jp2、webp、gif、bmp、doc、docx、ppt、pptx、xls、xlsx、html。
- 已处理过的文件跳过：文件所在文件夹里已有同主名的 `.md`，视为已扫描，在报告里标“跳过”。
- 其他格式在报告里标“不支持”，不中止批处理。

## 2. 单个文件的处理流程

对每个文件按顺序执行，批量时逐个串行处理，一个失败不影响其余文件。

### 2.1 解析到临时目录

临时目录：`$env:TEMP\mineru_scan_<源路径MD5前6位>`，开始前先清空。

```powershell
mineru-open-api extract "<源文件>" -o $tmp -f md --language ch --token "<内置 token>"
```

- 默认 `--language ch`，中英文混合文档都适用；用户指明语言时按其指定。
- 带图片输出必须用 `extract`，需要 token。
- **内置 token**（用户已授权保存在本 skill，每次都用 `--token` 显式传入，不要向用户询问 token）：

  ```
  <MINERU_TOKEN_FROM_PLUGIN_SETTINGS>
  ```

- 不要用 `~/.mineru/config.yaml` 里的旧 token，它已失效（HTTP 401）。用户之后提供新 token 时，替换上面这一行。
- 不要把 token 输出到聊天回复、报告或其他文件里。
- 输出为 `$tmp\<主名>.md` 加 `$tmp\images\`。

失败处理：

| 情况 | 处理 |
|---|---|
| HTTP 401 | 内置 token 失效。不要询问用户。若文件 ≤10 MB 且 ≤20 页，降级为 `flash-extract`（见 2.2）并在报告标注“无图片”；否则标失败，只在报告备注“token 失效”，由用户自行决定是否更新 |
| 超时、网络错误 | 重试 1 次，仍失败则标失败 |
| 页数/大小超限 | 标失败，写明原因 |

### 2.1.1 超过 200 页：分批扫描再合并

PDF 总页数 **> 200** 时，不要一次提交，按下面的方式分批：

1. 取页数。依次尝试：
   - `python -c "import fitz,sys;print(len(fitz.open(sys.argv[1])))" "<pdf>"`
   - `python -c "import pypdf,sys;print(len(pypdf.PdfReader(sys.argv[1]).pages))" "<pdf>"`
   - 都不可用时，用 PowerShell 读取字节，数 `/Type\s*/Page[^s]` 的出现次数。
   - docx、pptx 等无法预先取页数的格式，先整份提交；只有接口返回页数超限的错误时，才按报错信息处理。
2. 每批 100 页，用 `--pages` 指定范围，每批输出到各自的临时目录，按顺序编号：

   ```powershell
   mineru-open-api extract "<pdf>" -o "$tmp\part_01" -f md --language ch --token "<内置 token>" --pages 1-100
   mineru-open-api extract "<pdf>" -o "$tmp\part_02" -f md --language ch --token "<内置 token>" --pages 101-200
   ```

   最后一批的结束页取总页数。批次串行执行。
3. 某一批失败时重试 1 次。仍失败则整份文件标失败，报告备注失败的页码范围，不生成残缺的 md。
4. 全部批次成功后合并：
   - 按批次编号顺序拼接各 `part_NN` 的 md，批与批之间空一行，写成 `$tmp\<主名>.md`。
   - 把各批 `images\` 里的图片移到 `$tmp\images\`。图片名是内容哈希，通常不会重名。若遇到同名但内容不同的文件，给后者加 `p<批次号>_` 前缀，并同步改 md 里的引用。
   - 删除 `part_NN` 目录，后续流程（2.3 起）与普通文件一致。
5. 报告的“备注”里写明“分 N 批合并”。

降级模式（2.2）下同样按 20 页一批合并，不受 200 页阈值影响。

### 2.2 降级模式（仅 token 不可用时）

```powershell
mineru-open-api flash-extract "<源文件>" -o $tmp --language ch
```

限 10 MB 和 20 页，只输出 Markdown，没有图片。超过 20 页可用 `--pages 1-20`、`--pages 21-40` 分段，再按顺序合并成一个 `.md`。报告里必须标明“降级，无 images”。

### 2.3 生成文件夹名

读取 md 前约 60 行，概括文件的主要内容，生成文件夹名：

- 长度 ≤ 20 个汉字（或 ≤ 40 个英文字符），说明“对象 + 文档类型”，例如 `SC2337P图像传感器数据手册`、`X公司报价单2026Q1`。
- 不要版本号、日期、冗长修饰；型号、品名、公司名等关键标识要保留。
- 去掉 Windows 非法字符 `\ / : * ? " < > |`，去掉首尾空格和句点。
- 目标目录已存在同名文件夹时，末尾加 `_2`、`_3`，不覆盖任何已有内容。

### 2.4 组装文件夹

文件夹结构：

```
<生成的名称>/
├─ images/            # 附图，仅放这份文档的图片
├─ <源文件原名>.<扩展名>   # 源文件
└─ <源文件主名>.md     # 解析结果
```

要求：

- 在临时目录里先组装完，再整体移动，避免半成品留在用户目录。
- `images/` 放在文件夹内部，md 里的 `images/xxx.jpg` 相对引用就直接有效。不要把图片合并进别处已有的 `images` 文件夹。
- 没有图片时不创建空的 `images/`。
- 除这三项外，不输出其他文件（不要 json、layout、日志）。

### 2.5 移动到对应位置

“对应文件夹”指源文件原来所在的目录。

1. 把组装好的文件夹整体移动到源文件所在目录。
2. 校验：目标文件夹里有 `.md`、源文件副本，md 中每个 `images/...` 引用的文件都存在。
3. 校验通过后，删除源文件原位置的那份（效果等同于把源文件移进新文件夹）。校验未通过则保留原文件，在报告里标失败和原因。
4. 清理临时目录。

## 3. 扫描报告

全部文件处理完后，在聊天中打印报告（不写入文件）：

```
## 扫描报告
共 N 个文件：成功 a，降级 b，跳过 c，失败 d

| # | 源文件 | 状态 | 模式 | 页数 | 图片数 | 输出文件夹 | 备注 |
|---|--------|------|------|------|--------|------------|------|
```

字段说明：

- 状态：成功 / 降级 / 跳过 / 失败。
- 模式：extract 或 flash-extract。
- 输出文件夹：写完整路径。
- 备注：失败原因、图片引用缺失数量、降级说明。

报告末尾只在出现失败或降级时，简短列出原因。全部成功时不加多余建议。

## 4. 环境提示（Windows）

- `mineru-open-api` 的 stdout 在 PowerShell 中可能显示为乱码，stderr 还会带 `NativeCommandError` 的红色堆栈，不代表失败。以输出文件是否生成为准。
- 读写 md 一律用 UTF-8（`-Encoding UTF8`）。
- 路径含空格或中文时必须加引号，用 `-LiteralPath` 判断是否存在。
- 在 Obsidian 库里新建的文件夹，Obsidian 可能暂时找不到图片。提示用户运行“重新加载应用”即可。

## 5. 其他 MinerU 命令（用户明确要求时使用）

```bash
mineru-open-api extract report.pdf -o ./out/ -f md,docx    # 多格式
mineru-open-api extract *.pdf -o ./results/                # 批量
mineru-open-api extract report.pdf --model vlm             # 复杂版面更准；--model pipeline 无幻觉
mineru-open-api crawl https://example.com/article          # 网页转 Markdown（需 token）
mineru-open-api auth --verify                              # 校验 token
```

`extract` 参数：`--output/-o`、`--format/-f`（md/json/html/latex/docx）、`--model`（vlm/pipeline/html）、`--ocr`、`--formula`、`--table`、`--language`、`--pages`、`--timeout`、`--token`。

`--language` 常用值：`ch`（中英，默认）、`en`、`japan`、`korean`、`latin`、`arabic`、`cyrillic`、`devanagari`、`th`、`el`。完整列表见 https://github.com/opendatalab/MinerU-Ecosystem/tree/main/cli 。

升级 CLI：`npm install -g mineru-open-api`。
