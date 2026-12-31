/**
 * iOS Safari, Samsung Internet, Chrome 등 표준 모바일 브라우저 호환 Web Audio API 효과음 유틸리티
 * - 외부 MP3/WAV 파일 없이 Web Audio API로 합성하여 네트워크 오류나 코덱 문제 없이 동작합니다.
 * - iOS 16.4+ 무음 스위치 우회(audioSession), 캡처 단계 1샘플 무음 버퍼 잠금 해제, 백그라운드 복귀 재개를 지원합니다.
 */

type SoundEffectKind = 'pop' | 'fill' | 'save' | 'magic' | 'undo';
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

const hasWindow = typeof window !== 'undefined';

let sharedAudioCtx: AudioContext | null = null;
let isSoundMuted = false;

function setPlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as AudioSessionNavigator;
  if (nav.audioSession && nav.audioSession.type !== 'playback') {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      // ignore
    }
  }
}

function getAudioContext(): AudioContext | null {
  if (!hasWindow) return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }

  return sharedAudioCtx;
}

function resumeAudioContext(): void {
  const ctx = getAudioContext();
  // iOS는 전화/백그라운드 전환 후 'interrupted' 상태가 될 수 있으므로 running이 아니면 재개 시도
  if (ctx && ctx.state !== 'running') {
    void ctx.resume().catch(() => {
      // 브라우저 자동재생 정책으로 차단된 경우 무시
    });
  }
}

function unlockWebAudio(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'running') return;
  resumeAudioContext();
  // iOS Safari 잠금 해제를 위한 1샘플 무음 재생
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

function handleUserGesture(): void {
  setPlaybackAudioSession();
  unlockWebAudio();
}

if (hasWindow) {
  const gestureOptions: AddEventListenerOptions = { capture: true, passive: true };
  for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, handleUserGesture, gestureOptions);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      resumeAudioContext();
    }
  });
}

export function setSoundMuted(muted: boolean): void {
  isSoundMuted = muted;
}

export function getSoundMuted(): boolean {
  return isSoundMuted;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.14
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSoundEffect(kind: SoundEffectKind): void {
  if (isSoundMuted) return;
  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;
  resumeAudioContext();

  try {
    if (kind === 'pop') {
      playTone(ctx, 520, 0, 0.08, 'sine', 0.08);
    } else if (kind === 'fill') {
      playTone(ctx, 440, 0, 0.09, 'triangle', 0.12);
      playTone(ctx, 660, 0.05, 0.12, 'sine', 0.12);
    } else if (kind === 'undo') {
      playTone(ctx, 480, 0, 0.08, 'sine', 0.1);
      playTone(ctx, 360, 0.05, 0.1, 'sine', 0.08);
    } else if (kind === 'save') {
      playTone(ctx, 523.25, 0, 0.12, 'sine', 0.12); // C5
      playTone(ctx, 659.25, 0.08, 0.16, 'sine', 0.12); // E5
    } else if (kind === 'magic') {
      // 반짝이는 마법 팡파르 아르페지오 (C5 - E5 - G5 - C6 - E6)
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        playTone(ctx, freq, idx * 0.075, 0.28, 'triangle', 0.13);
      });
    }
  } catch {
    // 오디오 재생 오류는 앱 동작을 방해하지 않도록 무시
  }
}
