// Applies a saved theme before the first paint so dark-mode visitors never see a light flash.
// Kept as an external same-origin script so the strict CSP (script-src 'self') allows it.
// Colours live in CSS tokens; the theme-color meta tag is synced by ThemeProvider.
try {
  if (localStorage.getItem('ulsavam-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
  }
} catch (e) {}
