'use strict';

const obsidian = require('obsidian');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exec } = require('child_process');

const { Plugin, Notice, PluginSettingTab, Setting, Modal } = obsidian;

const DEFAULT_SETTINGS = {
  mineruCmd: 'mineru-open-api',
  mineruToken: '',
  sourceFolder: 'Inbox',
  autoPush: true,
  commitPrefix: 'ingest',
  sensitiveKeywords: '体检,检验报告,化验单,血常规,尿常规,血脂,血糖,肝功能,肾功能,糖化血红蛋白,心电图,B超,彩超,CT,影像报告,个人健康档案',
  skillExportDir: '',
  wikiWaitTimeoutSec: 360
};

const REQUIRED_PLUGINS = [
  'karpathywiki', 'obsidian-git', 'ai-skills-manager', 'realclaudian',
  'floating-toc', 'obsidian-excalidraw-plugin', 'excalidraw-extras',
  'obsidian-latex-suite', 'editing-toolbar', 'html-direct-reader',
  'ob-health-pipeline'
];

function shellQuote(value) {
  return '"' + String(value == null ? '' : value).replace(/"/g, '') + '"';
}

function execAsync(command, cwd) {
  return new Promise((resolve, reject) => {
    exec(command, { cwd, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const detail = (stderr || err.message || '').toString().trim().slice(-600);
        reject(new Error(detail || '命令执行失败'));
      } else {
        resolve({ stdout: stdout || '', stderr: stderr || '' });
      }
    });
  });
}

function cleanFolderName(name) {
  let s = String(name || '').trim();
  s = s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');
  return (s || 'PDF资料').slice(0, 20);
}

function findFirstMd(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isFile() && name.toLowerCase().endsWith('.md')) return p;
  }
  return null;
}

function countFilesRecursive(dir) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) n += countFilesRecursive(p);
    else n += 1;
  }
  return n;
}

function listPdfInVault(app) {
  return app.vault.getFiles()
    .filter((f) => f.extension && f.extension.toLowerCase() === 'pdf')
    .map((f) => f.path)
    .sort();
}

class PdfPickerModal extends Modal {
  constructor(app, onSubmit) {
    super(app);
    this.onSubmit = onSubmit;
    this.selectedPath = '';
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: '选择要摄入的 PDF' });
    contentEl.createEl('p', {
      text: '体检报告等含个人健康数值的文档会被隐私闸门拦截，不会推送到远端。'
    });

    const vaultPdfs = listPdfInVault(this.app);
    if (vaultPdfs.length > 0) {
      new Setting(contentEl)
        .setName('从当前 Vault 选择')
        .addDropdown((dd) => {
          dd.addOption('', '— 请选择 —');
          for (const p of vaultPdfs) dd.addOption(p, p);
          dd.onChange((v) => {
            this.selectedPath = v;
            input.setValue(v);
          });
        });
    }

    let input;
    new Setting(contentEl)
      .setName('或输入 PDF 绝对路径')
      .addText((t) => {
        input = t;
        t.setPlaceholder('D:\\docs\\article.pdf');
        t.onChange((v) => { this.selectedPath = v.trim(); });
      });

    new Setting(contentEl)
      .addButton((b) => b.setButtonText('取消').onClick(() => this.close()))
      .addButton((b) => b.setButtonText('开始处理').setCta().onClick(() => {
        const target = this.selectedPath.trim().replace(/^"|"$/g, '');
        if (!target) {
          new Notice('请先选择或输入 PDF 路径');
          return;
        }
        this.close();
        this.onSubmit(target);
      }));
  }

  onClose() {
    this.contentEl.empty();
  }
}

class ObHealthPipelineSettingsTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: 'OB Health Pipeline 设置' });

    new Setting(containerEl)
      .setName('MinerU 命令')
      .setDesc('已全局安装 mineru-open-api 时保持默认即可。')
      .addText((t) => t.setValue(this.plugin.settings.mineruCmd).onChange(async (v) => {
        this.plugin.settings.mineruCmd = v.trim() || 'mineru-open-api';
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('MinerU Token')
      .setDesc('仅存于本机 data.json，不会写入笔记或日志；请勿提交 data.json 到 Git。')
      .addText((t) => t.setPlaceholder('留空则使用 mineru skill 内置 token')
        .setValue(this.plugin.settings.mineruToken)
        .onChange(async (v) => {
          this.plugin.settings.mineruToken = v.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('解析结果落盘目录')
      .setDesc('MinerU 产出的 Markdown 与 images 将放入此目录，供 Karpathy Wiki 摄入。')
      .addText((t) => t.setValue(this.plugin.settings.sourceFolder).onChange(async (v) => {
        this.plugin.settings.sourceFolder = v.trim() || 'Inbox';
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('流水线结束后自动 Git 推送')
      .setDesc('完成 Wiki 摄入且通过隐私复核后，自动执行 commit 与 push。')
      .addToggle((tg) => tg.setValue(this.plugin.settings.autoPush).onChange(async (v) => {
        this.plugin.settings.autoPush = v;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('提交信息前缀')
      .addText((t) => t.setValue(this.plugin.settings.commitPrefix).onChange(async (v) => {
        this.plugin.settings.commitPrefix = v.trim() || 'ingest';
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('体检数据拦截关键词')
      .setDesc('逗号分隔；命中文件名或解析正文即中止流水线，不执行推送。')
      .addTextArea((ta) => ta.setValue(this.plugin.settings.sensitiveKeywords).onChange(async (v) => {
        this.plugin.settings.sensitiveKeywords = v;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('Skill 导出目录')
      .setDesc('留空则导出到 ~/.workbuddy/skills；已存在的同名 Skill 不会被覆盖。')
      .addText((t) => t.setPlaceholder('~/.workbuddy/skills')
        .setValue(this.plugin.settings.skillExportDir)
        .onChange(async (v) => {
          this.plugin.settings.skillExportDir = v.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('等待 Wiki 摄入超时（秒）')
      .addText((t) => t.setValue(String(this.plugin.settings.wikiWaitTimeoutSec)).onChange(async (v) => {
        const n = parseInt(v, 10);
        this.plugin.settings.wikiWaitTimeoutSec = Number.isFinite(n) && n > 0 ? n : 360;
        await this.plugin.saveSettings();
      }));
  }
}

module.exports = class ObHealthPipelinePlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new ObHealthPipelineSettingsTab(this.app, this));

    this.addCommand({
      id: 'ingest-pdf-pipeline',
      name: '摄入 PDF 到 Wiki（完整流水线）',
      callback: () => new PdfPickerModal(this.app, (p) => this.runPipeline(p, true)).open()
    });

    this.addCommand({
      id: 'scan-pdf-mineru',
      name: '仅执行 MinerU 扫描',
      callback: () => new PdfPickerModal(this.app, (p) => this.runPipeline(p, false)).open()
    });

    this.addCommand({
      id: 'git-sync',
      name: '复核并推送到 GitHub',
      callback: () => this.gitSync('手动同步')
    });

    this.addCommand({
      id: 'export-skills',
      name: '导出内置 4 个 Skill 到技能目录',
      callback: () => this.exportSkills()
    });

    this.addCommand({
      id: 'verify-template',
      name: '检查模板与插件配置',
      callback: () => this.verifyTemplate()
    });
  }

  onunload() {}

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getVaultPath() {
    const adapter = this.app.vault.adapter;
    return adapter && adapter.basePath ? adapter.basePath : '';
  }

  keywordList() {
    return String(this.settings.sensitiveKeywords || '')
      .split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
  }

  isSensitiveText(text) {
    const hay = String(text || '').toLowerCase();
    return this.keywordList().some((k) => hay.includes(k.toLowerCase()));
  }

  async runPipeline(pdfPath, fullPipeline) {
    const vaultPath = this.getVaultPath();
    if (!vaultPath) {
      new Notice('当前不是桌面端 Vault，无法调用 MinerU 与 Git');
      return;
    }
    if (!fs.existsSync(pdfPath)) {
      new Notice('找不到 PDF：' + pdfPath);
      return;
    }
    if (path.extname(pdfPath).toLowerCase() !== '.pdf') {
      new Notice('仅支持 PDF 文档');
      return;
    }

    if (this.isSensitiveText(path.basename(pdfPath))) {
      new Notice('隐私闸门：文件名命中体检数据关键词，已中止，不推送远端');
      return;
    }

    let result;
    try {
      result = await this.runMineru(pdfPath, vaultPath);
    } catch (e) {
      new Notice('MinerU 解析失败：' + e.message);
      return;
    }

    if (this.isSensitiveText(result.content.slice(0, 8000))) {
      fs.rmSync(result.tmp, { recursive: true, force: true });
      new Notice('隐私闸门：解析正文含体检/个人健康数据，已中止，不推送远端');
      return;
    }

    let placed;
    try {
      placed = this.placeIntoVault(result, pdfPath, vaultPath);
    } catch (e) {
      new Notice('写入 Vault 失败：' + e.message);
      return;
    }
    fs.rmSync(result.tmp, { recursive: true, force: true });

    new Notice('MinerU 完成：' + placed.folderName);
    if (!fullPipeline) return;

    const wikiReady = await this.triggerKarpathyWiki(placed.mdRelPath);
    if (!wikiReady) {
      new Notice('Wiki 摄入尚未检测到完成；请确认后运行「复核并推送到 GitHub」');
      return;
    }

    if (this.settings.autoPush) {
      await this.gitSync(placed.folderName);
    } else {
      new Notice('Wiki 摄入完成，自动推送已关闭');
    }
  }

  async runMineru(pdfPath, vaultPath) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ob-health-mineru-'));
    const args = [
      shellQuote(this.settings.mineruCmd),
      'extract', shellQuote(pdfPath),
      '-o', shellQuote(tmp),
      '-f', 'md', '--language', 'ch'
    ];
    if (this.settings.mineruToken) {
      args.push('--token', shellQuote(this.settings.mineruToken));
    }
    new Notice('MinerU 正在解析 PDF…');
    await execAsync(args.join(' '), vaultPath);

    const mdPath = findFirstMd(tmp);
    if (!mdPath) throw new Error('未生成 Markdown 文件');
    const content = fs.readFileSync(mdPath, 'utf8');
    const imagesDir = fs.existsSync(path.join(tmp, 'images')) ? path.join(tmp, 'images') : null;
    return { tmp, mdPath, content, imagesDir };
  }

  placeIntoVault(result, pdfPath, vaultPath) {
    const lines = result.content.split(/\r?\n/).slice(0, 60);
    const heading = lines.map((l) => l.match(/^#+\s+(.+)/)).find(Boolean);
    const baseTitle = heading ? heading[1] : path.basename(pdfPath, path.extname(pdfPath));
    let folderName = cleanFolderName(baseTitle);

    const root = path.join(vaultPath, this.settings.sourceFolder || 'Inbox');
    let targetDir = path.join(root, folderName);
    let suffix = 2;
    while (fs.existsSync(targetDir)) {
      targetDir = path.join(root, folderName + '_' + suffix++);
    }
    fs.mkdirSync(targetDir, { recursive: true });

    const mdName = path.basename(result.mdPath);
    const mdDest = path.join(targetDir, mdName);
    fs.copyFileSync(result.mdPath, mdDest);

    let missingImages = 0;
    if (result.imagesDir) {
      const imgDest = path.join(targetDir, 'images');
      fs.mkdirSync(imgDest, { recursive: true });
      for (const name of fs.readdirSync(result.imagesDir)) {
        fs.copyFileSync(path.join(result.imagesDir, name), path.join(imgDest, name));
      }
      const refs = result.content.match(/images\/[^\s)"']+/g) || [];
      for (const ref of refs) {
        if (!fs.existsSync(path.join(targetDir, ref))) missingImages++;
      }
    }
    if (missingImages > 0) {
      new Notice('警告：有 ' + missingImages + ' 处图片引用缺失');
    }

    const mdRelPath = path.relative(vaultPath, mdDest).replace(/\\/g, '/');
    return { folderName: path.basename(targetDir), targetDir, mdRelPath, mdName };
  }

  wikiSnapshot(vaultPath) {
    const logPath = path.join(vaultPath, 'output', 'log.md');
    const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').length : 0;
    const wikiDir = path.join(vaultPath, 'wiki');
    return log + ':' + countFilesRecursive(wikiDir);
  }

  async triggerKarpathyWiki(mdRelPath) {
    if (!this.app.plugins || !this.app.plugins.plugins['karpathywiki']) {
      new Notice('Karpathy Wiki 插件未启用，已跳过 Wiki 摄入与推送');
      return false;
    }
    const file = this.app.vault.getAbstractFileByPath(mdRelPath);
    if (!file) {
      new Notice('找不到刚生成的 Markdown：' + mdRelPath);
      return false;
    }
    const vaultPath = this.getVaultPath();
    const before = this.wikiSnapshot(vaultPath);
    await this.app.workspace.getLeaf(false).openFile(file);
    new Notice('已触发 Karpathy Wiki 摄入，等待生成完成…');
    try {
      await this.app.commands.executeCommandById('karpathywiki:ingest-active-file');
    } catch (e) {
      new Notice('触发 Karpathy Wiki 失败：' + e.message);
      return false;
    }

    const deadline = Date.now() + (this.settings.wikiWaitTimeoutSec || 360) * 1000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      if (this.wikiSnapshot(vaultPath) !== before) return true;
    }
    return false;
  }

  async gitSync(label) {
    const vaultPath = this.getVaultPath();
    try {
      const { stdout: status } = await execAsync('git status --porcelain', vaultPath);
      if (!status.trim()) {
        new Notice('工作区无变更，跳过提交');
        return;
      }

      const changed = status.split(/\r?\n/).filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, ''));
      for (const rel of changed) {
        if (!rel.toLowerCase().endsWith('.md')) continue;
        const abs = path.join(vaultPath, rel);
        if (fs.existsSync(abs) && this.isSensitiveText(fs.readFileSync(abs, 'utf8').slice(0, 8000))) {
          new Notice('推送前隐私复核失败：' + rel + ' 命中体检数据关键词，已中止');
          return;
        }
      }

      const title = cleanFolderName(label);
      const msg = (this.settings.commitPrefix || 'ingest') + ': ' + title;
      await execAsync('git add -A', vaultPath);
      await execAsync('git commit -m ' + shellQuote(msg), vaultPath);
      await execAsync('git push', vaultPath);
      new Notice('已提交并推送：' + msg);
    } catch (e) {
      new Notice('Git 同步失败：' + e.message);
    }
  }

  async exportSkills() {
    const srcRoot = path.join(__dirname, 'skills');
    if (!fs.existsSync(srcRoot)) {
      new Notice('插件包内未找到 skills/ 目录');
      return;
    }
    const targetRoot = this.settings.skillExportDir
      ? this.settings.skillExportDir.replace(/^~/, os.homedir())
      : path.join(os.homedir(), '.workbuddy', 'skills');
    fs.mkdirSync(targetRoot, { recursive: true });

    let copied = 0, skipped = 0;
    for (const name of fs.readdirSync(srcRoot)) {
      const src = path.join(srcRoot, name);
      const dest = path.join(targetRoot, name);
      if (!fs.statSync(src).isDirectory()) continue;
      if (fs.existsSync(dest)) { skipped++; continue; }
      fs.cpSync(src, dest, { recursive: true });
      copied++;
    }
    new Notice('Skill 导出完成：新增 ' + copied + '，跳过已存在 ' + skipped);
  }

  verifyTemplate() {
    const pluginDir = path.join(this.getVaultPath(), '.obsidian', 'plugins');
    const missing = REQUIRED_PLUGINS.filter((id) => !fs.existsSync(path.join(pluginDir, id)));
    const cpPath = path.join(this.getVaultPath(), '.obsidian', 'community-plugins.json');
    let enabled = [];
    if (fs.existsSync(cpPath)) {
      try { enabled = JSON.parse(fs.readFileSync(cpPath, 'utf8')); } catch (e) { enabled = []; }
    }
    const disabled = REQUIRED_PLUGINS.filter((id) => !enabled.includes(id));
    new Notice('模板检查：' + (missing.length ? '缺失插件 ' + missing.join(', ') : '插件文件齐全') +
      '；' + (disabled.length ? '未启用 ' + disabled.join(', ') : '全部已启用'));
  }
};
