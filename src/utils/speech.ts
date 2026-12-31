import { getSoundMuted } from './sound';

/**
 * Web Speech API(window.speechSynthesis) 기반 한국어 색상 이름 & 칭찬 음성 피드백
 * - 상단 효과음이 꺼져 있거나 브라우저가 speechSynthesis를 지원하지 않으면 오류 없이 조용히 무시합니다.
 * - iOS Safari voice 지정 무음 버그 우회, Chrome 발화 중 GC 끊김 방지, Android ko_KR 정규화 및 paused 복구를 지원합니다.
 */

const PRAISE_PHRASES = [
  '우와, 정말 멋진 공주님이네!',
  '최고야! 너무 예쁘게 칠했어!',
  '반짝반짝 마법처럼 멋져요!',
  '참 잘했어요! 멋진 화가 공주님!',
  '와아, 정말 아름다워요!',
];

const hasWindow = typeof window !== 'undefined';
const hasSpeech =
  hasWindow && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

const isIOS =
  hasWindow &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let cachedVoices: SpeechSynthesisVoice[] = [];
// Chrome에서 발화 도중 GC로 끊기는 문제를 막기 위해 현재 발화 객체를 모듈 변수에 보관
let activeUtterance: SpeechSynthesisUtterance | null = null;
let lastPraiseIndex = -1;

function normalizeLang(lang: string): string {
  // 일부 안드로이드 크롬/삼성 인터넷은 'ko_KR' 형식으로 반환
  return (lang || '').toLowerCase().replace('_', '-');
}

function refreshVoices(): void {
  if (!hasSpeech) return;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      cachedVoices = voices;
    }
  } catch {
    // ignore
  }
}

function findKoreanVoice(): SpeechSynthesisVoice | null {
  if (cachedVoices.length === 0) refreshVoices();
  const koVoices = cachedVoices.filter((v) => normalizeLang(v.lang).startsWith('ko'));
  return koVoices.find((v) => v.localService) || koVoices[0] || null;
}

if (hasWindow) {
  if (hasSpeech) {
    refreshVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
    } else {
      synth.onvoiceschanged = refreshVoices;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelSpeech();
    }
  });
}

export function cancelSpeech(): void {
  if (!hasSpeech) return;
  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
  activeUtterance = null;
}

function speakKorean(text: string, rate = 1.04, pitch = 1.15): void {
  if (getSoundMuted()) return;
  if (!hasSpeech) return;

  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    // 안드로이드 크롬: 백그라운드 복귀 후 paused 상태로 멈추는 버그 대응
    if (synth.paused) {
      synth.resume();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = 1;

    // iOS Safari에서는 utterance.voice 지정 시 일부 음성에서 무음/실패가 발생할 수 있어 lang만 지정
    if (!isIOS) {
      const voice = findKoreanVoice();
      if (voice) {
        utterance.voice = voice;
      }
    }

    utterance.onend = () => {
      if (activeUtterance === utterance) activeUtterance = null;
    };
    utterance.onerror = () => {
      if (activeUtterance === utterance) activeUtterance = null;
    };

    activeUtterance = utterance;
    synth.speak(utterance);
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
  let idx = Math.floor(Math.random() * PRAISE_PHRASES.length);
  if (idx === lastPraiseIndex) {
    idx = (idx + 1) % PRAISE_PHRASES.length;
  }
  lastPraiseIndex = idx;
  speakKorean(PRAISE_PHRASES[idx], 1.02, 1.2);
}
