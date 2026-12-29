import { Background, BackgroundVariant } from '@xyflow/react';
import { getThemeDefinition, type ThemeId } from '../../themes/registry';

export interface CanvasBackgroundProps {
  theme: ThemeId;
}

export function CanvasBackground({ theme }: CanvasBackgroundProps) {
  const { gridStyle } = getThemeDefinition(theme);

  if (gridStyle === 'blueprint') {
    return (
      <>
        <Background
          id="grid-minor"
          variant={BackgroundVariant.Lines}
          gap={24}
          color="var(--grid-line-minor)"
        />
        <Background
          id="grid-major"
          variant={BackgroundVariant.Lines}
          gap={120}
          color="var(--grid-line-major)"
          bgColor="transparent"
        />
      </>
    );
  }

  return (
    <Background
      id="grid-dots"
      variant={BackgroundVariant.Dots}
      gap={20}
      size={1}
      color="var(--grid-dot)"
    />
  );
}
