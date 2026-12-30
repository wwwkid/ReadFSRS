import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  BookmarkPlus,
  Check,
  Languages,
  Minus,
  X,
  Lightbulb,
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  ClipboardPaste,
  Rss,
  ChevronDown,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import {
  AppSettings,
  Article,
  ArticleCategory,
  DictLookupResult,
  FeedArticleItem,
  FeedChannel,
  HomophoneMnemonic,
  PhraseItem,
  ReadingStatus,
  VocabItem
} from '../types';
import {
  findVocabMatch,
  normalizeKey,
  parseArticleToParagraphs
} from '../lib/tokenizer';
import {
  getMasteryLabel,
  getMasteryStatus,
  getRetrievabilityPercent
} from '../lib/fsrsEngine';
import { playTextAudio, stopAllAudio } from '../lib/speech';

interface ReaderViewProps {
  articles: Article[];
  vocab: VocabItem[];
  settings: AppSettings;
  onAddArticle: (article: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onDeleteArticle: (id: string) => void;
  onUpdateArticleStatus: (id: string, status: ReadingStatus) => void;
  onSaveVocab: (payload: {
    word: string;
    phonetic: string;
    zhMeaning: string;
    enDefinitions: string[];
    sentence: string;
    articleId?: string;
    articleTitle?: string;
    notes?: string;
    examTags?: string[];
    phrases?: PhraseItem[];
    etymologies?: string[];
    mnemonics?: HomophoneMnemonic[];
    aiMnemonic?: string;
    synonyms?: string[];
    ukAudio?: string;
    usAudio?: string;
  }) => void;
  onChangeFontSize: (size: number) => void;
  onChangeInspectorWidth: (width: number) => void;
  onChangeInspectorScale: (scale: number) => void;
  onToggleArticleList: (collapsed: boolean) => void;
  onNotify: (msg: string) => void;
}

const POS_SPLIT_REGEX =
  /\s*(?=(?:^|[；;\n])\s*(?:n|v|vt|vi|adj|adv|prep|conj|pron|art|num|int|aux|abbr|pl|det)\.\s)/gi;

function parseMeaningLines(raw: string): Array<{ pos: string; text: string }> {
  if (!raw || !raw.trim()) return [];
  const chunks = raw
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .flatMap((line) => line.split(POS_SPLIT_REGEX))
    .map((s) => s.replace(/^[；;]\s*/, '').trim())
    .filter(Boolean);

  return chunks.map((chunk) => {
    const m = chunk.match(
      /^((?:n|v|vt|vi|adj|adv|prep|conj|pron|art|num|int|aux|abbr|pl|det)\.)\s*(.*)$/i
    );
    if (m) {
      return { pos: m[1].toLowerCase(), text: m[2].trim() };
    }
    return { pos: '', text: chunk };
  });
}

const HIGHLIGHT_EXAMS = new Set(['IELTS', 'CET6', '考研', 'TOEFL', 'GRE']);

const CATEGORY_LABELS: Record<ArticleCategory | 'all', string> = {
  all: '全部',
  ielts: '雅思',
  paper: '论文',
  interview: '复试',
  exam: '校考',
  custom: '自定义'
};

export const ReaderView: React.FC<ReaderViewProps> = ({
  articles,
  vocab,
  settings,
  onAddArticle,
  onDeleteArticle,
  onUpdateArticleStatus,
  onSaveVocab,
  onChangeFontSize,
  onChangeInspectorWidth,
  onChangeInspectorScale,
  onToggleArticleList,
  onNotify
}) => {
  const [categoryFilter, setCategoryFilter] = useState<ArticleCategory | 'all'>('all');
  const [activeArticleId, setActiveArticleId] = useState<string>(
    articles[0]?.id || ''
  );

  // Collapsible reading-status accordion groups
  const [openGroups, setOpenGroups] = useState<Record<ReadingStatus, boolean>>({
    reading: true,
    unread: true,
    done: false
  });

  const articleListCollapsed = Boolean(settings.articleListCollapsed);
  const inspectorScale = settings.inspectorScale || 1.1;

  // Resizable right inspector width
  const [inspectorWidth, setInspectorWidth] = useState<number>(
    settings.inspectorWidth || 410
  );
  const [isDraggingWidth, setIsDraggingWidth] = useState(false);
  const widthRef = useRef(inspectorWidth);
  widthRef.current = inspectorWidth;

  useEffect(() => {
    if (settings.inspectorWidth && !isDraggingWidth) {
      setInspectorWidth(settings.inspectorWidth);
    }
  }, [settings.inspectorWidth, isDraggingWidth]);

  function startResizeInspector(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    setIsDraggingWidth(true);

    function onMove(ev: MouseEvent) {
      const delta = startX - ev.clientX;
      const next = Math.min(680, Math.max(320, startW + delta));
      setInspectorWidth(next);
    }

    function onUp() {
      setIsDraggingWidth(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onChangeInspectorWidth(widthRef.current);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // Selected word / phrase inspector state
  const [selectedWord, setSelectedWord] = useState<string>('');
  const [selectedSentence, setSelectedSentence] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<DictLookupResult | null>(null);
  const [editZh, setEditZh] = useState('');
  const [editPhonetic, setEditPhonetic] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSentence, setEditSentence] = useState('');

  // Sentence / selection / paragraph / English-def translation state
  const [sentenceTranslation, setSentenceTranslation] = useState<string>('');
  const [translatingSentence, setTranslatingSentence] = useState<boolean>(false);
  const [enDefsTranslation, setEnDefsTranslation] = useState<string>('');
  const [translatingEnDefs, setTranslatingEnDefs] = useState<boolean>(false);
  const [openParaBilingual, setOpenParaBilingual] = useState<Record<string, boolean>>({});
  const [translatingParas, setTranslatingParas] = useState<Record<string, boolean>>({});
  const [standaloneTranslation, setStandaloneTranslation] = useState<{
    english: string;
    chinese: string;
  } | null>(null);
  const [translationCache, setTranslationCache] = useState<Record<string, string>>({});

  // AI explain & AI mnemonic state
  const [aiLoading, setAiLoading] = useState<'word' | 'sentence' | 'mnemonic' | null>(null);
  const [aiOutput, setAiOutput] = useState<string>('');
  const [editAiMnemonic, setEditAiMnemonic] = useState<string>('');

  // Drag-selected phrase or sentence
  const [dragSelection, setDragSelection] = useState<{
    text: string;
    sentence: string;
    isLong: boolean;
  } | null>(null);

  // Add / Import article modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalTab, setModalTab] = useState<'feed' | 'manual' | 'url'>('feed');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ArticleCategory>('ielts');
  const [newSource, setNewSource] = useState('');
  const [newContent, setNewContent] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);

  // Live online feed state (12 topic channels + multi-topic mix + arXiv pagination)
  const [feedChannel, setFeedChannel] = useState<FeedChannel>('all_topics');
  const [feedQuery, setFeedQuery] = useState('');
  const [feedPage, setFeedPage] = useState(1);
  const [feedHasMore, setFeedHasMore] = useState(false);
  const [feedTotal, setFeedTotal] = useState<number | undefined>(undefined);
  const [feedItems, setFeedItems] = useState<FeedArticleItem[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [importingFeedId, setImportingFeedId] = useState<string | null>(null);

  const filteredArticles = useMemo(() => {
    if (categoryFilter === 'all') return articles;
    return articles.filter((a) => a.category === categoryFilter);
  }, [articles, categoryFilter]);

  const groupedArticles = useMemo(() => {
    const groups: Record<ReadingStatus, Article[]> = {
      reading: [],
      unread: [],
      done: []
    };
    for (const a of filteredArticles) {
      const st: ReadingStatus = a.readingStatus || 'unread';
      groups[st].push(a);
    }
    return groups;
  }, [filteredArticles]);

  const activeArticle = useMemo(() => {
    return (
      articles.find((a) => a.id === activeArticleId) ||
      filteredArticles[0] ||
      articles[0] ||
      null
    );
  }, [articles, filteredArticles, activeArticleId]);

  const vocabMap = useMemo(() => {
    const map = new Map<string, VocabItem>();
    for (const item of vocab) {
      map.set(item.normalized, item);
    }
    return map;
  }, [vocab]);

  const parsedParagraphs = useMemo(() => {
    if (!activeArticle) return [];
    return parseArticleToParagraphs(activeArticle.content);
  }, [activeArticle]);

  const activeVocabItem = useMemo(() => {
    if (!selectedWord) return undefined;
    return (
      vocabMap.get(normalizeKey(selectedWord)) ||
      findVocabMatch(selectedWord, vocabMap)
    );
  }, [selectedWord, vocabMap]);

  const articleStats = useMemo(() => {
    let totalWords = 0;
    const matchedKeys = new Set<string>();
    for (const p of parsedParagraphs) {
      for (const t of p.tokens) {
        if (t.isWord) {
          totalWords++;
          const m = findVocabMatch(t.text, vocabMap);
          if (m) matchedKeys.add(m.normalized);
        }
      }
    }
    return { totalWords, matchedCount: matchedKeys.size };
  }, [parsedParagraphs, vocabMap]);

  function clearWordSelection() {
    setSelectedWord('');
    setSelectedSentence('');
    setLookupResult(null);
    setEditZh('');
    setEditPhonetic('');
    setEditNotes('');
    setEditSentence('');
    setSentenceTranslation('');
    setEnDefsTranslation('');
    setStandaloneTranslation(null);
    setDragSelection(null);
    setAiOutput('');
    setEditAiMnemonic('');
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (showAddModal) {
          setShowAddModal(false);
        } else if (selectedWord || standaloneTranslation) {
          clearWordSelection();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddModal, selectedWord, standaloneTranslation]);

  async function inspectTerm(word: string, sentence: string) {
    const clean = word.trim();
    if (!clean) return;
    // Automatically move unread article into "reading" once the user starts clicking words
    if (activeArticle && (activeArticle.readingStatus || 'unread') === 'unread') {
      onUpdateArticleStatus(activeArticle.id, 'reading');
    }
    setDragSelection(null);
    setStandaloneTranslation(null);
    setSelectedWord(clean);
    setSelectedSentence(sentence);
    setEditSentence(sentence);
    setSentenceTranslation(sentence ? translationCache[sentence] || '' : '');
    setEnDefsTranslation('');
    setAiOutput('');

    const existing =
      vocabMap.get(normalizeKey(clean)) || findVocabMatch(clean, vocabMap);
    if (existing) {
      setEditZh(existing.zhMeaning);
      setEditPhonetic(existing.phonetic);
      setEditNotes(existing.notes || '');
      setEditAiMnemonic(existing.aiMnemonic || '');
      if (existing.sentence) {
        setEditSentence(sentence || existing.sentence);
      }
      setLookupResult({
        word: existing.word,
        phonetic: existing.phonetic,
        ukAudio: existing.ukAudio,
        usAudio: existing.usAudio,
        zhMeaning: existing.zhMeaning,
        enDefinitions: existing.enDefinitions,
        examTags: existing.examTags,
        phrases: existing.phrases,
        etymologies: existing.etymologies,
        mnemonics: existing.mnemonics,
        synonyms: existing.synonyms
      });
      // If an older saved word lacks rich Youdao phrases/mnemonics, fetch them quietly
      if (
        window.readFsrsApi &&
        !existing.phrases?.length &&
        !existing.etymologies?.length &&
        !existing.mnemonics?.length
      ) {
        window.readFsrsApi
          .lookupWord(existing.word)
          .then((fresh) => {
            setLookupResult((prev) =>
              prev && normalizeKey(prev.word) === normalizeKey(existing.word)
                ? {
                    ...fresh,
                    zhMeaning: existing.zhMeaning || fresh.zhMeaning,
                    phonetic: existing.phonetic || fresh.phonetic
                  }
                : prev
            );
          })
          .catch(() => {});
      }
      return;
    }

    setEditZh('');
    setEditPhonetic('');
    setEditNotes('');
    setEditAiMnemonic('');
    setLookupResult(null);
    setLookupLoading(true);

    try {
      let res: DictLookupResult | null = null;
      if (window.readFsrsApi) {
        res = await window.readFsrsApi.lookupWord(clean);
      }
      if (res) {
        setLookupResult(res);
        setEditZh(res.zhMeaning || '');
        setEditPhonetic(res.phonetic || '');
      }
    } catch {
      onNotify('在线查词超时，你可以直接手动输入释义');
    } finally {
      setLookupLoading(false);
    }
  }

  async function translateSentenceText(text: string, standalone = false) {
    const clean = text.trim();
    if (!clean) return;

    if (standalone) {
      setDragSelection(null);
      setStandaloneTranslation({
        english: clean,
        chinese: translationCache[clean] || ''
      });
    }

    if (translationCache[clean]) {
      if (!standalone) setSentenceTranslation(translationCache[clean]);
      return;
    }

    if (!window.readFsrsApi) return;
    setTranslatingSentence(true);
    try {
      const res = await window.readFsrsApi.translateText(clean, settings.ai);
      if (res.translation) {
        setTranslationCache((prev) => ({ ...prev, [clean]: res.translation }));
        if (standalone) {
          setStandaloneTranslation({ english: clean, chinese: res.translation });
        } else {
          setSentenceTranslation(res.translation);
        }
      } else {
        onNotify(res.error || '整句翻译暂未连通，可在设置中配置国内 AI 精翻或检查代理');
      }
    } catch {
      onNotify('整句翻译失败，请稍后重试');
    } finally {
      setTranslatingSentence(false);
    }
  }

  async function translateEnDefinitions() {
    const defs = lookupResult?.enDefinitions || [];
    if (defs.length === 0 || !window.readFsrsApi) return;
    const joined = defs.join('\n');
    if (translationCache[joined]) {
      setEnDefsTranslation(translationCache[joined]);
      return;
    }
    setTranslatingEnDefs(true);
    try {
      const res = await window.readFsrsApi.translateText(joined, settings.ai);
      if (res.translation) {
        setTranslationCache((prev) => ({ ...prev, [joined]: res.translation }));
        setEnDefsTranslation(res.translation);
      } else {
        onNotify(res.error || '英文释义翻译失败，请检查网络或 AI 配置');
      }
    } catch {
      onNotify('英文释义翻译失败');
    } finally {
      setTranslatingEnDefs(false);
    }
  }

  async function fetchParagraphTranslation(paraKey: string, paraText: string) {
    if (translationCache[paraText] || !window.readFsrsApi) return;
    setTranslatingParas((prev) => ({ ...prev, [paraKey]: true }));
    try {
      const res = await window.readFsrsApi.translateText(paraText, settings.ai);
      if (res.translation) {
        setTranslationCache((prev) => ({ ...prev, [paraText]: res.translation }));
      } else {
        onNotify(res.error || '段落翻译暂未连通，可配置国内 AI 精翻或点击重译');
      }
    } catch {
      onNotify('段落翻译失败，请稍后重试');
    } finally {
      setTranslatingParas((prev) => ({ ...prev, [paraKey]: false }));
    }
  }

  async function toggleParagraphBilingual(paraKey: string, paraText: string) {
    if (openParaBilingual[paraKey]) {
      setOpenParaBilingual((prev) => ({ ...prev, [paraKey]: false }));
      return;
    }
    setOpenParaBilingual((prev) => ({ ...prev, [paraKey]: true }));
    await fetchParagraphTranslation(paraKey, paraText);
  }

  async function toggleAllParagraphsBilingual() {
    if (!activeArticle || parsedParagraphs.length === 0) return;
    const allOpen = parsedParagraphs.every(
      (p) => openParaBilingual[`${activeArticle.id}:${p.paragraphIndex}`]
    );
    if (allOpen) {
      const next: Record<string, boolean> = { ...openParaBilingual };
      for (const p of parsedParagraphs) {
        next[`${activeArticle.id}:${p.paragraphIndex}`] = false;
      }
      setOpenParaBilingual(next);
      return;
    }
    // Open all paragraph panels first, then translate sequentially to avoid rate limits
    const nextOpen: Record<string, boolean> = { ...openParaBilingual };
    for (const p of parsedParagraphs) {
      nextOpen[`${activeArticle.id}:${p.paragraphIndex}`] = true;
    }
    setOpenParaBilingual(nextOpen);

    for (const p of parsedParagraphs) {
      const key = `${activeArticle.id}:${p.paragraphIndex}`;
      const text = p.sentences.join(' ');
      await fetchParagraphTranslation(key, text);
    }
  }

  function handleReaderCanvasClick(e: React.MouseEvent) {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }
    const target = e.target as HTMLElement;
    if (
      target.closest('.word-token') ||
      target.closest('.selection-bar') ||
      target.closest('.para-actions') ||
      target.closest('.para-zh-box') ||
      target.closest('button')
    ) {
      return;
    }
    if (selectedWord || standaloneTranslation || dragSelection) {
      clearWordSelection();
    }
  }

  function handleMouseUpInReader() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setDragSelection(null);
      return;
    }
    const text = sel.toString().trim().replace(/\s+/g, ' ');
    if (text.length < 3 || text.length > 1200 || !/[a-zA-Z]/.test(text)) {
      setDragSelection(null);
      return;
    }
    // Single word is handled by click
    if (!text.includes(' ')) {
      setDragSelection(null);
      return;
    }
    const anchorEl = sel.anchorNode?.parentElement;
    const paragraphEl = anchorEl?.closest('[data-paragraph-index]');
    let sentence = text;
    if (paragraphEl) {
      const pIdx = Number(paragraphEl.getAttribute('data-paragraph-index'));
      const para = parsedParagraphs[pIdx];
      if (para) {
        const hitSentence = para.sentences.find((s) =>
          s.toLowerCase().includes(text.toLowerCase().slice(0, 18))
        );
        if (hitSentence) sentence = hitSentence;
      }
    }
    setDragSelection({
      text,
      sentence,
      isLong: text.length > 55
    });
  }

  async function handleAiExplain(mode: 'word' | 'sentence' | 'mnemonic') {
    if (!window.readFsrsApi) return;
    if (!settings.ai.apiKey.trim()) {
      onNotify('请先在左侧「设置与备份」中填入 AI API Key（推荐免费智谱 GLM-4-Flash 或 DeepSeek）');
      return;
    }
    setAiLoading(mode);
    if (mode !== 'mnemonic') setAiOutput('');
    try {
      const result = await window.readFsrsApi.aiExplain({
        mode,
        word: selectedWord,
        sentence: editSentence || selectedSentence,
        config: settings.ai
      });
      if (mode === 'mnemonic') {
        setEditAiMnemonic(result);
        onNotify('AI 助记已生成，点击下方保存按钮即可同步到 FSRS 复习卡片');
      } else {
        setAiOutput(result);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI 请求失败');
    } finally {
      setAiLoading(null);
    }
  }

  function handleSaveCurrent() {
    if (!selectedWord.trim()) return;
    onSaveVocab({
      word: activeVocabItem ? activeVocabItem.word : selectedWord.trim(),
      phonetic: editPhonetic.trim(),
      zhMeaning: editZh.trim() || '（待补充释义）',
      enDefinitions: lookupResult?.enDefinitions || activeVocabItem?.enDefinitions || [],
      sentence: editSentence.trim() || selectedSentence,
      articleId: activeArticle?.id,
      articleTitle: activeArticle?.title,
      notes: editNotes.trim(),
      examTags: lookupResult?.examTags || activeVocabItem?.examTags,
      phrases: lookupResult?.phrases || activeVocabItem?.phrases,
      etymologies: lookupResult?.etymologies || activeVocabItem?.etymologies,
      mnemonics: lookupResult?.mnemonics || activeVocabItem?.mnemonics,
      aiMnemonic: editAiMnemonic.trim() || activeVocabItem?.aiMnemonic,
      synonyms: lookupResult?.synonyms || activeVocabItem?.synonyms,
      ukAudio: lookupResult?.ukAudio || activeVocabItem?.ukAudio,
      usAudio: lookupResult?.usAudio || activeVocabItem?.usAudio
    });
    onNotify(
      activeVocabItem
        ? `已更新「${activeVocabItem.word}」`
        : `已加入生词本并纳入 FSRS 排期：「${selectedWord.trim()}」`
    );
  }

  function handleSavePhrase(p: PhraseItem) {
    onSaveVocab({
      word: p.phrase,
      phonetic: '',
      zhMeaning: p.meaning,
      enDefinitions: [],
      sentence: editSentence.trim() || selectedSentence || p.phrase,
      articleId: activeArticle?.id,
      articleTitle: activeArticle?.title,
      notes: `来自单词 ${selectedWord} 的高频词组搭配`
    });
    onNotify(`已将词组「${p.phrase}」加入 FSRS 生词本`);
  }

  async function handleImportLocalFile() {
    if (!window.readFsrsApi) return;
    const res = await window.readFsrsApi.importTextFile();
    if (res.canceled) return;
    if (res.error) {
      onNotify(res.error);
      return;
    }
    if (res.content) {
      setNewTitle(res.title || '导入文章');
      setNewContent(res.content);
      setModalTab('manual');
      setShowAddModal(true);
    }
  }

  async function handlePasteClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        onNotify('剪贴板里暂时没有文字');
        return;
      }
      setNewContent(clip.trim());
      if (!newTitle.trim()) {
        const firstLine = clip.trim().split(/\r?\n/)[0].slice(0, 60);
        setNewTitle(firstLine || '剪贴板导入文章');
      }
      onNotify('已从剪贴板填入正文');
    } catch {
      onNotify('无法读取剪贴板，请直接在框内按 Ctrl+V 粘贴');
    }
  }

  async function handleFetchUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!window.readFsrsApi || !urlInput.trim()) return;
    setFetchingUrl(true);
    try {
      const res = await window.readFsrsApi.importFromUrl(urlInput.trim());
      if (!res.ok || !res.content) {
        onNotify(res.error || '未能提取到英文正文');
        return;
      }
      setNewTitle(res.title || '网页文章');
      setNewSource(res.source || urlInput.trim());
      setNewContent(res.content);
      setNewCategory(/arxiv\.org/i.test(urlInput) ? 'paper' : 'ielts');
      setModalTab('manual');
      onNotify('抓取成功！确认标题和分类后点击「保存并开始阅读」');
    } finally {
      setFetchingUrl(false);
    }
  }

  async function loadOnlineFeed(
    channel: FeedChannel = feedChannel,
    query = feedQuery,
    page = 1,
    append = false
  ) {
    if (!window.readFsrsApi) return;
    setLoadingFeed(true);
    try {
      const res = await window.readFsrsApi.fetchFeedArticles({
        channel,
        query: query.trim() || undefined,
        page
      });
      if (!res.ok) {
        onNotify(res.error || '联网拉取文章失败');
      }
      setFeedPage(page);
      setFeedHasMore(Boolean(res.hasMore));
      setFeedTotal(res.total);
      setFeedItems((prev) => (append ? [...prev, ...(res.items || [])] : res.items || []));
    } finally {
      setLoadingFeed(false);
    }
  }

  async function handleImportFeedItem(item: FeedArticleItem) {
    setImportingFeedId(item.id);
    try {
      let content = item.summary;
      if (!item.fullTextReady && item.link && window.readFsrsApi) {
        const fetched = await window.readFsrsApi.importFromUrl(item.link);
        if (fetched.ok && fetched.content && fetched.content.length > item.summary.length) {
          content = fetched.content;
        }
      }
      onAddArticle({
        title: item.title,
        category: item.category,
        readingStatus: 'unread',
        source: `${item.source}${item.published ? ` · ${item.published}` : ''}`,
        content
      });
      onNotify(`已导入到「未读」：${item.title.slice(0, 36)}`);
    } finally {
      setImportingFeedId(null);
    }
  }

  function handleCreateArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      onNotify('请填写文章标题和英文正文');
      return;
    }
    onAddArticle({
      title: newTitle.trim(),
      category: newCategory,
      readingStatus: 'unread',
      source: newSource.trim() || undefined,
      content: newContent.trim()
    });
    setNewTitle('');
    setNewSource('');
    setNewContent('');
    setShowAddModal(false);
    onNotify('文章已添加，点击任意单词即可查词并收集');
  }

  const audioUrl =
    settings.accent === 'uk' ? lookupResult?.ukAudio : lookupResult?.usAudio;

  return (
    <div className="reader-layout">
      {/* Left: Collapsible Article List */}
      {!articleListCollapsed && (
        <aside className="article-list-pane">
          <div className="pane-header">
            <div className="pane-header-top">
              <h2 className="pane-title">阅读文章 ({filteredArticles.length})</h2>
              <div className="row-gap">
                <button
                  className="btn btn-sm btn-icon"
                  title="导入本地 PDF / TXT / MD"
                  onClick={handleImportLocalFile}
                >
                  <FileUp size={14} />
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setModalTab('feed');
                    setShowAddModal(true);
                    if (feedItems.length === 0) {
                      loadOnlineFeed(feedChannel, feedQuery, 1, false);
                    }
                  }}
                >
                  <Plus size={14} />
                  导入
                </button>
                <button
                  className="btn btn-sm btn-icon"
                  title="收起文章列表"
                  onClick={() => onToggleArticleList(true)}
                >
                  <PanelLeftClose size={14} />
                </button>
              </div>
            </div>
            <div className="category-pills">
              {(Object.keys(CATEGORY_LABELS) as Array<ArticleCategory | 'all'>).map(
                (cat) => (
                  <button
                    key={cat}
                    className={`pill-btn ${categoryFilter === cat ? 'active' : ''}`}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="article-list">
            {(
              [
                ['reading', '正在读', 'var(--accent)'],
                ['unread', '未读', 'var(--text-muted)'],
                ['done', '已读', '#16a34a']
              ] as Array<[ReadingStatus, string, string]>
            ).map(([statusKey, label, dotColor]) => {
              const list = groupedArticles[statusKey];
              const isOpen = openGroups[statusKey];
              return (
                <div key={statusKey} className="status-group">
                  <button
                    type="button"
                    className="status-group-header"
                    onClick={() =>
                      setOpenGroups((prev) => ({
                        ...prev,
                        [statusKey]: !prev[statusKey]
                      }))
                    }
                  >
                    <span className="row-gap" style={{ gap: 6 }}>
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      <span
                        className="dot"
                        style={{ background: dotColor }}
                      />
                      <span>{label}</span>
                    </span>
                    <span className="status-group-count">{list.length}</span>
                  </button>

                  {isOpen && list.length > 0 && (
                    <div className="status-group-items">
                      {list.map((art) => (
                        <div
                          key={art.id}
                          className={`article-card ${
                            activeArticle?.id === art.id ? 'active' : ''
                          }`}
                          onClick={() => {
                            setActiveArticleId(art.id);
                            setDragSelection(null);
                          }}
                        >
                          <div className="article-card-title">{art.title}</div>
                          <div className="article-card-meta">
                            <span>{CATEGORY_LABELS[art.category]}</span>
                            <span>{art.content.split(/\s+/).length} 词</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredArticles.length === 0 && (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                该分类下暂无文章，点击右上角「导入」联网拉取或粘贴一篇英文阅读吧。
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Center: Interactive Reading Canvas */}
      <section className="reader-canvas-pane">
        <div className="reader-toolbar">
          <div className="row-gap">
            {articleListCollapsed && (
              <button
                className="btn btn-sm btn-soft"
                title="展开文章列表"
                onClick={() => onToggleArticleList(false)}
              >
                <PanelLeftOpen size={14} />
                文章 ({articles.length})
              </button>
            )}
            <div className="reader-legend">
              <span className="legend-dot"><span className="dot dot-new" />新词</span>
              <span className="legend-dot"><span className="dot dot-learning" />学习中</span>
              <span className="legend-dot"><span className="dot dot-review" />巩固中</span>
              <span className="legend-dot"><span className="dot dot-mastered" />已掌握</span>
            </div>
          </div>
          <div className="row-gap">
            {activeArticle && (
              <button
                className="btn btn-sm btn-soft"
                title="一键展开或收起全文段落双语对照"
                onClick={toggleAllParagraphsBilingual}
              >
                <Languages size={13} />
                {settings.ai.useForTranslation !== false && settings.ai.apiKey.trim()
                  ? '全文 AI 精翻'
                  : '全文双语'}
              </button>
            )}
            <button
              className="btn btn-sm btn-icon"
              title="缩小正文字号"
              onClick={() => onChangeFontSize(Math.max(14, settings.fontSize - 1))}
            >
              <Minus size={13} />
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {settings.fontSize}px
            </span>
            <button
              className="btn btn-sm btn-icon"
              title="放大正文字号"
              onClick={() => onChangeFontSize(Math.min(26, settings.fontSize + 1))}
            >
              <Plus size={13} />
            </button>
            {activeArticle && (
              <button
                className="btn btn-sm btn-danger"
                title="删除当前文章"
                onClick={() => {
                  if (confirm(`确定删除文章「${activeArticle.title}」吗？已收录的生词不会被删除。`)) {
                    onDeleteArticle(activeArticle.id);
                  }
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <div
          className="reader-scroll"
          onMouseUp={handleMouseUpInReader}
          onClick={handleReaderCanvasClick}
        >
          {activeArticle ? (
            <div className="reader-article-wrap">
              <h1 className="reader-article-title">{activeArticle.title}</h1>
              <div
                className="reader-article-sub"
                style={{ justifyContent: 'space-between' }}
              >
                <div className="row-gap" style={{ gap: 12 }}>
                  <span>分类：{CATEGORY_LABELS[activeArticle.category]}</span>
                  {activeArticle.source && <span>来源：{activeArticle.source}</span>}
                  <span>总词数：{articleStats.totalWords}</span>
                  <span>已收录生词：{articleStats.matchedCount}</span>
                </div>

                <div className="reading-status-bar" title="切换当前文章的阅读进度">
                  {(
                    [
                      ['unread', '未读'],
                      ['reading', '正在读'],
                      ['done', '已读 ✓']
                    ] as Array<[ReadingStatus, string]>
                  ).map(([st, label]) => {
                    const currentSt = activeArticle.readingStatus || 'unread';
                    return (
                      <button
                        key={st}
                        type="button"
                        className={`reading-status-btn ${
                          currentSt === st ? `active ${st}` : ''
                        }`}
                        onClick={() => {
                          onUpdateArticleStatus(activeArticle.id, st);
                          if (st === 'done') {
                            onNotify('已标记为「已读」，可在左侧「已读」分组随时查看');
                          }
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {parsedParagraphs.map((para) => {
                const paraKey = `${activeArticle.id}:${para.paragraphIndex}`;
                const paraText = para.sentences.join(' ');
                const isBilingualOpen = Boolean(openParaBilingual[paraKey]);
                const isTranslatingThis = Boolean(translatingParas[paraKey]);
                const cachedZh = translationCache[paraText];

                return (
                  <div key={para.paragraphIndex} className="para-block">
                    <p
                      data-paragraph-index={para.paragraphIndex}
                      className="reader-paragraph"
                      style={{ fontSize: `${settings.fontSize}px` }}
                    >
                      {para.tokens.map((tok, idx) => {
                        if (!tok.isWord) {
                          return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
                        }
                        const matched = findVocabMatch(tok.text, vocabMap);
                        const status = matched ? getMasteryStatus(matched) : null;
                        const isSelected =
                          selectedWord &&
                          normalizeKey(selectedWord) === tok.normalized;

                        return (
                          <span
                            key={idx}
                            className={`word-token ${status ? `status-${status}` : ''} ${
                              isSelected ? 'selected' : ''
                            }`}
                            title={
                              matched
                                ? `${matched.word}: ${matched.zhMeaning}`
                                : '点击查词并收录'
                            }
                            onClick={() =>
                              inspectTerm(tok.text, para.sentences[tok.sentenceIndex] || '')
                            }
                          >
                            {tok.text}
                          </span>
                        );
                      })}
                    </p>

                    <div className={`para-actions ${isBilingualOpen ? 'active' : ''}`}>
                      <button
                        type="button"
                        className={`btn btn-sm ${isBilingualOpen ? 'btn-soft' : ''}`}
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => toggleParagraphBilingual(paraKey, paraText)}
                      >
                        <Languages size={12} />
                        {isBilingualOpen ? '收起本段译文' : '本段双语对照'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() =>
                          playTextAudio(paraText, {
                            accent: settings.accent,
                            rate: settings.speechRate
                          })
                        }
                      >
                        <Volume2 size={12} />
                        朗读本段
                      </button>
                    </div>

                    {isBilingualOpen && (
                      <div className="para-zh-box">
                        {isTranslatingThis ? (
                          '正在翻译本段...'
                        ) : cachedZh ? (
                          cachedZh
                        ) : (
                          <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                            <span>翻译暂时未连通</span>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => fetchParagraphTranslation(paraKey, paraText)}
                            >
                              重新翻译
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {dragSelection && (
                <div className="selection-bar">
                  <div className="selection-pill">
                    <span>
                      {dragSelection.isLong ? '已选句子：' : '已选词组：'}
                      <strong>
                        {dragSelection.text.length > 42
                          ? `${dragSelection.text.slice(0, 42)}...`
                          : dragSelection.text}
                      </strong>
                    </span>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => translateSentenceText(dragSelection.text, true)}
                    >
                      <Languages size={13} />
                      翻译整句
                    </button>
                    {!dragSelection.isLong && (
                      <button
                        className="btn btn-sm"
                        onClick={() =>
                          inspectTerm(dragSelection.text, dragSelection.sentence)
                        }
                      >
                        查词组并收录
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      title="朗读选中内容"
                      onClick={() =>
                        playTextAudio(dragSelection.text, {
                          accent: settings.accent,
                          rate: settings.speechRate
                        })
                      }
                    >
                      <Volume2 size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="inspector-empty">
              <BookOpen size={36} />
              <div>还没有阅读文章，点击左侧「新建」粘贴你的第一篇英文文章吧。</div>
            </div>
          )}
        </div>
      </section>

      {/* Draggable Divider */}
      <div
        className={`resize-handle ${isDraggingWidth ? 'dragging' : ''}`}
        title="按住左右拖动调整右侧栏宽度"
        onMouseDown={startResizeInspector}
      />

      {/* Right: Word Inspector & Save Panel */}
      <aside className="inspector-pane" style={{ width: `${inspectorWidth}px` }}>
        <div className="inspector-topbar">
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
            查词与精读面板
          </span>
          <div className="row-gap" style={{ gap: 5 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>缩放</span>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              title="缩小右侧面板整体比例"
              onClick={() =>
                onChangeInspectorScale(
                  Math.max(0.9, +(inspectorScale - 0.05).toFixed(2))
                )
              }
            >
              <Minus size={12} />
            </button>
            <span style={{ fontSize: 11, fontWeight: 600, minWidth: 36, textAlign: 'center' }}>
              {Math.round(inspectorScale * 100)}%
            </span>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              title="放大右侧面板整体比例"
              onClick={() =>
                onChangeInspectorScale(
                  Math.min(1.5, +(inspectorScale + 0.05).toFixed(2))
                )
              }
            >
              <Plus size={12} />
            </button>
            {(selectedWord || standaloneTranslation) && (
              <button
                type="button"
                className="btn btn-sm btn-icon"
                title="取消选中 (Esc)"
                onClick={clearWordSelection}
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {standaloneTranslation ? (
          <div
            className="inspector-body"
            style={{ zoom: inspectorScale } as React.CSSProperties}
          >
            <div className="word-head">
              <div className="word-big" style={{ fontSize: 19 }}>
                整句 / 选区翻译
              </div>
              <button
                className="btn btn-sm btn-icon"
                title="关闭并返回单词面板"
                onClick={() => setStandaloneTranslation(null)}
              >
                <X size={14} />
              </button>
            </div>

            <div className="sentence-box">{standaloneTranslation.english}</div>

            <div className="row-gap">
              <button
                className="btn btn-sm btn-soft"
                onClick={() =>
                  playTextAudio(standaloneTranslation.english, {
                    accent: settings.accent,
                    rate: 1.0
                  })
                }
              >
                <Volume2 size={14} />
                朗读 1.0x
              </button>
              <button
                className="btn btn-sm"
                onClick={() =>
                  playTextAudio(standaloneTranslation.english, {
                    accent: settings.accent,
                    rate: 0.75
                  })
                }
              >
                <Volume2 size={14} />
                慢速 0.75x
              </button>
              <button
                className="btn btn-sm"
                onClick={() => stopAllAudio()}
              >
                停止
              </button>
            </div>

            <div>
              <div className="field-label">
                <span>中文翻译（免费直连）</span>
              </div>
              <div className="translation-box">
                {translatingSentence
                  ? '正在翻译整句...'
                  : standaloneTranslation.chinese || '翻译失败，请重试'}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div className="field-label">
                <span>AI 拆解长难句（可选）</span>
              </div>
              <button
                className="btn btn-sm"
                disabled={aiLoading !== null}
                onClick={async () => {
                  if (!window.readFsrsApi) return;
                  if (!settings.ai.apiKey.trim()) {
                    onNotify('请先在左侧「设置」中填入 AI API Key');
                    return;
                  }
                  setAiLoading('sentence');
                  setAiOutput('');
                  try {
                    const res = await window.readFsrsApi.aiExplain({
                      mode: 'sentence',
                      sentence: standaloneTranslation.english,
                      config: settings.ai
                    });
                    setAiOutput(res);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'AI 请求失败');
                  } finally {
                    setAiLoading(null);
                  }
                }}
              >
                <Sparkles size={13} />
                {aiLoading === 'sentence' ? '拆解中...' : 'AI 语法结构拆解'}
              </button>
              {aiOutput && (
                <div className="ai-box" style={{ marginTop: 10 }}>
                  {aiOutput}
                </div>
              )}
            </div>
          </div>
        ) : selectedWord ? (
          <div
            className="inspector-body"
            style={{ zoom: inspectorScale } as React.CSSProperties}
          >
            <div className="word-head">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="word-big">{selectedWord}</div>
                {editPhonetic && <div className="phonetic-text">{editPhonetic}</div>}
                {lookupResult?.examTags && lookupResult.examTags.length > 0 && (
                  <div className="exam-tags-row">
                    {lookupResult.examTags.map((tag) => (
                      <span
                        key={tag}
                        className={`exam-tag ${HIGHLIGHT_EXAMS.has(tag) ? 'highlight' : ''}`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {editZh && (
                  <div className="word-zh-hero">
                    {parseMeaningLines(editZh).map((line, i) => (
                      <div key={i} className="zh-meaning-line">
                        {line.pos && <span className="pos-tag">{line.pos}</span>}
                        <span className="zh-meaning-text">{line.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {activeVocabItem && (
                <span className={`status-badge ${getMasteryStatus(activeVocabItem)}`}>
                  {getMasteryLabel(getMasteryStatus(activeVocabItem))}
                  {(() => {
                    const r = getRetrievabilityPercent(
                      activeVocabItem,
                      settings.targetRetention
                    );
                    return r !== null ? ` · ${r}%` : '';
                  })()}
                </span>
              )}
            </div>

            <div className="row-gap">
              <button
                className="btn btn-sm btn-soft"
                onClick={() =>
                  playTextAudio(selectedWord, {
                    accent: settings.accent,
                    rate: 1.0,
                    audioUrl
                  })
                }
              >
                <Volume2 size={14} />
                {settings.accent === 'uk' ? '英音' : '美音'} 1.0x
              </button>
              <button
                className="btn btn-sm"
                onClick={() =>
                  playTextAudio(selectedWord, {
                    accent: settings.accent,
                    rate: 0.75,
                    audioUrl
                  })
                }
              >
                <Volume2 size={14} />
                慢速 0.75x
              </button>
              <button
                className="btn btn-sm"
                onClick={() =>
                  playTextAudio(editSentence || selectedSentence, {
                    accent: settings.accent,
                    rate: settings.speechRate
                  })
                }
              >
                朗读原句
              </button>
              <button
                className="btn btn-sm btn-icon"
                title="停止朗读"
                onClick={() => stopAllAudio()}
              >
                <X size={13} />
              </button>
            </div>

            {lookupLoading && (
              <div style={{ fontSize: 12, color: 'var(--accent)' }}>
                正在查询词典释义与发音...
              </div>
            )}

            {!lookupLoading && lookupResult?.offline && !editZh && (
              <div style={{ fontSize: 12, color: 'var(--danger)' }}>
                在线词典暂时未连通，可直接手动输入释义，或检查网络后重查。
              </div>
            )}

            {lookupResult?.enDefinitions && lookupResult.enDefinitions.length > 0 && (
              <div>
                <div className="field-label">
                  <span>英文释义</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    disabled={translatingEnDefs}
                    onClick={translateEnDefinitions}
                  >
                    <Languages size={12} />
                    {translatingEnDefs ? '翻译中...' : '翻译英文释义'}
                  </button>
                </div>
                <ul className="en-def-list">
                  {lookupResult.enDefinitions.map((def, i) => (
                    <li key={i}>{def}</li>
                  ))}
                </ul>
                {enDefsTranslation && (
                  <div className="translation-box" style={{ whiteSpace: 'pre-line' }}>
                    {enDefsTranslation}
                  </div>
                )}
              </div>
            )}

            {/* Free Mnemonics & Etymology + AI Mnemonic */}
            <div>
              <div className="field-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Lightbulb size={13} color="#d97706" />
                  助记与词根词源
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  disabled={aiLoading !== null}
                  onClick={() => handleAiExplain('mnemonic')}
                >
                  <Sparkles size={12} />
                  {aiLoading === 'mnemonic' ? 'AI 生成助记中...' : 'AI 助记'}
                </button>
              </div>

              {editAiMnemonic && (
                <div className="ai-box" style={{ marginBottom: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 4,
                      fontSize: 11,
                      fontWeight: 700,
                      opacity: 0.85
                    }}
                  >
                    <span>AI 专属助记（保存生词时自动同步到复习卡片）</span>
                  </div>
                  {editAiMnemonic}
                </div>
              )}

              {((lookupResult?.mnemonics && lookupResult.mnemonics.length > 0) ||
                (lookupResult?.etymologies && lookupResult.etymologies.length > 0)) ? (
                <div className="mnemonic-card">
                  {lookupResult?.mnemonics?.map((m, idx) => (
                    <div key={`mn-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {m.segments.length > 0 && (
                        <div className="mnemonic-segments">
                          {m.segments.map((seg, sIdx) => (
                            <React.Fragment key={sIdx}>
                              {sIdx > 0 && <span style={{ color: '#d97706' }}>+</span>}
                              <span className="mnemonic-seg">
                                <strong>{seg.letters}</strong>
                                <span>({seg.association})</span>
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                      {m.story && <div>{m.story}</div>}
                    </div>
                  ))}
                  {lookupResult?.etymologies?.map((et, idx) => (
                    <div
                      key={`et-${idx}`}
                      style={{
                        borderTop:
                          idx === 0 && !lookupResult?.mnemonics?.length
                            ? 'none'
                            : '1px dashed #fcd34d',
                        paddingTop:
                          idx === 0 && !lookupResult?.mnemonics?.length ? 0 : 6
                      }}
                    >
                      {et}
                    </div>
                  ))}
                </div>
              ) : (
                !editAiMnemonic && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    词典暂未收录该词助记，可点右上角「AI 助记」一键生成词根与形象记忆法。
                  </div>
                )
              )}
            </div>

            {/* Common Phrases / Collocations */}
            {lookupResult?.phrases && lookupResult.phrases.length > 0 && (
              <div>
                <div className="field-label">
                  <span>高频词组与搭配（点 + 直接收录进生词本）</span>
                </div>
                <div className="phrase-list">
                  {lookupResult.phrases.map((p, idx) => {
                    const alreadySaved = vocabMap.has(normalizeKey(p.phrase));
                    return (
                      <div key={idx} className="phrase-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="phrase-en">{p.phrase}</div>
                          <div className="phrase-zh">{p.meaning}</div>
                        </div>
                        <div className="row-gap" style={{ flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-icon"
                            title="朗读词组"
                            onClick={() =>
                              playTextAudio(p.phrase, {
                                accent: settings.accent,
                                rate: settings.speechRate
                              })
                            }
                          >
                            <Volume2 size={12} />
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${alreadySaved ? '' : 'btn-soft'}`}
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => handleSavePhrase(p)}
                          >
                            {alreadySaved ? '已收' : '+ 收录'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Related Words & Synonyms */}
            {lookupResult?.relatedWords && lookupResult.relatedWords.length > 0 && (
              <div>
                <div className="field-label">
                  <span>同根词族（点击可跳转查词）</span>
                </div>
                <div className="chip-list">
                  {lookupResult.relatedWords.map((rw, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="word-chip"
                      title={rw.meaning}
                      onClick={() => inspectTerm(rw.word, editSentence || selectedSentence)}
                    >
                      {rw.pos && (
                        <span style={{ color: 'var(--text-muted)', marginRight: 4, fontSize: 11 }}>
                          {rw.pos}
                        </span>
                      )}
                      <strong>{rw.word}</strong>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {lookupResult?.synonyms && lookupResult.synonyms.length > 0 && (
              <div>
                <div className="field-label">
                  <span>常见同义替换（雅思阅读高频）</span>
                </div>
                <div className="chip-list">
                  {lookupResult.synonyms.map((syn, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="word-chip"
                      onClick={() => inspectTerm(syn, editSentence || selectedSentence)}
                    >
                      {syn}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="field-label">
                <span>自动抓取的原句语境</span>
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  disabled={translatingSentence || !(editSentence || selectedSentence)}
                  onClick={() =>
                    translateSentenceText(editSentence || selectedSentence, false)
                  }
                >
                  <Languages size={12} />
                  {translatingSentence ? '翻译中...' : '翻译整句'}
                </button>
              </div>
              <textarea
                className="text-area"
                rows={3}
                value={editSentence}
                onChange={(e) => {
                  setEditSentence(e.target.value);
                  setSentenceTranslation('');
                }}
              />
              {sentenceTranslation && (
                <div className="translation-box">{sentenceTranslation}</div>
              )}
            </div>

            <div>
              <div className="field-label">
                <span>中文释义（可结合语境自由修改）</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  disabled={lookupLoading}
                  onClick={async () => {
                    if (!window.readFsrsApi || !selectedWord) return;
                    setLookupLoading(true);
                    try {
                      const res = await window.readFsrsApi.lookupWord(selectedWord);
                      setLookupResult(res);
                      if (res.zhMeaning) setEditZh(res.zhMeaning);
                      if (res.phonetic) setEditPhonetic(res.phonetic);
                    } finally {
                      setLookupLoading(false);
                    }
                  }}
                >
                  重新查词
                </button>
              </div>
              <textarea
                className="text-area"
                rows={2}
                value={editZh}
                onChange={(e) => setEditZh(e.target.value)}
                placeholder="输入最贴合当前文章的中文意思..."
              />
            </div>

            <div>
              <div className="field-label">
                <span>个人备注 / 同义替换（可选）</span>
              </div>
              <input
                className="text-input"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="例如：雅思阅读同义替换 = reduce / alleviate"
              />
            </div>

            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 14px' }}
              onClick={handleSaveCurrent}
            >
              {activeVocabItem ? <Check size={16} /> : <BookmarkPlus size={16} />}
              {activeVocabItem ? '更新生词信息' : '加入生词本（进入 FSRS 记忆曲线）'}
            </button>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div className="field-label">
                <span>AI 语境助教（可选）</span>
              </div>
              <div className="row-gap">
                <button
                  className="btn btn-sm"
                  disabled={aiLoading !== null}
                  onClick={() => handleAiExplain('word')}
                >
                  <Sparkles size={13} />
                  {aiLoading === 'word' ? '解析中...' : 'AI 语境词义 + 同义替换'}
                </button>
                <button
                  className="btn btn-sm"
                  disabled={aiLoading !== null}
                  onClick={() => handleAiExplain('sentence')}
                >
                  <Languages size={13} />
                  {aiLoading === 'sentence' ? '拆解中...' : 'AI 拆解长难句'}
                </button>
              </div>
              {aiOutput && (
                <div className="ai-box" style={{ marginTop: 10 }}>
                  {aiOutput}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="inspector-empty">
            <BookOpen size={34} strokeWidth={1.6} />
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              点击文章中任意不认识的单词
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.6 }}>
              自动查中英释义 + 英/美发音 + 抓取当前原句语境。<br />
              也可以用鼠标<strong>拖选词组</strong>直接收录。<br />
              收录后会自动加入真正的 <strong>FSRS 遗忘曲线</strong>复习队列。
            </div>
          </div>
        )}
      </aside>

      {/* Add / Import Article Modal */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="pane-header-top">
              <h3 style={{ margin: 0, fontSize: 17 }}>导入 / 添加阅读文章</h3>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setShowAddModal(false)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="mode-tabs" style={{ alignSelf: 'flex-start' }}>
              <button
                type="button"
                className={`mode-tab ${modalTab === 'feed' ? 'active' : ''}`}
                onClick={() => {
                  setModalTab('feed');
                  if (feedItems.length === 0) {
                    loadOnlineFeed(feedChannel, feedQuery, 1, false);
                  }
                }}
              >
                <Rss size={14} />
                联网拉取新文章（外刊 / arXiv）
              </button>
              <button
                type="button"
                className={`mode-tab ${modalTab === 'manual' ? 'active' : ''}`}
                onClick={() => setModalTab('manual')}
              >
                <FileUp size={14} />
                本地 PDF·TXT / 粘贴
              </button>
              <button
                type="button"
                className={`mode-tab ${modalTab === 'url' ? 'active' : ''}`}
                onClick={() => setModalTab('url')}
              >
                <Globe size={14} />
                指定网址抓取
              </button>
            </div>

            {modalTab === 'feed' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="row-gap" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div className="category-pills" style={{ flex: 1 }}>
                    {(
                      [
                        ['all_topics', '综合全话题（推荐）'],
                        ['guardian_environment', '环境生态'],
                        ['guardian_society', '社会政策'],
                        ['guardian_culture', '文化历史'],
                        ['guardian_business', '商业经济'],
                        ['guardian_education', '教育语言'],
                        ['sciencedaily_psych', '心理脑科学'],
                        ['bbc_health', '健康医学'],
                        ['bbc_world', '国际人文'],
                        ['guardian_science', '科学探索'],
                        ['guardian_tech', '科技数字'],
                        ['sciencedaily_ai', 'AI 科技'],
                        ['arxiv_ai', 'arXiv 论文（无限翻页）']
                      ] as Array<[FeedChannel, string]>
                    ).map(([ch, label]) => (
                      <button
                        key={ch}
                        type="button"
                        className={`pill-btn ${feedChannel === ch ? 'active' : ''}`}
                        onClick={() => {
                          setFeedChannel(ch);
                          loadOnlineFeed(ch, feedQuery, 1, false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flexShrink: 0 }}
                    disabled={loadingFeed}
                    onClick={() => loadOnlineFeed(feedChannel, feedQuery, 1, false)}
                  >
                    <RefreshCw size={13} />
                    {loadingFeed ? '拉取中...' : '刷新'}
                  </button>
                </div>

                <form
                  className="row-gap"
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadOnlineFeed(feedChannel, feedQuery, 1, false);
                  }}
                >
                  <input
                    className="text-input"
                    style={{ flex: 1 }}
                    value={feedQuery}
                    onChange={(e) => setFeedQuery(e.target.value)}
                    placeholder={
                      feedChannel === 'arxiv_ai'
                        ? '搜 arXiv 最新论文关键词（如 transformer / diffusion / agent），留空拉取最新'
                        : '按英文关键词筛选当前频道文章（如 climate / sleep / education / AI），留空看全部'
                    }
                  />
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary"
                    disabled={loadingFeed}
                  >
                    搜索
                  </button>
                  {feedQuery && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setFeedQuery('');
                        loadOnlineFeed(feedChannel, '', 1, false);
                      }}
                    >
                      清空
                    </button>
                  )}
                </form>

                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--text-muted)',
                    display: 'flex',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>
                    已加载 {feedItems.length} 篇
                    {typeof feedTotal === 'number' ? ` / 当前频道共 ${feedTotal} 篇可翻看` : '（支持无限翻页）'}
                  </span>
                  <span>来源涵盖 The Guardian · BBC · ScienceDaily · arXiv</span>
                </div>

                <div className="library-list">
                  {loadingFeed && feedItems.length === 0 && (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                      正在联网拉取多话题英文外刊 / 论文列表...
                    </div>
                  )}
                  {!loadingFeed && feedItems.length === 0 && (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                      当前筛选下没有匹配文章，试试清空关键词或切换其他话题频道。
                    </div>
                  )}
                  {feedItems.map((item) => {
                    const already = articles.some((a) => a.title === item.title);
                    const isImporting = importingFeedId === item.id;
                    return (
                      <div key={item.id} className="library-item" style={{ alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.4 }}>
                            {item.title}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: 'var(--text-secondary)',
                              marginTop: 4,
                              lineHeight: 1.45
                            }}
                          >
                            {item.summary.length > 130
                              ? `${item.summary.slice(0, 130)}...`
                              : item.summary}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                            {item.source}
                            {item.published ? ` · ${item.published}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`btn btn-sm ${already ? '' : 'btn-soft'}`}
                          style={{ flexShrink: 0 }}
                          disabled={already || isImporting}
                          onClick={() => handleImportFeedItem(item)}
                        >
                          {already ? '已导入' : isImporting ? '抓取中...' : '+ 导入阅读'}
                        </button>
                      </div>
                    );
                  })}

                  {feedHasMore && (
                    <div style={{ textAlign: 'center', padding: '8px 0' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        disabled={loadingFeed}
                        onClick={() =>
                          loadOnlineFeed(feedChannel, feedQuery, feedPage + 1, true)
                        }
                      >
                        {loadingFeed ? '正在加载更多...' : '加载更多文章（下一页）'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {modalTab === 'manual' && (
              <form
                onSubmit={handleCreateArticle}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div className="row-gap">
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={handleImportLocalFile}
                  >
                    <FileUp size={14} />
                    选择本地 PDF / TXT / MD 文件
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handlePasteClipboard}
                  >
                    <ClipboardPaste size={14} />
                    一键从剪贴板粘贴
                  </button>
                </div>

                <div className="row-gap">
                  <div style={{ flex: 2 }}>
                    <div className="field-label">文章标题</div>
                    <input
                      className="text-input"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="例如：剑19 Test 1 Passage 2 / 英文论文精读"
                      required
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="field-label">分类</div>
                    <select
                      className="select-input"
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as ArticleCategory)
                      }
                    >
                      <option value="ielts">雅思阅读</option>
                      <option value="exam">考博校考阅读</option>
                      <option value="paper">顶会/顶刊论文</option>
                      <option value="interview">英文复试/口语</option>
                      <option value="custom">自定义</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="field-label">来源备注（可选）</div>
                  <input
                    className="text-input"
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                    placeholder="例如：剑桥雅思19 / arXiv / The Economist"
                  />
                </div>

                <div>
                  <div className="field-label">英文正文（段落之间空一行效果最佳）</div>
                  <textarea
                    className="text-area"
                    rows={9}
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="直接粘贴英文文章、PDF 论文正文或复试自我介绍..."
                    required
                  />
                </div>

                <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowAddModal(false)}
                  >
                    取消
                  </button>
                  <button type="submit" className="btn btn-primary">
                    保存并开始阅读
                  </button>
                </div>
              </form>
            )}

            {modalTab === 'url' && (
              <form
                onSubmit={handleFetchUrl}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  支持输入 <strong>arXiv 论文摘要页</strong>（如 <code>https://arxiv.org/abs/2312.00752</code>）或英文新闻/外刊/科普网页链接，自动提取标题与英文正文段落。
                </div>
                <div>
                  <div className="field-label">英文网页或 arXiv 链接</div>
                  <input
                    className="text-input"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://arxiv.org/abs/..."
                    required
                  />
                </div>
                <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowAddModal(false)}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={fetchingUrl}
                  >
                    <Globe size={14} />
                    {fetchingUrl ? '正在抓取英文正文...' : '一键抓取正文'}
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>
      )}
    </div>
  );
};
