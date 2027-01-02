// ==UserScript==
// @name        Fullscreen Hotkey Mobile Youtube
// @namespace   Fullscreen Hotkey Mobile Youtube - Scripts
// @match       *://m.youtube.com/*
// @grant       none
// @version     1.1
// @run-at      document-start
// @author      -
// @license     MIT
// @description Press F on mobile YouTube to enter or leave fullscreen.
// @description:vi Nhấn F trên YouTube bản di động để bật hoặc tắt toàn màn hình.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/mobileyoutubefullscreenhotkey.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/mobileyoutubefullscreenhotkey.user.js
// ==/UserScript==

(() => {
  'use strict';

  const SHORTCUT = 'f';

  // composedPath() sees through shadow roots, where e.target is only the host element.
  function isTyping(e) {
    const target = e.composedPath()[0];
    return target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
  }

  function toggleFullscreen() {
    const active = document.fullscreenElement || document.webkitFullscreenElement;
    const target = active ? document : document.querySelector('video.html5-main-video');
    const action = active
      ? document.exitFullscreen || document.webkitExitFullscreen
      : target?.requestFullscreen || target?.webkitRequestFullscreen;
    action?.call(target)?.catch?.(() => {});
  }

  document.addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== SHORTCUT || e.repeat || e.ctrlKey || e.altKey || e.metaKey || isTyping(e)) return;
    toggleFullscreen();
  });
})();
