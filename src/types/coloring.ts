export type CategoryType = 'all' | 'classic' | 'nature' | 'fantasy' | 'animal' | 'fairy';

export type EffectType = 'sparkles' | 'petals' | 'snow' | 'bubbles' | 'butterflies';

export type ToolType =
  | 'brush'
  | 'crayon'
  | 'spray'
  | 'glitter'
  | 'rainbow'
  | 'bucket'
  | 'sticker'
  | 'eraser';

export interface StickerItem {
  id: string;
  label: string;
  emoji: string;
}

export type BrushSizeKey = 'thin' | 'medium' | 'thick';

export interface AnimatedPart {
  id: string;
  pivot: [number, number];
  polygon: [number, number][];
  motion: 'wave' | 'sway' | 'kick' | 'swim' | 'bob';
  amplitudeDeg: number;
  speed: number;
  phase?: number;
  bobY?: number;
}

export interface TemplateItem {
  id: string;
  title: string;
  category: Exclude<CategoryType, 'all'>;
  image: string;
  effect: EffectType;
  description?: string;
  parts?: AnimatedPart[];
}

export interface SavedDrawing {
  templateId: string;
  dataUrl: string;
  updatedAt: number;
  completed: boolean;
}

export interface DrawingsBackupPayload {
  app: 'princess-coloring';
  version: 1;
  exportedAt: number;
  drawings: SavedDrawing[];
}

export interface ColorSwatch {
  name: string;
  hex: string;
}
