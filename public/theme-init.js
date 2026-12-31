// Applies the player's saved theme before first paint. The key must match src/app/theme.ts.
(function () {
  try {
    var theme = localStorage.getItem('crossword-game.theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch {
    // Storage is blocked: follow the system theme.
  }
})();
