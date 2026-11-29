import React, { useEffect, useState } from 'react';
import { EFFECT_LABELS } from '../constants/palette';
import { EffectType } from '../types/coloring';

interface MagicOverlayProps {
  effect: EffectType;
  isPlaying: boolean;
  templateTitle: string;
}

interface Particle {
  id: number;
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
  symbol: string;
  driftX: number;
}

const EFFECT_SYMBOLS: Record<EffectType, string[]> = {
  sparkles: ['✨', '⭐', '🌟', '💫', '💖', '👑'],
  petals: ['🌸', '🌺', '🌷', '💮', '🩷', '✨'],
  snow: ['❄️', '❅', '❆', '✨', '💎', '🤍'],
  bubbles: ['🫧', '💧', '🐚', '⭐', '🐠', '✨'],
  butterflies: ['🦋', '🌸', '✨', '🌈', '💖', '🦄'],
};

export const MagicOverlay: React.FC<MagicOverlayProps> = ({
  effect,
  isPlaying,
  templateTitle,
}) => {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (!isPlaying) {
      setParticles([]);
      return;
    }

    const symbols = EFFECT_SYMBOLS[effect] || EFFECT_SYMBOLS.sparkles;
    const count = 34;
    const nextParticles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      id: idx,
      left: 4 + Math.random() * 92,
      top: 6 + Math.random() * 88,
      size: 24 + Math.random() * 24,
      delay: Math.random() * 1.1,
      duration: 1.8 + Math.random() * 1.4,
      symbol: symbols[idx % symbols.length],
      driftX: (Math.random() - 0.5) * 90,
    }));

    setParticles(nextParticles);
  }, [effect, isPlaying]);

  if (!isPlaying) return null;

  const effectMeta = EFFECT_LABELS[effect];

  return (
    <div className={`magic-overlay effect-${effect}`} aria-live="polite">
      <div className="magic-banner">
        <span className="magic-banner-icon">{effectMeta.icon}</span>
        <span>참 잘했어요! {templateTitle} 완성 ⭐</span>
        <span className="magic-banner-icon">{effectMeta.icon}</span>
      </div>

      {particles.map((p) => (
        <span
          key={p.id}
          className={`magic-particle particle-${effect}`}
          style={
            {
              left: `${p.left}%`,
              top: `${p.top}%`,
              fontSize: `${p.size}px`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              '--drift-x': `${p.driftX}px`,
            } as React.CSSProperties
          }
        >
          {p.symbol}
        </span>
      ))}
    </div>
  );
};
