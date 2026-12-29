import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CanvasControls } from './CanvasControls';

describe('CanvasControls', () => {
  it('renders zoom, fit, minimap toggle, and telemetry with configurable test IDs and invokes callbacks', async () => {
    const user = userEvent.setup();
    const onZoomIn = vi.fn();
    const onZoomOut = vi.fn();
    const onResetZoom = vi.fn();
    const onFitView = vi.fn();
    const onToggleMiniMap = vi.fn();

    render(
      <CanvasControls
        zoomPercent={125}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onResetZoom={onResetZoom}
        onFitView={onFitView}
        showMiniMap
        onToggleMiniMap={onToggleMiniMap}
        telemetryText="6 tablas · 1 vista · 7 rel."
        zoomReadoutTestId="er-zoom-readout"
        telemetryTestId="er-telemetry"
      />,
    );

    expect(screen.getByRole('toolbar', { name: 'Controles del diagrama' })).toBeInTheDocument();
    expect(screen.getByTestId('er-zoom-readout')).toHaveTextContent('125%');
    expect(screen.getByTestId('er-telemetry')).toHaveTextContent('6 tablas · 1 vista · 7 rel.');

    const minimapBtn = screen.getByRole('button', { name: 'Ocultar minimapa' });
    expect(minimapBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Alejar' }));
    await user.click(screen.getByTestId('er-zoom-readout'));
    await user.click(screen.getByRole('button', { name: 'Acercar' }));
    await user.click(screen.getByRole('button', { name: 'Encuadrar' }));
    await user.click(minimapBtn);

    expect(onZoomOut).toHaveBeenCalledTimes(1);
    expect(onResetZoom).toHaveBeenCalledTimes(1);
    expect(onZoomIn).toHaveBeenCalledTimes(1);
    expect(onFitView).toHaveBeenCalledTimes(1);
    expect(onToggleMiniMap).toHaveBeenCalledTimes(1);
  });

  it('omits minimap button when onToggleMiniMap is not supplied', () => {
    render(
      <CanvasControls
        zoomPercent={100}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        onFitView={vi.fn()}
        telemetryText="10 tablas · 0 vistas · 9 rel."
      />,
    );

    expect(screen.queryByRole('button', { name: /minimapa/i })).not.toBeInTheDocument();
  });
});
