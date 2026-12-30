export type ArticleCategory = 'ielts' | 'paper' | 'interview' | 'exam' | 'custom';
export type ReadingStatus = 'unread' | 'reading' | 'done';

export interface Article {
  id: string;
  title: string;
  category: ArticleCategory;
  readingStatus?: ReadingStatus;
  source?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedFsrsCard {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  last_review?: string;
}

export interface ReviewHistoryEntry {
  date: string; // YYYY-MM-DD
  rating: 1 | 2 | 3 | 4; // Again=1, Hard=2, Good=3, Easy=4
  mode: ReviewMode;
}

export interface PhraseItem {
  phrase: string;
  meaning: string;
}

export interface HomophoneMnemonic {
  segments: Array<{ letters: string; association: string }>;
  story: string;
}

export interface RelatedWordItem {
  pos: string;
  word: string;
  meaning: string;
}

export interface VocabItem {
  id: string;
  word: string;
  normalized: string; // lowercase trimmed key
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
  createdAt: string;
  fsrs: SerializedFsrsCard;
  history: ReviewHistoryEntry[];
}

export interface AiConfig {
  enabled: boolean;
  provider: 'zhipu' | 'deepseek' | 'siliconflow' | 'qwen' | 'openai' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  useForTranslation?: boolean;
}

export type ThemeMode = 'light' | 'eyecare' | 'dark';

export interface AppSettings {
  accent: 'uk' | 'us';
  speechRate: number; // 0.75 | 0.9 | 1.0 | 1.1
  targetRetention: number; // e.g. 0.9
  dailyNewLimit: number;
  fontSize: number; // reader font size px
  inspectorWidth?: number; // draggable right sidebar width px
  inspectorScale?: number; // proportional zoom scale for right inspector (0.9 - 1.5)
  articleListCollapsed?: boolean; // collapsible left article drawer
  theme?: ThemeMode;
  ai: AiConfig;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD
  reviews: number;
  newWords: number;
}

export interface AppData {
  version: number;
  starterSeeded?: boolean;
  articles: Article[];
  vocab: VocabItem[];
  settings: AppSettings;
  dailyActivity: Record<string, DailyActivity>;
}

export interface DictLookupResult {
  word: string;
  phonetic: string;
  ukAudio?: string;
  usAudio?: string;
  zhMeaning: string;
  enDefinitions: string[];
  examTags?: string[];
  phrases?: PhraseItem[];
  etymologies?: string[];
  mnemonics?: HomophoneMnemonic[];
  relatedWords?: RelatedWordItem[];
  synonyms?: string[];
  offline?: boolean;
}

export type ReviewMode = 'context' | 'audio' | 'shadowing' | 'spelling';
export type NavTab = 'reader' | 'review' | 'spelling' | 'vocab' | 'stats' | 'settings';

export type MasteryStatus = 'new' | 'learning' | 'review' | 'mastered';

export interface SimilarWordItem {
  word: string;
  zhMeaning: string;
  source?: 'vocab' | 'builtin' | 'online';
}

export type FeedChannel =
  | 'all_topics'
  | 'guardian_science'
  | 'guardian_environment'
  | 'guardian_society'
  | 'guardian_culture'
  | 'guardian_business'
  | 'guardian_education'
  | 'guardian_tech'
  | 'sciencedaily_psych'
  | 'sciencedaily_ai'
  | 'bbc_health'
  | 'bbc_world'
  | 'arxiv_ai';

export interface FeedArticleItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  published?: string;
  source: string;
  category: ArticleCategory;
  fullTextReady?: boolean;
}

export interface ReadFsrsBridge {
  loadData: () => Promise<AppData | null>;
  saveData: (data: AppData) => Promise<{ ok: boolean; path: string }>;
  getDataPath: () => Promise<string>;
  openDataFolder: () => Promise<{ ok: boolean }>;
  lookupWord: (word: string) => Promise<DictLookupResult>;
  translateText: (
    text: string,
    aiConfig?: AiConfig
  ) => Promise<{
    translation: string;
    source?: string;
    offline?: boolean;
    error?: string;
  }>;
  findSimilarWords: (word: string) => Promise<SimilarWordItem[]>;
  fetchFeedArticles: (payload: {
    channel: FeedChannel;
    query?: string;
    page?: number;
  }) => Promise<{
    ok: boolean;
    items: FeedArticleItem[];
    total?: number;
    hasMore?: boolean;
    error?: string;
  }>;
  importFromUrl: (url: string) => Promise<{
    ok: boolean;
    title?: string;
    content?: string;
    source?: string;
    error?: string;
  }>;
  aiExplain: (payload: {
    mode: 'word' | 'sentence' | 'mnemonic';
    word?: string;
    sentence: string;
    config: AiConfig;
  }) => Promise<string>;
  aiTestConnection: (
    config: AiConfig
  ) => Promise<{ ok: boolean; latencyMs?: number; message: string }>;
  exportAnki: (
    content: string,
    defaultName?: string
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  exportBackup: (
    content: string
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  importBackup: () => Promise<{ canceled: boolean; data?: AppData }>;
  importTextFile: () => Promise<{
    canceled: boolean;
    title?: string;
    content?: string;
    error?: string;
  }>;
}

declare global {
  interface Window {
    readFsrsApi?: ReadFsrsBridge;
  }
}
