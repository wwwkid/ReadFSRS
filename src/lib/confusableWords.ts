import { SimilarWordItem, VocabItem } from '../types';

/**
 * High-frequency IELTS / CET-6 / Academic confusable spelling groups.
 */
export const CONFUSABLE_GROUPS: Array<Array<{ word: string; zhMeaning: string }>> = [
  [
    { word: 'adapt', zhMeaning: 'v. 适应；改编' },
    { word: 'adopt', zhMeaning: 'v. 采纳；收养' },
    { word: 'adept', zhMeaning: 'adj. 熟练的，擅长的' }
  ],
  [
    { word: 'affect', zhMeaning: 'v. 影响；感动' },
    { word: 'effect', zhMeaning: 'n. 效果，影响；v. 促使，实现' },
    { word: 'effort', zhMeaning: 'n. 努力，尝试' }
  ],
  [
    { word: 'complement', zhMeaning: 'n./v. 补充，互补' },
    { word: 'compliment', zhMeaning: 'n./v. 赞美，恭维' },
    { word: 'implement', zhMeaning: 'v. 实施，执行；n. 工具' }
  ],
  [
    { word: 'compensate', zhMeaning: 'v. 补偿，赔偿，抵消' },
    { word: 'comprehend', zhMeaning: 'v. 理解，领会' },
    { word: 'compromise', zhMeaning: 'n./v. 妥协，折中；危害' }
  ],
  [
    { word: 'discrete', zhMeaning: 'adj. 离散的，分离的，不连续的' },
    { word: 'discreet', zhMeaning: 'adj. 谨慎的，慎重的' }
  ],
  [
    { word: 'principal', zhMeaning: 'adj. 主要的；n. 校长；本金' },
    { word: 'principle', zhMeaning: 'n. 原则，原理，法则' }
  ],
  [
    { word: 'stationary', zhMeaning: 'adj. 静止的，固定的' },
    { word: 'stationery', zhMeaning: 'n. 文具，信纸' }
  ],
  [
    { word: 'eminent', zhMeaning: 'adj. 杰出的，著名的' },
    { word: 'imminent', zhMeaning: 'adj. 即将来临的，迫在眉睫的' },
    { word: 'prominent', zhMeaning: 'adj. 显著的，突出的，重要的' }
  ],
  [
    { word: 'alleviate', zhMeaning: 'v. 缓解，减轻' },
    { word: 'elevate', zhMeaning: 'v. 提升，举起，提高' },
    { word: 'evaluate', zhMeaning: 'v. 评估，评价' }
  ],
  [
    { word: 'mitigate', zhMeaning: 'v. 减轻，缓和（风险/问题）' },
    { word: 'migrate', zhMeaning: 'v. 迁移，移居' },
    { word: 'militate', zhMeaning: 'v. 产生不利影响，起阻碍作用' }
  ],
  [
    { word: 'corroborate', zhMeaning: 'v. 证实，确证（论点/证据）' },
    { word: 'collaborate', zhMeaning: 'v. 合作，协作' },
    { word: 'elaborate', zhMeaning: 'v. 详细阐述；adj. 精巧复杂的' }
  ],
  [
    { word: 'simulate', zhMeaning: 'v. 模拟，仿真' },
    { word: 'stimulate', zhMeaning: 'v. 刺激，激发，促进' },
    { word: 'simultaneous', zhMeaning: 'adj. 同时发生的' }
  ],
  [
    { word: 'elicit', zhMeaning: 'v. 引出，诱出（信息/反应）' },
    { word: 'illicit', zhMeaning: 'adj. 非法的，违禁的' },
    { word: 'explicit', zhMeaning: 'adj. 明确的，显式的' },
    { word: 'implicit', zhMeaning: 'adj. 含蓄的，隐式的' }
  ],
  [
    { word: 'contend', zhMeaning: 'v. 主张，声称；竞争' },
    { word: 'content', zhMeaning: 'n. 内容；adj. 满意的' },
    { word: 'context', zhMeaning: 'n. 语境，上下文，背景' }
  ],
  [
    { word: 'assure', zhMeaning: 'v. 向……保证，使确信' },
    { word: 'ensure', zhMeaning: 'v. 确保，保证' },
    { word: 'insure', zhMeaning: 'v. 给……投保' }
  ],
  [
    { word: 'allusion', zhMeaning: 'n. 暗指，典故' },
    { word: 'illusion', zhMeaning: 'n. 错觉，幻觉' },
    { word: 'delusion', zhMeaning: 'n. 妄想，欺骗' }
  ],
  [
    { word: 'attribute', zhMeaning: 'v. 归因于；n. 属性，特征' },
    { word: 'contribute', zhMeaning: 'v. 贡献；促成；投稿' },
    { word: 'distribute', zhMeaning: 'v. 分配，分布，分发' }
  ],
  [
    { word: 'conscience', zhMeaning: 'n. 良心，道德心' },
    { word: 'conscious', zhMeaning: 'adj. 有意识的，清醒的' },
    { word: 'consensus', zhMeaning: 'n. 共识，一致意见' }
  ],
  [
    { word: 'decent', zhMeaning: 'adj. 体面的，像样的' },
    { word: 'descent', zhMeaning: 'n. 下降，梯度下降；血统' },
    { word: 'dissent', zhMeaning: 'n./v. 异议，不同意' }
  ],
  [
    { word: 'precede', zhMeaning: 'v. 在……之前，先于' },
    { word: 'proceed', zhMeaning: 'v. 继续进行，着手' },
    { word: 'exceed', zhMeaning: 'v. 超过，超出' }
  ],
  [
    { word: 'prescribe', zhMeaning: 'v. 规定；开处方' },
    { word: 'subscribe', zhMeaning: 'v. 订阅；赞同' },
    { word: 'describe', zhMeaning: 'v. 描述，刻画' },
    { word: 'inscribe', zhMeaning: 'v. 铭刻，题写' }
  ],
  [
    { word: 'retain', zhMeaning: 'v. 保留，保持，记住' },
    { word: 'attain', zhMeaning: 'v. 达到，获得' },
    { word: 'sustain', zhMeaning: 'v. 维持，支撑，承受' },
    { word: 'contain', zhMeaning: 'v. 包含，控制' }
  ],
  [
    { word: 'respectful', zhMeaning: 'adj. 恭敬的，有礼貌的' },
    { word: 'respective', zhMeaning: 'adj. 各自的，分别的' },
    { word: 'respectable', zhMeaning: 'adj. 值得尊敬的，可观的' }
  ],
  [
    { word: 'adverse', zhMeaning: 'adj. 不利的，有害的' },
    { word: 'averse', zhMeaning: 'adj. 反对的，不愿意的' },
    { word: 'diverse', zhMeaning: 'adj. 多样的，不同的' }
  ],
  [
    { word: 'credible', zhMeaning: 'adj. 可信的，可靠的' },
    { word: 'creditable', zhMeaning: 'adj. 值得称赞的' },
    { word: 'incredible', zhMeaning: 'adj. 难以置信的，极好的' }
  ],
  [
    { word: 'diffuse', zhMeaning: 'v. 扩散，传播；adj. 漫射的' },
    { word: 'defuse', zhMeaning: 'v. 缓和，拆除（引信/危机）' },
    { word: 'refuse', zhMeaning: 'v. 拒绝；n. 垃圾' }
  ],
  [
    { word: 'insight', zhMeaning: 'n. 洞察力，深刻见解' },
    { word: 'incite', zhMeaning: 'v. 煽动，激起' },
    { word: 'cite', zhMeaning: 'v. 引用，列举' }
  ],
  [
    { word: 'persecute', zhMeaning: 'v. 迫害，虐待' },
    { word: 'prosecute', zhMeaning: 'v. 起诉，控告' },
    { word: 'execute', zhMeaning: 'v. 执行，实施' }
  ]
];

export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function isSpellingSimilar(a: string, b: string): boolean {
  const w1 = a.trim().toLowerCase();
  const w2 = b.trim().toLowerCase();
  if (!w1 || !w2 || w1 === w2) return false;
  if (w1.includes(' ') || w2.includes(' ')) return false;
  if (Math.abs(w1.length - w2.length) > 3) return false;

  const minLen = Math.min(w1.length, w2.length);
  if (minLen < 4) return false;

  const dist = levenshteinDistance(w1, w2);
  if (dist <= 2) return true;
  if (minLen >= 7 && dist <= 3 && w1.slice(0, 4) === w2.slice(0, 4)) return true;
  return false;
}

export function getBuiltinConfusables(word: string): SimilarWordItem[] {
  const key = word.trim().toLowerCase();
  const found: SimilarWordItem[] = [];
  for (const group of CONFUSABLE_GROUPS) {
    if (group.some((item) => item.word.toLowerCase() === key)) {
      for (const item of group) {
        if (item.word.toLowerCase() !== key) {
          found.push({
            word: item.word,
            zhMeaning: item.zhMeaning,
            source: 'builtin'
          });
        }
      }
    }
  }
  return found;
}

export function getVocabConfusables(
  targetWord: string,
  vocab: VocabItem[]
): SimilarWordItem[] {
  const key = targetWord.trim().toLowerCase();
  return vocab
    .filter((v) => v.normalized !== key && isSpellingSimilar(key, v.normalized))
    .slice(0, 6)
    .map((v) => ({
      word: v.word,
      zhMeaning: v.zhMeaning,
      source: 'vocab'
    }));
}

export interface LocalSimilarGroup {
  primary: VocabItem;
  matches: VocabItem[];
}

export function detectAllLocalSimilarInVocab(vocab: VocabItem[]): LocalSimilarGroup[] {
  const groups: LocalSimilarGroup[] = [];
  const singleWords = vocab.filter((v) => !v.normalized.includes(' '));

  for (const item of singleWords) {
    const matches = singleWords.filter(
      (other) => other.id !== item.id && isSpellingSimilar(item.normalized, other.normalized)
    );
    if (matches.length > 0) {
      groups.push({ primary: item, matches });
    }
  }
  return groups;
}
