export type CategoryType = 'all' | 'classic' | 'nature' | 'fantasy' | 'animal';

export type EffectType = 'sparkles' | 'petals' | 'snow' | 'bubbles' | 'butterflies';

export type ToolType =
  | 'brush'
  | 'crayon'
  | 'spray'
  | 'glitter'
  | 'rainbow'
  | 'bucket'
  | 'eraser';

export type BrushSizeKey = 'thin' | 'medium' | 'thick';

export interface TemplateItem {
  id: string;
  title: string;
  category: Exclude<CategoryType, 'all'>;
  image: string;
  effect: EffectType;
  description?: string;
}

export interface SavedDrawing {
  templateId: string;
  dataUrl: string;
  updatedAt: number;
  completed: boolean;
}

export interface ColorSwatch {
  name: string;
  hex: string;
}
