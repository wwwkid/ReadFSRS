let currentAudio: HTMLAudioElement | null = null;

export function stopAllAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakWithWebSpeech(
  text: string,
  accent: 'uk' | 'us' = 'uk',
  rate = 1.0
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
    utterance.lang = targetLang;
    utterance.rate = rate;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Plays natural online dictionary voice (with adjustable playbackRate) and gracefully
 * falls back to local system Web Speech API when offline or unavailable.
 */
export async function playTextAudio(
  text: string,
  options: {
    accent?: 'uk' | 'us';
    rate?: number;
    audioUrl?: string;
    preferWebSpeech?: boolean;
  } = {}
): Promise<void> {
  const { accent = 'uk', rate = 1.0, audioUrl, preferWebSpeech = false } = options;
  const trimmed = text.trim();
  if (!trimmed) return;

  stopAllAudio();

  // For long sentences (> 140 chars), Web Speech API is smoother and supports full sentence rate cleanly
  if (preferWebSpeech || trimmed.length > 140) {
    await speakWithWebSpeech(trimmed, accent, rate);
    return;
  }

  const candidateUrl =
    audioUrl ||
    `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(trimmed)}&type=${
      accent === 'uk' ? 1 : 2
    }`;

  try {
    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(candidateUrl);
      audio.playbackRate = rate;
      currentAudio = audio;

      const timeout = setTimeout(() => {
        reject(new Error('Audio timeout'));
      }, 4500);

      audio.oncanplaythrough = () => clearTimeout(timeout);
      audio.onended = () => {
        clearTimeout(timeout);
        resolve();
      };
      audio.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Audio error'));
      };
      audio.play().catch((err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  } catch {
    await speakWithWebSpeech(trimmed, accent, rate);
  }
}
