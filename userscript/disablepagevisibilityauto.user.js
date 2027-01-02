// ==UserScript==
// @name        PreventPageVisibilityAuto
// @namespace   PreventPageVisibilityAuto
// @match       *://*/*
// @run-at      document-start
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       GM_registerMenuCommand
// @grant       GM_unregisterMenuCommand
// @version     1.2
// @author      -
// @description Keep a page from noticing that its tab is hidden or unfocused, with an auto-apply switch per site.
// @description:vi Không cho trang biết bạn đã chuyển tab hay rời cửa sổ, bật tự động theo từng trang.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/disablepagevisibilityauto.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/disablepagevisibilityauto.user.js
// ==/UserScript==

(() => {
  'use strict';

  const NAME = 'PreventPageVisibilityAuto';
  const HOSTS_KEY = 'autoinject' + NAME; // Same key as 1.1, so saved sites carry over.
  const host = location.hostname;

  let injected = false;

  function readHosts() {
    try {
      const hosts = JSON.parse(GM_getValue(HOSTS_KEY, '[]'));
      return Array.isArray(hosts) ? hosts : [];
    } catch {
      return [];
    }
  }

  // The same event names also fire on form fields and hover menus, which must keep working.
  // Only the ones that say "the user left the page" are swallowed.
  function isPageTarget(event) {
    const { target } = event;
    if (target === window || target === document) return true;
    return event.type === 'mouseleave' && (target === document.documentElement || target === document.body);
  }

  function block(event) {
    if (!isPageTarget(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function inject() {
    if (injected) return;
    injected = true;
    // Capture on the window runs before every listener further down.
    for (const type of ['visibilitychange', 'webkitvisibilitychange', 'mozvisibilitychange', 'blur', 'focus', 'mouseleave']) {
      window.addEventListener(type, block, true);
    }
    document.hasFocus = () => true;
    document.onvisibilitychange = null;
    const values = {
      visibilityState: 'visible', hidden: false, mozHidden: false, webkitHidden: false, webkitVisibilityState: 'visible'
    };
    for (const [key, value] of Object.entries(values)) Object.defineProperty(document, key, { value });
  }

  function toggleHost() {
    // Read again: another tab may have changed the list since this page loaded.
    const hosts = readHosts();
    const enable = !hosts.includes(host);
    GM_setValue(HOSTS_KEY, JSON.stringify(enable ? [...hosts, host] : hosts.filter(item => item !== host)));
    if (enable) inject();
    refreshMenu();
  }

  const menuIds = [];

  function refreshMenu() {
    if (menuIds.length && typeof GM_unregisterMenuCommand !== 'function') return;
    for (const id of menuIds.splice(0)) GM_unregisterMenuCommand(id);
    menuIds.push(GM_registerMenuCommand('Inject ' + NAME, inject));
    menuIds.push(GM_registerMenuCommand(
      (readHosts().includes(host) ? 'Stop Auto-Injecting on ' : 'Auto-Inject on ') + host, toggleHost
    ));
  }

  if (readHosts().includes(host)) inject();
  refreshMenu();
})();
