import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  Headphones,
  Mic,
  Play,
  RotateCcw,
  Square,
  Volume2
} from 'lucide-react';
import { AppSettings, ReviewMode, VocabItem } from '../types';
import {
  getMasteryLabel,
  getMasteryStatus,
  getRetrievabilityPercent,
  isCardDue,
  previewRatings
} from '../lib/fsrsEngine';
import { playTextAudio, stopAllAudio } from '../lib/speech';

interface ReviewViewProps {
  vocab: VocabItem[];
  settings: AppSettings;
  onRateCard: (id: string, rating: 1 | 2 | 3 | 4, mode: ReviewMode) => void;
  onGoReader: () => void;
}

function renderHighlightedSentence(sentence: string, word: string) {
  if (!sentence) return null;
  const cleanWord = word.trim();
  if (!cleanWord) return sentence;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = cleanWord.includes(' ')
    ? `(${escaped})`
    : `(\\b${escaped}\\w*)`;
  const regex = new RegExp(pattern, 'gi');
  const parts = sentence.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="highlight-in-sentence">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  vocab,
  settings,
  onRateCard,
  onGoReader
}) => {
  const [mode, setMode] = useState<ReviewMode>('context');
  const [revealed, setRevealed] = useState(false);
  const [practiceAll, setPracticeAll] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  // Shadowing microphone recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string>('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const dueQueue = useMemo(() => {
    const now = new Date();
    const list = practiceAll
      ? [...vocab]
      : vocab.filter((item) => isCardDue(item, now));
    return list.sort(
      (a, b) =>
        new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime()
    );
  }, [vocab, practiceAll]);

  const currentCard = dueQueue[0] || null;

  const previews = useMemo(() => {
    if (!currentCard) return [];
    return previewRatings(currentCard, settings.targetRetention, new Date());
  }, [currentCard, settings.targetRetention]);

  // Reset per-card states & auto-play in audio mode
  useEffect(() => {
    setRevealed(false);
    setMicError('');
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    stopAllAudio();

    if (currentCard && mode === 'audio') {
      const audioUrl =
        settings.accent === 'uk' ? currentCard.ukAudio : currentCard.usAudio;
      playTextAudio(currentCard.word, {
        accent: settings.accent,
        rate: settings.speechRate,
        audioUrl
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.id, mode]);

  // Keyboard shortcuts: Space=Reveal, 1-4=Rate, R=Replay audio
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!currentCard) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setRevealed(true);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        const audioUrl =
          settings.accent === 'uk' ? currentCard.ukAudio : currentCard.usAudio;
        playTextAudio(currentCard.word, {
          accent: settings.accent,
          rate: settings.speechRate,
          audioUrl
        });
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleRate(Number(e.key) as 1 | 2 | 3 | 4);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function handleRate(rating: 1 | 2 | 3 | 4) {
    if (!currentCard) return;
    stopAllAudio();
    onRateCard(currentCard.id, rating, mode);
    setReviewedCount((c) => c + 1);
    setRevealed(false);
  }

  async function toggleRecording() {
    setMicError('');
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('无法访问麦克风，请检查 Windows 麦克风权限设置。');
    }
  }

  function playRecorded() {
    if (!recordedUrl) return;
    stopAllAudio();
    const audio = new Audio(recordedUrl);
    audio.play();
  }

  const retrievability = currentCard
    ? getRetrievabilityPercent(currentCard, settings.targetRetention)
    : null;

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
          <div className="mode-tabs">
            <button
              className={`mode-tab ${mode === 'context' ? 'active' : ''}`}
              onClick={() => setMode('context')}
            >
              <BookOpen size={15} />
              语境词卡
            </button>
            <button
              className={`mode-tab ${mode === 'audio' ? 'active' : ''}`}
              onClick={() => setMode('audio')}
            >
              <Headphones size={15} />
              纯听音辨词
            </button>
            <button
              className={`mode-tab ${mode === 'shadowing' ? 'active' : ''}`}
              onClick={() => setMode('shadowing')}
            >
              <Mic size={15} />
              原句跟读
            </button>
          </div>

          <div className="row-gap" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <span>
              待复习：<strong>{dueQueue.length}</strong>
            </span>
            <span>·</span>
            <span>
              本次已完成：<strong>{reviewedCount}</strong>
            </span>
            <span>·</span>
            <span>FSRS 目标留存率：{Math.round(settings.targetRetention * 100)}%</span>
          </div>
        </div>

        {!currentCard ? (
          <div
            className="card-panel"
            style={{
              marginTop: 28,
              textAlign: 'center',
              padding: '48px 28px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14
            }}
          >
            <CheckCircle2 size={46} color="#16a34a" />
            <h2 style={{ margin: 0 }}>
              {vocab.length === 0
                ? '生词本还是空的'
                : '当前 FSRS 到期生词已全部复习完！'}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: 480, lineHeight: 1.6 }}>
              {vocab.length === 0
                ? '去「阅读记词」读一篇雅思阅读或论文，点击不认识的单词加入生词本，系统就会按真正的遗忘曲线为你安排复习。'
                : 'FSRS 已经根据你刚才的表现动态计算好每个词的下次最佳复习时间。现在最有效率的做法是去读新文章，而不是盲目重复刷已记住的词。'}
            </p>
            <div className="row-gap" style={{ marginTop: 6 }}>
              <button className="btn btn-primary" onClick={onGoReader}>
                去阅读文章记新词
              </button>
              {vocab.length > 0 && !practiceAll && (
                <button className="btn" onClick={() => setPracticeAll(true)}>
                  提前加练所有词 ({vocab.length})
                </button>
              )}
              {practiceAll && (
                <button className="btn" onClick={() => setPracticeAll(false)}>
                  切回仅看到期词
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
                {currentCard.articleTitle && (
                  <span>出处：{currentCard.articleTitle}</span>
                )}
              </div>
              <div className="row-gap">
                <span>
                  预测记忆留存率：
                  <strong>
                    {retrievability !== null ? `${retrievability}%` : '首次学习'}
                  </strong>
                </span>
                <span>·</span>
                <span>稳定度 S = {currentCard.fsrs.stability.toFixed(1)} 天</span>
                <span>·</span>
                <span>已复习 {currentCard.fsrs.reps} 次</span>
              </div>
            </div>

            <div className="review-front">
              {mode === 'audio' && !revealed ? (
                <div className="review-masked">
                  <Headphones size={36} color="var(--accent)" />
                  <div style={{ fontWeight: 600, fontSize: 16, color: 'var(--text-primary)' }}>
                    纯听音辨词模式（拼写已隐藏）
                  </div>
                  <div style={{ fontSize: 13 }}>
                    先靠耳朵听出单词和原句意思，再按空格或点击下方核对拼写与释义
                  </div>
                  <div className="row-gap">
                    <button
                      className="btn btn-primary"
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
                      <Volume2 size={15} />
                      听单词 1.0x (R)
                    </button>
                    <button
                      className="btn"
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
                      听单词 0.75x
                    </button>
                    {currentCard.sentence && (
                      <button
                        className="btn btn-soft"
                        onClick={() =>
                          playTextAudio(currentCard.sentence, {
                            accent: settings.accent,
                            rate: settings.speechRate
                          })
                        }
                      >
                        <Volume2 size={15} />
                        听原句语境
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="review-word">{currentCard.word}</div>
                  {currentCard.phonetic && (
                    <div style={{ color: 'var(--text-muted)', marginBottom: 12 }}>
                      {currentCard.phonetic}
                    </div>
                  )}
                  <div className="row-gap" style={{ justifyContent: 'center' }}>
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
                      单词发音 (R)
                    </button>
                    {currentCard.sentence && (
                      <>
                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            playTextAudio(currentCard.sentence, {
                              accent: settings.accent,
                              rate: 1.0
                            })
                          }
                        >
                          <Volume2 size={14} />
                          原句 1.0x
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            playTextAudio(currentCard.sentence, {
                              accent: settings.accent,
                              rate: 0.75
                            })
                          }
                        >
                          原句 0.75x 慢速
                        </button>
                      </>
                    )}
                  </div>

                  {currentCard.sentence && (
                    <div className="review-sentence">
                      {renderHighlightedSentence(
                        currentCard.sentence,
                        currentCard.word
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Shadowing Mic Controls */}
              {mode === 'shadowing' && (
                <div className="shadow-bar">
                  <div style={{ fontSize: 13, color: '#166534', textAlign: 'left' }}>
                    <strong>跟读口语训练：</strong>先听一遍原句慢速示范，再点击录音大声读出来回放对比。
                  </div>
                  <div className="row-gap">
                    <button
                      className={`btn btn-sm ${isRecording ? 'btn-danger' : 'btn-primary'}`}
                      onClick={toggleRecording}
                    >
                      {isRecording ? <Square size={13} /> : <Mic size={13} />}
                      {isRecording ? '停止录音' : '开始跟读录音'}
                    </button>
                    {recordedUrl && (
                      <button className="btn btn-sm" onClick={playRecorded}>
                        <Play size={13} />
                        回放我的发音
                      </button>
                    )}
                  </div>
                  {micError && (
                    <div style={{ width: '100%', fontSize: 12, color: 'var(--danger)' }}>
                      {micError}
                    </div>
                  )}
                </div>
              )}

              {!revealed ? (
                <div style={{ marginTop: 26 }}>
                  <button
                    className="btn btn-primary"
                    style={{ padding: '11px 32px', fontSize: 15 }}
                    onClick={() => setRevealed(true)}
                  >
                    <Eye size={16} />
                    显示释义与语境 (Space)
                  </button>
                </div>
              ) : (
                <div className="review-answer">
                  <div className="answer-zh">
                    {currentCard.zhMeaning
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((line, i) => {
                        const m = line
                          .trim()
                          .match(
                            /^((?:n|v|vt|vi|adj|adv|prep|conj|pron|art|num|int|aux|abbr|pl|det)\.)\s*(.*)$/i
                          );
                        return (
                          <div key={i} className="zh-meaning-line">
                            {m ? (
                              <>
                                <span className="pos-tag">{m[1].toLowerCase()}</span>
                                <span className="zh-meaning-text">{m[2]}</span>
                              </>
                            ) : (
                              <span className="zh-meaning-text">{line}</span>
                            )}
                          </div>
                        );
                      })}
                  </div>

                  {currentCard.aiMnemonic && (
                    <div className="ai-box">{currentCard.aiMnemonic}</div>
                  )}

                  {((currentCard.mnemonics && currentCard.mnemonics.length > 0) ||
                    (currentCard.etymologies && currentCard.etymologies.length > 0)) && (
                    <div className="mnemonic-card">
                      {currentCard.mnemonics?.map((m, i) => (
                        <div key={`rm-${i}`}>
                          {m.segments.length > 0 && (
                            <div className="mnemonic-segments" style={{ marginBottom: 4 }}>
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
                      {currentCard.etymologies?.map((et, i) => (
                        <div key={`re-${i}`}>{et}</div>
                      ))}
                    </div>
                  )}

                  {currentCard.phrases && currentCard.phrases.length > 0 && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      <strong>高频搭配：</strong>
                      {currentCard.phrases
                        .slice(0, 3)
                        .map((p) => `${p.phrase}（${p.meaning}）`)
                        .join(' · ')}
                    </div>
                  )}

                  {mode === 'audio' && currentCard.sentence && (
                    <div className="sentence-box">
                      {renderHighlightedSentence(
                        currentCard.sentence,
                        currentCard.word
                      )}
                    </div>
                  )}

                  {currentCard.enDefinitions.length > 0 && (
                    <ul className="en-def-list">
                      {currentCard.enDefinitions.map((def, i) => (
                        <li key={i}>{def}</li>
                      ))}
                    </ul>
                  )}

                  {currentCard.notes && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      <strong>备注：</strong>
                      {currentCard.notes}
                    </div>
                  )}

                  <div className="rating-grid">
                    {previews.map((p) => (
                      <button
                        key={p.rating}
                        className={`rating-btn r${p.rating}`}
                        onClick={() => handleRate(p.rating)}
                      >
                        <span className="rating-title">
                          {p.rating}. {p.label}
                        </span>
                        <span className="rating-interval">{p.intervalText}</span>
                        <span className="rating-hint">{p.hint}</span>
                      </button>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'center',
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      marginTop: 4
                    }}
                  >
                    快捷键：Space 显示答案 · 1/2/3/4 评分 · R 重播发音
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {practiceAll && currentCard && (
          <div style={{ marginTop: 12, textAlign: 'center' }}>
            <button
              className="btn btn-sm"
              onClick={() => setPracticeAll(false)}
            >
              <RotateCcw size={13} />
              退出提前加练，返回正常 FSRS 队列
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
