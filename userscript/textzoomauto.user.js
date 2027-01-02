// ==UserScript==
// @name        TextZoomAuto
// @namespace   TextZoomAuto
// @match       *://*/*
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       GM_addStyle
// @grant       GM_registerMenuCommand
// @grant       GM_unregisterMenuCommand
// @version     1.2
// @author      -
// @description Force one font size on a page, with a size and an auto-apply switch per site.
// @description:vi Ép một cỡ chữ cho cả trang, nhớ cỡ chữ và tự áp dụng theo từng trang.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/textzoomauto.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/textzoomauto.user.js
// ==/UserScript==

(() => {
  'use strict';

  const NAME = 'TextZoomAuto';
  const DEFAULT_SIZE = 20;
  // Same keys as 1.1, so sizes and sites saved by it carry over.
  const SIZE_KEY = 'value' + NAME + document.domain;
  const HOSTS_KEY = 'autoinject' + NAME;
  const host = location.hostname;

  let style = null;

  // 1.1 could store NaN, which must not reach the stylesheet.
  const isSize = size => Number.isFinite(size) && size > 0;

  function readSize() {
    const size = GM_getValue(SIZE_KEY, DEFAULT_SIZE);
    return isSize(size) ? size : DEFAULT_SIZE;
  }

  function readHosts() {
    try {
      const hosts = JSON.parse(GM_getValue(HOSTS_KEY, '[]'));
      return Array.isArray(hosts) ? hosts : [];
    } catch {
      return [];
    }
  }

  function apply() {
    const css = '* {font-size:' + readSize() + 'px!important;}';
    if (style?.isConnected) style.textContent = css;
    else style = GM_addStyle(css);
  }

  function saveSize(size) {
    if (!isSize(size)) return;
    GM_setValue(SIZE_KEY, size);
    if (style) apply();
  }

  function promptSize() {
    const answer = window.prompt('Font size (px) for ' + host, readSize());
    if (answer !== null) saveSize(parseInt(answer, 10));
  }

  function toggleHost() {
    // Read again: another tab may have changed the list since this page loaded.
    const hosts = readHosts();
    const enable = !hosts.includes(host);
    GM_setValue(HOSTS_KEY, JSON.stringify(enable ? [...hosts, host] : hosts.filter(item => item !== host)));
    if (enable) apply();
    refreshMenu();
  }

  const menuIds = [];

  function refreshMenu() {
    if (menuIds.length && typeof GM_unregisterMenuCommand !== 'function') return;
    for (const id of menuIds.splice(0)) GM_unregisterMenuCommand(id);
    const add = (label, handler) => menuIds.push(GM_registerMenuCommand(label, handler));
    add('+', () => saveSize(readSize() + 1));
    add('-', () => saveSize(readSize() - 1));
    add('Set ' + NAME, promptSize);
    add('Inject ' + NAME, apply);
    add((readHosts().includes(host) ? 'Stop Auto-Injecting on ' : 'Auto-Inject on ') + host, toggleHost);
  }

  if (readHosts().includes(host)) apply();
  refreshMenu();
})();
