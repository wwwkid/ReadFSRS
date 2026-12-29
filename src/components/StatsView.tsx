import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { AppData } from '../types';
import { getMasteryStatus, isCardDue } from '../lib/fsrsEngine';
import { toLocalDateKey } from '../lib/dateUtils';

interface StatsViewProps {
  data: AppData;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export const StatsView: React.FC<StatsViewProps> = ({ data }) => {
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth()); // 0-indexed

  const stats = useMemo(() => {
    const now = new Date();
    const counts = { new: 0, learning: 0, review: 0, mastered: 0 };
    let dueNow = 0;
    let totalReps = 0;

    // Live per-day collected count directly from actual vocab (so deleting words immediately syncs!)
    const liveNewByDay: Record<string, number> = {};
    const liveReviewsByDay: Record<string, number> = {};

    for (const v of data.vocab) {
      counts[getMasteryStatus(v)]++;
      if (isCardDue(v, now)) dueNow++;
      totalReps += v.fsrs.reps;

      const createdDay = toLocalDateKey(v.createdAt);
      liveNewByDay[createdDay] = (liveNewByDay[createdDay] || 0) + 1;

      for (const h of v.history || []) {
        if (h.date) {
          liveReviewsByDay[h.date] = (liveReviewsByDay[h.date] || 0) + 1;
        }
      }
    }

    // Merge reviews from dailyActivity as well (in case a reviewed word was later deleted)
    for (const [dayKey, act] of Object.entries(data.dailyActivity || {})) {
      if (act?.reviews > (liveReviewsByDay[dayKey] || 0)) {
        liveReviewsByDay[dayKey] = act.reviews;
      }
    }

    // Build combined day map: auto checked-in whenever newWords > 0 OR reviews > 0
    const allDays = new Set([
      ...Object.keys(liveNewByDay),
      ...Object.keys(liveReviewsByDay)
    ]);
    const dayMap: Record<string, { newWords: number; reviews: number }> = {};
    for (const k of allDays) {
      const nw = liveNewByDay[k] || 0;
      const rv = liveReviewsByDay[k] || 0;
      if (nw > 0 || rv > 0) {
        dayMap[k] = { newWords: nw, reviews: rv };
      }
    }

    // Last 14 days activity
    const days: Array<{
      date: string;
      label: string;
      reviews: number;
      newWords: number;
    }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toLocalDateKey(d);
      const entry = dayMap[iso];
      days.push({
        date: iso,
        label: iso.slice(5),
        reviews: entry?.reviews || 0,
        newWords: entry?.newWords || 0
      });
    }

    // Compute current streak & total check-in days
    const totalCheckInDays = Object.keys(dayMap).length;
    let streak = 0;
    const probe = new Date();
    // If today has no activity yet, check starting from yesterday for ongoing streak
    const todayIso = toLocalDateKey(probe);
    if (!dayMap[todayIso]) {
      probe.setDate(probe.getDate() - 1);
    }
    while (dayMap[toLocalDateKey(probe)]) {
      streak++;
      probe.setDate(probe.getDate() - 1);
    }

    const maxBar = Math.max(5, ...days.map((d) => d.reviews + d.newWords));
    return {
      counts,
      dueNow,
      totalReps,
      days,
      maxBar,
      dayMap,
      streak,
      totalCheckInDays,
      todayIso
    };
  }, [data]);

  // Monthly calendar cells (Monday-first grid)
  const calendarModel = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> Monday-first offset: Mon=0..Sun=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{
      key: string;
      dayNum?: number;
      iso?: string;
      newWords: number;
      reviews: number;
      isToday: boolean;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ key: `pad-${i}`, newWords: 0, reviews: 0, isToday: false });
    }

    let monthCheckedCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      const entry = stats.dayMap[iso];
      const nw = entry?.newWords || 0;
      const rv = entry?.reviews || 0;
      if (nw > 0 || rv > 0) monthCheckedCount++;
      cells.push({
        key: iso,
        dayNum: d,
        iso,
        newWords: nw,
        reviews: rv,
        isToday: iso === stats.todayIso
      });
    }

    return { cells, monthCheckedCount };
  }, [calYear, calMonth, stats.dayMap, stats.todayIso]);

  function shiftMonth(delta: number) {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  }

  const total = Math.max(1, data.vocab.length);

  return (
    <div className="page-scroll">
      <div className="page-container">
        <h2 style={{ margin: '0 0 16px', fontSize: 20 }}>FSRS 学习与记忆统计</h2>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">当前待复习（已到期）</div>
            <div className="stat-value" style={{ color: 'var(--accent)' }}>
              {stats.dueNow}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">累计收集生词</div>
            <div className="stat-value">{data.vocab.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">已牢固掌握（S ≥ 21天）</div>
            <div className="stat-value" style={{ color: '#16a34a' }}>
              {stats.counts.mastered}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">累计 FSRS 复习次数</div>
            <div className="stat-value">{stats.totalReps}</div>
          </div>
        </div>

        {/* Mastery Distribution */}
        <div className="card-panel" style={{ marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 15 }}>生词掌握度分布</h3>
          <div
            style={{
              display: 'flex',
              height: 14,
              borderRadius: 99,
              overflow: 'hidden',
              background: 'var(--bg-subtle)',
              marginBottom: 14
            }}
          >
            {data.vocab.length > 0 && (
              <>
                <div
                  style={{
                    width: `${(stats.counts.new / total) * 100}%`,
                    background: 'var(--new-border)'
                  }}
                  title={`新词: ${stats.counts.new}`}
                />
                <div
                  style={{
                    width: `${(stats.counts.learning / total) * 100}%`,
                    background: 'var(--learning-border)'
                  }}
                  title={`学习中: ${stats.counts.learning}`}
                />
                <div
                  style={{
                    width: `${(stats.counts.review / total) * 100}%`,
                    background: 'var(--review-border)'
                  }}
                  title={`巩固中: ${stats.counts.review}`}
                />
                <div
                  style={{
                    width: `${(stats.counts.mastered / total) * 100}%`,
                    background: 'var(--mastered-border)'
                  }}
                  title={`已掌握: ${stats.counts.mastered}`}
                />
              </>
            )}
          </div>

          <div className="row-gap" style={{ gap: 22, fontSize: 13 }}>
            <span className="legend-dot">
              <span className="dot dot-new" /> 新词：{stats.counts.new}
            </span>
            <span className="legend-dot">
              <span className="dot dot-learning" /> 学习中：{stats.counts.learning}
            </span>
            <span className="legend-dot">
              <span className="dot dot-review" /> 巩固中：{stats.counts.review}
            </span>
            <span className="legend-dot">
              <span className="dot dot-mastered" /> 已掌握：{stats.counts.mastered}
            </span>
          </div>
        </div>

        {/* Fixed Aligned 14-Day Bar Chart */}
        <div className="card-panel" style={{ marginBottom: 18 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 15 }}>
              近 14 天学习量（每日收录新词 + 复习次数）
            </h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              已与生词本实时同步
            </span>
          </div>

          <div className="bar-chart-grid">
            {stats.days.map((d) => {
              const totalCount = d.reviews + d.newWords;
              const pct =
                totalCount > 0
                  ? Math.max(8, Math.round((totalCount / stats.maxBar) * 100))
                  : 0;
              return (
                <div
                  key={d.date}
                  className="bar-col"
                  title={`${d.date}：收录 ${d.newWords} 词，复习 ${d.reviews} 次`}
                >
                  <div className="bar-count-label">
                    {totalCount > 0 ? totalCount : ''}
                  </div>
                  <div className="bar-track">
                    {pct > 0 && (
                      <div className="bar-fill" style={{ height: `${pct}%` }} />
                    )}
                  </div>
                  <div className="bar-date-label">{d.label}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Automatic Study Check-in Monthly Calendar */}
        <div className="card-panel">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 14
            }}
          >
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Calendar size={16} color="var(--accent)" />
                每日学习自动打卡日历
              </h3>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                无需手动点签到：当天只要有收录生词或完成复习，即自动点亮打卡
              </div>
            </div>

            <div className="row-gap" style={{ gap: 10 }}>
              <span
                style={{
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  color: '#d97706',
                  fontWeight: 600
                }}
              >
                <Flame size={14} /> 连续 {stats.streak} 天
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                本月 {calendarModel.monthCheckedCount} 天 · 累计 {stats.totalCheckInDays} 天
              </span>
              <div className="row-gap" style={{ gap: 4 }}>
                <button
                  className="btn btn-sm btn-icon"
                  title="上个月"
                  onClick={() => shiftMonth(-1)}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: 13, fontWeight: 700, minWidth: 82, textAlign: 'center' }}>
                  {calYear}年{calMonth + 1}月
                </span>
                <button
                  className="btn btn-sm btn-icon"
                  title="下个月"
                  onClick={() => shiftMonth(1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="cal-weekdays">
            {WEEKDAYS.map((w) => (
              <div key={w}>周{w}</div>
            ))}
          </div>

          <div className="cal-grid">
            {calendarModel.cells.map((cell) => {
              if (!cell.dayNum) {
                return <div key={cell.key} className="cal-cell empty" />;
              }
              const score = cell.newWords + cell.reviews;
              const levelClass =
                score >= 15
                  ? 'checked-3'
                  : score >= 5
                  ? 'checked-2'
                  : score >= 1
                  ? 'checked-1'
                  : '';

              return (
                <div
                  key={cell.key}
                  className={`cal-cell ${levelClass} ${
                    cell.isToday ? 'today' : ''
                  }`}
                  title={
                    score > 0
                      ? `${cell.iso} 已自动打卡：收录 ${cell.newWords} 词，复习 ${cell.reviews} 次`
                      : `${cell.iso} 暂无学习记录`
                  }
                >
                  <div className="cal-day-num">
                    <span>{cell.dayNum}</span>
                    {score > 0 && <span className="cal-check-dot">✓</span>}
                  </div>
                  {score > 0 && (
                    <div className="cal-badges">
                      {cell.newWords > 0 && (
                        <span className="cal-mini">+{cell.newWords}词</span>
                      )}
                      {cell.reviews > 0 && (
                        <span className="cal-mini">{cell.reviews}复</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
