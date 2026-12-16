// Plein écran de la page (Android, ordinateur). Safari sur iPhone ne le permet pas pour une page :
// le vrai plein écran viendra de l'installation sur l'écran d'accueil (PWA). Tout est facultatif.

type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type LockableOrientation = ScreenOrientation & { lock?: (orientation: string) => Promise<void> };

export function canFullscreen(): boolean {
  const el = document.documentElement as FullscreenElement;
  const hasApi = typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
  return hasApi && document.fullscreenEnabled !== false;
}

export function isFullscreen(): boolean {
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

export function enterFullscreen(): void {
  if (!canFullscreen() || isFullscreen()) return;
  const el = document.documentElement as FullscreenElement;
  try {
    if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => undefined);
    } else {
      el.webkitRequestFullscreen?.();
    }
  } catch {
    // Refus silencieux : le jeu continue dans la page.
  }
}

export function toggleFullscreen(): void {
  const doc = document as FullscreenDocument;
  if (!isFullscreen()) return enterFullscreen();
  try {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else doc.webkitExitFullscreen?.();
  } catch {
    // Rien à faire.
  }
}

function lockLandscape(): void {
  const orientation = screen.orientation as LockableOrientation | undefined;
  orientation?.lock?.('landscape').catch(() => undefined);
}
