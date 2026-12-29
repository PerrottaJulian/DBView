import { ConstellationView } from './constellation/ConstellationView';
import { ErDiagramView } from './er/ErDiagramView';
import type { VisualizationModeDefinition, VisualizationModeId } from './types';

const registry = new Map<string, VisualizationModeDefinition>();

export function registerVisualizationMode(definition: VisualizationModeDefinition): void {
  registry.set(definition.id, definition);
}

export function getVisualizationMode(id: VisualizationModeId): VisualizationModeDefinition | undefined {
  return registry.get(id);
}

export function listVisualizationModes(): VisualizationModeDefinition[] {
  return Array.from(registry.values());
}

registerVisualizationMode({
  id: 'er',
  label: 'Diagrama ER',
  shortLabel: 'ER',
  description: 'Entidades y relaciones ortogonales con layout automático.',
  Component: ErDiagramView,
});

registerVisualizationMode({
  id: 'constellation',
  label: 'Constelación',
  shortLabel: 'Constelación',
  description: 'Mapa topológico de clústeres y tablas núcleo.',
  Component: ConstellationView,
});
