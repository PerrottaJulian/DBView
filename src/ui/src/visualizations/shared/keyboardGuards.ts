const OVERLAY_SELECTOR = '[role="menu"], [role="dialog"], [role="alert"]';

export function isInteractiveTextTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) {
    return false;
  }

  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' ||
    element.isContentEditable ||
    element.getAttribute?.('contenteditable') === 'true' ||
    element.getAttribute?.('contenteditable') === ''
  );
}

export function hasOpenOverlay(): boolean {
  return typeof document !== 'undefined' && document.querySelector(OVERLAY_SELECTOR) !== null;
}

export function shouldIgnoreCanvasShortcut(event: KeyboardEvent): boolean {
  return event.defaultPrevented || isInteractiveTextTarget(event.target) || hasOpenOverlay();
}
