// ==UserScript==
// @name        Toggle Fullscreen Button For Mobile Browsers
// @namespace   Toggle Fullscreen Button For Mobile Browsers Scripts
// @include     http*://*/*
// @grant       none
// @version     1.5
// @author      -
// @description Toggle fullscreen with a triple tap, or with a three-finger tap.
// @description:vi Bật/tắt toàn màn hình bằng cách chạm ba lần liên tiếp, hoặc chạm ba ngón.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/fullscreenbuttonmobile.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/fullscreenbuttonmobile.user.js
// ==/UserScript==

(() => {
  'use strict';

  const BUTTON_LIFETIME = 1500; // ms the button waits for the third tap

  function toggleFullscreen() {
    const root = document.documentElement;
    const active = document.fullscreenElement || document.mozFullScreenElement || document.webkitFullscreenElement;
    const action = active
      ? document.exitFullscreen || document.mozCancelFullScreen || document.webkitExitFullscreen
      : root.requestFullscreen || root.mozRequestFullScreen || root.webkitRequestFullscreen;
    // The browser may refuse, for example inside an iframe without the permission.
    action?.call(active ? document : root)?.catch?.(() => {});
  }

  // The button is invisible on purpose: it catches the third tap after a double tap.
  // One button is reused and removed again, so it never keeps swallowing clicks on the page.
  let button = null;
  let hideTimer = 0;

  function hideButton() {
    clearTimeout(hideTimer);
    button?.remove();
  }

  function showButton(x, y) {
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Fullscreen';
      button.style.cssText = 'position:fixed;opacity:0;z-index:999999;';
      button.addEventListener('click', () => {
        hideButton();
        toggleFullscreen();
      });
    }
    button.style.left = x - 20 + 'px';
    button.style.top = y - 10 + 'px';
    (document.body || document.documentElement).appendChild(button);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideButton, BUTTON_LIFETIME);
  }

  window.addEventListener('dblclick', e => showButton(e.clientX, e.clientY));

  // Browsers only allow fullscreen from the end of a touch, not from its start.
  let threeFingers = false;
  window.addEventListener('touchstart', e => {
    threeFingers = e.touches.length === 3;
  }, { passive: true });
  window.addEventListener('touchcancel', () => {
    threeFingers = false;
  });
  window.addEventListener('touchend', e => {
    if (!threeFingers || e.touches.length) return;
    threeFingers = false;
    toggleFullscreen();
  });
})();
