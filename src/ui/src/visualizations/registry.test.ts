import { describe, expect, it } from 'vitest';
import {
  getVisualizationMode,
  listVisualizationModes,
  registerVisualizationMode,
} from './registry';

describe('VisualizationRegistry', () => {
  it('registers ER and Constellation modes by default', () => {
    const er = getVisualizationMode('er');
    expect(er).toBeDefined();
    expect(er?.label).toBe('Diagrama ER');
    expect(er?.shortLabel).toBe('ER');

    const constellation = getVisualizationMode('constellation');
    expect(constellation).toBeDefined();
    expect(constellation?.label).toBe('Constelación');
    expect(constellation?.shortLabel).toBe('Constelación');

    const modeIds = listVisualizationModes().map((mode) => mode.id);
    expect(modeIds).toContain('er');
    expect(modeIds).toContain('constellation');
  });

  it('allows registering a new mode without modifying existing modes', () => {
    const DummyMode = () => null;
    registerVisualizationMode({
      id: 'radial-test',
      label: 'Radial Test',
      shortLabel: 'Radial',
      description: 'Modo de prueba',
      Component: DummyMode,
    });

    expect(getVisualizationMode('er')?.label).toBe('Diagrama ER');
    expect(getVisualizationMode('constellation')?.label).toBe('Constelación');
    expect(getVisualizationMode('radial-test')?.label).toBe('Radial Test');
    expect(getVisualizationMode('radial-test')?.shortLabel).toBe('Radial');
  });
});
