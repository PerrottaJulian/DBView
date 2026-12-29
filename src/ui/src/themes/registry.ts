export type BuiltInThemeId = 'light' | 'dark' | 'blueprint' | 'high-contrast' | 'colorblind';

export type ThemeId = BuiltInThemeId | (string & {});

export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  description: string;
  colorScheme: 'light' | 'dark';
  gridStyle: 'dots' | 'blueprint';
}

export const THEME_STORAGE_KEY = 'dbview.theme';

const FALLBACK_THEME_ID: BuiltInThemeId = 'dark';

const registry = new Map<string, ThemeDefinition>();

export function registerTheme(definition: ThemeDefinition): void {
  registry.set(definition.id, definition);
}

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return (
    registry.get(id) ??
    registry.get(FALLBACK_THEME_ID) ??
    Array.from(registry.values())[0]!
  );
}

export function listThemes(): ThemeDefinition[] {
  return Array.from(registry.values());
}

export function isRegisteredTheme(id: string): id is ThemeId {
  return registry.has(id);
}

export function resolveInitialTheme(): ThemeId {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage?.getItem(THEME_STORAGE_KEY);
      if (saved && isRegisteredTheme(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage quota/privacy restrictions.
    }

    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  }

  return 'light';
}

registerTheme({
  id: 'light',
  label: 'Claro',
  description: 'Neutros fríos · alta legibilidad',
  colorScheme: 'light',
  gridStyle: 'dots',
});

registerTheme({
  id: 'dark',
  label: 'Oscuro',
  description: 'Superficies profundas · bajo reflejo',
  colorScheme: 'dark',
  gridStyle: 'dots',
});

registerTheme({
  id: 'blueprint',
  label: 'Plano técnico',
  description: 'Azul marino · grilla ortogonal',
  colorScheme: 'dark',
  gridStyle: 'blueprint',
});

registerTheme({
  id: 'high-contrast',
  label: 'Alto contraste',
  description: 'WCAG AAA · bordes 2px',
  colorScheme: 'dark',
  gridStyle: 'dots',
});

registerTheme({
  id: 'colorblind',
  label: 'Daltonismo',
  description: 'Paleta Okabe-Ito',
  colorScheme: 'light',
  gridStyle: 'dots',
});
