// Client-side DevTools / inspect deterrence (real game rules, coins, auth & admin checks are enforced server-side)
export function installGuard() {
  if (typeof window === 'undefined') return;
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  // Block right-click outside text inputs
  document.addEventListener('contextmenu', e => {
    if (e.target.closest?.('input, textarea')) return;
    e.preventDefault();
  });

  // Block F12, Ctrl+Shift+I/J/C/K, Ctrl+U, Cmd+Opt+I/J/C/U
  document.addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    const devKey = e.key === 'F12' || e.keyCode === 123
      || (ctrl && e.shiftKey && ['i', 'j', 'c', 'k'].includes(k))
      || (ctrl && e.altKey && ['i', 'j', 'c'].includes(k))
      || (ctrl && k === 'u');
    if (devKey) { e.preventDefault(); e.stopPropagation(); return false; }
  }, true);

  // Prevent dragging assets out
  document.addEventListener('dragstart', e => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  });

  // Overlay shield when docked DevTools is detected on production
  if (isLocal) return;
  let shield = null;
  const showShield = on => {
    if (on) {
      if (!shield) {
        shield = document.createElement('div');
        shield.id = 'dt-shield';
        shield.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;text-align:center;background:#09080af2;backdrop-filter:blur(18px);color:#fff;font:600 18px/1.5 system-ui,sans-serif;';
        shield.textContent = 'নিরাপত্তার কারণে ডেভেলপার টুলস বন্ধ রাখা হয়েছে। গেমে ফিরতে DevTools বন্ধ করো।';
      }
      if (!shield.isConnected) document.body.append(shield);
    } else if (shield?.isConnected) {
      shield.remove();
    }
  };
  const check = () => {
    if (matchMedia('(pointer: coarse)').matches) return;
    const dw = window.outerWidth - window.innerWidth;
    const dh = window.outerHeight - window.innerHeight;
    showShield(dw > 220 || dh > 220);
  };
  addEventListener('resize', check);
  setInterval(check, 1200);
}
