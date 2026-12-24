import type { ComponentType } from 'react';
import type { DatabaseSchema } from '../bridge/protocol';

export type VisualizationModeId = 'er' | (string & {});

export type DetailLevel = 'names' | 'keys' | 'all';

export type ThemeId = 'light' | 'dark';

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
  description: string;
  Component: ComponentType<VisualizationModeProps>;
}
