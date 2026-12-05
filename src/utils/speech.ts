import { getSoundMuted } from './sound';

/**
 * Web Speech API(window.speechSynthesis) 기반 한국어 색상 이름 & 칭찬 음성 피드백
 * - 상단 효과음이 꺼져 있거나 브라우저가 speechSynthesis를 지원하지 않으면 오류 없이 조용히 무시합니다.
 * - 연속 터치 시 이전 음성을 즉시 취소(cancel)하고 새 음성을 재생합니다.
 */

const PRAISE_PHRASES = [
  '우와, 정말 멋진 공주님이네!',
  '최고야! 너무 예쁘게 칠했어!',
  '반짝반짝 마법처럼 멋져요!',
  '참 잘했어요! 멋진 화가 공주님!',
  '와아, 정말 아름다워요!',
];

let cachedKoreanVoice: SpeechSynthesisVoice | null = null;

function getKoreanVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (cachedKoreanVoice) return cachedKoreanVoice;

  try {
    const voices = window.speechSynthesis.getVoices();
    const koVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ko') && v.localService) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ko'));
    if (koVoice) {
      cachedKoreanVoice = koVoice;
    }
    return koVoice || null;
  } catch {
    return null;
  }
}

export function cancelSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function speakKorean(text: string, rate = 1.04, pitch = 1.15): void {
  if (getSoundMuted()) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (typeof SpeechSynthesisUtterance === 'undefined') return;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = 1;

    const voice = getKoreanVoice();
    if (voice) {
      utterance.voice = voice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // 브라우저 미지원 또는 정책 차단 시 앱 동작에 영향 없이 무시
  }
}

export function speakColorName(colorName: string): void {
  speakKorean(`${colorName}!`, 1.08, 1.18);
}

export function speakStickerName(stickerLabel: string): void {
  speakKorean(`${stickerLabel} 스티커!`, 1.08, 1.18);
}

export function speakPraise(): void {
  const idx = Math.floor(Math.random() * PRAISE_PHRASES.length);
  speakKorean(PRAISE_PHRASES[idx], 1.02, 1.2);
}
