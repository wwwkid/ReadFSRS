import { VocabItem } from '../types';

export interface TextToken {
  text: string;
  isWord: boolean;
  normalized?: string;
  sentenceIndex: number;
  phraseMatch?: VocabItem;
}

export interface ParsedParagraph {
  paragraphIndex: number;
  sentences: string[];
  tokens: TextToken[];
}

export function normalizeKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Splits a paragraph into sentences while preserving academic abbreviations.
 */
export function splitSentences(paragraph: string): string[] {
  const cleaned = paragraph.trim();
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g);
  if (!matches) return [cleaned];

  const merged: string[] = [];
  for (const raw of matches) {
    const piece = raw.trim();
    if (!piece) continue;
    if (
      merged.length > 0 &&
      /\b(?:e\.g|i\.e|et al|Fig|Eq|Dr|Prof|Mr|Ms|vs|No|Vol)\.$/.test(
        merged[merged.length - 1]
      )
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${piece}`;
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

/**
 * Simple morphological candidates so inflected forms (e.g. "mitigated", "hypotheses")
 * match saved base words ("mitigate", "hypothesis") when highlighting in articles.
 */
export function getLookupCandidates(word: string): string[] {
  const w = normalizeKey(word);
  const candidates = new Set<string>([w]);
  if (w.length <= 3) return [w];

  if (w.endsWith('ies') && w.length > 4) {
    candidates.add(w.slice(0, -3) + 'y');
  }
  if (w.endsWith('es') && w.length > 4) {
    candidates.add(w.slice(0, -2));
    candidates.add(w.slice(0, -1));
  }
  if (w.endsWith('s') && !w.endsWith('ss')) {
    candidates.add(w.slice(0, -1));
  }
  if (w.endsWith('ied') && w.length > 4) {
    candidates.add(w.slice(0, -3) + 'y');
  }
  if (w.endsWith('ed') && w.length > 4) {
    candidates.add(w.slice(0, -2));
    candidates.add(w.slice(0, -1));
    if (w[w.length - 3] === w[w.length - 4]) {
      candidates.add(w.slice(0, -3));
    }
  }
  if (w.endsWith('ing') && w.length > 5) {
    candidates.add(w.slice(0, -3));
    candidates.add(w.slice(0, -3) + 'e');
    if (w[w.length - 4] === w[w.length - 5]) {
      candidates.add(w.slice(0, -4));
    }
  }
  return Array.from(candidates);
}

export function findVocabMatch(
  word: string,
  vocabMap: Map<string, VocabItem>
): VocabItem | undefined {
  const candidates = getLookupCandidates(word);
  for (const c of candidates) {
    const found = vocabMap.get(c);
    if (found) return found;
  }
  return undefined;
}

export function parseArticleToParagraphs(content: string): ParsedParagraph[] {
  const rawParagraphs = content
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter(Boolean);

  return rawParagraphs.map((para, pIdx) => {
    const sentences = splitSentences(para);
    const tokens: TextToken[] = [];

    sentences.forEach((sentence, sIdx) => {
      const regex = /([A-Za-z]+(?:['’-][A-Za-z]+)*)|([^A-Za-z]+)/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(sentence)) !== null) {
        if (match[1]) {
          tokens.push({
            text: match[1],
            isWord: true,
            normalized: normalizeKey(match[1]),
            sentenceIndex: sIdx
          });
        } else if (match[2]) {
          tokens.push({
            text: match[2],
            isWord: false,
            sentenceIndex: sIdx
          });
        }
      }
      if (sIdx < sentences.length - 1) {
        tokens.push({ text: ' ', isWord: false, sentenceIndex: sIdx });
      }
    });

    return {
      paragraphIndex: pIdx,
      sentences,
      tokens
    };
  });
}
