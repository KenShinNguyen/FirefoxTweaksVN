// ==UserScript==
// @name        Lazyloadfier Userscript
// @namespace   Lazyloadfier Userscript - Violentmonkey Scripts
// @match       *://*/*
// @grant       none
// @version     2.0
// @run-at      document-start
// @author      -
// @description Delay video, audio and the images a page adds later until they scroll near the view.
// @description:vi Hoãn tải video, âm thanh và ảnh do trang chèn thêm cho tới khi cuộn tới gần.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/lazyloadfier.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/lazyloadfier.user.js
// ==/UserScript==

// Measured in Firefox 162 and Chromium: nothing here makes an element load twice.
//   Images the page adds by script wait, through the browser's own lazy loading.
//   Images in the HTML itself are requested before a userscript can see them. Swapping their src
//   out, as 1.x did, often only added a second request, so they are left to load.
//   Frames are already loading when they show up, and changing one then loads it again.
(() => {
  'use strict';

  const SELECTOR = 'img, video, audio';
  const MARGIN = '600px'; // start loading media this far before it scrolls into view

  function delayImage(img) {
    // An explicit choice by the page wins, and so does an image it marked as important.
    if (img.hasAttribute('loading') || img.getAttribute('fetchpriority') === 'high') return;
    img.loading = 'lazy';
  }

  // The page's own preload value, given back once the element is near.
  const waiting = new WeakMap();
  const nearby = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      nearby.unobserve(target);
      const preload = waiting.get(target);
      waiting.delete(target);
      // The page may have changed it meanwhile.
      if (target.getAttribute('preload') !== 'none') continue;
      if (preload === null) target.removeAttribute('preload');
      else target.setAttribute('preload', preload);
    }
  }, { rootMargin: MARGIN });

  function delayMedia(media) {
    if (waiting.has(media) || media.autoplay || media.readyState || !media.paused) return;
    const preload = media.getAttribute('preload');
    if (preload === 'none') return;
    waiting.set(media, preload);
    media.setAttribute('preload', 'none');
    nearby.observe(media);
  }

  const delay = element => element.localName === 'img' ? delayImage(element) : delayMedia(element);

  new MutationObserver(records => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(SELECTOR)) delay(node);
        else if (node.firstElementChild) node.querySelectorAll(SELECTOR).forEach(delay);
      }
    }
  }).observe(document, { childList: true, subtree: true });
})();
