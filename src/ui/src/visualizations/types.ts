import type { ComponentType } from 'react';
import type { DatabaseSchema } from '../bridge/protocol';
import type { ThemeId } from '../themes/registry';

export type { ThemeId };

export type VisualizationModeId = 'er' | (string & {});

export type DetailLevel = 'names' | 'keys' | 'all';

export interface VisualizationModeProps {
  schema: DatabaseSchema;
  detailLevel: DetailLevel;
  selectedObjectId: string | null;
  onSelectObject: (objectId: string | null) => void;
  theme: ThemeId;
  onLayoutStateChange?: (state: { busy: boolean; message?: string }) => void;
}

export interface VisualizationModeDefinition {
  id: VisualizationModeId;
  label: string;
  shortLabel: string;
  description: string;
  Component: ComponentType<VisualizationModeProps>;
}
