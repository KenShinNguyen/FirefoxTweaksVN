// ==UserScript==
// @name                Maximize Video (improve) 13
// @name:vi             Phóng to video (cải tiến) 13
// @name:zh-CN          视频网页全屏（改）13
// @namespace           local.maximize-video-13
// @description         Maximize all video players. Support Picture-in-picture.
// @description:vi      Phóng to mọi trình phát video kín cửa sổ trình duyệt, hỗ trợ hình trong hình (PiP).
// @description:zh-CN   让所有视频网页全屏，开启画中画功能
// @author              冻猫, ryomahan
// @include             *
// @exclude             *www.w3school.com.cn*
// @version             13.3
// @run-at              document-end
// @grant               GM_getValue
// @grant               GM_setValue
// @grant               GM_addValueChangeListener
// @grant               GM_registerMenuCommand
// @grant               GM_unregisterMenuCommand
// @license             MIT
// @downloadURL         https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/maximizevideo.user.js
// @updateURL           https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/maximizevideo.user.js
// ==/UserScript==

// Dựa trên "Maximize Video(improve)" 12.6: https://greasyfork.org/scripts/495077
//
// Phím tắt mặc định (đổi trong menu của trình quản lý script > Cài đặt):
//   Shift+F2  bật / tắt phóng to
//   ESC       chỉ thoát phóng to
//   F2        hình trong hình (PiP)

;(() => {
  "use strict"

  // ---------------------------------------------------------------- Cấu hình

  // Giá trị mặc định. Thay đổi của người dùng được lưu riêng qua GM_setValue.
  const DEFAULTS = {
    lang: "vi", // vi | en | zh | auto
    keys: {
      toggle: { code: "F2", shift: true },
      exit: { code: "Escape" },
      pip: { code: "F2" },
    },
    // Cạnh dài / cạnh ngắn tối thiểu (px). Không phân biệt ngang dọc nên nhận cả video Shorts/Reels.
    minLong: 400,
    minShort: 220,
    disabledSites: [], // tên miền, cho phép dùng *
  }

  // Khung ngoài cùng của trình phát, cho các trang không tự nhận diện được
  const SITE_RULES = {
    "www.acfun.cn": [".player-container .player"],
    "www.bilibili.com": ["#bilibiliPlayer"],
    "www.douyu.com": ["#js-player-video-case"],
    "www.huya.com": ["#videoContainer"],
    "www.twitch.tv": [".player"],
    "www.youtube.com": ["#ytd-player"],
    "www.miguvideo.com": ["#mod-player"],
    "www.yy.com": ["#player"],
    "*weibo.com": ['[aria-label="Video Player"]', ".html5-video-live .html5-video"],
    "v.huya.com": ["#video_embed_flash>div"],
  }
  const GENERIC_RULES = [".dplayer", ".video-js", ".jwplayer", "[data-player]"]

  const TEXTS = {
    vi: {
      max: "Phóng to",
      pip: "PiP",
      exit: "✕ Thoát",
      maxTitle: "Phóng to video kín cửa sổ",
      pipTitle: "Hình trong hình",
      exitTitle: "Thoát phóng to",
      tip: "Video nằm trong iframe. Hãy bấm vào video rồi thử lại",
      menuSettings: "⚙ Cài đặt",
      menuDisable: "Tắt trên trang này",
      menuEnable: "Bật lại trên trang này",
      title: "Cài đặt Phóng to video",
      lang: "Ngôn ngữ",
      langAuto: "Theo trình duyệt",
      keys: "Phím tắt",
      keyToggle: "Bật / tắt phóng to",
      keyExit: "Thoát phóng to",
      keyPip: "Hình trong hình (PiP)",
      press: "Nhấn phím…",
      size: "Kích thước video tối thiểu (px)",
      minLong: "Cạnh dài",
      minShort: "Cạnh ngắn",
      sites: "Các trang đã tắt",
      sitesHint: "Mỗi dòng một tên miền. Dùng * để thay cho phần bất kỳ, ví dụ *.example.com",
      save: "Lưu",
      cancel: "Hủy",
      reset: "Về mặc định",
      errDup: "Các phím tắt không được trùng nhau",
      errSize: "Kích thước phải là số từ 50 đến 4000",
    },
    en: {
      max: "Maximize",
      pip: "PicInPic",
      exit: "✕ Exit",
      maxTitle: "Maximize video to the window",
      pipTitle: "Picture-in-picture",
      exitTitle: "Exit maximized view",
      tip: "Iframe video. Please click on the video and try again",
      menuSettings: "⚙ Settings",
      menuDisable: "Disable on this site",
      menuEnable: "Enable on this site",
      title: "Maximize Video settings",
      lang: "Language",
      langAuto: "Browser language",
      keys: "Hotkeys",
      keyToggle: "Toggle maximize",
      keyExit: "Exit maximize",
      keyPip: "Picture-in-picture",
      press: "Press a key…",
      size: "Minimum video size (px)",
      minLong: "Long side",
      minShort: "Short side",
      sites: "Disabled sites",
      sitesHint: "One domain per line. Use * as a wildcard, e.g. *.example.com",
      save: "Save",
      cancel: "Cancel",
      reset: "Defaults",
      errDup: "Hotkeys must be different",
      errSize: "Size must be a number from 50 to 4000",
    },
    zh: {
      max: "网页全屏",
      pip: "画中画",
      exit: "✕ 退出",
      maxTitle: "网页全屏",
      pipTitle: "画中画",
      exitTitle: "退出网页全屏",
      tip: "Iframe内视频，请用鼠标点击视频后重试",
      menuSettings: "⚙ 设置",
      menuDisable: "在此网站停用",
      menuEnable: "在此网站启用",
      title: "视频网页全屏设置",
      lang: "语言",
      langAuto: "跟随浏览器",
      keys: "快捷键",
      keyToggle: "切换网页全屏",
      keyExit: "退出网页全屏",
      keyPip: "画中画",
      press: "请按键…",
      size: "视频最小尺寸 (px)",
      minLong: "长边",
      minShort: "短边",
      sites: "已停用的网站",
      sitesHint: "每行一个域名，可用 * 通配，例如 *.example.com",
      save: "保存",
      cancel: "取消",
      reset: "恢复默认",
      errDup: "快捷键不能重复",
      errSize: "尺寸必须是 50 到 4000 之间的数字",
    },
  }

  // ---------------------------------------------------------------- Trạng thái

  const isIframe = window.top !== window.self
  const hostname = location.hostname
  const gv = {
    isFull: false,
    player: null, // phần tử sẽ được phóng to
    video: null, // thẻ <video> dùng để tự nhận diện player (null nếu player lấy từ rule)
    parents: [],
    fillChain: [],
    usedPopover: false,
  }
  const ui = {}

  // ---------------------------------------------------------------- Cài đặt

  const STORE_KEY = "settings"
  let settings = DEFAULTS
  let T = TEXTS.vi

  const isSize = (n) => Number.isInteger(n) && n >= 50 && n <= 4000

  // Ghép dữ liệu đã lưu với mặc định, bỏ qua giá trị hỏng
  const normalize = (raw) => {
    const s = raw && typeof raw === "object" ? raw : {}
    const key = (name) => (typeof s.keys?.[name]?.code === "string" ? s.keys[name] : DEFAULTS.keys[name])
    return {
      lang: s.lang === "auto" || Object.hasOwn(TEXTS, s.lang) ? s.lang : DEFAULTS.lang,
      keys: { toggle: key("toggle"), exit: key("exit"), pip: key("pip") },
      minLong: isSize(s.minLong) ? s.minLong : DEFAULTS.minLong,
      minShort: isSize(s.minShort) ? s.minShort : DEFAULTS.minShort,
      disabledSites: Array.isArray(s.disabledSites) ? s.disabledSites.filter((x) => typeof x === "string") : [],
    }
  }

  const pickText = (lang) => {
    if (lang !== "auto") return TEXTS[lang]
    const nav = navigator.language.toLowerCase()
    return nav.startsWith("vi") ? TEXTS.vi : nav === "zh-cn" ? TEXTS.zh : TEXTS.en
  }

  const MODIFIERS = { ctrl: "ctrlKey", alt: "altKey", shift: "shiftKey", meta: "metaKey" }
  const matchKey = (e, key) => e.code === key.code && Object.keys(MODIFIERS).every((m) => e[MODIFIERS[m]] === !!key[m])
  const keyLabel = (key) =>
    [key.ctrl && "Ctrl", key.alt && "Alt", key.shift && "Shift", key.meta && "Meta", key.code.replace(/^(Key|Digit)/, "").replace("Escape", "Esc")]
      .filter(Boolean)
      .join("+")

  // ---------------------------------------------------------------- CSS

  // Dùng thuộc tính data-* thay vì class/id: trang ghi đè className không làm mất,
  // và CSS của trang theo id của html/body vẫn chạy. Hai :not(#id) để thắng rule !important có id.
  const STRONG = ":not(#mviX):not(#mviY)"
  const CSS = `
html[data-mvi-lock]${STRONG}, html[data-mvi-lock] > body${STRONG} {overflow:hidden !important;zoom:1 !important;}
[data-mvi-parent]${STRONG} {overflow:visible !important;z-index:99999 !important;transform:none !important;translate:none !important;scale:none !important;rotate:none !important;transform-style:flat !important;transition:none !important;animation:none !important;contain:none !important;container-type:normal !important;filter:none !important;backdrop-filter:none !important;perspective:none !important;will-change:auto !important;clip-path:none !important;mask:none !important;opacity:1 !important;}
[data-mvi-parent="fixed"]${STRONG} {position:absolute !important;}
[data-mvi-parent] .bilibili-player-video${STRONG} {margin:0 !important;}
[data-mvi-player]${STRONG} {position:fixed !important;inset:0 !important;width:100vw !important;height:100vh !important;max-width:none !important;max-height:none !important;min-width:0 !important;min-height:0 !important;margin:0 !important;padding:0 !important;border:none !important;z-index:2147483646 !important;background-color:#000 !important;transform:none !important;translate:none !important;scale:none !important;rotate:none !important;transition:none !important;}
[data-mvi-player][popover]${STRONG} {overflow:hidden !important;}
video[data-mvi-player]${STRONG}, [data-mvi-player] video${STRONG} {object-fit:contain !important;}
[data-mvi-fill]${STRONG} {width:100% !important;height:100% !important;max-width:none !important;max-height:none !important;inset:0 auto auto 0 !important;margin:0 !important;padding:0 !important;transform:none !important;transition:none !important;}
video[data-mvi-fill]${STRONG} {width:100vw !important;height:100vh !important;}
.mviBtn${STRONG} {all:initial;display:block;position:fixed;visibility:hidden;opacity:0;transition:opacity .3s ease;cursor:pointer;font:12px/20px "Segoe UI",system-ui,"Microsoft YaHei",sans-serif;height:20px;text-align:center;z-index:2147483647;background-color:#27A9D8;color:#FFF;pointer-events:auto;user-select:none;}
.mviBtn[data-on]${STRONG} {visibility:visible;opacity:.5;}
.mviBtn[data-on]${STRONG}:hover {opacity:1;background-color:#2774D8;}
#mviMax${STRONG} {width:64px;}
#mviPip${STRONG} {width:53px;}
#mviExit${STRONG} {top:8px;left:50%;transform:translateX(-50%);padding:4px 14px;border-radius:14px;}
#mviFull${STRONG} {all:initial;position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;}
#mviFull${STRONG}:not([data-on]) {display:none;}
.mviEdge${STRONG} {all:initial;display:block;position:fixed;top:0;width:1px;height:100vh;background:#000;pointer-events:auto;}
#mviTip${STRONG} {all:initial;position:fixed;right:25px;bottom:100px;z-index:2147483647;padding:10px;background:#27a9d8;color:#FFF;font:16px "Segoe UI",system-ui,"Microsoft YaHei",sans-serif;}
`
  let sheet = null

  // root là document hoặc ShadowRoot (CSS của document không vào được Shadow DOM)
  const ensureStyle = (root) => {
    try {
      // adoptedStyleSheets không bị CSP style-src chặn
      if (!sheet) {
        sheet = new CSSStyleSheet()
        sheet.replaceSync(CSS)
      }
      if (!Array.from(root.adoptedStyleSheets).includes(sheet)) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
      }
    } catch (_) {
      if (!root.querySelector("style[data-mvi-style]")) {
        const style = document.createElement("style")
        style.setAttribute("data-mvi-style", "")
        style.textContent = CSS
        ;(root.head || root).appendChild(style)
      }
    }
  }

  // ---------------------------------------------------------------- Tiện ích

  const log = (...args) => console.log("[Maximize Video]", ...args)

  // Cha của phần tử, đi xuyên qua ranh giới Shadow DOM
  const parentOf = (el) => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null)

  const containsDeep = (ancestor, el) => {
    for (let n = el; n; n = parentOf(n)) if (n === ancestor) return true
    return false
  }

  const matchHost = (rule, host = hostname) =>
    new RegExp("^" + rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$").test(host)

  const siteRules = Object.keys(SITE_RULES).filter((k) => matchHost(k)).flatMap((k) => SITE_RULES[k])

  const isBigEnough = (el) => {
    const w = el.offsetWidth
    const h = el.offsetHeight
    return Math.max(w, h) >= settings.minLong && Math.min(w, h) >= settings.minShort
  }

  const area = (el) => el.offsetWidth * el.offsetHeight

  const collectVideos = (root, out = []) => {
    if (root.nodeName === "VIDEO") out.push(root)
    if (root.shadowRoot) collectVideos(root.shadowRoot, out)
    for (const el of root.querySelectorAll("*")) {
      if (el.nodeName === "VIDEO") out.push(el)
      else if (el.shadowRoot) collectVideos(el.shadowRoot, out)
    }
    return out
  }

  const largestVideo = (root) =>
    collectVideos(root).reduce((best, v) => (!best || area(v) > area(best) ? v : best), null)

  const getClient = () => {
    const el = document.compatMode === "CSS1Compat" ? document.documentElement : document.body
    return { width: el.clientWidth, height: el.clientHeight }
  }

  // Phủ kín ít nhất một chiều và nằm giữa màn hình
  const isHalfFull = (el) => {
    const c = getClient()
    const r = el.getBoundingClientRect()
    const fillsOne =
      (Math.abs(c.width - r.width) < 21 && r.left < 20) || (Math.abs(c.height - r.height) < 21 && r.top < 10)
    return (
      fillsOne &&
      Math.abs(r.left + r.width / 2 - c.width / 2) < 21 &&
      Math.abs(r.top + r.height / 2 - c.height / 2) < 21
    )
  }

  const isEditable = (el) =>
    !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.nodeName))

  const showTip = (str) => {
    document.getElementById("mviTip")?.remove()
    ensureStyle(document)
    const tip = document.createElement("tbdiv")
    tip.id = "mviTip"
    tip.textContent = str
    document.body.appendChild(tip)
    setTimeout(() => tip.remove(), 4000)
  }

  // ---------------------------------------------------------------- Giao diện

  const makeEl = (id, className, text, onclick) => {
    const el = document.createElement("tbdiv")
    if (id) el.id = id
    el.className = className
    el.textContent = text
    if (onclick) {
      el.addEventListener("click", (e) => {
        e.stopPropagation()
        onclick()
      })
    }
    return el
  }

  const ensureUI = () => {
    ensureStyle(document)
    if (!ui.max) {
      ui.max = makeEl("mviMax", "mviBtn", "", () => togglePlayer())
      ui.pip = makeEl("mviPip", "mviBtn", "", () => togglePip())
      ui.exit = makeEl("mviExit", "mviBtn", "", () => exitFull())
      const left = makeEl("", "mviEdge", "", () => exitFull())
      const right = makeEl("", "mviEdge", "", () => exitFull())
      left.style.left = "0"
      right.style.right = "0"
      ui.full = makeEl("mviFull", "", "")
      ui.full.append(left, right, ui.exit)
      updateUIText()
    }
    // Trang dạng SPA có thể thay cả <body>
    for (const el of [ui.max, ui.pip, ui.full]) {
      if (el.parentNode !== document.body) document.body.appendChild(el)
    }
  }

  const updateUIText = () => {
    if (!ui.max) return
    const { toggle, exit, pip } = settings.keys
    ui.max.textContent = T.max
    ui.pip.textContent = T.pip
    ui.exit.textContent = T.exit
    ui.max.title = `${T.maxTitle} (${keyLabel(toggle)})`
    ui.pip.title = `${T.pipTitle} (${keyLabel(pip)})`
    ui.exit.title = `${T.exitTitle} (${keyLabel(exit)})`
  }

  const isOwnUI = (el) => !!ui.max && !!el && (el === ui.max || el === ui.pip || ui.full.contains(el))

  const locateButtons = () => {
    if (!gv.player) return
    const r = gv.player.getBoundingClientRect()
    const c = getClient()
    if (!gv.player.isConnected || r.bottom < 20 || r.top > c.height) {
      hideButtons()
      return
    }
    // Luôn giữ nút trong màn hình, kể cả khi video sát mép trên
    const top = Math.max(0, r.top - 20)
    const left = Math.max(54, Math.min(r.right, c.width) - 64)
    ui.max.style.top = ui.pip.style.top = top + "px"
    ui.max.style.left = left + "px"
    ui.pip.style.left = left - 54 + "px"
  }

  const showButtons = () => {
    ensureUI()
    ui.max.toggleAttribute("data-on", true)
    ui.pip.toggleAttribute("data-on", !!document.pictureInPictureEnabled)
    document.addEventListener("scroll", onScroll, { capture: true, passive: true })
    locateButtons()
  }

  const hideButtons = () => {
    if (!ui.max) return
    ui.max.removeAttribute("data-on")
    ui.pip.removeAttribute("data-on")
    document.removeEventListener("scroll", onScroll, { capture: true })
  }

  let scrollTimer = 0
  const onScroll = () => {
    clearTimeout(scrollTimer)
    scrollTimer = setTimeout(locateButtons, 20)
  }

  let exitTimer = 0
  const flashExit = () => {
    ui.exit.toggleAttribute("data-on", true)
    clearTimeout(exitTimer)
    exitTimer = setTimeout(() => ui.exit.removeAttribute("data-on"), 2500)
  }

  const showFullUI = () => {
    ui.full.toggleAttribute("data-on", true)
    if (ui.full.showPopover) {
      ui.full.setAttribute("popover", "manual")
      // Đóng rồi mở lại để luôn nằm trên player
      if (ui.full.matches(":popover-open")) ui.full.hidePopover()
      ui.full.showPopover()
    }
    flashExit()
  }

  const hideFullUI = () => {
    clearTimeout(exitTimer)
    if (ui.full.hasAttribute("popover") && ui.full.matches(":popover-open")) ui.full.hidePopover()
    ui.full.removeAttribute("data-on")
    ui.exit.removeAttribute("data-on")
  }

  // ---------------------------------------------------------------- Tìm trình phát

  const setPlayer = (player, video = null) => {
    if (gv.player !== player) {
      gv.player?.removeEventListener("mouseleave", onLeave)
      player.addEventListener("mouseleave", onLeave)
    }
    // Luôn gán lại cả hai để không còn dính video đã rê chuột trước đó
    gv.player = player
    gv.video = video
  }

  // Tổ tiên ngoài cùng có kích thước xấp xỉ video
  const wrapperOf = (video) => {
    let result = video
    for (let el = parentOf(video); el && el !== document.body; el = parentOf(el)) {
      if (Math.abs(video.offsetWidth - el.offsetWidth) >= 15 || Math.abs(video.offsetHeight - el.offsetHeight) >= 15) break
      result = el
    }
    return result
  }

  // Phần tử dưới chuột có thuộc cùng khu vực trình phát với video không
  // (loại trường hợp hộp thoại, menu của trang đè lên video)
  const isNearVideo = (path, video) => {
    const common = path.find((el) => el instanceof Element && containsDeep(el, video))
    return !!common && common.offsetWidth <= video.offsetWidth * 2 && common.offsetHeight <= video.offsetHeight * 2
  }

  // Trả về { player, video } hoặc null
  const detect = (path, x, y) => {
    const els = path.filter((el) => el instanceof Element)

    for (const rule of siteRules) {
      const hit = els.filter((el) => el.matches(rule)).pop()
      if (hit) return { player: hit, video: null }
    }

    for (const rule of GENERIC_RULES) {
      const hit = els.filter((el) => el.matches(rule)).pop()
      if (!hit || hit.nodeName === "VIDEO" || !isBigEnough(hit)) continue
      // [data-player] có thể là khung không liên quan: bắt buộc nội dung chính là video
      const media = [...collectVideos(hit), ...hit.querySelectorAll("iframe")]
      if (media.some((m) => area(m) >= area(hit) * 0.4)) return { player: hit, video: null }
    }

    const target = els[0]
    if (!target) return null
    if (target.nodeName === "VIDEO") {
      return isBigEnough(target) ? { player: target, video: null } : null
    }

    // Lớp phủ nằm trên video: tìm video dưới con trỏ, trong document và các ShadowRoot đi qua
    const roots = [document, ...path.filter((n) => n instanceof ShadowRoot)]
    let best = null
    for (const root of roots) {
      for (const v of root.querySelectorAll("video")) {
        const r = v.getBoundingClientRect()
        const inside = x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2
        if (inside && isBigEnough(v) && (!best || area(v) > area(best)) && isNearVideo(path, v)) best = v
      }
    }
    return best ? { player: wrapperOf(best), video: best } : null
  }

  const onHover = (e) => {
    if (gv.isFull || document.fullscreenElement) return
    const path = e.composedPath()
    if (isOwnUI(path[0])) return
    const found = detect(path, e.clientX, e.clientY)
    if (!found) {
      hideButtons()
      return
    }
    setPlayer(found.player, found.video)
    // Video phủ kín iframe: để trang cha hiện nút
    if (isIframe && isHalfFull(gv.player)) {
      window.parent.postMessage("iframeVideo", "*")
      return
    }
    showButtons()
  }

  const onLeave = (e) => {
    if (!gv.isFull && !isOwnUI(e.relatedTarget)) hideButtons()
  }

  let lastMove = 0
  const onMove = (e) => {
    const now = performance.now()
    if (now - lastMove < 100) return
    if (gv.isFull) {
      lastMove = now
      if (!document.fullscreenElement) flashExit()
    } else if (e.target?.shadowRoot) {
      // mouseover bên trong Shadow DOM không ra tới document
      lastMove = now
      onHover(e)
    }
  }

  // Dùng cho phím tắt: player vừa rê chuột, nếu không có thì video lớn nhất đang hiển thị
  const ensurePlayer = () => {
    if (gv.player?.isConnected && area(gv.player) > 0) return true
    const c = getClient()
    const visible = collectVideos(document).filter((v) => {
      const r = v.getBoundingClientRect()
      return isBigEnough(v) && r.bottom > 0 && r.right > 0 && r.top < c.height && r.left < c.width
    })
    if (!visible.length) return false
    const v = visible.reduce((a, b) => (area(b) > area(a) ? b : a))
    setPlayer(wrapperOf(v), v)
    return true
  }

  // ---------------------------------------------------------------- Phóng to

  const markParents = () => {
    for (const el of gv.parents) el.removeAttribute("data-mvi-parent")
    gv.parents = []
    for (let el = parentOf(gv.player); el && el !== document.body && el !== document.documentElement; el = parentOf(el)) {
      gv.parents.push(el)
    }
    ensureStyle(gv.player.getRootNode())
    for (const el of gv.parents) {
      ensureStyle(el.getRootNode())
      // Tổ tiên position:fixed làm sai thứ tự lớp
      el.setAttribute("data-mvi-parent", getComputedStyle(el).position === "fixed" ? "fixed" : "")
    }
  }

  // Player đã phủ đúng màn hình và không bị phần tử khác che?
  const isCovering = () => {
    const r = gv.player.getBoundingClientRect()
    const w = window.innerWidth
    const h = window.innerHeight
    if (Math.abs(r.left) > 2 || Math.abs(r.top) > 2 || Math.abs(r.width - w) > 21 || Math.abs(r.height - h) > 21) return false
    const root = gv.player.getRootNode()
    return [[0.5, 0.5], [0.03, 0.03], [0.97, 0.03], [0.03, 0.97], [0.97, 0.97]].every(([fx, fy]) => {
      const el = root.elementFromPoint(w * fx, h * fy)
      return !el || containsDeep(gv.player, el)
    })
  }

  // Đưa player lên top layer: thoát mọi transform/filter/z-index của tổ tiên.
  // Chỉ dùng khi CSS thường không đủ, vì phần tử đang là popover không gọi được requestFullscreen().
  const raiseToTopLayer = () => {
    const p = gv.player
    if (!p.showPopover || (p.hasAttribute("popover") && !gv.usedPopover)) return
    try {
      if (!gv.usedPopover) {
        gv.usedPopover = true
        // UA stylesheet của popover đổi màu chữ: giữ màu đang dùng
        gv.backColor = [p.style.getPropertyValue("color"), p.style.getPropertyPriority("color")]
        p.style.setProperty("color", getComputedStyle(p).color, gv.backColor[1])
        p.setAttribute("popover", "manual")
      }
      if (!p.matches(":popover-open")) p.showPopover()
    } catch (err) {
      log("popover:", err.message)
      dropTopLayer()
    }
  }

  const dropTopLayer = () => {
    if (!gv.usedPopover) return
    const p = gv.player
    gv.usedPopover = false
    try {
      if (p.matches(":popover-open")) p.hidePopover()
    } catch (_) {}
    p.removeAttribute("popover")
    p.style.removeProperty("color")
    if (gv.backColor[0]) p.style.setProperty("color", ...gv.backColor)
  }

  const layoutPlayer = () => {
    markParents()
    gv.player.setAttribute("data-mvi-player", "")
    if (gv.usedPopover || !isCovering()) raiseToTopLayer()
  }

  const fillVideo = () => {
    if (!gv.video || gv.video === gv.player || isHalfFull(gv.video)) return
    for (let el = gv.video; el && el !== gv.player; el = parentOf(el)) gv.fillChain.push(el)
    for (const el of gv.fillChain) {
      ensureStyle(el.getRootNode())
      el.setAttribute("data-mvi-fill", "")
    }
  }

  // Xử lý riêng từng trang. Mọi phần tử đều có thể không tồn tại.
  const site = {
    enter() {
      if (hostname === "www.youtube.com") {
        // Chuyển sang chế độ rạp nếu thanh điều khiển hẹp hơn khung video
        const box = document.querySelector(".html5-video-container")
        const bar = document.querySelector(".ytp-chrome-bottom")
        const btn = document.querySelector("#movie_player .ytp-size-button")
        if (btn && box && bar && !this.isTheater() && box.clientWidth - bar.clientWidth > 24) {
          btn.click()
          gv.ytChanged = true
        }
      }
      if (hostname.includes("bilibili")) {
        gv.biliHidden = [...document.querySelectorAll(".right-container, #biliMainHeader")]
        for (const el of gv.biliHidden) el.style.setProperty("display", "none")
      }
    },
    exit() {
      if (gv.ytChanged) {
        gv.ytChanged = false
        if (this.isTheater()) document.querySelector("#movie_player .ytp-size-button")?.click()
      }
      for (const el of gv.biliHidden || []) el.style.removeProperty("display")
      gv.biliHidden = null
    },
    // YouTube đã đổi id khung rạp nhiều lần: ưu tiên thuộc tính, rồi mới tới các id đã biết
    isTheater: () =>
      !!document.querySelector(
        "ytd-watch-flexy[theater], #player-theater-container #movie_player, #player-full-bleed-container #movie_player, #full-bleed-container #movie_player"
      ),
  }

  // Theo dõi khi trang gỡ hoặc di chuyển player trong lúc phóng to
  let watcher = null
  let watchTimer = 0
  const checkPlayer = () => {
    watchTimer = 0
    if (!gv.isFull) return
    if (!gv.player.isConnected) {
      log("player removed")
      exitFull()
      return
    }
    let el = gv.player
    const moved = gv.parents.some((p) => (el = parentOf(el)) !== p)
    if (moved || (gv.usedPopover && !gv.player.matches(":popover-open"))) {
      layoutPlayer()
      showFullUI()
    }
  }
  const watch = () => {
    watcher = new MutationObserver(() => {
      if (!watchTimer) watchTimer = setTimeout(checkPlayer, 200)
    })
    const roots = new Set([document, gv.player.getRootNode(), ...gv.parents.map((p) => p.getRootNode())])
    for (const root of roots) watcher.observe(root, { childList: true, subtree: true })
  }
  const unwatch = () => {
    watcher?.disconnect()
    watcher = null
    clearTimeout(watchTimer)
    watchTimer = 0
  }

  const fullWin = () => {
    if (gv.isFull || !gv.player?.isConnected) return
    // Đặt cờ trước: nếu bước sau có lỗi thì vẫn thoát ra được
    gv.isFull = true
    hideButtons()
    ensureUI()
    document.documentElement.setAttribute("data-mvi-lock", "")
    if (gv.player.nodeName === "VIDEO") {
      gv.backControls = gv.player.controls
      gv.player.controls = true
    }
    try {
      site.enter()
    } catch (err) {
      log("site.enter:", err.message)
    }
    layoutPlayer()
    window.dispatchEvent(new Event("resize"))
    fillVideo()
    showFullUI()
    watch()
  }

  const smallWin = () => {
    if (!gv.isFull) return
    gv.isFull = false
    unwatch()
    hideFullUI()
    dropTopLayer()
    gv.player.removeAttribute("data-mvi-player")
    for (const el of gv.parents) el.removeAttribute("data-mvi-parent")
    for (const el of gv.fillChain) el.removeAttribute("data-mvi-fill")
    gv.parents = []
    gv.fillChain = []
    document.documentElement.removeAttribute("data-mvi-lock")
    if (gv.player.nodeName === "VIDEO") gv.player.controls = gv.backControls
    try {
      site.exit()
    } catch (err) {
      log("site.exit:", err.message)
    }
    window.dispatchEvent(new Event("resize"))
  }

  const sendInner = (msg) => {
    if (gv.player?.nodeName === "IFRAME") gv.player.contentWindow?.postMessage(msg, "*")
  }
  const sendParent = (msg) => {
    if (isIframe) window.parent.postMessage(msg, "*")
  }

  const enterFull = () => {
    if (gv.isFull || !ensurePlayer()) return false
    sendParent("parentFull")
    sendInner("innerFull")
    fullWin()
    return true
  }

  const exitFull = () => {
    if (!gv.isFull) return
    sendParent("parentSmall")
    sendInner("innerSmall")
    smallWin()
  }

  const togglePlayer = () => {
    if (!gv.isFull) return enterFull()
    exitFull()
    return true
  }

  // ---------------------------------------------------------------- Hình trong hình

  const requestPip = async (video) => {
    try {
      await video.requestPictureInPicture()
    } catch (err) {
      log("PiP:", err.message)
      if (isIframe) showTip(T.tip)
    }
  }

  // Trả về false nếu trang không có video để xử lý
  const togglePip = () => {
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch((err) => log("PiP:", err.message))
      return true
    }
    if (!ensurePlayer()) return false
    if (gv.player.nodeName === "IFRAME") {
      sendInner("iframePicInPic")
      return true
    }
    const video = gv.video?.isConnected ? gv.video : largestVideo(gv.player)
    // Trình duyệt không có PiP: nhả phím lại cho trang
    if (!video?.requestPictureInPicture) return false
    requestPip(video)
    return true
  }

  // ---------------------------------------------------------------- Bàn phím

  const onKey = (e) => {
    // Đang mở bảng cài đặt: để bảng tự xử lý phím
    if (e.isComposing || e.repeat || panel?.open) return
    const { toggle, exit, pip } = settings.keys
    const typing = isEditable(e.composedPath()[0])
    if (gv.isFull && matchKey(e, exit) && (exit.code === "Escape" || !typing)) {
      if (document.fullscreenElement) return
      e.preventDefault()
      e.stopImmediatePropagation()
      exitFull()
      return
    }
    const isToggle = matchKey(e, toggle)
    if (typing || (!isToggle && !matchKey(e, pip))) return
    // Chỉ chiếm phím khi thật sự có video
    if (isToggle ? togglePlayer() : togglePip()) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }

  // ---------------------------------------------------------------- Trao đổi giữa trang và iframe

  const frameOf = (source) => {
    for (const f of document.querySelectorAll("iframe")) if (f.contentWindow === source) return f
    // iframe nằm trong Shadow DOM
    const hovered = gv.player?.nodeName === "IFRAME" ? gv.player : null
    return hovered?.contentWindow === source ? hovered : null
  }

  const fromChild = {
    iframeVideo(frame) {
      if (gv.isFull || !isBigEnough(frame) || !frame.matches(":hover")) return
      setPlayer(frame)
      if (isIframe && isHalfFull(frame)) sendParent("iframeVideo")
      else showButtons()
    },
    parentFull(frame) {
      if (gv.isFull || !isBigEnough(frame)) return
      // Người dùng bấm chuột/phím trong iframe thì trang cha cũng được tính là có tương tác.
      // Iframe tự gửi lệnh mà không có tương tác sẽ bị bỏ qua.
      if (navigator.userActivation && !navigator.userActivation.isActive) return
      setPlayer(frame)
      sendParent("parentFull")
      fullWin()
    },
    parentSmall(frame) {
      if (!gv.isFull || gv.player !== frame) return
      sendParent("parentSmall")
      smallWin()
    },
  }

  const fromParent = {
    innerFull() {
      if (gv.isFull || !ensurePlayer()) return
      sendInner("innerFull")
      fullWin()
    },
    innerSmall() {
      if (!gv.isFull) return
      sendInner("innerSmall")
      smallWin()
    },
    iframePicInPic() {
      togglePip()
    },
  }

  const onMessage = (e) => {
    if (typeof e.data !== "string") return
    if (Object.hasOwn(fromParent, e.data)) {
      if (isIframe && e.source === window.parent) fromParent[e.data]()
    } else if (Object.hasOwn(fromChild, e.data)) {
      const frame = e.source && frameOf(e.source)
      if (frame) fromChild[e.data](frame)
    }
  }

  // ---------------------------------------------------------------- Bảng cài đặt

  const PANEL_CSS = `
dialog {all:revert;box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;margin:auto;padding:20px;border:1px solid #8884;border-radius:12px;font:14px/1.5 "Segoe UI",system-ui,"Microsoft YaHei",sans-serif;color-scheme:light dark;color:light-dark(#1c2024,#eceef0);background:light-dark(#fff,#202428);box-shadow:0 12px 40px #0006;}
dialog::backdrop {background:#0007;}
h2 {margin:0 0 12px;font-size:18px;}
fieldset {margin:0 0 14px;padding:0;border:0;}
legend {padding:0;margin-bottom:4px;font-weight:600;}
.row {display:flex;align-items:center;justify-content:space-between;gap:12px;margin:6px 0;}
.hint {margin:4px 0 0;font-size:12px;opacity:.75;}
input, select, textarea, button {box-sizing:border-box;font:inherit;color:inherit;padding:5px 10px;border:1px solid #8888;border-radius:6px;background:light-dark(#f6f7f8,#2b3035);}
option {color:light-dark(#1c2024,#eceef0);background:light-dark(#fff,#202428);}
input {width:96px;}
textarea {width:100%;height:72px;resize:vertical;}
.key {min-width:120px;cursor:pointer;}
.key.wait {border-color:#1f86b5;outline:2px solid #1f86b566;}
.err {min-height:21px;margin:0 0 6px;color:light-dark(#b3261e,#ff8a80);}
.foot {display:flex;gap:8px;justify-content:flex-end;}
.foot button {cursor:pointer;}
.foot .reset {margin-right:auto;}
.foot .save {background:#1b74a0;border-color:#1b74a0;color:#fff;}
:focus-visible {outline:2px solid #1f86b5;outline-offset:1px;}
`
  let panel = null

  const openPanel = () => {
    if (panel) return
    // Dựng bằng DOM API (không innerHTML) để chạy được trên trang bật Trusted Types
    const h = (tag, props = {}, ...children) => {
      const el = Object.assign(document.createElement(tag), props)
      el.append(...children)
      return el
    }
    const draft = structuredClone(settings)
    const host = document.createElement("div") // thẻ tự đặt tên không gắn được shadow root
    const root = host.attachShadow({ mode: "open" })
    try {
      const css = new CSSStyleSheet()
      css.replaceSync(PANEL_CSS)
      root.adoptedStyleSheets = [css]
    } catch (_) {
      root.append(h("style", { textContent: PANEL_CSS }))
    }

    const lang = h("select", { id: "lang" })
    for (const [value, label] of [["vi", "Tiếng Việt"], ["en", "English"], ["zh", "中文"], ["auto", T.langAuto]]) {
      lang.append(h("option", { value, textContent: label }))
    }

    let waiting = null // { name, btn } đang chờ nhấn phím
    const stopWaiting = () => {
      if (!waiting) return
      waiting.btn.classList.remove("wait")
      waiting.btn.textContent = keyLabel(draft.keys[waiting.name])
      waiting = null
    }
    const keyButtons = {}
    const keyRow = (name, label) => {
      const btn = h("button", { type: "button", className: "key", id: "key-" + name })
      btn.setAttribute("aria-label", label)
      btn.addEventListener("click", () => {
        stopWaiting()
        waiting = { name, btn }
        btn.classList.add("wait")
        btn.textContent = T.press
      })
      btn.addEventListener("blur", stopWaiting)
      keyButtons[name] = btn
      return h("div", { className: "row" }, h("span", { textContent: label }), btn)
    }

    const sizeInput = (id) => h("input", { id, type: "number", min: 50, max: 4000, step: 1 })
    const minLong = sizeInput("minLong")
    const minShort = sizeInput("minShort")
    const sites = h("textarea", { id: "sites", spellcheck: false })
    sites.setAttribute("aria-label", T.sites)
    const err = h("p", { className: "err" })
    err.setAttribute("role", "alert")

    const fill = () => {
      lang.value = draft.lang
      for (const name in keyButtons) keyButtons[name].textContent = keyLabel(draft.keys[name])
      minLong.value = draft.minLong
      minShort.value = draft.minShort
      sites.value = draft.disabledSites.join("\n")
      err.textContent = ""
    }

    const save = () => {
      const labels = Object.values(draft.keys).map(keyLabel)
      if (new Set(labels).size < labels.length) return void (err.textContent = T.errDup)
      const sizes = [minLong, minShort].map((el) => Number(el.value))
      if (!sizes.every(isSize)) return void (err.textContent = T.errSize)
      saveSettings({
        lang: lang.value,
        keys: draft.keys,
        minLong: Math.max(...sizes),
        minShort: Math.min(...sizes),
        disabledSites: [...new Set(sites.value.split("\n").map(toHost).filter(Boolean))],
      })
      dialog.close()
    }

    const button = (className, textContent, onclick) => {
      const btn = h("button", { type: "button", className, textContent })
      btn.addEventListener("click", onclick)
      return btn
    }
    const labelled = (text, el) => h("label", { className: "row" }, h("span", { textContent: text }), el)
    const dialog = h(
      "dialog",
      {},
      h("h2", { id: "title", textContent: T.title }),
      h("fieldset", {}, labelled(T.lang, lang)),
      h("fieldset", {}, h("legend", { textContent: T.keys }), keyRow("toggle", T.keyToggle), keyRow("exit", T.keyExit), keyRow("pip", T.keyPip)),
      h("fieldset", {}, h("legend", { textContent: T.size }), labelled(T.minLong, minLong), labelled(T.minShort, minShort)),
      h("fieldset", {}, h("legend", { textContent: T.sites }), sites, h("p", { className: "hint", textContent: T.sitesHint })),
      err,
      h(
        "div",
        { className: "foot" },
        button("reset", T.reset, () => {
          Object.assign(draft, structuredClone(DEFAULTS))
          fill()
        }),
        button("cancel", T.cancel, () => dialog.close()),
        button("save", T.save, save)
      )
    )
    dialog.setAttribute("aria-labelledby", "title")

    // Bắt phím ở window/capture để nhận được cả phím mà trang web đang dùng
    const capture = (e) => {
      if (!waiting || e.isComposing) return
      if (/^(Shift|Control|Alt|Meta)(Left|Right)$/.test(e.code)) return
      if (!e.code || e.code === "Tab") return stopWaiting()
      e.preventDefault()
      e.stopImmediatePropagation()
      const key = { code: e.code }
      for (const m in MODIFIERS) if (e[MODIFIERS[m]]) key[m] = true
      draft.keys[waiting.name] = key
      err.textContent = ""
      stopWaiting()
    }
    window.addEventListener("keydown", capture, true)
    // Không để phím gõ trong bảng kích hoạt phím tắt của trang
    for (const type of ["keydown", "keypress", "keyup"]) host.addEventListener(type, (e) => e.stopPropagation())

    dialog.addEventListener("close", () => {
      window.removeEventListener("keydown", capture, true)
      host.remove()
      panel = null
    })
    fill()
    root.append(dialog)
    document.body.append(host)
    panel = dialog
    dialog.showModal()
  }

  // Nhận cả khi người dùng dán nguyên địa chỉ trang
  const toHost = (line) =>
    line.trim().toLowerCase().replace(/^[a-z*]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "")

  // ---------------------------------------------------------------- Khởi động

  if (!document.body) return

  // Tên miền của trang ngoài cùng, để tắt một trang thì tắt luôn các iframe trong đó
  const topHost = (() => {
    const origins = location.ancestorOrigins
    if (!isIframe || !origins?.length) return hostname
    try {
      return new URL(origins[origins.length - 1]).hostname
    } catch (_) {
      return hostname
    }
  })()
  const isDisabled = () => settings.disabledSites.some((rule) => matchHost(rule, topHost) || matchHost(rule))

  // Trang không mở được toàn màn hình thật khi player đang là popover: thoát để lần bấm sau chạy được
  const onFullscreenError = () => gv.usedPopover && exitFull()

  const setActive = (on) => {
    const method = on ? "addEventListener" : "removeEventListener"
    if (!on) {
      exitFull()
      hideButtons()
    }
    document[method]("mouseover", onHover)
    document[method]("pointermove", onMove, { passive: true })
    document[method]("fullscreenerror", onFullscreenError, true)
    // Nghe ở pha capture trên window để trang khó chặn ESC
    window[method]("keydown", onKey, true)
    window[method]("message", onMessage)
  }

  const applySettings = (raw) => {
    settings = normalize(raw)
    T = pickText(settings.lang)
    updateUIText()
    setActive(!isDisabled())
    updateMenu()
  }

  const saveSettings = (value) => {
    GM_setValue(STORE_KEY, value)
    applySettings(value)
  }

  const toggleSite = () => {
    const rest = settings.disabledSites.filter((rule) => !matchHost(rule, topHost))
    saveSettings({ ...settings, disabledSites: isDisabled() ? rest : [...rest, topHost] })
  }

  // Chỉ trang ngoài cùng đăng ký menu, tránh lặp lại theo số iframe
  let menuIds = []
  const updateMenu = () => {
    if (isIframe || typeof GM_registerMenuCommand !== "function") return
    for (const id of menuIds) GM_unregisterMenuCommand(id)
    menuIds = [
      GM_registerMenuCommand(T.menuSettings, openPanel),
      GM_registerMenuCommand(`${isDisabled() ? T.menuEnable : T.menuDisable} (${topHost})`, toggleSite),
    ]
  }

  applySettings(typeof GM_getValue === "function" ? GM_getValue(STORE_KEY) : null)
  // Áp dụng ngay cho iframe và các tab khác đang mở
  if (typeof GM_addValueChangeListener === "function") {
    GM_addValueChangeListener(STORE_KEY, (_name, _old, value, remote) => remote && applySettings(value))
  }
})()
