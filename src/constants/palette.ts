import {
  BrushSizeKey,
  CategoryType,
  ColorSwatch,
  EffectType,
  StickerItem,
  ToolType,
} from '../types/coloring';

export const CANVAS_SIZE = 1024;
export const MAX_UNDO_STEPS = 20;

export interface PalettePage {
  id: string;
  icon: string;
  label: string;
  colors: ColorSwatch[];
}

export const PALETTE_PAGES: PalettePage[] = [
  {
    id: 'popular',
    icon: '🌈',
    label: '인기색',
    colors: [
      { name: '프린세스 핑크', hex: '#FF80BF' },
      { name: '핫 핑크', hex: '#FF3E9D' },
      { name: '체리 레드', hex: '#FF3B5C' },
      { name: '선셋 코랄', hex: '#F97316' },
      { name: '티아라 골드', hex: '#FACC15' },
      { name: '레몬 옐로우', hex: '#FDE047' },
      { name: '애플 그린', hex: '#4ADE80' },
      { name: '티파니 민트', hex: '#34D399' },
      { name: '스카이 블루', hex: '#7DD3FC' },
      { name: '로열 블루', hex: '#2563EB' },
      { name: '오키드 퍼플', hex: '#A855F7' },
      { name: '라일락 퍼플', hex: '#C084FC' },
      { name: '뽀얀 살구', hex: '#FFE4C4' },
      { name: '허니 브라운', hex: '#D97706' },
      { name: '초콜릿 브라운', hex: '#78350F' },
      { name: '순백 화이트', hex: '#FFFFFF' },
    ],
  },
  {
    id: 'pastel',
    icon: '🍬',
    label: '파스텔',
    colors: [
      { name: '베이비 핑크', hex: '#FFD6E8' },
      { name: '벚꽃 핑크', hex: '#FFB3D9' },
      { name: '로즈 핑크', hex: '#F45B84' },
      { name: '루비 레드', hex: '#D91E48' },
      { name: '코랄 핑크', hex: '#FF7F7F' },
      { name: '피치 오렌지', hex: '#FDBA74' },
      { name: '만다린 오렌지', hex: '#FB923C' },
      { name: '크림 옐로우', hex: '#FEF08A' },
      { name: '로열 골드', hex: '#EAB308' },
      { name: '파스텔 민트', hex: '#A7F3D0' },
      { name: '에메랄드 그린', hex: '#10B981' },
      { name: '아이스 블루', hex: '#E0F2FE' },
      { name: '크리스탈 블루', hex: '#38BDF8' },
      { name: '소프트 라벤더', hex: '#E9D5FF' },
      { name: '로열 바이올렛', hex: '#7E22CE' },
      { name: '실버 그레이', hex: '#94A3B8' },
    ],
  },
];

export const PALETTE_32: ColorSwatch[] = PALETTE_PAGES.flatMap((p) => p.colors);

export const TOOL_LIST: {
  id: ToolType;
  label: string;
  icon: string;
  description: string;
}[] = [
  { id: 'brush', label: '붓', icon: '🖌️', description: '부드럽게 쓱쓱 칠해요' },
  { id: 'crayon', label: '크레용', icon: '🖍️', description: '도톨도톨 크레파스 질감' },
  { id: 'spray', label: '뿌리기', icon: '💨', description: '칙칙 고운 물감 스프레이' },
  { id: 'glitter', label: '반짝이', icon: '✨', description: '반짝반짝 별가루 마법봉' },
  { id: 'rainbow', label: '무지개', icon: '🌈', description: '알록달록 무지개빛 붓' },
  { id: 'bucket', label: '페인트통', icon: '🪣', description: '콕 찍으면 한 번에 채워요' },
  { id: 'sticker', label: '스티커', icon: '👑', description: '콕 찍으면 예쁜 스티커가 짠!' },
  { id: 'eraser', label: '지우개', icon: '🧽', description: '하얗게 지워요' },
];

export const STICKER_LIST: StickerItem[] = [
  { id: 'crown', label: '왕관', emoji: '👑' },
  { id: 'heart', label: '하트', emoji: '💖' },
  { id: 'gem', label: '보석', emoji: '💎' },
  { id: 'flower', label: '꽃', emoji: '🌸' },
  { id: 'butterfly', label: '나비', emoji: '🦋' },
  { id: 'star', label: '별', emoji: '⭐' },
  { id: 'ribbon', label: '리본', emoji: '🎀' },
  { id: 'rainbow', label: '무지개', emoji: '🌈' },
];

export const LOCKABLE_BRUSH_TOOLS: ToolType[] = [
  'brush',
  'crayon',
  'spray',
  'glitter',
  'rainbow',
];

export const BRUSH_SIZES: {
  key: BrushSizeKey;
  label: string;
  radius: number;
  previewPx: number;
}[] = [
  { key: 'thin', label: '가늘게', radius: 5, previewPx: 10 },
  { key: 'medium', label: '보통', radius: 11, previewPx: 18 },
  { key: 'thick', label: '굵게', radius: 22, previewPx: 26 },
];

export const CATEGORIES: {
  id: CategoryType;
  label: string;
  icon: string;
}[] = [
  { id: 'all', label: '전체', icon: '👑' },
  { id: 'classic', label: '클래식', icon: '🌹' },
  { id: 'nature', label: '자연', icon: '🌸' },
  { id: 'fantasy', label: '판타지', icon: '🧜‍♀️' },
  { id: 'animal', label: '동물친구', icon: '🦄' },
];

export const EFFECT_LABELS: Record<EffectType, { name: string; icon: string }> = {
  sparkles: { name: '별빛 반짝임', icon: '✨' },
  petals: { name: '꽃잎 흩날림', icon: '🌸' },
  snow: { name: '눈꽃 마법', icon: '❄️' },
  bubbles: { name: '보글보글 비눗방울', icon: '🫧' },
  butterflies: { name: '나비의 춤', icon: '🦋' },
};
