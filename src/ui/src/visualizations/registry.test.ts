import { describe, expect, it } from 'vitest';
import {
  getVisualizationMode,
  listVisualizationModes,
  registerVisualizationMode,
} from './registry';

describe('VisualizationRegistry', () => {
  it('registers the ER diagram mode by default', () => {
    const er = getVisualizationMode('er');
    expect(er).toBeDefined();
    expect(er?.label).toBe('Diagrama ER');
    expect(er?.shortLabel).toBe('ER');
    expect(listVisualizationModes().some((mode) => mode.id === 'er')).toBe(true);
  });

  it('allows registering a new mode without modifying existing ER mode', () => {
    const DummyMode = () => null;
    registerVisualizationMode({
      id: 'constellation-test',
      label: 'Constelación Test',
      shortLabel: 'Constelación',
      description: 'Modo de prueba',
      Component: DummyMode,
    });

    expect(getVisualizationMode('er')?.label).toBe('Diagrama ER');
    expect(getVisualizationMode('constellation-test')?.label).toBe('Constelación Test');
    expect(getVisualizationMode('constellation-test')?.shortLabel).toBe('Constelación');
  });
});
