import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Brain,
  Keyboard,
  Library,
  Settings as SettingsIcon
} from 'lucide-react';
import {
  AppData,
  AppSettings,
  Article,
  NavTab,
  ReadingStatus,
  ReviewMode,
  ThemeMode,
  VocabItem
} from './types';
import {
  BUILTIN_ARTICLE_LIBRARY,
  createInitialAppData,
  DEFAULT_SETTINGS
} from './lib/sampleData';
import {
  applyFsrsRating,
  createInitialFsrsCard,
  isCardDue
} from './lib/fsrsEngine';
import { normalizeKey } from './lib/tokenizer';
import { toLocalDateKey } from './lib/dateUtils';
import { ReaderView } from './components/ReaderView';
import { ReviewView } from './components/ReviewView';
import { SpellingView } from './components/SpellingView';
import { VocabListView } from './components/VocabListView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';

const FALLBACK_STORAGE_KEY = 'read-fsrs-data-v1';

function todayKey() {
  return toLocalDateKey(new Date());
}

export const App: React.FC = () => {
  const [data, setData] = useState<AppData | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('reader');
  const [toast, setToast] = useState<string>('');
  const toastTimer = useRef<number | null>(null);

  function notify(msg: string) {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  }

  // Load initial persisted data
  useEffect(() => {
    let mounted = true;
    async function boot() {
      let loaded: AppData | null = null;
      if (window.readFsrsApi) {
        loaded = await window.readFsrsApi.loadData();
      } else {
        const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
        if (raw) {
          try {
            loaded = JSON.parse(raw);
          } catch {
            loaded = null;
          }
        }
      }
      if (!mounted) return;
      if (loaded && Array.isArray(loaded.articles) && Array.isArray(loaded.vocab)) {
        let mergedArticles: Article[] = loaded.articles.map((a) => ({
          ...a,
          readingStatus: a.readingStatus || ('unread' as ReadingStatus)
        }));
        let needSaveAfterSeed = false;

        // Seed all 10 curated starter articles directly once without requiring manual import
        if (!loaded.starterSeeded) {
          const existingIds = new Set(mergedArticles.map((a) => a.id));
          const now = new Date().toISOString();
          const extras: Article[] = BUILTIN_ARTICLE_LIBRARY.filter(
            (tpl) => !existingIds.has(tpl.id)
          ).map((tpl) => ({
            ...tpl,
            readingStatus: 'unread',
            createdAt: now,
            updatedAt: now
          }));
          if (extras.length > 0) {
            mergedArticles = [...mergedArticles, ...extras];
          }
          needSaveAfterSeed = true;
        }

        const nextState: AppData = {
          ...loaded,
          starterSeeded: true,
          articles: mergedArticles,
          settings: {
            ...DEFAULT_SETTINGS,
            ...loaded.settings,
            ai: { ...DEFAULT_SETTINGS.ai, ...(loaded.settings?.ai || {}) }
          },
          dailyActivity: loaded.dailyActivity || {}
        };
        setData(nextState);
        if (needSaveAfterSeed && window.readFsrsApi) {
          window.readFsrsApi.saveData(nextState).catch(() => {});
        }
      } else {
        const initial = createInitialAppData();
        setData(initial);
        if (window.readFsrsApi) {
          window.readFsrsApi.saveData(initial).catch(() => {});
        }
      }
    }
    boot();
    return () => {
      mounted = false;
    };
  }, []);

  // Sync data-theme attribute for Light / Eye-Care / Dark modes
  useEffect(() => {
    const theme = data?.settings?.theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
  }, [data?.settings?.theme]);

  // Auto-save whenever data changes
  const skipFirstSave = useRef(true);
  useEffect(() => {
    if (!data) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    if (window.readFsrsApi) {
      window.readFsrsApi.saveData(data).catch(() => {});
    } else {
      localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(data));
    }
  }, [data]);

  const dueCount = useMemo(() => {
    if (!data) return 0;
    const now = new Date();
    return data.vocab.filter((v) => isCardDue(v, now)).length;
  }, [data]);

  const todayStats = useMemo(() => {
    if (!data) return { reviews: 0, newWords: 0 };
    const today = todayKey();
    const liveTodayNewWords = data.vocab.filter(
      (v) => toLocalDateKey(v.createdAt) === today
    ).length;
    const reviews = data.dailyActivity[today]?.reviews || 0;
    return { reviews, newWords: liveTodayNewWords };
  }, [data]);

  if (!data) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)'
        }}
      >
        正在加载 ReadFSRS 本地记忆库...
      </div>
    );
  }

  function handleAddArticle(
    article: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    const now = new Date().toISOString();
    const created: Article = {
      ...article,
      id: `art-${Date.now()}`,
      createdAt: now,
      updatedAt: now
    };
    setData((prev) =>
      prev ? { ...prev, articles: [created, ...prev.articles] } : prev
    );
  }

  function handleDeleteArticle(id: string) {
    setData((prev) =>
      prev
        ? { ...prev, articles: prev.articles.filter((a) => a.id !== id) }
        : prev
    );
  }

  function handleUpdateArticleStatus(id: string, readingStatus: ReadingStatus) {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            articles: prev.articles.map((a) =>
              a.id === id ? { ...a, readingStatus, updatedAt: now } : a
            )
          }
        : prev
    );
  }

  function handleSaveVocab(payload: {
    word: string;
    phonetic: string;
    zhMeaning: string;
    enDefinitions: string[];
    sentence: string;
    articleId?: string;
    articleTitle?: string;
    notes?: string;
    examTags?: VocabItem['examTags'];
    phrases?: VocabItem['phrases'];
    etymologies?: VocabItem['etymologies'];
    mnemonics?: VocabItem['mnemonics'];
    aiMnemonic?: string;
    synonyms?: VocabItem['synonyms'];
    ukAudio?: string;
    usAudio?: string;
  }) {
    const key = normalizeKey(payload.word);
    const now = new Date();
    const isoDay = todayKey();

    setData((prev) => {
      if (!prev) return prev;
      const existing = prev.vocab.find((v) => v.normalized === key);
      if (existing) {
        return {
          ...prev,
          vocab: prev.vocab.map((v) =>
            v.id === existing.id
              ? {
                  ...v,
                  phonetic: payload.phonetic || v.phonetic,
                  zhMeaning: payload.zhMeaning || v.zhMeaning,
                  enDefinitions:
                    payload.enDefinitions.length > 0
                      ? payload.enDefinitions
                      : v.enDefinitions,
                  sentence: payload.sentence || v.sentence,
                  notes: payload.notes ?? v.notes,
                  examTags: payload.examTags?.length ? payload.examTags : v.examTags,
                  phrases: payload.phrases?.length ? payload.phrases : v.phrases,
                  etymologies: payload.etymologies?.length
                    ? payload.etymologies
                    : v.etymologies,
                  mnemonics: payload.mnemonics?.length
                    ? payload.mnemonics
                    : v.mnemonics,
                  aiMnemonic: payload.aiMnemonic || v.aiMnemonic,
                  synonyms: payload.synonyms?.length ? payload.synonyms : v.synonyms,
                  ukAudio: payload.ukAudio || v.ukAudio,
                  usAudio: payload.usAudio || v.usAudio
                }
              : v
          )
        };
      }

      const item: VocabItem = {
        id: `voc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        word: payload.word.trim(),
        normalized: key,
        phonetic: payload.phonetic,
        zhMeaning: payload.zhMeaning,
        enDefinitions: payload.enDefinitions,
        sentence: payload.sentence,
        articleId: payload.articleId,
        articleTitle: payload.articleTitle,
        notes: payload.notes,
        examTags: payload.examTags,
        phrases: payload.phrases,
        etymologies: payload.etymologies,
        mnemonics: payload.mnemonics,
        aiMnemonic: payload.aiMnemonic,
        synonyms: payload.synonyms,
        ukAudio: payload.ukAudio,
        usAudio: payload.usAudio,
        createdAt: now.toISOString(),
        fsrs: createInitialFsrsCard(now),
        history: []
      };

      const act = prev.dailyActivity[isoDay] || {
        date: isoDay,
        reviews: 0,
        newWords: 0
      };

      return {
        ...prev,
        vocab: [item, ...prev.vocab],
        dailyActivity: {
          ...prev.dailyActivity,
          [isoDay]: { ...act, newWords: act.newWords + 1 }
        }
      };
    });
  }

  function handleRateCard(id: string, rating: 1 | 2 | 3 | 4, mode: ReviewMode) {
    const now = new Date();
    const isoDay = todayKey();
    setData((prev) => {
      if (!prev) return prev;
      const act = prev.dailyActivity[isoDay] || {
        date: isoDay,
        reviews: 0,
        newWords: 0
      };
      return {
        ...prev,
        vocab: prev.vocab.map((v) => {
          if (v.id !== id) return v;
          const nextCard = applyFsrsRating(
            v,
            rating,
            prev.settings.targetRetention,
            now
          );
          return {
            ...v,
            fsrs: nextCard,
            history: [...v.history, { date: isoDay, rating, mode }]
          };
        }),
        dailyActivity: {
          ...prev.dailyActivity,
          [isoDay]: { ...act, reviews: act.reviews + 1 }
        }
      };
    });
  }

  function handleUpdateVocab(id: string, patch: Partial<VocabItem>) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            vocab: prev.vocab.map((v) =>
              v.id === id ? { ...v, ...patch } : v
            )
          }
        : prev
    );
  }

  function handleDeleteVocab(id: string) {
    setData((prev) => {
      if (!prev) return prev;
      const target = prev.vocab.find((v) => v.id === id);
      const nextActivity = { ...prev.dailyActivity };
      if (target) {
        const day = toLocalDateKey(target.createdAt);
        if (nextActivity[day]) {
          nextActivity[day] = {
            ...nextActivity[day],
            newWords: Math.max(0, nextActivity[day].newWords - 1)
          };
        }
      }
      return {
        ...prev,
        vocab: prev.vocab.filter((v) => v.id !== id),
        dailyActivity: nextActivity
      };
    });
  }

  function handleUpdateSettings(patch: Partial<AppSettings>) {
    setData((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev
    );
  }

  return (
    <div className="app-shell">
      <nav className="nav-rail">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <div className="brand-title">ReadFSRS</div>
            <div className="brand-sub">阅读语境 · 真遗忘曲线</div>
          </div>
        </div>

        <div className="nav-items">
          <button
            className={`nav-btn ${activeTab === 'reader' ? 'active' : ''}`}
            onClick={() => setActiveTab('reader')}
          >
            <BookOpen size={17} />
            <span>阅读记词</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'review' ? 'active' : ''}`}
            onClick={() => setActiveTab('review')}
          >
            <Brain size={17} />
            <span>FSRS 复习</span>
            <span className={`nav-badge ${dueCount === 0 ? 'muted' : ''}`}>
              {dueCount}
            </span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'spelling' ? 'active' : ''}`}
            onClick={() => setActiveTab('spelling')}
          >
            <Keyboard size={17} />
            <span>拼写默写</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'vocab' ? 'active' : ''}`}
            onClick={() => setActiveTab('vocab')}
          >
            <Library size={17} />
            <span>生词本</span>
            <span className="nav-badge muted">{data.vocab.length}</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'stats' ? 'active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            <BarChart3 size={17} />
            <span>记忆统计</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <SettingsIcon size={17} />
            <span>设置与备份</span>
          </button>
        </div>

        <div className="nav-footer">
          <div className="theme-switcher" title="切换护眼 / 深色主题">
            {(
              [
                ['light', '暖纸'],
                ['eyecare', '护眼绿'],
                ['dark', '暗夜']
              ] as Array<[ThemeMode, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                className={`theme-pill ${
                  (data.settings.theme || 'light') === t ? 'active' : ''
                }`}
                onClick={() => handleUpdateSettings({ theme: t })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="nav-stat-row">
            <span>今日收录</span>
            <strong>{todayStats.newWords} 词</strong>
          </div>
          <div className="nav-stat-row">
            <span>今日复习</span>
            <strong>{todayStats.reviews} 次</strong>
          </div>
          <div className="nav-stat-row">
            <span>算法引擎</span>
            <strong>ts-fsrs</strong>
          </div>
        </div>
      </nav>

      <main className="main-stage">
        {activeTab === 'reader' && (
          <ReaderView
            articles={data.articles}
            vocab={data.vocab}
            settings={data.settings}
            onAddArticle={handleAddArticle}
            onDeleteArticle={handleDeleteArticle}
            onUpdateArticleStatus={handleUpdateArticleStatus}
            onSaveVocab={handleSaveVocab}
            onChangeFontSize={(fontSize) => handleUpdateSettings({ fontSize })}
            onChangeInspectorWidth={(inspectorWidth) =>
              handleUpdateSettings({ inspectorWidth })
            }
            onChangeInspectorScale={(inspectorScale) =>
              handleUpdateSettings({ inspectorScale })
            }
            onToggleArticleList={(articleListCollapsed) =>
              handleUpdateSettings({ articleListCollapsed })
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'review' && (
          <ReviewView
            vocab={data.vocab}
            settings={data.settings}
            onRateCard={handleRateCard}
            onGoReader={() => setActiveTab('reader')}
          />
        )}

        {activeTab === 'spelling' && (
          <SpellingView
            vocab={data.vocab}
            settings={data.settings}
            onRateCard={handleRateCard}
            onGoReader={() => setActiveTab('reader')}
          />
        )}

        {activeTab === 'vocab' && (
          <VocabListView
            vocab={data.vocab}
            settings={data.settings}
            onUpdateVocab={handleUpdateVocab}
            onDeleteVocab={handleDeleteVocab}
            onQuickAddWord={(word, zhMeaning, note) => {
              handleSaveVocab({
                word,
                phonetic: '',
                zhMeaning,
                enDefinitions: [],
                sentence: '',
                notes: note
              });
              notify(`已将「${word}」收入生词本`);
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'stats' && <StatsView data={data} />}

        {activeTab === 'settings' && (
          <SettingsView
            data={data}
            onUpdateSettings={handleUpdateSettings}
            onReplaceData={(newData) =>
              setData({
                version: 1,
                starterSeeded: true,
                articles: Array.isArray(newData.articles)
                  ? newData.articles.map((a) => ({
                      ...a,
                      readingStatus: a.readingStatus || 'unread'
                    }))
                  : [],
                vocab: Array.isArray(newData.vocab) ? newData.vocab : [],
                settings: {
                  ...DEFAULT_SETTINGS,
                  ...(newData.settings || {}),
                  ai: { ...DEFAULT_SETTINGS.ai, ...(newData.settings?.ai || {}) }
                },
                dailyActivity: newData.dailyActivity || {}
              })
            }
            onNotify={notify}
          />
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
