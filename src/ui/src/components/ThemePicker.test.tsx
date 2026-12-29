import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThemePicker } from './ThemePicker';

describe('ThemePicker', () => {
  it('renders trigger with active theme label and closed menu ARIA attributes', () => {
    render(<ThemePicker theme="dark" onSelectTheme={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: /tema: oscuro/i });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens menu with all five themes, visual swatches, descriptions, and active check mark', async () => {
    const user = userEvent.setup();
    render(<ThemePicker theme="blueprint" onSelectTheme={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: /tema: plano técnico/i });
    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: /seleccionar tema visual/i });
    const items = screen.getAllByRole('menuitemradio');
    expect(items).toHaveLength(5);

    const expected = [
      { id: 'light', label: 'Claro', checked: 'false' },
      { id: 'dark', label: 'Oscuro', checked: 'false' },
      { id: 'blueprint', label: 'Plano técnico', checked: 'true' },
      { id: 'high-contrast', label: 'Alto contraste', checked: 'false' },
      { id: 'colorblind', label: 'Daltonismo', checked: 'false' },
    ];

    expected.forEach((entry, index) => {
      const item = items[index]!;
      expect(item).toHaveTextContent(entry.label);
      expect(item).toHaveAttribute('aria-checked', entry.checked);
      const swatch = item.querySelector(`[data-theme="${entry.id}"]`);
      expect(swatch).not.toBeNull();
    });

    expect(menu.querySelectorAll('[data-icon="true"]')).toHaveLength(1);
    expect(screen.getByText('WCAG AAA · bordes 2px')).toBeInTheDocument();
    expect(screen.getByText('Paleta Okabe-Ito')).toBeInTheDocument();
  });

  it('selects a theme on click, closes menu, and restores focus to trigger', async () => {
    const user = userEvent.setup();
    const onSelectTheme = vi.fn();
    render(<ThemePicker theme="light" onSelectTheme={onSelectTheme} />);

    const trigger = screen.getByRole('button', { name: /tema: claro/i });
    await user.click(trigger);
    await user.click(screen.getByRole('menuitemradio', { name: /alto contraste/i }));

    expect(onSelectTheme).toHaveBeenCalledTimes(1);
    expect(onSelectTheme).toHaveBeenCalledWith('high-contrast');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('supports ArrowDown, ArrowUp, Home, End, Enter, and Space keyboard navigation', async () => {
    const user = userEvent.setup();
    const onSelectTheme = vi.fn();
    render(<ThemePicker theme="dark" onSelectTheme={onSelectTheme} />);

    const trigger = screen.getByRole('button', { name: /tema: oscuro/i });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    const items = screen.getAllByRole('menuitemradio');
    expect(items[0]).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(items[4]).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(items[0]).toHaveFocus();

    await user.keyboard('{End}');
    expect(items[4]).toHaveFocus();

    await user.keyboard('{Home}');
    expect(items[0]).toHaveFocus();

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onSelectTheme).toHaveBeenCalledWith('blueprint');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    const reopenedItems = screen.getAllByRole('menuitemradio');
    expect(reopenedItems[4]).toHaveFocus();

    await user.keyboard(' ');
    expect(onSelectTheme).toHaveBeenCalledWith('colorblind');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape without selecting, restores focus to trigger, and stops Escape propagation', async () => {
    const user = userEvent.setup();
    const onSelectTheme = vi.fn();
    const outerEscapeSpy = vi.fn();
    const outerListener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        outerEscapeSpy();
      }
    };
    window.addEventListener('keydown', outerListener);

    try {
      render(<ThemePicker theme="dark" onSelectTheme={onSelectTheme} />);

      const trigger = screen.getByRole('button', { name: /tema: oscuro/i });
      await user.click(trigger);
      expect(screen.getByRole('menu')).toBeInTheDocument();

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(onSelectTheme).not.toHaveBeenCalled();
      expect(trigger).toHaveFocus();
      expect(outerEscapeSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', outerListener);
    }
  });

  it('closes when clicking outside without selecting a theme', async () => {
    const user = userEvent.setup();
    const onSelectTheme = vi.fn();
    render(
      <div>
        <ThemePicker theme="dark" onSelectTheme={onSelectTheme} />
        <button type="button">Exterior</button>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: /tema: oscuro/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Exterior' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(onSelectTheme).not.toHaveBeenCalled();
  });
});
