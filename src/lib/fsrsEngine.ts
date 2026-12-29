import {
  Card,
  Grade,
  Rating,
  State,
  createEmptyCard,
  fsrs,
  generatorParameters
} from 'ts-fsrs';
import { MasteryStatus, SerializedFsrsCard, VocabItem } from '../types';

export function serializeCard(card: Card): SerializedFsrsCard {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: Number(card.state),
    last_review: card.last_review ? card.last_review.toISOString() : undefined
  };
}

export function deserializeCard(raw: SerializedFsrsCard): Card {
  return {
    due: new Date(raw.due),
    stability: raw.stability,
    difficulty: raw.difficulty,
    elapsed_days: raw.elapsed_days,
    scheduled_days: raw.scheduled_days,
    reps: raw.reps,
    lapses: raw.lapses,
    state: raw.state as State,
    last_review: raw.last_review ? new Date(raw.last_review) : undefined
  };
}

export function createInitialFsrsCard(now = new Date()): SerializedFsrsCard {
  return serializeCard(createEmptyCard(now));
}

export function createScheduler(targetRetention = 0.9) {
  const safeRetention = Math.min(0.97, Math.max(0.75, targetRetention));
  const params = generatorParameters({
    request_retention: safeRetention,
    maximum_interval: 365,
    enable_fuzz: true,
    enable_short_term: true
  });
  return fsrs(params);
}

export function isCardDue(item: VocabItem, now = new Date()): boolean {
  return new Date(item.fsrs.due).getTime() <= now.getTime();
}

/**
 * Computes real FSRS retrievability percentage (0-100) at the given moment.
 */
export function getRetrievabilityPercent(
  item: VocabItem,
  targetRetention = 0.9,
  now = new Date()
): number | null {
  if (item.fsrs.state === State.New || !item.fsrs.last_review) {
    return null;
  }
  const scheduler = createScheduler(targetRetention);
  const card = deserializeCard(item.fsrs);
  const r = scheduler.get_retrievability(card, now, false);
  if (typeof r !== 'number' || Number.isNaN(r)) return null;
  return Math.round(r * 100);
}

export function getMasteryStatus(item: VocabItem): MasteryStatus {
  const { state, stability, reps } = item.fsrs;
  if (state === State.New || reps === 0) return 'new';
  if (state === State.Learning || state === State.Relearning) return 'learning';
  if (state === State.Review && stability >= 21) return 'mastered';
  return 'review';
}

export function getMasteryLabel(status: MasteryStatus): string {
  switch (status) {
    case 'new':
      return '新词';
    case 'learning':
      return '学习中';
    case 'review':
      return '巩固中';
    case 'mastered':
      return '已掌握';
  }
}

export function formatIntervalFromNow(dueDate: Date, now = new Date()): string {
  const diffMs = Math.max(0, dueDate.getTime() - now.getTime());
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return '< 1 分钟';
  if (mins < 60) return `${mins} 分钟`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} 小时`;
  const days = Math.round(diffMs / 86400000);
  if (days < 30) return `${days} 天`;
  const months = +(days / 30).toFixed(1);
  if (months < 12) return `${months} 个月`;
  const years = +(days / 365).toFixed(1);
  return `${years} 年`;
}

export interface RatingPreview {
  rating: 1 | 2 | 3 | 4;
  label: string;
  hint: string;
  intervalText: string;
  nextCard: SerializedFsrsCard;
}

export function previewRatings(
  item: VocabItem,
  targetRetention = 0.9,
  now = new Date()
): RatingPreview[] {
  const scheduler = createScheduler(targetRetention);
  const card = deserializeCard(item.fsrs);
  const outcomes = scheduler.repeat(card, now);

  const grades: Array<{
    grade: Grade;
    rating: 1 | 2 | 3 | 4;
    label: string;
    hint: string;
  }> = [
    { grade: Rating.Again, rating: 1, label: '重来', hint: '完全忘了' },
    { grade: Rating.Hard, rating: 2, label: '困难', hint: '想了很久' },
    { grade: Rating.Good, rating: 3, label: '良好', hint: '正常想起' },
    { grade: Rating.Easy, rating: 4, label: '简单', hint: '脱口而出' }
  ];

  return grades.map(({ grade, rating, label, hint }) => {
    const next = outcomes[grade].card;
    return {
      rating,
      label,
      hint,
      intervalText: formatIntervalFromNow(next.due, now),
      nextCard: serializeCard(next)
    };
  });
}

export function applyFsrsRating(
  item: VocabItem,
  rating: 1 | 2 | 3 | 4,
  targetRetention = 0.9,
  now = new Date()
): SerializedFsrsCard {
  const previews = previewRatings(item, targetRetention, now);
  const hit = previews.find((p) => p.rating === rating);
  if (!hit) return item.fsrs;
  return hit.nextCard;
}
