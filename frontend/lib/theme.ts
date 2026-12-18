import { useAppStore } from './store';

export const colors = {
  dark: {
    background: '#000000',
    surface: '#000000',
    elevated: '#000000',
    line: '#2A3330',
    text: '#F3F4EF',
    secondary: '#A2ADA7',
    muted: '#718079',
    accent: '#1C1C1C',
    accentInk: '#F3F4EF',
    blue: '#A8C9FF',
    coral: '#FF9C82',
    lavender: '#C6B7FF',
    shadow: '#000000',
  },
  light: {
    background: '#FFFFFF',
    surface: '#FFFFFF',
    elevated: '#EEF1E9',
    line: '#E1E6DE',
    text: '#1C2420',
    secondary: '#59665E',
    muted: '#849088',
    accent: '#1C1C1C',
    accentInk: '#FFFFFF',
    blue: '#4477C1',
    coral: '#D56B51',
    lavender: '#7963BE',
    shadow: '#26352B',
  },
} as const;

export function usePalette() {
  return colors[useAppStore((state) => state.theme)];
}

export type Palette = (typeof colors)[keyof typeof colors];
