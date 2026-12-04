const POINTER_LOCK_EXIT_COOLDOWN_MS = 1300;

let listenerInstalled = false;
let wasPointerLocked = false;
let lastPointerLockExitAt = 0;

function ensurePointerLockTracker() {
  if (listenerInstalled || typeof document === 'undefined') return;
  listenerInstalled = true;

  wasPointerLocked = Boolean(document.pointerLockElement);

  document.addEventListener('pointerlockchange', () => {
    const isLocked = Boolean(document.pointerLockElement);
    if (wasPointerLocked && !isLocked) {
      lastPointerLockExitAt = performance.now();
    }
    wasPointerLocked = isLocked;
  });

  document.addEventListener('pointerlockerror', () => {
    // Browser may still emit pointerlockerror during cooldown or in sandboxed iframes
  });
}

if (typeof document !== 'undefined') {
  ensurePointerLockTracker();
}

/**
 * Safely requests pointer lock on an element while respecting the browser's
 * post-exit cooldown and catching promise rejections from modern Chromium.
 */
export function safeRequestPointerLock(element: HTMLElement | null | undefined): void {
  if (!element || typeof document === 'undefined') return;
  ensurePointerLockTracker();

  if (document.pointerLockElement === element) return;
  if (typeof element.requestPointerLock !== 'function') return;

  if (
    lastPointerLockExitAt > 0 &&
    performance.now() - lastPointerLockExitAt < POINTER_LOCK_EXIT_COOLDOWN_MS
  ) {
    return;
  }

  try {
    const maybePromise = element.requestPointerLock() as unknown as Promise<void> | undefined;
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {
        // Gracefully ignore cooldown, sandboxed iframe, or focus errors
      });
    }
  } catch {
    // Gracefully ignore synchronous throws in sandboxed iframes or older browsers
  }
}
