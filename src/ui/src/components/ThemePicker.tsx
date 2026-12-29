import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getThemeDefinition, listThemes, type ThemeId } from '../themes/registry';
import { CheckIcon, ChevronDownIcon, PaletteIcon } from './Icons';
import styles from './ThemePicker.module.css';

export interface ThemePickerProps {
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
}

export function ThemePicker({ theme, onSelectTheme }: ThemePickerProps) {
  const themes = listThemes();
  const activeTheme = getThemeDefinition(theme);
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenuAt = useCallback(
    (targetIndex: number) => {
      if (themes.length === 0) {
        return;
      }
      const clamped = ((targetIndex % themes.length) + themes.length) % themes.length;
      setFocusedIndex(clamped);
      setOpen(true);
    },
    [themes.length],
  );

  const activeIndex = Math.max(
    0,
    themes.findIndex((item) => item.id === activeTheme.id),
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    itemRefs.current[focusedIndex]?.focus();
  }, [open, focusedIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    };

    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        closeMenu(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, closeMenu]);

  const handleSelect = (nextTheme: ThemeId) => {
    onSelectTheme(nextTheme);
    closeMenu(true);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenuAt(open ? focusedIndex : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openMenuAt(open ? focusedIndex : themes.length - 1);
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setFocusedIndex(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setFocusedIndex(themes.length - 1);
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (themes.length === 0) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % themes.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + themes.length) % themes.length);
        break;
      case 'Home':
        event.preventDefault();
        setFocusedIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setFocusedIndex(themes.length - 1);
        break;
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const selected = themes[focusedIndex];
        if (selected) {
          handleSelect(selected.id);
        }
        break;
      }
      case 'Tab':
        closeMenu(false);
        break;
      default:
        break;
    }
  };

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Tema: ${activeTheme.label}`}
        title="Cambiar tema visual"
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenuAt(activeIndex);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <PaletteIcon size={14} className={styles.triggerIcon} />
        <span className={styles.triggerLabel}>{activeTheme.label}</span>
        <ChevronDownIcon size={12} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Seleccionar tema visual"
          className={styles.popover}
          onKeyDown={handleMenuKeyDown}
        >
          {themes.map((option, index) => {
            const isActive = option.id === activeTheme.id;
            return (
              <button
                key={option.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                tabIndex={focusedIndex === index ? 0 : -1}
                className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
                onClick={() => handleSelect(option.id)}
                onMouseEnter={() => setFocusedIndex(index)}
              >
                <span className={styles.swatch} data-theme={option.id} aria-hidden="true">
                  <span className={styles.swatchCanvas} />
                  <span className={styles.swatchAccent} />
                </span>
                <span className={styles.itemText}>
                  <span className={styles.itemLabel}>{option.label}</span>
                  <span className={styles.itemDescription}>{option.description}</span>
                </span>
                <span className={styles.checkSlot} aria-hidden="true">
                  {isActive && <CheckIcon size={14} className={styles.checkIcon} />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
