import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  HelpCircle,
  Keyboard,
  RotateCcw,
  Volume2,
  XCircle,
  ArrowRight
} from 'lucide-react';
import { AppSettings, ReviewMode, VocabItem } from '../types';
import {
  getMasteryLabel,
  getMasteryStatus,
  isCardDue,
  previewRatings
} from '../lib/fsrsEngine';
import { playTextAudio, stopAllAudio } from '../lib/speech';

interface SpellingViewProps {
  vocab: VocabItem[];
  settings: AppSettings;
  onRateCard: (id: string, rating: 1 | 2 | 3 | 4, mode: ReviewMode) => void;
  onGoReader: () => void;
}

function buildClozeSentence(
  sentence: string,
  word: string,
  showHint: boolean,
  revealed: boolean
) {
  if (!sentence) return null;
  const cleanWord = word.trim();
  if (!cleanWord) return <span>{sentence}</span>;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = cleanWord.includes(' ')
    ? `(${escaped})`
    : `(\\b${escaped}\\w*)`;
  const regex = new RegExp(pattern, 'gi');
  const parts = sentence.split(regex);

  if (parts.length <= 1) {
    // Word not matched verbatim inside sentence; show sentence cleanly
    return <span>{sentence}</span>;
  }

  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      if (revealed) {
        return (
          <span key={idx} className="highlight-in-sentence">
            {part}
          </span>
        );
      }
      const hintText = showHint
        ? `${part[0]}${'_'.repeat(Math.max(2, part.length - 2))}${
            part.length > 2 ? part[part.length - 1] : ''
          } (${part.length})`
        : '________';
      return (
        <span key={idx} className="cloze-blank">
          {hintText}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderCharDiff(attempt: string, target: string) {
  const a = attempt.trim();
  const t = target.trim();
  const maxLen = Math.max(a.length, t.length);
  const chars = [];
  for (let i = 0; i < maxLen; i++) {
    const chA = a[i] || '';
    const chT = t[i] || '';
    const ok = chA.toLowerCase() === chT.toLowerCase() && chA !== '';
    chars.push(
      <span
        key={i}
        className={ok ? 'diff-char-ok' : 'diff-char-err'}
        title={ok ? '' : `应为: ${chT || '（多余字符）'}`}
      >
        {chA || '·'}
      </span>
    );
  }
  return chars;
}

export const SpellingView: React.FC<SpellingViewProps> = ({
  vocab,
  settings,
  onRateCard,
  onGoReader
}) => {
  const [scope, setScope] = useState<'due' | 'all'>('all');
  const [showChinese, setShowChinese] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [syncFsrs, setSyncFsrs] = useState(true);
  const [cursorIndex, setCursorIndex] = useState(0);

  const [inputValue, setInputValue] = useState('');
  const [result, setResult] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [usedHintOrPeek, setUsedHintOrPeek] = useState(false);
  const [sessionStats, setSessionStats] = useState({
    total: 0,
    correct: 0,
    streak: 0
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const queue = useMemo(() => {
    const now = new Date();
    const base =
      scope === 'due' ? vocab.filter((v) => isCardDue(v, now)) : [...vocab];
    return base.sort(
      (a, b) =>
        new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime()
    );
  }, [vocab, scope]);

  const safeIndex = queue.length > 0 ? cursorIndex % queue.length : 0;
  const currentCard = queue[safeIndex] || null;

  const previews = useMemo(() => {
    if (!currentCard) return [];
    return previewRatings(currentCard, settings.targetRetention, new Date());
  }, [currentCard, settings.targetRetention]);

  useEffect(() => {
    setInputValue('');
    setResult('idle');
    setUsedHintOrPeek(false);
    stopAllAudio();
    if (currentCard) {
      const audioUrl =
        settings.accent === 'uk' ? currentCard.ukAudio : currentCard.usAudio;
      playTextAudio(currentCard.word, {
        accent: settings.accent,
        rate: settings.speechRate,
        audioUrl
      });
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.id, scope]);

  function handleCheck(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!currentCard) return;

    // If already checked and correct, Enter advances to next word cleanly
    if (result === 'correct') {
      advanceNext(usedHintOrPeek ? 2 : 3);
      return;
    }

    const attempt = inputValue.trim().toLowerCase().replace(/\s+/g, ' ');
    const target = currentCard.word.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!attempt) return;

    if (attempt === target) {
      setResult('correct');
      setSessionStats((prev) => ({
        total: prev.total + 1,
        correct: prev.correct + 1,
        streak: prev.streak + 1
      }));
      playTextAudio(currentCard.word, {
        accent: settings.accent,
        rate: 1.0,
        audioUrl:
          settings.accent === 'uk' ? currentCard.ukAudio : currentCard.usAudio
      });
    } else {
      setResult('wrong');
      setSessionStats((prev) => ({
        total: prev.total + 1,
        correct: prev.correct,
        streak: 0
      }));
      playTextAudio(currentCard.word, {
        accent: settings.accent,
        rate: 0.75,
        audioUrl:
          settings.accent === 'uk' ? currentCard.ukAudio : currentCard.usAudio
      });
    }
  }

  function advanceNext(rating?: 1 | 2 | 3 | 4) {
    if (!currentCard) return;
    stopAllAudio();
    if (syncFsrs && rating) {
      onRateCard(currentCard.id, rating, 'spelling');
    }
    // If scope is 'all', move cursor forward; if 'due' and synced, due queue shifts automatically
    if (scope === 'all' || !syncFsrs || rating === 1) {
      setCursorIndex((i) => i + 1);
    }
    setInputValue('');
    setResult('idle');
    setUsedHintOrPeek(false);
  }

  const accuracy =
    sessionStats.total > 0
      ? Math.round((sessionStats.correct / sessionStats.total) * 100)
      : 100;

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12
          }}
        >
          <div className="row-gap">
            <div className="mode-tabs">
              <button
                className={`mode-tab ${scope === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setScope('all');
                  setCursorIndex(0);
                }}
              >
                <Keyboard size={15} />
                全部生词练习 ({vocab.length})
              </button>
              <button
                className={`mode-tab ${scope === 'due' ? 'active' : ''}`}
                onClick={() => {
                  setScope('due');
                  setCursorIndex(0);
                }}
              >
                仅练 FSRS 到期词
              </button>
            </div>
          </div>

          <div
            className="row-gap"
            style={{ fontSize: 13, color: 'var(--text-secondary)' }}
          >
            <span>
              已拼：<strong>{sessionStats.total}</strong>
            </span>
            <span>·</span>
            <span>
              正确率：<strong>{accuracy}%</strong>
            </span>
            <span>·</span>
            <span>
              连对：<strong style={{ color: '#16a34a' }}>{sessionStats.streak}</strong>
            </span>
          </div>
        </div>

        <div
          className="row-gap"
          style={{
            marginTop: 14,
            fontSize: 13,
            color: 'var(--text-secondary)',
            gap: 16
          }}
        >
          <label className="check-label">
            <input
              type="checkbox"
              checked={showChinese}
              onChange={(e) => setShowChinese(e.target.checked)}
            />
            显示中文提示（关掉 = 纯听音+原句盲拼）
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={showHint}
              onChange={(e) => {
                setShowHint(e.target.checked);
                if (e.target.checked) setUsedHintOrPeek(true);
              }}
            />
            显示首尾字母与词长提示
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={syncFsrs}
              onChange={(e) => setSyncFsrs(e.target.checked)}
            />
            同步计入 FSRS 遗忘曲线
          </label>
        </div>

        {!currentCard ? (
          <div
            className="card-panel"
            style={{
              marginTop: 24,
              textAlign: 'center',
              padding: '48px 28px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14
            }}
          >
            <CheckCircle2 size={44} color="#16a34a" />
            <h2 style={{ margin: 0 }}>
              {vocab.length === 0
                ? '生词本里还没有单词可以默写'
                : '当前范围的生词已全部默写完成！'}
            </h2>
            <p
              style={{
                margin: 0,
                color: 'var(--text-secondary)',
                maxWidth: 460,
                lineHeight: 1.6
              }}
            >
              {vocab.length === 0
                ? '去「阅读记词」里点选几个雅思或论文生词加入生词本，就能在这里做原句挖空听写与拼写训练。'
                : '可以切换到「全部生词练习」再巩固一遍，或者回到阅读页面积累新词。'}
            </p>
            <div className="row-gap">
              <button className="btn btn-primary" onClick={onGoReader}>
                去阅读收生词
              </button>
              {vocab.length > 0 && scope === 'due' && (
                <button className="btn" onClick={() => setScope('all')}>
                  切到全部生词练习 ({vocab.length})
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="review-card">
            <div className="review-meta-row">
              <div className="row-gap">
                <span className={`status-badge ${getMasteryStatus(currentCard)}`}>
                  {getMasteryLabel(getMasteryStatus(currentCard))}
                </span>
                <span>
                  第 {safeIndex + 1} / {queue.length} 词
                </span>
                {currentCard.articleTitle && (
                  <span>· 出处：{currentCard.articleTitle}</span>
                )}
              </div>
              <div className="row-gap">
                <button
                  className="btn btn-sm btn-soft"
                  onClick={() =>
                    playTextAudio(currentCard.word, {
                      accent: settings.accent,
                      rate: 1.0,
                      audioUrl:
                        settings.accent === 'uk'
                          ? currentCard.ukAudio
                          : currentCard.usAudio
                    })
                  }
                >
                  <Volume2 size={14} />
                  听单词 1.0x
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    playTextAudio(currentCard.word, {
                      accent: settings.accent,
                      rate: 0.75,
                      audioUrl:
                        settings.accent === 'uk'
                          ? currentCard.ukAudio
                          : currentCard.usAudio
                    })
                  }
                >
                  慢速 0.75x
                </button>
                {currentCard.sentence && (
                  <button
                    className="btn btn-sm"
                    onClick={() =>
                      playTextAudio(currentCard.sentence, {
                        accent: settings.accent,
                        rate: settings.speechRate
                      })
                    }
                  >
                    听原句
                  </button>
                )}
              </div>
            </div>

            <div style={{ paddingTop: 22 }}>
              {/* Cloze Sentence */}
              {currentCard.sentence && (
                <div className="review-sentence" style={{ marginTop: 0 }}>
                  {buildClozeSentence(
                    currentCard.sentence,
                    currentCard.word,
                    showHint,
                    result !== 'idle'
                  )}
                </div>
              )}

              {/* Chinese Hint */}
              {showChinese && (
                <div
                  style={{
                    marginTop: 16,
                    padding: '10px 14px',
                    background: 'var(--bg-subtle)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 16,
                    fontWeight: 600,
                    color: 'var(--text-primary)'
                  }}
                >
                  {currentCard.zhMeaning.replace(/\n+/g, '  |  ')}
                </div>
              )}

              {/* Typing Input Form */}
              <form
                onSubmit={handleCheck}
                style={{
                  marginTop: 22,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center'
                }}
              >
                <input
                  ref={inputRef}
                  className={`spelling-input ${
                    result === 'correct'
                      ? 'is-correct'
                      : result === 'wrong'
                      ? 'is-wrong'
                      : ''
                  }`}
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    if (result === 'wrong') setResult('idle');
                  }}
                  placeholder="听发音并结合原句，输入完整英文拼写后按 Enter..."
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '12px 22px', fontSize: 14, flexShrink: 0 }}
                >
                  {result === 'correct' ? (
                    <>
                      下一词 <ArrowRight size={15} />
                    </>
                  ) : (
                    '核对拼写 (Enter)'
                  )}
                </button>
              </form>

              {result === 'idle' && (
                <div
                  className="row-gap"
                  style={{ marginTop: 12, justifyContent: 'space-between' }}
                >
                  <div className="row-gap">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setShowHint(true);
                        setUsedHintOrPeek(true);
                        inputRef.current?.focus();
                      }}
                    >
                      <HelpCircle size={13} />
                      给一点首尾字母提示
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setUsedHintOrPeek(true);
                        setResult('wrong');
                      }}
                    >
                      <Eye size={13} />
                      实在想不起，看答案
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => advanceNext()}
                  >
                    跳过此词
                  </button>
                </div>
              )}

              {/* Result Feedback */}
              {result === 'correct' && (
                <div className="spelling-feedback ok">
                  <div className="row-gap" style={{ marginBottom: 8 }}>
                    <CheckCircle2 size={20} color="#16a34a" />
                    <strong style={{ fontSize: 16, color: '#166534' }}>
                      拼写完全正确！
                    </strong>
                    <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                      {currentCard.word} {currentCard.phonetic}
                    </span>
                  </div>

                  {syncFsrs ? (
                    <div className="rating-grid" style={{ marginTop: 12 }}>
                      {previews.map((p) => (
                        <button
                          key={p.rating}
                          type="button"
                          className={`rating-btn r${p.rating}`}
                          onClick={() => advanceNext(p.rating)}
                        >
                          <span className="rating-title">{p.label}</span>
                          <span className="rating-interval">{p.intervalText}</span>
                          <span className="rating-hint">{p.hint}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => advanceNext()}
                    >
                      下一词 (Enter)
                    </button>
                  )}
                </div>
              )}

              {result === 'wrong' && (
                <div className="spelling-feedback err">
                  <div className="row-gap" style={{ marginBottom: 8 }}>
                    <XCircle size={20} color="#dc2626" />
                    <strong style={{ fontSize: 16, color: '#991b1b' }}>
                      正确拼写：{currentCard.word}
                    </strong>
                    {currentCard.phonetic && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        {currentCard.phonetic}
                      </span>
                    )}
                  </div>

                  {inputValue.trim() && (
                    <div style={{ marginBottom: 10, fontSize: 14 }}>
                      <span style={{ color: 'var(--text-secondary)', marginRight: 8 }}>
                        你的拼写逐字对比：
                      </span>
                      <span className="diff-wrap">
                        {renderCharDiff(inputValue, currentCard.word)}
                      </span>
                    </div>
                  )}

                  {!showChinese && (
                    <div style={{ marginBottom: 8, fontWeight: 600 }}>
                      中文释义：{currentCard.zhMeaning}
                    </div>
                  )}

                  <div className="row-gap" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setInputValue('');
                        setResult('idle');
                        setUsedHintOrPeek(true);
                        setTimeout(() => inputRef.current?.focus(), 40);
                      }}
                    >
                      <RotateCcw size={14} />
                      清空再拼一次（加深肌肉记忆）
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => advanceNext(1)}
                    >
                      记为「重来」并下一词
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
