export type ThemeMode = 'light' | 'dark';

export interface ThemePalette {
  mode: ThemeMode;
  stage: string;
  stageWarm: string;
  studioTop: string;
  studioMid: string;
  studioFloor: string;
  studioShadow: string;
  spotlight: string;
  surface: string;
  surfaceMuted: string;
  card: string;
  cardBorder: string;
  glass: string;
  glassStrong: string;
  glassBorder: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  ctaBg: string;
  ctaText: string;
  hairline: string;
  pillBg: string;
  tabBg: string;
  tabActiveBg: string;
  tabActiveText: string;
  tabInactiveText: string;
  blurTint: 'light' | 'dark';
  valid: string;
  validBg: string;
  warn: string;
  warnBg: string;
}

// Concept B1 — Alabaster Atelier (Default White Theme)
export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  stage: '#F6F4F0',
  stageWarm: '#EFECE6',
  studioTop: '#F8F6F2',
  studioMid: '#F3F0EA',
  studioFloor: '#E5E0D7',
  studioShadow: 'rgba(20, 19, 17, 0.22)',
  spotlight: 'rgba(255, 255, 255, 0.72)',
  surface: '#FFFFFF',
  surfaceMuted: '#EFECE6',
  card: 'rgba(255, 255, 255, 0.88)',
  cardBorder: 'rgba(20, 20, 19, 0.08)',
  glass: 'rgba(255, 255, 255, 0.78)',
  glassStrong: 'rgba(255, 255, 255, 0.92)',
  glassBorder: 'rgba(255, 255, 255, 0.96)',
  ink: '#141413',
  inkSecondary: '#585651',
  inkMuted: '#8B8881',
  ctaBg: '#141413',
  ctaText: '#FFFFFF',
  hairline: 'rgba(20, 20, 19, 0.08)',
  pillBg: 'rgba(20, 20, 19, 0.055)',
  tabBg: 'rgba(255, 255, 255, 0.84)',
  tabActiveBg: '#141413',
  tabActiveText: '#FFFFFF',
  tabInactiveText: '#7D7A73',
  blurTint: 'light',
  valid: '#1F6A47',
  validBg: 'rgba(31, 106, 71, 0.12)',
  warn: '#B34235',
  warnBg: 'rgba(179, 66, 53, 0.12)',
};

// Concept A — Obsidian Atelier (Dark Mode)
export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  stage: '#0E0F0F',
  stageWarm: '#151617',
  studioTop: '#1A1C1C',
  studioMid: '#121314',
  studioFloor: '#090A0A',
  studioShadow: 'rgba(0, 0, 0, 0.68)',
  spotlight: 'rgba(243, 239, 230, 0.11)',
  surface: '#191A1B',
  surfaceMuted: '#222426',
  card: 'rgba(28, 29, 31, 0.84)',
  cardBorder: 'rgba(255, 255, 255, 0.10)',
  glass: 'rgba(26, 27, 29, 0.74)',
  glassStrong: 'rgba(34, 35, 38, 0.88)',
  glassBorder: 'rgba(255, 255, 255, 0.14)',
  ink: '#F5F3EE',
  inkSecondary: '#B5B2AA',
  inkMuted: '#7E7C76',
  ctaBg: '#F3EFE6',
  ctaText: '#121211',
  hairline: 'rgba(255, 255, 255, 0.09)',
  pillBg: 'rgba(255, 255, 255, 0.08)',
  tabBg: 'rgba(22, 23, 25, 0.86)',
  tabActiveBg: '#F3EFE6',
  tabActiveText: '#121211',
  tabInactiveText: '#8A8882',
  blurTint: 'dark',
  valid: '#4ADE80',
  validBg: 'rgba(74, 222, 128, 0.15)',
  warn: '#F87171',
  warnBg: 'rgba(248, 113, 113, 0.15)',
};

// Backwards-compatible default export for components not yet switched to dynamic theme
export const COLORS = LIGHT_THEME;

export const RADII = {
  sm: 10,
  md: 16,
  lg: 24,
  pill: 999,
} as const;

export const API_BASE_URL = 'https://atelier-1002754238801.asia-southeast1.run.app';
