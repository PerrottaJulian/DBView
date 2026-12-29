import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createVentasFixtureSchema } from '../bridge/mockFixtures';
import { TopBar } from './TopBar';

describe('TopBar warnings popover', () => {
  it('closes on Escape in capture phase, stops propagation, and restores focus to trigger', async () => {
    const user = userEvent.setup();
    const schema = createVentasFixtureSchema();
    const outerEscapeSpy = vi.fn();
    const outerListener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        outerEscapeSpy();
      }
    };
    window.addEventListener('keydown', outerListener);

    try {
      render(
        <TopBar
          schema={schema}
          theme="dark"
          environmentMode="mock"
          isBusy={false}
          onOpenClick={vi.fn()}
          onSelectTheme={vi.fn()}
        />,
      );

      const trigger = screen.getByRole('button', { name: /ver 1 advertencia/i });
      await user.click(trigger);

      expect(screen.getByRole('dialog', { name: /advertencias de lectura/i })).toBeInTheDocument();

      const closeButton = screen.getByRole('button', { name: /cerrar advertencias/i });
      closeButton.focus();
      expect(closeButton).toHaveFocus();

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog', { name: /advertencias de lectura/i })).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      expect(outerEscapeSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', outerListener);
    }
  });

  it('restores focus to trigger when closed via close button and closes on outside click', async () => {
    const user = userEvent.setup();
    const schema = createVentasFixtureSchema();

    render(
      <div>
        <TopBar
          schema={schema}
          theme="dark"
          environmentMode="mock"
          isBusy={false}
          onOpenClick={vi.fn()}
          onSelectTheme={vi.fn()}
        />
        <button type="button">Fuera</button>
      </div>,
    );

    const trigger = screen.getByRole('button', { name: /ver 1 advertencia/i });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: /cerrar advertencias/i }));

    expect(screen.queryByRole('dialog', { name: /advertencias de lectura/i })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: /advertencias de lectura/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fuera' }));
    expect(screen.queryByRole('dialog', { name: /advertencias de lectura/i })).not.toBeInTheDocument();
  });
});
