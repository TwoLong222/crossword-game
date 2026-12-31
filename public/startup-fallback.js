// Shows the message in index.html if the game's own code cannot load or start.
// It runs before that code, so it must not depend on it. index.html hides the message once the game is on screen.
(function () {
  function show() {
    var message = document.getElementById('startup-error');
    if (message) message.hidden = false;
    else document.addEventListener('DOMContentLoaded', show, { once: true });
  }
  window.addEventListener(
    'error',
    function (event) {
      var isGameScript = event.target instanceof HTMLScriptElement && event.target.type === 'module';
      // Thrown while starting, by code from this site rather than by a browser extension.
      var isStartupCrash = event.target === window && String(event.filename).indexOf(location.origin) === 0;
      if (isGameScript || isStartupCrash) show();
    },
    true, // Loading errors do not bubble.
  );
  document.addEventListener('DOMContentLoaded', function () {
    var reload = document.getElementById('startup-reload');
    if (reload) reload.addEventListener('click', function () { location.reload(); });
  });
})();
