import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { VisualizationModeDefinition } from '../visualizations/types';
import { ViewControlCapsule } from './ViewControlCapsule';

const DummyComponent = () => null;

const TWO_MODES: VisualizationModeDefinition[] = [
  {
    id: 'er',
    label: 'Diagrama ER',
    shortLabel: 'ER',
    description: 'Entidades y relaciones',
    Component: DummyComponent,
  },
  {
    id: 'constellation',
    label: 'Constelación',
    shortLabel: 'Constelación',
    description: 'Mapa de relaciones y hubs',
    Component: DummyComponent,
  },
];

describe('ViewControlCapsule', () => {
  it('renders mode and detail groups with icons, aria-pressed states, data attributes, and shortcut tooltips', () => {
    render(
      <ViewControlCapsule
        modes={TWO_MODES}
        activeModeId="er"
        detailLevel="all"
        onSelectMode={vi.fn()}
        onSelectDetailLevel={vi.fn()}
      />,
    );

    const capsule = screen.getByTestId('view-control-capsule');
    expect(capsule).toHaveAttribute('role', 'toolbar');

    const modeGroup = within(capsule).getByRole('group', { name: 'Modo de visualización' });
    const erButton = within(modeGroup).getByRole('button', { name: 'ER' });
    const constellationButton = within(modeGroup).getByRole('button', { name: 'Constelación' });

    expect(erButton).toHaveAttribute('aria-pressed', 'true');
    expect(erButton).toHaveAttribute('data-mode-id', 'er');
    expect(erButton).toHaveAttribute('title', 'Diagrama ER (M)');
    expect(erButton.querySelector('[data-icon="true"]')).not.toBeNull();

    expect(constellationButton).toHaveAttribute('aria-pressed', 'false');
    expect(constellationButton).toHaveAttribute('data-mode-id', 'constellation');
    expect(constellationButton).toHaveAttribute('title', 'Constelación (M)');
    expect(constellationButton.querySelector('[data-icon="true"]')).not.toBeNull();

    const detailGroup = within(capsule).getByRole('group', { name: 'Nivel de detalle' });
    const namesBtn = within(detailGroup).getByRole('button', { name: 'Nombres' });
    const keysBtn = within(detailGroup).getByRole('button', { name: 'Claves' });
    const allBtn = within(detailGroup).getByRole('button', { name: 'Todo' });

    expect(namesBtn).toHaveAttribute('aria-pressed', 'false');
    expect(namesBtn).toHaveAttribute('data-detail-level', 'names');
    expect(namesBtn).toHaveAttribute('title', 'Solo nombres (1)');

    expect(keysBtn).toHaveAttribute('aria-pressed', 'false');
    expect(keysBtn).toHaveAttribute('data-detail-level', 'keys');
    expect(keysBtn).toHaveAttribute('title', 'Solo claves (2)');

    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(allBtn).toHaveAttribute('data-detail-level', 'all');
    expect(allBtn).toHaveAttribute('title', 'Todas las columnas (3)');
  });

  it('invokes onSelectMode and onSelectDetailLevel when segmented buttons are clicked', async () => {
    const user = userEvent.setup();
    const onSelectMode = vi.fn();
    const onSelectDetailLevel = vi.fn();

    render(
      <ViewControlCapsule
        modes={TWO_MODES}
        activeModeId="er"
        detailLevel="all"
        onSelectMode={onSelectMode}
        onSelectDetailLevel={onSelectDetailLevel}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Constelación' }));
    expect(onSelectMode).toHaveBeenCalledTimes(1);
    expect(onSelectMode).toHaveBeenCalledWith('constellation');

    await user.click(screen.getByRole('button', { name: 'Nombres' }));
    await user.click(screen.getByRole('button', { name: 'Claves' }));
    await user.click(screen.getByRole('button', { name: 'Todo' }));

    expect(onSelectDetailLevel).toHaveBeenNthCalledWith(1, 'names');
    expect(onSelectDetailLevel).toHaveBeenNthCalledWith(2, 'keys');
    expect(onSelectDetailLevel).toHaveBeenNthCalledWith(3, 'all');
  });

  it('omits mode group cleanly when modes list is empty', () => {
    render(
      <ViewControlCapsule
        modes={[]}
        activeModeId="er"
        detailLevel="keys"
        onSelectMode={vi.fn()}
        onSelectDetailLevel={vi.fn()}
      />,
    );

    expect(screen.queryByRole('group', { name: 'Modo de visualización' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Nivel de detalle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Claves' })).toHaveAttribute('aria-pressed', 'true');
  });
});
