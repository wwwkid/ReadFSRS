<div align="center">

# ReadFSRS

**阅读语境背单词桌面客户端 · 内置真 FSRS 遗忘曲线与听口拼写训练**

[English](./README.md) | 简体中文

![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![FSRS](https://img.shields.io/badge/Algorithm-ts--fsrs-2563EB)
![License](https://img.shields.io/badge/License-MIT-green)

</div>

---

## 项目简介

市面上的背单词软件大多采用写死的固定复习模板，且脱离真实阅读语境。**ReadFSRS** 将**沉浸式英文阅读**、**免费词根助记**、**听口与拼写训练**以及科学的 **FSRS（Free Spaced Repetition Scheduler）个性化遗忘曲线**整合进一个开箱即用的桌面客户端，特别适合备考**雅思、考研/考博英语**以及日常**英文文献/外刊精读**。

## 核心特色

- **沉浸式阅读 + 全局掌握度高亮**
  - 单击单词或拖选词组，实时联网展示音标、英/美发音、小字词性徽章、醒目中文释义、大纲标签（`IELTS` / `CET6` / `考研` / `GRE` / `TOEFL`）、英文释义与一键中文翻译；
  - 自动抓取当前**原句语境**并收录进生词本，收录的词在所有文章中按 **新词 / 学习中 / 巩固中 / 已掌握** 四色高亮；
  - 支持 **段落级一键双语对照 / 全文双语**、**整句免费翻译**、文章按 **正在读 / 未读 / 已读** 折叠归档，右侧查词面板支持拖拽调宽与 `90%–150%` 等比缩放。
- **免费助记、词根词源与高频搭配（零 AI 费用）**
  - 自动展示词根词缀/词源解析、趣味拆分联想故事、高频词组搭配（支持一键 `+ 收录`）、同根词族与雅思高频同义替换；
  - 可选配置 OpenAI 兼容 API（如 DeepSeek / OpenAI），按需开启「AI 语境词义 + 同义替换」与「AI 拆解长难句」，Key 仅保存在本地。
- **真 FSRS 遗忘曲线 + 听口拼写强化**
  - 底层接入开源 [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs)，卡片实时显示**预测记忆留存率（%）**、**稳定度 `S`** 及四档反馈（重来 / 困难 / 良好 / 简单）对应的真实下次复习间隔；
  - **三种复习模式**：语境词卡 / **纯听音辨词**（隐藏拼写、先听再核对）/ **原句跟读**（`0.75x / 1.0x` 示范 + 麦克风录音回放对比）；
  - **独立「拼写默写」模块**：原句挖空 + 自动播音 + 逐字母拼错标红对比，可同步计入 FSRS 曲线。
- **形近易混词中英辨析**
  - 生词本内自动发现拼写相近的易混词对，支持任意单词一键查形近词中英对比（拼写差异标红），内置 28 组雅思/考博高频易混词速查表。
- **多源英文文章发现与本地导入**
  - 内置 **13 个免费全话题频道**（*The Guardian* 环境/社会/文化/经济/教育/科学/科技、*BBC* 健康/国际、*ScienceDaily* 心理/AI，以及支持关键词搜索与无限翻页的 **arXiv** 最新论文）；
  - 支持本地 **PDF / TXT / MD** 导入（`pdfjs-dist`）、指定网址 / arXiv 链接一键抓取、剪贴板快速粘贴。
- **记忆统计 + 自动打卡日历 + 护眼三主题**
  - 月历式学习记录：当天只要有收录生词或完成复习即自动点亮打卡，记录连续学习天数（Streak）；
  - 内置 **暖纸 / 护眼绿 / 暗夜深色** 三套护眼主题；
  - 本地 JSON 原子存盘（`data/read-fsrs-data.json`），支持一键备份恢复与 **Anki 词库（`.tsv`）** 导出。

---

## 快速开始

### 环境要求
- [Node.js](https://nodejs.org/) 18+

### 安装与运行

```bash
git clone https://github.com/wwwkid/ReadFSRS.git
cd ReadFSRS
npm install
npm run build
npm start
```

> **中国大陆网络提示**：若安装 Electron 二进制较慢，可在 `npm install` 前设置镜像环境变量：
> ```powershell
> $env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
> npm install
> ```

### 开发模式

```bash
# 终端 1：启动 Vite 前端
npm run dev

# 终端 2：启动 Electron（加载开发服务器）
$env:VITE_DEV_SERVER_URL='http://localhost:5173'; npm start
```

---

## 技术栈

- **桌面框架**：Electron 33 + Chromium `net.fetch`
- **前端界面**：React 18 + TypeScript + Vite 6 + Lucide Icons
- **记忆算法**：[`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs)
- **PDF 解析**：`pdfjs-dist`

---

## 隐私与免责声明

- 所有个人文章、生词记录、学习统计与可选 AI API Key 均**仅存储在本地 `data/read-fsrs-data.json`**（已被 `.gitignore` 忽略），不会上传至任何开发者服务器。
- 查词、发音、免费翻译与外刊/论文订阅均实时调用公开第三方接口（有道公开词典、Google Translate、The Guardian / BBC / ScienceDaily RSS、arXiv API），仅供个人学习研究使用。

## License

[MIT](./LICENSE)
