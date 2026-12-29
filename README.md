<div align="center">

# ReadFSRS

**A Reading-First Desktop Vocabulary App Powered by Real FSRS Spaced Repetition**

English | [简体中文](./README.zh-CN.md)

![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![FSRS](https://img.shields.io/badge/Algorithm-ts--fsrs-2563EB)
![License](https://img.shields.io/badge/License-MIT-green)

</div>

---

## Why ReadFSRS?

Most flashcard apps rely on fixed, one-size-fits-all review templates and isolate words from real reading contexts. **ReadFSRS** brings **context-driven reading** and the scientifically validated **FSRS (Free Spaced Repetition Scheduler)** together into one zero-config desktop client — built for **IELTS, postgraduate/PhD English exams, and academic paper reading**.

## Key Features

- **Immersive Reading & Global Mastery Highlighting**
  - Click any word or drag-select phrases for instant phonetics, UK/US audio pronunciation, compact part-of-speech badges, prominent Chinese definitions, exam tags (`IELTS` / `CET6` / `GRE` / `TOEFL`), and English definitions with one-click Chinese translation.
  - Captures the **original sentence context** automatically and highlights every saved word across all articles in four mastery states (`New` / `Learning` / `Reviewing` / `Mastered`).
  - Supports **paragraph-level bilingual toggle / full-article bilingual mode**, **free full-sentence translation**, article progress folders (**Reading / Unread / Done**), draggable right inspector width, and `90%–150%` proportional inspector zoom.
- **Free Mnemonics, Word Roots & Collocations (Zero AI Cost)**
  - Automatically displays etymology/word roots, breakdown mnemonics, high-frequency phrases (one-click `+ Save` to your deck), word families, and IELTS-style synonyms.
  - Optional OpenAI-compatible API settings (DeepSeek / OpenAI / custom) for on-demand contextual explanations and complex sentence breakdowns — keys stay strictly local.
- **Real FSRS Scheduling + Listening, Speaking & Spelling Drills**
  - Powered by [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs), showing live predicted **Retrievability (%)**, memory **Stability (`S`)**, and exact next intervals for `Again / Hard / Good / Easy`.
  - **Three review modes**: Context Card, **Audio-First Recognition** (hides spelling to train listening), and **Sentence Shadowing** (`0.75x / 1.0x` playback + built-in mic recording & instant comparison).
  - **Dedicated Cloze Spelling Module**: Blanks out target words inside their original sentences, plays audio, highlights exact character-level spelling errors, and syncs back to FSRS.
- **Confusable / Similar-Spelling Word Comparison**
  - Automatically detects spelling-similar pairs inside your vocabulary book, supports online lookup of spelling twins with character-diff highlighting, and includes 28 curated IELTS/academic confusable word groups.
- **Multi-Source Article Discovery & Local Import**
  - Built-in live discovery across **13 free English channels** (*The Guardian* Environment/Society/Culture/Business/Education/Science/Tech, *BBC* Health/World, *ScienceDaily* Psychology/AI, plus **arXiv** with keyword search & infinite pagination).
  - Supports local **PDF / TXT / MD** import (`pdfjs-dist`), direct **URL / arXiv** extraction, and one-click clipboard paste.
- **Stats, Auto Check-in Calendar & Eye-Care Themes**
  - Monthly learning calendar automatically marks check-in days whenever you save new words or complete reviews (with live streak tracking).
  - Three built-in themes: **Warm Paper**, **Eye-Care Green**, and **Low-Blue-Light Dark**.
  - Local atomic JSON persistence (`data/read-fsrs-data.json`), one-click JSON backup/restore, and **Anki `.tsv` deck export**.

---

## Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) 18+

### Install & Run

```bash
git clone https://github.com/wwwkid/ReadFSRS.git
cd ReadFSRS
npm install
npm run build
npm start
```

> **Tip for Mainland China users**: If downloading the Electron binary is slow, set the mirror environment variable before `npm install`:
> ```powershell
> $env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
> npm install
> ```

### Development Mode

```bash
# Terminal 1: start Vite dev server
npm run dev

# Terminal 2: launch Electron against Vite dev server
$env:VITE_DEV_SERVER_URL='http://localhost:5173'; npm start
```

---

## Tech Stack

- **Desktop**: Electron 33 + Chromium `net.fetch`
- **Frontend**: React 18 + TypeScript + Vite 6 + Lucide Icons
- **Spaced Repetition**: [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs)
- **PDF Extraction**: `pdfjs-dist`

---

## Privacy & Disclaimer

- All articles, vocabulary cards, review history, and optional AI API keys are stored **exclusively on your local machine** (`data/read-fsrs-data.json`, ignored by `.gitignore`) and are never sent to any developer server.
- Dictionary lookups, free translations, audio voices, and news/paper feeds rely on public third-party endpoints (Youdao public dictionary, Google Translate, The Guardian / BBC / ScienceDaily RSS, arXiv API) for personal study use only.

## License

[MIT](./LICENSE)
