/**
 * Where offline mode (saved ebooks + offline MCQs) is offered:
 *  - phones and tablets (in the browser or the installed app), and
 *  - computers, inside the installed Bimaristan app only (not in a normal browser tab).
 * Saved content always stays inside the app's private, encrypted storage, never as a file.
 */
export function isPhoneLike(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 820px)").matches || window.matchMedia("(pointer: coarse)").matches;
}

/** Running as the installed app (phone or computer). */
export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function offlineAllowedHere(): boolean {
  return isPhoneLike() || isInstalledApp();
}
