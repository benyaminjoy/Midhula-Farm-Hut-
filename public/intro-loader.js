(function () {
  var el = document.getElementById('mfh-intro-loader');
  var skipBtn = document.getElementById('mfh-intro-skip');
  if (!el) return;

  var pathname = (window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
  var hash = (window.location.hash || '').toLowerCase();
  var isAdmin = pathname === '/admin' || pathname.endsWith('/admin') || hash === '#/admin';
  var isDirectSection = hash === '#wholesale';
  var seen = false;
  try {
    seen = window.sessionStorage.getItem('mfh_intro_seen') === '1';
  } catch (e) {
    seen = false;
  }

  var reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var saveData = Boolean(conn && conn.saveData);
  var slowNet = Boolean(conn && (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g'));
  var mem = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null;
  var lowSpec = mem !== null && mem <= 1;

  var hasWebGL = false;
  if (!isAdmin && !isDirectSection && !seen && !reduced && !saveData && !slowNet && !lowSpec) {
    try {
      var c = document.createElement('canvas');
      hasWebGL = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) {
      hasWebGL = false;
    }
  }

  if (reduced || saveData || slowNet || lowSpec || (!isAdmin && !isDirectSection && !seen && !hasWebGL)) {
    document.documentElement.dataset.perf = 'low';
  }

  if (isAdmin || isDirectSection || seen || reduced || saveData || slowNet || lowSpec || !hasWebGL) {
    el.remove();
    window.dispatchEvent(new CustomEvent('mfh:intro-done'));
    return;
  }

  var prevOverflow = document.documentElement.style.overflow;
  var shown = false;
  var dismissed = false;

  // Only reveal the branded loader if the live 3D fish is NOT ready within 600ms
  var showTimer = window.setTimeout(function () {
    if (dismissed) return;
    shown = true;
    document.documentElement.style.overflow = 'hidden';
    el.classList.add('mfh-intro-visible');
  }, 600);

  var skipTimer = window.setTimeout(function () {
    if (!dismissed && skipBtn) {
      skipBtn.classList.add('mfh-skip-visible');
    }
  }, 1500);

  var dismiss = function () {
    if (dismissed) return;
    dismissed = true;
    window.clearTimeout(showTimer);
    window.clearTimeout(skipTimer);
    window.clearTimeout(hardTimer);
    window.removeEventListener('mfh:betta-ready', dismiss);
    try {
      window.sessionStorage.setItem('mfh_intro_seen', '1');
    } catch (e) {}
    if (shown) {
      document.documentElement.style.overflow = prevOverflow;
      el.classList.remove('mfh-intro-visible');
      el.classList.add('mfh-intro-hidden');
      window.dispatchEvent(new CustomEvent('mfh:intro-done'));
      window.setTimeout(function () {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    } else {
      if (el && el.parentNode) el.parentNode.removeChild(el);
      window.dispatchEvent(new CustomEvent('mfh:intro-done'));
    }
  };

  // Hard cap at 3.5 seconds — live fish continues booting smoothly in the background if still compiling
  var hardTimer = window.setTimeout(dismiss, 3500);
  window.addEventListener('mfh:betta-ready', dismiss, { once: true });
  if (skipBtn) {
    skipBtn.addEventListener('click', dismiss, { once: true });
  }
})();
