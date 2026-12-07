export type MediaRef = {
  mediaId: string;
  mimeType: string;
  name: string;
  width?: number;
  height?: number;
};

export type GeneratedVersion = {
  id: string;
  mediaId: string;
  sourceMediaId: string;
  styleId: string;
  styleName: string;
  prompt: string;
  aspectRatio: string;
  intensityPercent?: number;
  actualModelName?: string;
  actualModelId?: string;
  usedFallback?: boolean;
  width?: number;
  height?: number;
  favorite?: boolean;
  upscaled?: boolean;
  note?: string;
  createdAt: number;
};

export type ThemeMode = 'dark' | 'light';
export type WorkspaceTab = 'studio' | 'gallery';
