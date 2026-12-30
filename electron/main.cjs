const { app, BrowserWindow, ipcMain, dialog, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = app.isPackaged
  ? path.join(app.getPath('userData'), 'data')
  : path.join(PROJECT_ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'read-fsrs-data.json');
const ICON_PATH = path.join(PROJECT_ROOT, 'assets', 'icon.ico');

let mainWindow = null;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#f6f5f1',
    title: 'ReadFSRS — 阅读语境背单词桌面端',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow = win;
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });
  win.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(PROJECT_ROOT, 'dist', 'index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      ...(options.headers || {})
    };
    const res = await net.fetch(url, {
      ...options,
      headers,
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function lookupWordOnline(rawText) {
  const clean = String(rawText || '').trim();
  const isSingleWord = /^[a-zA-Z][a-zA-Z'-]*$/.test(clean);
  const encoded = encodeURIComponent(clean);

  const result = {
    word: clean,
    phonetic: '',
    ukAudio: `https://dict.youdao.com/dictvoice?audio=${encoded}&type=1`,
    usAudio: `https://dict.youdao.com/dictvoice?audio=${encoded}&type=2`,
    zhMeaning: '',
    enDefinitions: [],
    examTags: [],
    phrases: [],
    etymologies: [],
    mnemonics: [],
    relatedWords: [],
    synonyms: [],
    offline: false
  };

  const tasks = [];

  // 1. Youdao Suggest API (fast Chinese concise definitions)
  tasks.push(
    fetchJsonWithTimeout(
      `https://dict.youdao.com/suggest?num=5&ver=3.0&doctype=json&cache=false&le=en&q=${encoded}`,
      {},
      6000
    )
      .then((data) => {
        const entries = data?.data?.entries;
        if (Array.isArray(entries) && entries.length > 0) {
          const exact =
            entries.find((e) => e.entry?.toLowerCase() === clean.toLowerCase()) ||
            entries[0];
          if (exact?.explain) {
            result.zhMeaning = exact.explain.trim();
          }
        }
      })
      .catch(() => {})
  );

  // 2. Youdao JSON API (rich phonetics, multi-POS Chinese defs, phrases, mnemonics, roots, exam tags, synonyms)
  tasks.push(
    fetchJsonWithTimeout(
      `https://dict.youdao.com/jsonapi?q=${encoded}`,
      {},
      6500
    )
      .then((data) => {
        const ecWord = data?.ec?.word?.[0];
        if (ecWord) {
          const phone = ecWord.ukphone || ecWord.usphone || ecWord.phone;
          if (phone && !result.phonetic) {
            result.phonetic = `/${phone}/`;
          }
          if (Array.isArray(ecWord.trs)) {
            const trTexts = ecWord.trs
              .map((item) => item?.tr?.[0]?.l?.i?.[0])
              .filter(Boolean)
              .slice(0, 4);
            if (trTexts.length > 0) {
              // Prefer structured multi-POS lines from ec.word over single suggest string
              result.zhMeaning = trTexts.join('\n');
            }
          }
        }

        // Exam tags (IELTS, CET6, 考研, GRE, TOEFL...)
        if (Array.isArray(data?.ec?.exam_type)) {
          result.examTags = data.ec.exam_type.slice(0, 8);
        }

        // Common phrases / collocations
        if (Array.isArray(data?.phrs?.phrs)) {
          result.phrases = data.phrs.phrs
            .slice(0, 6)
            .map((p) => ({
              phrase: String(p?.phr?.headword?.l?.i || '').trim(),
              meaning: String(p?.phr?.trs?.[0]?.tr?.l?.i || '').trim()
            }))
            .filter((p) => p.phrase && p.meaning);
        }

        // Etymology / Word roots (词根词缀/词源助记)
        if (Array.isArray(data?.etym?.etyms?.zh)) {
          result.etymologies = data.etym.etyms.zh
            .map((e) => String(e?.value || '').trim())
            .filter(Boolean)
            .slice(0, 3);
        }

        // Homophone / breakdown mnemonics (趣味拆分助记)
        if (Array.isArray(data?.wordMnemonic?.homophoneMnemonics)) {
          result.mnemonics = data.wordMnemonic.homophoneMnemonics
            .slice(0, 2)
            .map((m) => ({
              segments: Array.isArray(m?.segments)
                ? m.segments
                    .map((seg) => ({
                      letters: String(seg?.letters || '').trim(),
                      association: String(seg?.association || '').trim()
                    }))
                    .filter((seg) => seg.letters)
                : [],
              story: String(m?.story || '').trim()
            }))
            .filter((m) => m.story || m.segments.length > 0);
        }

        // Related words / word family (同根词)
        if (Array.isArray(data?.rel_word?.rels)) {
          const relList = [];
          for (const group of data.rel_word.rels) {
            const pos = String(group?.rel?.pos || '').trim();
            const words = group?.rel?.words || [];
            for (const wObj of words) {
              if (wObj?.word) {
                relList.push({
                  pos,
                  word: String(wObj.word).trim(),
                  meaning: String(wObj.tran || '').trim()
                });
              }
            }
          }
          result.relatedWords = relList.slice(0, 6);
        }

        // Synonyms (同义替换)
        const synSet = new Set();
        if (Array.isArray(data?.syno?.synos)) {
          for (const s of data.syno.synos) {
            for (const w of s?.syno?.ws || []) {
              if (w?.w) synSet.add(String(w.w).trim());
            }
          }
        }
        if (Array.isArray(data?.ee?.word?.trs)) {
          for (const t of data.ee.word.trs) {
            for (const sub of t?.tr || []) {
              for (const sw of sub?.['similar-words'] || []) {
                if (sw?.similar) synSet.add(String(sw.similar).trim());
              }
            }
          }
        }
        result.synonyms = Array.from(synSet).slice(0, 8);

        // English definitions fallback from Youdao ee
        if (result.enDefinitions.length === 0 && Array.isArray(data?.ee?.word?.trs)) {
          const defs = [];
          for (const t of data.ee.word.trs.slice(0, 2)) {
            const pos = t?.pos || '';
            for (const sub of (t?.tr || []).slice(0, 2)) {
              const txt = sub?.l?.i;
              if (txt) defs.push(`${pos ? `[${pos}] ` : ''}${txt}`);
            }
          }
          result.enDefinitions = defs.slice(0, 3);
        }
      })
      .catch(() => {})
  );

  // 3. Free Dictionary API (English definitions + human audio)
  if (isSingleWord) {
    tasks.push(
      fetchJsonWithTimeout(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encoded.toLowerCase()}`,
        {},
        6500
      )
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            const entry = data[0];
            if (entry.phonetic) {
              result.phonetic = entry.phonetic;
            }
            if (Array.isArray(entry.phonetics)) {
              for (const p of entry.phonetics) {
                if (!result.phonetic && p.text) result.phonetic = p.text;
                if (p.audio && p.audio.includes('-uk')) result.ukAudio = p.audio;
                if (p.audio && p.audio.includes('-us')) result.usAudio = p.audio;
              }
            }
            if (Array.isArray(entry.meanings)) {
              const defs = [];
              for (const m of entry.meanings.slice(0, 3)) {
                const pos = m.partOfSpeech || '';
                for (const d of (m.definitions || []).slice(0, 2)) {
                  if (d.definition) {
                    defs.push(`${pos ? `[${pos}] ` : ''}${d.definition}`);
                  }
                }
              }
              result.enDefinitions = defs.slice(0, 4);
            }
          }
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);

  // 4. Fallback Chinese translation via Google Translate GTX (free & fast)
  if (!result.zhMeaning) {
    const tr = await translateTextOnline(clean);
    if (tr.translation) {
      result.zhMeaning = tr.translation;
    } else if (result.enDefinitions.length === 0) {
      result.offline = true;
    }
  }

  return result;
}

function splitTextIntoChunks(text, maxChars) {
  const clean = String(text || '').trim();
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?。！？]+(?:[.!?。！？]+["'”’)\]]*|$)/g) || [clean];
  const chunks = [];
  let current = '';

  for (const raw of sentences) {
    const piece = raw.trim();
    if (!piece) continue;
    if ((current ? current.length + 1 : 0) + piece.length <= maxChars) {
      current = current ? `${current} ${piece}` : piece;
    } else {
      if (current) chunks.push(current);
      if (piece.length <= maxChars) {
        current = piece;
      } else {
        // Hard-split exceptionally long single sentence on spaces
        let rest = piece;
        while (rest.length > maxChars) {
          let cut = rest.lastIndexOf(' ', maxChars);
          if (cut < Math.floor(maxChars * 0.5)) cut = maxChars;
          chunks.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
        current = rest;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function translateChunkGooglePost(chunk) {
  const body = new URLSearchParams({ q: chunk }).toString();
  try {
    const data = await fetchJsonWithTimeout(
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
        },
        body
      },
      5500
    );
    if (Array.isArray(data?.[0])) {
      const text = data[0]
        .map((seg) => (Array.isArray(seg) ? seg[0] : ''))
        .join('')
        .trim();
      if (text) return text;
    }
  } catch {
    // fast fail to avoid 20s stalls when Google is unreachable without proxy
  }
  return '';
}

async function translateChunkMyMemory(chunk) {
  // MyMemory strictly caps queries at 500 chars; only send <= 420 chars
  const subChunks = splitTextIntoChunks(chunk, 420);
  const parts = [];
  for (const sub of subChunks) {
    try {
      const mm = await fetchJsonWithTimeout(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sub)}&langpair=en|zh-CN`,
        {},
        5000
      );
      const translated = String(mm?.responseData?.translatedText || '').trim();
      const upper = translated.toUpperCase();
      if (
        !translated ||
        upper.includes('MYMEMORY WARNING') ||
        upper.includes('QUERY LENGTH LIMIT') ||
        upper.includes('PLEASE SELECT TWO DISTINCT') ||
        translated.toLowerCase() === sub.toLowerCase()
      ) {
        return '';
      }
      parts.push(translated);
    } catch {
      return '';
    }
  }
  return parts.join('');
}

async function translateTextWithAi(cleanText, config) {
  const baseUrl = String(config?.baseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = String(config?.apiKey || '').trim();
  const model = String(config?.model || '').trim() || 'glm-4-flash';
  if (!baseUrl || !apiKey) return null;

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const res = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              '你是一位资深学术英译中翻译专家（精通雅思学术阅读、考博英语与计算机论文）。请将用户提供的英文准确、流畅、地道地翻译成简体中文。直接输出译文，不要加任何前言、解释或引号；保留原有的换行分段结构。'
          },
          { role: 'user', content: cleanText }
        ]
      })
    },
    22000
  );

  const text = res?.choices?.[0]?.message?.content;
  return text ? String(text).trim() : null;
}

async function translateTextOnline(rawText, aiConfig) {
  const clean = String(rawText || '').trim();
  if (!clean) return { translation: '' };

  // Prefer AI academic translation if user configured API Key & enabled AI translation
  if (aiConfig?.useForTranslation && aiConfig?.apiKey?.trim() && aiConfig?.baseUrl?.trim()) {
    try {
      const aiText = await translateTextWithAi(clean, aiConfig);
      if (aiText) {
        return { translation: aiText, source: 'ai' };
      }
    } catch (err) {
      // Fall back to free translator if AI call transiently fails, but keep error info
      const fallback = await translateTextFree(clean);
      if (fallback.translation) return fallback;
      return {
        translation: '',
        offline: true,
        error: err?.message || 'AI 翻译调用失败'
      };
    }
  }

  return await translateTextFree(clean);
}

async function translateTextFree(clean) {
  // Preserve paragraph breaks if multi-line input (e.g., English definitions list)
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const outLines = [];

  for (const line of lines) {
    const chunks = splitTextIntoChunks(line, 1200);
    const translatedChunks = [];
    for (const chunk of chunks) {
      let tr = await translateChunkGooglePost(chunk);
      if (!tr) {
        tr = await translateChunkMyMemory(chunk);
      }
      if (!tr) {
        return { translation: '', offline: true };
      }
      translatedChunks.push(tr);
    }
    outLines.push(translatedChunks.join(''));
  }

  return { translation: outLines.join('\n'), source: 'google' };
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripCdataAndTags(raw) {
  const unwrapped = String(raw || '')
    .replace(/^<!\[CDATA\[/, '')
    .replace(/\]\]>$/, '');
  return decodeHtmlEntities(unwrapped.replace(/<[^>]+>/g, ' '));
}

function extractXmlTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

const RSS_CHANNELS = {
  guardian_science: {
    url: 'https://www.theguardian.com/science/rss',
    source: 'The Guardian · 科学',
    category: 'ielts'
  },
  guardian_environment: {
    url: 'https://www.theguardian.com/uk/environment/rss',
    source: 'The Guardian · 环境生态',
    category: 'ielts'
  },
  guardian_society: {
    url: 'https://www.theguardian.com/society/rss',
    source: 'The Guardian · 社会政策',
    category: 'ielts'
  },
  guardian_culture: {
    url: 'https://www.theguardian.com/uk/culture/rss',
    source: 'The Guardian · 文化历史',
    category: 'ielts'
  },
  guardian_business: {
    url: 'https://www.theguardian.com/uk/business/rss',
    source: 'The Guardian · 商业经济',
    category: 'exam'
  },
  guardian_education: {
    url: 'https://www.theguardian.com/education/rss',
    source: 'The Guardian · 教育语言',
    category: 'ielts'
  },
  guardian_tech: {
    url: 'https://www.theguardian.com/uk/technology/rss',
    source: 'The Guardian · 科技数字',
    category: 'exam'
  },
  sciencedaily_psych: {
    url: 'https://www.sciencedaily.com/rss/mind_brain/psychology.xml',
    source: 'ScienceDaily · 心理脑科学',
    category: 'ielts'
  },
  sciencedaily_ai: {
    url: 'https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml',
    source: 'ScienceDaily · AI 科技',
    category: 'exam'
  },
  bbc_health: {
    url: 'https://feeds.bbci.co.uk/news/health/rss.xml',
    source: 'BBC · 健康医学',
    category: 'ielts'
  },
  bbc_world: {
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    source: 'BBC · 国际人文',
    category: 'ielts'
  }
};

async function fetchSingleRss(channelKey) {
  const cfg = RSS_CHANNELS[channelKey];
  if (!cfg) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await net.fetch(cfg.url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      signal: controller.signal
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const items = [];
    for (const block of blocks) {
      const title = stripCdataAndTags(extractXmlTag(block, 'title'));
      const desc = stripCdataAndTags(extractXmlTag(block, 'description'));
      const link = stripCdataAndTags(extractXmlTag(block, 'link'));
      const pubRaw = stripCdataAndTags(extractXmlTag(block, 'pubDate'));
      const pubDate = pubRaw ? new Date(pubRaw) : null;
      const pub =
        pubDate && !Number.isNaN(pubDate.getTime())
          ? pubDate.toISOString().slice(0, 10)
          : '';
      if (title && link) {
        items.push({
          id: link,
          title,
          summary: desc || title,
          link,
          published: pub,
          source: cfg.source,
          category: cfg.category,
          fullTextReady: false
        });
      }
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeedArticles({ channel, query, page = 1 }) {
  const q = String(query || '').trim();
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = 15;

  // 1. arXiv supports true infinite pagination + keyword search across millions of papers
  if (channel === 'arxiv_ai') {
    const start = (pageNum - 1) * pageSize;
    const searchExpr = q
      ? `all:${encodeURIComponent(q)}+AND+(cat:cs.CV+OR+cat:cs.CL+OR+cat:cs.LG+OR+cat:cs.AI)`
      : 'cat:cs.CV+OR+cat:cs.CL';
    const url = `https://export.arxiv.org/api/query?search_query=${searchExpr}&sortBy=submittedDate&sortOrder=descending&start=${start}&max_results=${pageSize}`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      let xml = '';
      try {
        const res = await net.fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: controller.signal
        });
        if (!res.ok) {
          return { ok: false, items: [], error: `arXiv 返回 HTTP ${res.status}` };
        }
        xml = await res.text();
      } finally {
        clearTimeout(timer);
      }

      const entries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
      const items = [];
      for (const entry of entries) {
        const title = stripCdataAndTags(extractXmlTag(entry, 'title'));
        const summary = stripCdataAndTags(extractXmlTag(entry, 'summary'));
        const idLink = stripCdataAndTags(extractXmlTag(entry, 'id'));
        const pub = stripCdataAndTags(extractXmlTag(entry, 'published')).slice(0, 10);
        if (title && summary) {
          items.push({
            id: idLink || title,
            title: `[arXiv] ${title}`,
            summary,
            link: idLink,
            published: pub,
            source: 'arXiv CS/AI',
            category: 'paper',
            fullTextReady: true
          });
        }
      }
      return {
        ok: true,
        items,
        hasMore: items.length === pageSize
      };
    } catch (err) {
      return {
        ok: false,
        items: [],
        error: `arXiv 拉取失败：${err?.message || '请检查网络连接'}`
      };
    }
  }

  // 2. Multi-topic mixed IELTS/Academic discovery (aggregates 6 diverse channels!)
  try {
    let pool = [];
    if (channel === 'all_topics') {
      const mixKeys = [
        'guardian_environment',
        'guardian_society',
        'guardian_culture',
        'guardian_business',
        'sciencedaily_psych',
        'bbc_health'
      ];
      const lists = await Promise.all(mixKeys.map((k) => fetchSingleRss(k)));
      // Interleave articles across topics so the feed is richly diverse
      const maxLen = Math.max(0, ...lists.map((l) => l.length));
      const seen = new Set();
      for (let i = 0; i < maxLen; i++) {
        for (const list of lists) {
          const item = list[i];
          if (item && !seen.has(item.id)) {
            seen.add(item.id);
            pool.push(item);
          }
        }
      }
    } else {
      pool = await fetchSingleRss(channel);
    }

    if (q) {
      const ql = q.toLowerCase();
      pool = pool.filter(
        (item) =>
          item.title.toLowerCase().includes(ql) ||
          item.summary.toLowerCase().includes(ql)
      );
    }

    const start = (pageNum - 1) * pageSize;
    const sliced = pool.slice(start, start + pageSize);
    return {
      ok: true,
      items: sliced,
      total: pool.length,
      hasMore: start + pageSize < pool.length
    };
  } catch (err) {
    return {
      ok: false,
      items: [],
      error: `拉取失败：${err?.message || '请检查网络连接'}`
    };
  }
}

async function importArticleFromUrl(rawUrl) {
  let target = String(rawUrl || '').trim();
  if (!target) return { ok: false, error: '请输入有效网址' };
  if (!/^https?:\/\//i.test(target)) {
    target = `https://${target}`;
  }

  try {
    const parsed = new URL(target);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: '仅支持 http:// 或 https:// 网页链接' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return { ok: false, error: '不支持抓取本机或内网地址' };
    }
  } catch {
    return { ok: false, error: '网址格式无效，请检查后重试' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let html = '';
    try {
      const res = await net.fetch(target, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain'
        },
        signal: controller.signal
      });
      if (!res.ok) {
        return { ok: false, error: `网页返回状态码 HTTP ${res.status}` };
      }
      html = await res.text();
    } finally {
      clearTimeout(timer);
    }

    // Special smart extraction for arXiv abstract pages
    if (/arxiv\.org\/abs\//i.test(target)) {
      const titleMatch = html.match(/<h1[^>]*class="title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
      const absMatch = html.match(/<blockquote[^>]*class="abstract[^"]*"[^>]*>([\s\S]*?)<\/blockquote>/i);
      const title = decodeHtmlEntities(
        (titleMatch?.[1] || 'arXiv Paper').replace(/<[^>]+>/g, '').replace(/^Title:\s*/i, '')
      );
      const abstractText = decodeHtmlEntities(
        (absMatch?.[1] || '').replace(/<[^>]+>/g, '').replace(/^Abstract:\s*/i, '')
      );
      if (abstractText.length > 40) {
        return {
          ok: true,
          title: `[arXiv] ${title}`,
          content: abstractText,
          source: target
        };
      }
    }

    const titleTag =
      html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ||
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ||
      '导入网页文章';
    const cleanTitle = decodeHtmlEntities(titleTag.replace(/<[^>]+>/g, '')).slice(0, 120);

    // Strip non-content HTML sections
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[\s\S]*?<\/footer>/gi, '')
      .replace(/<aside[\s\S]*?<\/aside>/gi, '');

    const pMatches = stripped.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || [];
    const paragraphs = [];
    for (const p of pMatches) {
      const text = decodeHtmlEntities(p.replace(/<[^>]+>/g, ' '));
      const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
      if (text.length >= 45 && latinCount >= 25) {
        paragraphs.push(text);
      }
    }

    if (paragraphs.length === 0) {
      return {
        ok: false,
        error: '未能从该网页提取出英文正文（可能页面需要登录或为纯动态渲染），建议直接复制正文粘贴。'
      };
    }

    return {
      ok: true,
      title: cleanTitle || '网页导入文章',
      content: paragraphs.slice(0, 45).join('\n\n'),
      source: target
    };
  } catch (err) {
    return {
      ok: false,
      error: `抓取网页失败：${err?.message || '请检查网址或网络连接'}`
    };
  }
}

async function extractPdfText(filePath) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const bytes = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    disableFontFace: true
  });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 30);
  const pageParagraphs = [];

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    let lineBuf = '';
    let lastY = null;
    const lines = [];

    for (const item of content.items) {
      if (!item || typeof item.str !== 'string') continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (lineBuf.trim()) lines.push(lineBuf.trim());
        lineBuf = item.str;
      } else {
        lineBuf += (lineBuf && !lineBuf.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (lineBuf.trim()) lines.push(lineBuf.trim());

    // Merge lines into paragraphs and heal hyphenated academic line breaks
    let para = '';
    for (const ln of lines) {
      if (!para) {
        para = ln;
      } else if (para.endsWith('-') && /^[a-z]/.test(ln)) {
        para = para.slice(0, -1) + ln;
      } else if (/[.!?]["'”’)\]]*$/.test(para) && para.length > 260) {
        pageParagraphs.push(para.replace(/\s+/g, ' ').trim());
        para = ln;
      } else {
        para += ' ' + ln;
      }
    }
    if (para.trim()) pageParagraphs.push(para.replace(/\s+/g, ' ').trim());
  }

  return pageParagraphs.filter((p) => p.length > 15).join('\n\n');
}

function editDistance(a, b) {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

async function findSimilarWordsOnline(rawWord) {
  const clean = String(rawWord || '').trim().toLowerCase();
  if (!clean || clean.length < 3 || clean.includes(' ')) return [];

  const queries = new Set();
  if (clean.length >= 5) queries.add(clean.slice(0, 4));
  if (clean.length >= 6) queries.add(clean.slice(0, 5));
  if (clean.length >= 4) queries.add(clean.slice(0, 3));
  // Swap/drop middle vowel pattern via Youdao suggest
  queries.add(clean.slice(0, Math.max(3, clean.length - 2)));

  const map = new Map();
  await Promise.all(
    Array.from(queries).map((q) =>
      fetchJsonWithTimeout(
        `https://dict.youdao.com/suggest?num=12&ver=3.0&doctype=json&cache=false&le=en&q=${encodeURIComponent(q)}`,
        {},
        5500
      )
        .then((data) => {
          const entries = data?.data?.entries || [];
          for (const e of entries) {
            const w = String(e?.entry || '').trim();
            const zh = String(e?.explain || '').trim();
            const lower = w.toLowerCase();
            if (
              !w ||
              !zh ||
              lower === clean ||
              lower.includes(' ') ||
              !/^[a-z-]+$/i.test(w)
            ) {
              continue;
            }
            const dist = editDistance(clean, lower);
            const lenDiff = Math.abs(clean.length - lower.length);
            if (dist <= 3 && lenDiff <= 3) {
              if (!map.has(lower)) {
                map.set(lower, { word: w, zhMeaning: zh, dist, source: 'online' });
              }
            }
          }
        })
        .catch(() => {})
    )
  );

  return Array.from(map.values())
    .sort((a, b) => a.dist - b.dist || a.word.length - b.word.length)
    .slice(0, 8)
    .map(({ word, zhMeaning, source }) => ({ word, zhMeaning, source }));
}

async function callAiExplain({ mode, word, sentence, config }) {
  const baseUrl = String(config?.baseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = String(config?.apiKey || '').trim();
  const model = String(config?.model || '').trim() || 'deepseek-chat';

  if (!baseUrl || !apiKey) {
    throw new Error('请先在「设置」中填写 AI API 地址与 API Key。');
  }

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const systemPrompt =
    '你是一位精通雅思学术英语和计算机博士学术阅读的英语教练。请用简洁清晰的中文回复，直接给重点，不要寒暄。';

  let userPrompt = '';
  if (mode === 'sentence') {
    userPrompt = `请帮我拆解下面这句英文长难句（面向雅思阅读与考博英语）：\n\n原句：${sentence}\n\n请按以下格式简明输出：\n1. 地道自然中文翻译\n2. 主干与从句结构拆解\n3. 值得积累的 2-3 个高频词/表达（附中文义）`;
  } else if (mode === 'mnemonic') {
    userPrompt = `请为英文单词/短语 "${word}" 设计高效、好记、不尬的中文助记法${
      sentence ? `（它在原句中的用法：${sentence}）` : ''
    }。\n\n请按以下格式简明输出（总字数控制在 160 字以内）：\n1. 【词根词缀/构词拆解】：清晰拆分词根词缀或演变逻辑\n2. 【画面/谐音巧记】：一句直观生动、一眼就能记住的联想记忆法\n3. 【易混区分/高频搭配】：如有形近词一句话区分，否则给 1-2 个最实用搭配`;
  } else {
    userPrompt = `请结合下面这句话的语境，解释单词/短语 "${word}"：\n\n原句：${sentence || '（无原句）'}\n\n请按以下格式简明输出：\n1. 在本句中最贴切的中文释义（1句话）\n2. 词性、核心词根/助记或常见搭配\n3. 雅思/学术阅读中的常见同义替换（2-3个英文词）`;
  }

  const res = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    },
    25000
  );

  const text = res?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('AI 未返回有效内容，请检查模型名称或 API 配置。');
  }
  return text.trim();
}

app.whenReady().then(() => {
  ensureDataDir();

  ipcMain.handle('data:load', async () => {
    try {
      ensureDataDir();
      if (!fs.existsSync(DATA_FILE)) return null;
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      return JSON.parse(raw);
    } catch (err) {
      console.error('Failed to load data:', err);
      return null;
    }
  });

  ipcMain.handle('data:save', async (_event, payload) => {
    ensureDataDir();
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmp, DATA_FILE);
    return { ok: true, path: DATA_FILE };
  });

  ipcMain.handle('data:getPath', async () => DATA_FILE);

  ipcMain.handle('data:openFolder', async () => {
    ensureDataDir();
    await shell.openPath(DATA_DIR);
    return { ok: true };
  });

  ipcMain.handle('dict:lookup', async (_event, { word }) => {
    return await lookupWordOnline(word);
  });

  ipcMain.handle('dict:translate', async (_event, { text, aiConfig }) => {
    return await translateTextOnline(text, aiConfig);
  });

  ipcMain.handle('dict:similar', async (_event, { word }) => {
    return await findSimilarWordsOnline(word);
  });

  ipcMain.handle('import:url', async (_event, { url }) => {
    return await importArticleFromUrl(url);
  });

  ipcMain.handle('import:feed', async (_event, payload) => {
    return await fetchFeedArticles(payload || {});
  });

  ipcMain.handle('ai:explain', async (_event, payload) => {
    return await callAiExplain(payload);
  });

  ipcMain.handle('ai:test', async (_event, config) => {
    const start = Date.now();
    try {
      const tr = await translateTextWithAi('Knowledge grows through consistent reading.', config);
      if (!tr) {
        return { ok: false, message: '接口返回为空，请检查模型名称是否正确。' };
      }
      return {
        ok: true,
        latencyMs: Date.now() - start,
        message: `连接成功（${Date.now() - start}ms）· 试翻结果：${tr}`
      };
    } catch (err) {
      return {
        ok: false,
        message: `连接失败：${err?.message || '请检查 API 地址、Key 或模型名称'}`
      };
    }
  });

  ipcMain.handle('export:anki', async (_event, { content, defaultName }) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出 Anki 词库（TSV 格式）',
      defaultPath: path.join(DATA_DIR, defaultName || 'readfsrs-anki-deck.tsv'),
      filters: [{ name: 'Tab Separated Values', extensions: ['tsv', 'txt'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, '\uFEFF' + content, 'utf-8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('export:backup', async (_event, { content }) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出本地备份（JSON）',
      defaultPath: path.join(
        DATA_DIR,
        `readfsrs-backup-${new Date().toISOString().slice(0, 10)}.json`
      ),
      filters: [{ name: 'JSON File', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, content, 'utf-8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('import:backup', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '导入本地备份（JSON）',
      defaultPath: DATA_DIR,
      properties: ['openFile'],
      filters: [{ name: 'JSON File', extensions: ['json'] }]
    });
    if (canceled || !filePaths?.[0]) return { canceled: true };
    const raw = fs.readFileSync(filePaths[0], 'utf-8');
    return { canceled: false, data: JSON.parse(raw) };
  });

  ipcMain.handle('import:textFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '导入本地英文文章或论文（PDF / TXT / Markdown）',
      properties: ['openFile'],
      filters: [
        { name: 'PDF / Text Files', extensions: ['pdf', 'txt', 'md'] },
        { name: 'PDF Documents', extensions: ['pdf'] },
        { name: 'Text & Markdown', extensions: ['txt', 'md'] }
      ]
    });
    if (canceled || !filePaths?.[0]) return { canceled: true };
    const filePath = filePaths[0];
    const ext = path.extname(filePath).toLowerCase();
    const title = path.basename(filePath, ext);
    try {
      if (ext === '.pdf') {
        const content = await extractPdfText(filePath);
        if (!content.trim()) {
          return {
            canceled: false,
            error: '该 PDF 可能是纯扫描图片版，未提取到可选中文字。'
          };
        }
        return { canceled: false, title, content };
      }
      const content = fs.readFileSync(filePath, 'utf-8');
      return { canceled: false, title, content };
    } catch (err) {
      return {
        canceled: false,
        error: `读取文件失败：${err?.message || '未知错误'}`
      };
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
