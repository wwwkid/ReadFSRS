import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Search,
  Trash2,
  Volume2,
  Check,
  X,
  GitCompare,
  Plus
} from 'lucide-react';
import {
  AppSettings,
  MasteryStatus,
  SimilarWordItem,
  VocabItem
} from '../types';
import {
  formatIntervalFromNow,
  getMasteryLabel,
  getMasteryStatus,
  getRetrievabilityPercent,
  isCardDue
} from '../lib/fsrsEngine';
import {
  CONFUSABLE_GROUPS,
  detectAllLocalSimilarInVocab,
  getBuiltinConfusables,
  getVocabConfusables
} from '../lib/confusableWords';
import { normalizeKey } from '../lib/tokenizer';
import { playTextAudio } from '../lib/speech';

interface VocabListViewProps {
  vocab: VocabItem[];
  settings: AppSettings;
  onUpdateVocab: (id: string, patch: Partial<VocabItem>) => void;
  onDeleteVocab: (id: string) => void;
  onQuickAddWord: (word: string, zhMeaning: string, note?: string) => void;
  onNotify: (msg: string) => void;
}

function renderHighlightedDiff(word: string, baseWord: string) {
  const w = word;
  const b = baseWord.toLowerCase();
  return w.split('').map((ch, idx) => {
    const same = b[idx] && b[idx] === ch.toLowerCase();
    return (
      <span key={idx} className={same ? '' : 'sim-diff-char'}>
        {ch}
      </span>
    );
  });
}

export const VocabListView: React.FC<VocabListViewProps> = ({
  vocab,
  settings,
  onUpdateVocab,
  onDeleteVocab,
  onQuickAddWord,
  onNotify
}) => {
  const [subTab, setSubTab] = useState<'list' | 'similar'>('list');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MasteryStatus | 'all' | 'due'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editZh, setEditZh] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Active similar-spelling inspection drawer
  const [compareTarget, setCompareTarget] = useState<{
    word: string;
    zhMeaning: string;
  } | null>(null);
  const [similarResults, setSimilarResults] = useState<SimilarWordItem[]>([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [customCompareInput, setCustomCompareInput] = useState('');

  const vocabKeySet = useMemo(
    () => new Set(vocab.map((v) => v.normalized)),
    [vocab]
  );

  const localSimilarGroups = useMemo(
    () => detectAllLocalSimilarInVocab(vocab),
    [vocab]
  );

  const localSimilarIds = useMemo(
    () => new Set(localSimilarGroups.map((g) => g.primary.id)),
    [localSimilarGroups]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    return vocab
      .filter((item) => {
        if (statusFilter === 'due' && !isCardDue(item, now)) return false;
        if (
          statusFilter !== 'all' &&
          statusFilter !== 'due' &&
          getMasteryStatus(item) !== statusFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.word.toLowerCase().includes(q) ||
          item.zhMeaning.toLowerCase().includes(q) ||
          item.sentence.toLowerCase().includes(q) ||
          (item.notes || '').toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [vocab, query, statusFilter]);

  async function inspectSimilarFor(word: string, zhMeaning = '') {
    const clean = word.trim();
    if (!clean) return;

    // 1. Immediately combine local vocab matches + built-in IELTS/CET-6 confusable groups
    const mergedMap = new Map<string, SimilarWordItem>();
    for (const item of getVocabConfusables(clean, vocab)) {
      mergedMap.set(item.word.toLowerCase(), item);
    }
    for (const item of getBuiltinConfusables(clean)) {
      if (!mergedMap.has(item.word.toLowerCase())) {
        mergedMap.set(item.word.toLowerCase(), item);
      }
    }

    let targetZh = zhMeaning;
    if (!targetZh && window.readFsrsApi) {
      const existing = vocab.find((v) => v.normalized === clean.toLowerCase());
      if (existing) {
        targetZh = existing.zhMeaning;
      } else {
        const looked = await window.readFsrsApi.lookupWord(clean).catch(() => null);
        if (looked?.zhMeaning) targetZh = looked.zhMeaning;
      }
    }

    setCompareTarget({ word: clean, zhMeaning: targetZh || '（点击查词可补充释义）' });
    setSimilarResults(Array.from(mergedMap.values()));

    // 2. Enrich with live online similar-spelling words (with Chinese meanings!)
    if (window.readFsrsApi) {
      setLoadingSimilar(true);
      try {
        const online = await window.readFsrsApi.findSimilarWords(clean);
        for (const item of online) {
          const k = item.word.toLowerCase();
          if (k !== clean.toLowerCase() && !mergedMap.has(k)) {
            mergedMap.set(k, item);
          }
        }
        setSimilarResults(Array.from(mergedMap.values()).slice(0, 10));
      } finally {
        setLoadingSimilar(false);
      }
    }
  }

  async function handleExportAnki() {
    if (vocab.length === 0) {
      onNotify('生词本为空，先去阅读收录一些单词吧');
      return;
    }
    const cleanField = (s: string) =>
      String(s || '')
        .replace(/\t/g, ' ')
        .replace(/\r?\n/g, '<br>');

    const lines = filtered.map((item) => {
      const tags = `ReadFSRS ${getMasteryStatus(item)}`;
      return [
        cleanField(item.word),
        cleanField(item.phonetic),
        cleanField(item.zhMeaning),
        cleanField(item.sentence),
        cleanField(item.notes || ''),
        tags
      ].join('\t');
    });

    const content = lines.join('\n');
    if (window.readFsrsApi) {
      const res = await window.readFsrsApi.exportAnki(
        content,
        `readfsrs-anki-${new Date().toISOString().slice(0, 10)}.tsv`
      );
      if (!res.canceled) {
        onNotify(`已导出 ${filtered.length} 条生词为 Anki TSV 文件`);
      }
    }
  }

  return (
    <div className="page-scroll">
      <div className="page-container" style={{ maxWidth: 1040 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 16
          }}
        >
          <div className="row-gap" style={{ gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>生词本 ({vocab.length})</h2>
            <div className="mode-tabs">
              <button
                className={`mode-tab ${subTab === 'list' ? 'active' : ''}`}
                onClick={() => setSubTab('list')}
              >
                全部生词
              </button>
              <button
                className={`mode-tab ${subTab === 'similar' ? 'active' : ''}`}
                onClick={() => setSubTab('similar')}
              >
                <GitCompare size={14} />
                形近易混词辨析
                {localSimilarGroups.length > 0 && ` (${localSimilarGroups.length})`}
              </button>
            </div>
          </div>

          <button className="btn btn-primary" onClick={handleExportAnki}>
            <Download size={15} />
            导出 Anki 词库 (.tsv)
          </button>
        </div>

        {/* Active Side-by-Side Similar Word Comparison Drawer */}
        {compareTarget && (
          <div className="similar-drawer">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10
              }}
            >
              <div className="row-gap">
                <GitCompare size={16} color="var(--accent)" />
                <strong>
                  「{compareTarget.word}」形近 / 拼写相近词中英对比
                </strong>
                {loadingSimilar && (
                  <span style={{ fontSize: 12, color: 'var(--accent)' }}>
                    正在联网补充更多形近词...
                  </span>
                )}
              </div>
              <button
                className="btn btn-sm btn-icon"
                title="关闭对比"
                onClick={() => setCompareTarget(null)}
              >
                <X size={14} />
              </button>
            </div>

            <div className="similar-grid">
              {/* Target Word Card */}
              <div className="similar-card is-target">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <strong style={{ fontSize: 16 }}>{compareTarget.word}</strong>
                  <div className="row-gap" style={{ gap: 4 }}>
                    <span className="exam-tag highlight">当前词</span>
                    <button
                      className="btn btn-sm btn-icon"
                      onClick={() =>
                        playTextAudio(compareTarget.word, {
                          accent: settings.accent,
                          rate: settings.speechRate
                        })
                      }
                    >
                      <Volume2 size={12} />
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                  {compareTarget.zhMeaning.replace(/\n+/g, '；')}
                </div>
              </div>

              {/* Similar Spelling Twins */}
              {similarResults.map((sim) => {
                const already = vocabKeySet.has(normalizeKey(sim.word));
                return (
                  <div key={sim.word} className="similar-card">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6
                      }}
                    >
                      <span style={{ fontSize: 16, fontWeight: 700 }}>
                        {renderHighlightedDiff(sim.word, compareTarget.word)}
                      </span>
                      <div className="row-gap" style={{ gap: 4 }}>
                        {sim.source === 'vocab' && (
                          <span className="exam-tag highlight">生词本已有</span>
                        )}
                        {sim.source === 'builtin' && (
                          <span className="exam-tag">高频易混</span>
                        )}
                        <button
                          className="btn btn-sm btn-icon"
                          title="播放发音"
                          onClick={() =>
                            playTextAudio(sim.word, {
                              accent: settings.accent,
                              rate: settings.speechRate
                            })
                          }
                        >
                          <Volume2 size={12} />
                        </button>
                        {!already && (
                          <button
                            className="btn btn-sm btn-soft"
                            style={{ padding: '2px 6px', fontSize: 11 }}
                            title="顺手收录进生词本对比记忆"
                            onClick={() =>
                              onQuickAddWord(
                                sim.word,
                                sim.zhMeaning,
                                `与 ${compareTarget.word} 形近易混`
                              )
                            }
                          >
                            <Plus size={11} />
                            收录
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {sim.zhMeaning.replace(/\n+/g, '；')}
                    </div>
                  </div>
                );
              })}

              {!loadingSimilar && similarResults.length === 0 && (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: 10 }}>
                  暂未找到与该词拼写高度相近的常用易混词。
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'similar' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Search any word's spelling twins */}
            <div className="card-panel">
              <div className="field-label">
                输入任意英文单词，一键查看拼写相近的中英对比（支持内置高频易混库 + 联网查形近词）
              </div>
              <form
                className="row-gap"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customCompareInput.trim()) {
                    inspectSimilarFor(customCompareInput.trim());
                  }
                }}
              >
                <input
                  className="text-input"
                  style={{ flex: 1 }}
                  value={customCompareInput}
                  onChange={(e) => setCustomCompareInput(e.target.value)}
                  placeholder="例如：adapt / complement / discrete / compensate / elicit ..."
                />
                <button type="submit" className="btn btn-primary">
                  <GitCompare size={14} />
                  查形近词对比
                </button>
              </form>
            </div>

            {/* Auto-detected similar pairs inside user's own vocab */}
            <div className="card-panel">
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
                你的生词本里自动发现的形近词 ({localSimilarGroups.length})
              </h3>
              {localSimilarGroups.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  当前生词本里还没有拼写极易混淆的词对；等你收录的单词多起来，这里会自动帮你揪出长得像的词放在一起对比！
                </div>
              ) : (
                <div className="similar-grid">
                  {localSimilarGroups.map((grp) => (
                    <div key={grp.primary.id} className="similar-card">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <strong>{grp.primary.word}</strong>
                        <button
                          className="btn btn-sm btn-soft"
                          onClick={() =>
                            inspectSimilarFor(grp.primary.word, grp.primary.zhMeaning)
                          }
                        >
                          详细对比
                        </button>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {grp.primary.zhMeaning.replace(/\n+/g, '；')}
                      </div>
                      <div
                        style={{
                          borderTop: '1px dashed var(--border)',
                          paddingTop: 6,
                          marginTop: 4,
                          fontSize: 12
                        }}
                      >
                        {grp.matches.map((m) => (
                          <div key={m.id} style={{ marginBottom: 4 }}>
                            <strong>
                              {renderHighlightedDiff(m.word, grp.primary.word)}
                            </strong>
                            ：{m.zhMeaning.replace(/\n+/g, '；')}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Curated IELTS / CET-6 / Academic Confusable Word Sets */}
            <div className="card-panel">
              <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
                雅思 / 考博高频形近易混词速查表（内置 {CONFUSABLE_GROUPS.length} 组）
              </h3>
              <div className="similar-grid">
                {CONFUSABLE_GROUPS.map((group, idx) => (
                  <div key={idx} className="similar-card">
                    {group.map((entry, eIdx) => {
                      const saved = vocabKeySet.has(entry.word.toLowerCase());
                      return (
                        <div
                          key={entry.word}
                          style={{
                            borderTop:
                              eIdx === 0 ? 'none' : '1px dashed var(--border)',
                            paddingTop: eIdx === 0 ? 0 : 6
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 4
                            }}
                          >
                            <span style={{ fontWeight: 700, fontSize: 14 }}>
                              {eIdx === 0
                                ? entry.word
                                : renderHighlightedDiff(entry.word, group[0].word)}
                            </span>
                            <div className="row-gap" style={{ gap: 4 }}>
                              <button
                                className="btn btn-sm btn-icon"
                                title="发音"
                                onClick={() =>
                                  playTextAudio(entry.word, {
                                    accent: settings.accent,
                                    rate: settings.speechRate
                                  })
                                }
                              >
                                <Volume2 size={11} />
                              </button>
                              {!saved ? (
                                <button
                                  className="btn btn-sm btn-soft"
                                  style={{ padding: '1px 6px', fontSize: 11 }}
                                  onClick={() =>
                                    onQuickAddWord(
                                      entry.word,
                                      entry.zhMeaning,
                                      `形近词组：${group.map((x) => x.word).join(' / ')}`
                                    )
                                  }
                                >
                                  +收
                                </button>
                              ) : (
                                <span style={{ fontSize: 10, color: '#16a34a', fontWeight: 600 }}>
                                  已收
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                            {entry.zhMeaning}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="card-panel" style={{ marginBottom: 16 }}>
              <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)'
                    }}
                  />
                  <input
                    className="text-input"
                    style={{ paddingLeft: 32 }}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索单词、中文释义、原句或备注..."
                  />
                </div>

                <div className="category-pills">
                  {(
                    [
                      ['all', '全部'],
                      ['due', '今日到期'],
                      ['new', '新词'],
                      ['learning', '学习中'],
                      ['review', '巩固中'],
                      ['mastered', '已掌握']
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      className={`pill-btn ${statusFilter === key ? 'active' : ''}`}
                      onClick={() => setStatusFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="card-panel" style={{ padding: 0, overflow: 'hidden' }}>
              {filtered.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                  没有匹配的生词记录。
                </div>
              ) : (
                <table className="vocab-table">
                  <thead>
                    <tr>
                      <th style={{ width: 180 }}>单词 / 词组</th>
                      <th style={{ width: 220 }}>中文释义 & 备注</th>
                      <th>原句语境</th>
                      <th style={{ width: 145 }}>FSRS 记忆状态</th>
                      <th style={{ width: 120 }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => {
                      const status = getMasteryStatus(item);
                      const dueNow = isCardDue(item);
                      const ret = getRetrievabilityPercent(
                        item,
                        settings.targetRetention
                      );
                      const isEditing = editingId === item.id;
                      const hasLocalTwin = localSimilarIds.has(item.id);

                      return (
                        <tr key={item.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong>{item.word}</strong>
                              <button
                                className="btn btn-sm btn-icon"
                                title="播放发音"
                                onClick={() =>
                                  playTextAudio(item.word, {
                                    accent: settings.accent,
                                    rate: settings.speechRate,
                                    audioUrl:
                                      settings.accent === 'uk'
                                        ? item.ukAudio
                                        : item.usAudio
                                  })
                                }
                              >
                                <Volume2 size={12} />
                              </button>
                            </div>
                            {item.phonetic && (
                              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                                {item.phonetic}
                              </div>
                            )}
                            {hasLocalTwin && (
                              <button
                                className="exam-tag highlight"
                                style={{ marginTop: 5, cursor: 'pointer' }}
                                onClick={() =>
                                  inspectSimilarFor(item.word, item.zhMeaning)
                                }
                              >
                                含形近词 · 点此对比
                              </button>
                            )}
                          </td>

                          <td>
                            {isEditing ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <input
                                  className="text-input"
                                  value={editZh}
                                  onChange={(e) => setEditZh(e.target.value)}
                                />
                                <input
                                  className="text-input"
                                  value={editNotes}
                                  onChange={(e) => setEditNotes(e.target.value)}
                                  placeholder="备注..."
                                />
                              </div>
                            ) : (
                              <>
                                <div>{item.zhMeaning.replace(/\n+/g, '；')}</div>
                                {item.notes && (
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                                    备注：{item.notes}
                                  </div>
                                )}
                              </>
                            )}
                          </td>

                          <td style={{ fontFamily: 'Georgia, serif', fontSize: 13, lineHeight: 1.55 }}>
                            {item.sentence}
                            {item.articleTitle && (
                              <div style={{ fontFamily: 'sans-serif', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                                出自：{item.articleTitle}
                              </div>
                            )}
                          </td>

                          <td>
                            <span className={`status-badge ${status}`}>
                              {getMasteryLabel(status)}
                            </span>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.5 }}>
                              <div>
                                {dueNow
                                  ? '已到期（待复习）'
                                  : `下次：${formatIntervalFromNow(new Date(item.fsrs.due))}后`}
                              </div>
                              <div>
                                留存率：{ret !== null ? `${ret}%` : '新词'} · S={item.fsrs.stability.toFixed(1)}d
                              </div>
                            </div>
                          </td>

                          <td>
                            <div className="row-gap">
                              {isEditing ? (
                                <>
                                  <button
                                    className="btn btn-sm btn-primary btn-icon"
                                    title="保存"
                                    onClick={() => {
                                      onUpdateVocab(item.id, {
                                        zhMeaning: editZh.trim() || item.zhMeaning,
                                        notes: editNotes.trim()
                                      });
                                      setEditingId(null);
                                      onNotify('已更新生词释义');
                                    }}
                                  >
                                    <Check size={13} />
                                  </button>
                                  <button
                                    className="btn btn-sm btn-icon"
                                    title="取消"
                                    onClick={() => setEditingId(null)}
                                  >
                                    <X size={13} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  {!item.word.includes(' ') && (
                                    <button
                                      className="btn btn-sm btn-soft btn-icon"
                                      title="查看形近词中英对比"
                                      onClick={() =>
                                        inspectSimilarFor(item.word, item.zhMeaning)
                                      }
                                    >
                                      <GitCompare size={13} />
                                    </button>
                                  )}
                                  <button
                                    className="btn btn-sm btn-icon"
                                    title="编辑"
                                    onClick={() => {
                                      setEditingId(item.id);
                                      setEditZh(item.zhMeaning);
                                      setEditNotes(item.notes || '');
                                    }}
                                  >
                                    <Edit3 size={13} />
                                  </button>
                                  <button
                                    className="btn btn-sm btn-danger btn-icon"
                                    title="删除"
                                    onClick={() => {
                                      if (confirm(`确定删除生词「${item.word}」吗？`)) {
                                        onDeleteVocab(item.id);
                                      }
                                    }}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
