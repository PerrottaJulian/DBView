import { render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import type { BuiltInThemeId } from '../../themes/registry';
import { CanvasBackground } from './CanvasBackground';

describe('CanvasBackground', () => {
  it.each<BuiltInThemeId>(['light', 'dark', 'high-contrast', 'colorblind'])(
    'renders a single dotted grid background for theme "%s"',
    (theme) => {
      const { container } = render(
        <ReactFlowProvider>
          <CanvasBackground theme={theme} />
        </ReactFlowProvider>,
      );

      const backgrounds = container.querySelectorAll('[data-testid="rf__background"]');
      expect(backgrounds).toHaveLength(1);
      expect(container.querySelector('pattern[id$="grid-dots"]')).not.toBeNull();
      expect(container.querySelector('.react-flow__background-pattern.dots')).not.toBeNull();
      expect(backgrounds[0]).toHaveStyle({ '--xy-background-pattern-color-props': 'var(--grid-dot)' });
    },
  );

  it('renders stacked minor and major line grids for blueprint theme without occluding minor lines', () => {
    const { container } = render(
      <ReactFlowProvider>
        <CanvasBackground theme="blueprint" />
      </ReactFlowProvider>,
    );

    const backgrounds = container.querySelectorAll('[data-testid="rf__background"]');
    expect(backgrounds).toHaveLength(2);
    expect(container.querySelector('pattern[id$="grid-minor"]')).not.toBeNull();
    expect(container.querySelector('pattern[id$="grid-major"]')).not.toBeNull();
    expect(container.querySelectorAll('.react-flow__background-pattern.lines')).toHaveLength(2);
    expect(backgrounds[0]).toHaveStyle({
      '--xy-background-pattern-color-props': 'var(--grid-line-minor)',
    });
    expect(backgrounds[1]).toHaveStyle({
      '--xy-background-pattern-color-props': 'var(--grid-line-major)',
      '--xy-background-color-props': 'transparent',
    });
  });
});
