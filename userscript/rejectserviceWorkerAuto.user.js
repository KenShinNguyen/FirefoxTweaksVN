// ==UserScript==
// @name        Reject serviceWorker Auto
// @namespace   rejectserviceWorkerAuto
// @match       *://*/*
// @run-at      document-start
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       GM_registerMenuCommand
// @grant       GM_unregisterMenuCommand
// @grant       GM_addValueChangeListener
// @grant       unsafeWindow
// @version     1.6.0
// @author      -
// @description Block new Service Workers and unregister existing ones, with per-host exceptions.
// @description:vi Chặn đăng ký Service Worker mới và gỡ đăng ký cũ, trừ các tên miền bạn cho phép.
// @homepageURL https://github.com/KenShinNguyen/FirefoxTweaksVN
// @supportURL  https://github.com/KenShinNguyen/FirefoxTweaksVN/issues
// @downloadURL https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/rejectserviceWorkerAuto.user.js
// @updateURL   https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/rejectserviceWorkerAuto.user.js
// ==/UserScript==

(() => {
  'use strict';

  const DEBUG = false;
  const UNREGISTER_EXISTING = true;
  const RELOAD_WHEN_CONTROLLED = false; // Reloading may discard unsaved work.
  const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const host = location.hostname;
  const topFrame = window.self === window.top;
  const key = 'autoinjectrejectserviceWorkerAuto'; // Keep the existing JSON exception list.
  const mark = '__rejectserviceWorkerAuto__';
  const log = (...args) => { if (DEBUG) console.debug('[rejectserviceWorkerAuto]', ...args); };

  let proto;
  try {
    proto = page.ServiceWorkerContainer?.prototype;
    if (!host || typeof proto?.register !== 'function' || page[mark]) return;
  } catch (error) {
    log(error);
    return;
  }

  // Read synchronously at document-start, before the site's first register() call.
  function parseHosts(raw) {
    let list;
    try {
      list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (error) {
      log('Invalid exception list', error);
    }
    return new Set(Array.isArray(list) ? list.filter(item => typeof item === 'string') : []);
  }

  function readHosts() {
    return parseHosts(GM_getValue(key, '[]'));
  }

  let allowed = false;
  try {
    allowed = readHosts().has(host);
  } catch (error) {
    log('Cannot read settings', error);
  }

  let patch = null;
  let reloadNeeded = false;

  // Use the page's Promise and DOMException so instanceof checks work in Firefox.
  function register(scriptURL) {
    const message = 'Service Worker registration is disabled on this host.';
    let error;
    try {
      error = new page.DOMException(message, 'SecurityError');
    } catch {
      error = new Error(message);
      error.name = 'SecurityError';
    }
    return (page.Promise || Promise).reject(error);
  }

  function owns(current) {
    return current !== null && current === patch && proto.register === current.blocked;
  }

  function inject(cleanup = UNREGISTER_EXISTING) {
    if (patch) return owns(patch);
    try {
      if (page[mark]) return false;
      const original = Object.getOwnPropertyDescriptor(proto, 'register');
      if (typeof original?.value !== 'function') return false;
      const blocked = typeof exportFunction === 'function' ? exportFunction(register, page) : register;

      // Claim the page first. A failed marker write must never leave an orphaned patch.
      Object.defineProperty(page, mark, { value: blocked, configurable: true });
      try {
        Object.defineProperty(proto, 'register', { ...original, value: blocked });
      } catch (error) {
        delete page[mark];
        throw error;
      }
      patch = { original, blocked };
    } catch (error) {
      log('Cannot block register', error);
      return false;
    }
    if (cleanup) unregisterExisting(patch);
    return true;
  }

  function restore() {
    if (!patch) return;
    // A later wrapper belongs to its installer. Never overwrite it on opt-out.
    if (owns(patch)) {
      try {
        Object.defineProperty(proto, 'register', patch.original);
      } catch (error) {
        log('Cannot restore register', error);
        return;
      }
    }
    if (page[mark] === patch.blocked) Reflect.deleteProperty(page, mark);
    patch = null;
    reloadNeeded = false;
  }

  async function unregisterExisting(current) {
    try {
      const container = page.navigator.serviceWorker;
      if (!container?.getRegistrations) return;
      const registrations = await container.getRegistrations();
      // The user may have opted out, even toggled off and back on, while we waited.
      if (!owns(current)) return;
      const results = await Promise.allSettled(Array.from(registrations, async registration => {
        const active = registration.active;
        const removed = await registration.unregister();
        return removed ? active : null;
      }));
      if (!owns(current)) return;
      const controller = container.controller;
      if (!controller) return;
      // Removing another scope or getting false from unregister() needs no reload.
      if (!results.some(result => result.status === 'fulfilled' && result.value === controller)) return;
      if (RELOAD_WHEN_CONTROLLED && reloadOnce()) return;
      reloadNeeded = true;
      refreshMenu();
    } catch (error) {
      // Sandboxed frames and storage restrictions can deny access synchronously.
      log('Cannot remove existing Service Workers', error);
    }
  }

  function reloadOnce() {
    try {
      const storage = page.sessionStorage;
      if (storage.getItem(mark)) return false;
      storage.setItem(mark, '1');
      location.reload();
      return true;
    } catch (error) {
      log('Cannot guard reload', error);
      return false;
    }
  }

  function applyAllowed(next) {
    if (allowed === next) return; // Preserve a temporary block on unrelated list edits.
    allowed = next;
    if (allowed) restore();
    else if (owns(patch)) {
      // A temporary block just became persistent. Only now clean up shared registrations.
      if (UNREGISTER_EXISTING) unregisterExisting(patch);
    } else inject();
    refreshMenu();
  }

  function toggleHost() {
    try {
      // Merge against the latest list so a tab opened earlier keeps other hosts' edits.
      const hosts = readHosts();
      if (hosts.has(host)) hosts.delete(host);
      else hosts.add(host);
      GM_setValue(key, JSON.stringify([...hosts]));
      applyAllowed(hosts.has(host));
    } catch (error) {
      console.warn('[rejectserviceWorkerAuto] Cannot update exceptions', error);
    }
  }

  function togglePage() {
    if (patch) restore();
    // Unregistering would affect the entire origin, including other tabs.
    else inject(false);
    refreshMenu();
  }

  const menuIds = [];
  const vi = navigator.language?.startsWith('vi');
  const label = (en, vn) => vi ? vn : en;
  let staticMenu = false;
  let reloadMenuAdded = false;

  function refreshMenu() {
    if (!topFrame || typeof GM_registerMenuCommand !== 'function') return;
    try {
      if (!staticMenu) {
        for (const id of menuIds.splice(0)) GM_unregisterMenuCommand(id);
        reloadMenuAdded = false;
        // A manager without menu removal needs stable labels in both states.
        const dynamic = typeof GM_unregisterMenuCommand === 'function';
        const siteAction = allowed ? label('Block', 'Chặn') : label('Allow', 'Cho phép');
        const pageAction = patch ? label('Pause blocking', 'Tạm ngừng chặn') : label('Block', 'Chặn');
        menuIds.push(GM_registerMenuCommand(
          (dynamic ? siteAction : label('Toggle', 'Bật/tắt')) + ' Service Worker · ' + host, toggleHost
        ));
        menuIds.push(GM_registerMenuCommand(
          (dynamic ? pageAction : label('Toggle blocking', 'Bật/tắt chặn')) +
            label(' on this page only', ' trên trang này'), togglePage
        ));
        staticMenu = !dynamic || menuIds.some(id => id == null);
      }
      if (reloadNeeded && !reloadMenuAdded) {
        const title = label('Reload to release current worker', 'Tải lại để ngắt Service Worker hiện tại');
        menuIds.push(GM_registerMenuCommand(title, () => {
          if (reloadNeeded && owns(patch)) location.reload();
        }));
        reloadMenuAdded = true;
      }
    } catch (error) {
      log('Cannot update menu', error);
    }
  }

  if (!allowed && !inject()) return;
  refreshMenu();

  // Listen in frames too. A top-level menu change should reach same-host players.
  if (typeof GM_addValueChangeListener === 'function') {
    try {
      GM_addValueChangeListener(key, (_key, _old, value) => applyAllowed(parseHosts(value).has(host)));
    } catch (error) {
      log('Live settings unavailable', error);
    }
  }
})();
