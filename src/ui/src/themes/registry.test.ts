import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getThemeDefinition,
  isRegisteredTheme,
  listThemes,
  registerTheme,
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  type BuiltInThemeId,
} from './registry';

const originalMatchMedia = window.matchMedia;

function mockPrefersDark(matches: boolean): void {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('ThemeRegistry', () => {
  it('registers all five built-in Spanish themes with expected metadata', () => {
    const builtInIds: BuiltInThemeId[] = [
      'light',
      'dark',
      'blueprint',
      'high-contrast',
      'colorblind',
    ];
    const themes = listThemes();

    expect(themes.map((t) => t.id)).toEqual(builtInIds);

    expect(getThemeDefinition('light')).toMatchObject({
      id: 'light',
      label: 'Claro',
      colorScheme: 'light',
      gridStyle: 'dots',
    });
    expect(getThemeDefinition('dark')).toMatchObject({
      id: 'dark',
      label: 'Oscuro',
      colorScheme: 'dark',
      gridStyle: 'dots',
    });
    expect(getThemeDefinition('blueprint')).toMatchObject({
      id: 'blueprint',
      label: 'Plano técnico',
      colorScheme: 'dark',
      gridStyle: 'blueprint',
    });
    expect(getThemeDefinition('high-contrast')).toMatchObject({
      id: 'high-contrast',
      label: 'Alto contraste',
      description: 'WCAG AAA · bordes 2px',
      colorScheme: 'dark',
      gridStyle: 'dots',
    });
    expect(getThemeDefinition('colorblind')).toMatchObject({
      id: 'colorblind',
      label: 'Daltonismo',
      description: 'Paleta Okabe-Ito',
      colorScheme: 'light',
      gridStyle: 'dots',
    });

    for (const def of themes) {
      expect(def.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('validates registered themes and safely falls back for unknown theme ids', () => {
    expect(isRegisteredTheme('light')).toBe(true);
    expect(isRegisteredTheme('blueprint')).toBe(true);
    expect(isRegisteredTheme('high-contrast')).toBe(true);
    expect(isRegisteredTheme('colorblind')).toBe(true);
    expect(isRegisteredTheme('unknown-theme')).toBe(false);
    expect(isRegisteredTheme('')).toBe(false);

    const fallback = getThemeDefinition('non-existent-theme');
    expect(fallback.id).toBe('dark');
    expect(fallback.colorScheme).toBe('dark');
  });

  it('resolves initial theme from localStorage when valid and falls back to matchMedia otherwise', () => {
    mockPrefersDark(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'blueprint');
    expect(resolveInitialTheme()).toBe('blueprint');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'high-contrast');
    expect(resolveInitialTheme()).toBe('high-contrast');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'not-registered');
    mockPrefersDark(true);
    expect(resolveInitialTheme()).toBe('dark');

    window.localStorage.removeItem(THEME_STORAGE_KEY);
    mockPrefersDark(false);
    expect(resolveInitialTheme()).toBe('light');

    mockPrefersDark(true);
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('falls back safely to matchMedia if localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    mockPrefersDark(true);

    expect(resolveInitialTheme()).toBe('dark');
  });

  it('allows registering a custom theme without altering built-in themes', () => {
    registerTheme({
      id: 'sepia-custom',
      label: 'Sepia',
      description: 'Tema personalizado de prueba',
      colorScheme: 'light',
      gridStyle: 'dots',
    });

    expect(isRegisteredTheme('sepia-custom')).toBe(true);
    expect(getThemeDefinition('sepia-custom').label).toBe('Sepia');
    expect(getThemeDefinition('blueprint').label).toBe('Plano técnico');
    expect(listThemes().some((t) => t.id === 'sepia-custom')).toBe(true);
  });
});
