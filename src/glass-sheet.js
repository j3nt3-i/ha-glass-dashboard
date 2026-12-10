// glass-sheet: a phone-first layout for a Home Assistant (Lovelace) dashboard.
//
// What it does
//   Turns one dashboard into an app-like screen:
//   - a fixed background picture (like the map in a maps app), or, without a picture, an ambient colour backdrop;
//   - a bottom tab bar built from the dashboard's views (each view's `icon` and `title`);
//   - with a picture (sheet mode): the view content on a frosted-glass "sheet" that rests LOW (the picture shows above
//     it) or HIGH (a strip of the picture stays visible), and you drag it by its handle;
//   - without one (page mode): no sheet at all, just a normal scrolling page with the greeting as its big title, glass
//     cards over the backdrop, and a header that turns to frosted glass once the page scrolls under it;
//   - native scrolling with the iOS bounce, and a guard that keeps the Companion app's pull-to-refresh from firing;
//   - a greeting ("Good morning, Alex!") with the date, the weather and how many lights are on.
//   How it works: #view (the content area) is its own scroll area that starts at the HIGH position; inside it a
//   transparent gap pushes the content down to the LOW position. scrollTop 0 = the sheet is low, scrollTop = span
//   (low - high) = the sheet is high, further = the content scrolls inside the sheet. The glass and the grab handle live
//   inside #view too, so they move with the content without any scroll animations. Let go between low and high and the
//   sheet goes all the way. Page mode reuses the scroller, but #view fills the screen, never moves (span 1) and has no
//   glass or handle; the greeting moves into #view so it scrolls with the page.
//
// Install
//   1. Copy this file to <config>/www/glass-sheet.js.
//   2. Settings > Dashboards > (three dots) Resources > Add resource: URL /local/glass-sheet.js, type "JavaScript module".
//   3. Enable it per dashboard (below) and reload the page.
//
// Enable on a dashboard (opt-in; other dashboards are never touched)
//   Dashboard > Edit > (three dots) Raw configuration editor, add a top-level key next to `views:`:
//       glass_sheet: true            # all defaults (an empty `glass_sheet:` key works too)
//   or
//       glass_sheet:
//         background: /local/house.jpg
//         weather_entity: weather.home
//   Fallback for dashboards whose config cannot hold extra keys (strategy dashboards): in any resource or script set
//       window.glassSheet = { dashboards: ['my-dashboard'], ...options }
//   (it is read every second, so the load order does not matter). `dashboards` lists URL paths (the part after the
//   first "/"). Options in window.glassSheet act as defaults for every enabled dashboard; the dashboard's own
//   `glass_sheet:` options win. In the dashboard's own config, `glass_sheet: false` (or `enabled: false`) switches it
//   off even if it is listed; `enabled` in window.glassSheet has no effect.
//
// Options (all optional, default in brackets)
//   mode                 sheet | page [sheet when a background picture is set, otherwise page]
//   background           picture URL, e.g. /local/house.jpg, or a CSS gradient [none]
//   background_dark      picture used while the theme is dark [background]
//   background_position  CSS background-position of the picture [center]
//   background_size      CSS background-size of the picture [cover]
//   backdrop             page mode without a picture: aurora | gradient | none [aurora]
//   backdrop_colors      list of up to 4 CSS colours for the backdrop [theme primary, accent and two derived hues]
//   low_views            sheet mode: a view path or index, or a list of them, that open with the sheet low; all others
//                        open high [the first view]
//   greeting             show the greeting [true]
//   greeting_views       the views (paths or indexes, a list) that show it, or all [the first view only]
//   weather_entity       weather entity for the greeting, or none [the first weather.* entity]
//   show_date            date in the greeting [true]
//   show_lights          number of lights on in the greeting [true]
//   Per view (in the view's own config):
//     glass_sheet: { start: low | high, tab: false, greeting: true | false }   start overrides low_views; tab: false hides
//     it from the tab bar; greeting overrides greeting_views
//   Views with `subview: true`, or not `visible` to the current user, get no tab.
//
// Advanced hooks (optional)
//   - Background URL from another script: localStorage 'np-house-last' = JSON {"house": "<url>"}; read every second,
//     it takes precedence over `background` (useful for a picture that changes with time or weather).
//   - [np-header-host]: an element over the background whose shadow root holds an empty <ha-card np-host>; another
//     script may render animated content into it.
//   - Elements with the attribute np-free (e.g. a full-screen player) handle their own gestures.
//   - CSS variables on #view for card_mod: --np-cardnow (card fill), --np-scene-blur, --np-scene-fg, --np-scene-fg2.
(() => {
  if (window.__npSheet) return;
  window.__npSheet = true;
  // ---- options ---------------------------------------------------------------------------------------------------
  const DEFAULTS = {
    mode: null, background: null, background_dark: null, background_position: 'center', background_size: 'cover',
    backdrop: 'aurora', backdrop_colors: null, low_views: null,
    greeting: true, greeting_views: null, weather_entity: null, show_date: true, show_lights: true,
  };
  // one segment of the address, decoded (a view path such as "café" is percent-encoded in the address bar)
  const seg = (i) => { const s = location.pathname.split('/')[i] || ''; try { return decodeURIComponent(s); } catch (e) { return s; } };
  const dashPath = () => seg(1);
  const globalCfg = () => (window.glassSheet && typeof window.glassSheet === 'object' ? window.glassSheet : {});
  const rawCfg = (h) => { const c = h && h.lovelace && h.lovelace.config; return c ? c.glass_sheet : undefined; };
  // on for this hui-root? (its dashboard is the one in the address bar, and it opted in)
  const ON = (h) => {
    if (!h) return false;
    const rp = h.route && h.route.prefix;
    if (typeof rp === 'string' && rp.length > 1 && rp.split('/')[1] !== dashPath()) return false;
    const c = rawCfg(h);
    if (c === false || (c && typeof c === 'object' && c.enabled === false)) return false;
    // (null: an empty `glass_sheet:` key, e.g. with every option commented out: on, with the defaults)
    if (c === true || c === null || (c && typeof c === 'object')) return true;
    const list = globalCfg().dashboards;
    return Array.isArray(list) && list.some((d) => String(d).replace(/^\/+|\/+$/g, '') === dashPath());
  };
  let O = DEFAULTS, pageMode = false, bgUrl = null;
  const isCssImage = (s) => /^\s*(repeating-)?(linear|radial|conic)-gradient\(/i.test(s);
  const hookUrl = () => { try { return (JSON.parse(localStorage.getItem('np-house-last') || '{}')).house || null; } catch (e) { return null; } };
  const refreshOpts = (dark) => {
    const o = Object.assign({}, DEFAULTS), c = rawCfg(hui);
    for (const src of [globalCfg(), c && typeof c === 'object' ? c : null]) if (src) for (const k of Object.keys(DEFAULTS)) if (src[k] !== undefined) o[k] = src[k];
    O = o;
    bgUrl = hookUrl() || (dark && O.background_dark) || O.background || null;
    if (typeof bgUrl !== 'string' || !bgUrl.trim()) bgUrl = null;
    const pm = O.mode === 'page' ? true : O.mode === 'sheet' ? false : !bgUrl;
    if (pm !== pageMode) { pageMode = pm; painted = -1; }
  };

  const base = () => '/' + location.pathname.split('/')[1] + '/';
  try { CSS.registerProperty({ name: '--np-cardnow', syntax: '<color>', inherits: true, initialValue: 'transparent' }); } catch (e) {}
  const css = `
    :host([np-sheet]) .header { background: transparent !important; box-shadow: none !important; border: none !important; color: #fff !important;
      --app-header-text-color: #fff; --sidebar-icon-color: #fff; }
    :host([np-sheet]) .toolbar { border-bottom-color: transparent !important; }
    :host([np-sheet]) .header, :host([np-sheet]) .np-nav, :host([np-sheet]) .np-nav button { touch-action: none; }
    :host([np-sheet]) ha-tab-group { display: none !important; }
    :host([np-sheet]) .toolbar .action-items { margin-left: auto !important; }
    /* the content area is the scroller: from the high position to the bottom of the screen (--np-left/--np-right: the
       dashboard's own edges, so a docked sidebar on a wide screen stays clear; 0 on a phone) */
    :host([np-sheet]) #view { position: fixed !important; left: var(--np-left, 0px) !important; right: var(--np-right, 0px) !important; top: var(--np-high) !important; bottom: 0 !important;
      margin: 0 !important; padding: 0 !important; min-height: 0 !important; height: auto !important; box-sizing: border-box;
      overflow-x: hidden !important; overflow-y: auto !important; overscroll-behavior-y: contain; overscroll-behavior-x: none; -webkit-overflow-scrolling: touch;
      border-radius: 40px 40px 0 0; display: grid !important; grid-template-columns: 100%; align-items: start;
      /* cards: dark glass on the picture while low, lighter once the sheet is up (a short transition) */
      --np-cardnow: rgba(20, 24, 28, 0.5); transition: --np-cardnow 250ms ease;
      --ha-card-background: var(--np-cardnow); --card-background-color: var(--np-cardnow);
      --np-scene-blur: blur(16px) saturate(1.5);   /* for cards that opt in through card_mod */
      --np-scene-fg: #fff; --np-scene-fg2: rgba(255, 255, 255, 0.72);
      --primary-text-color: #fff; --secondary-text-color: rgba(255, 255, 255, 0.72); --rgb-primary-text-color: 255, 255, 255; }
    :host([np-sheet][np-up]) #view { --np-cardnow: rgba(255, 255, 255, 0.08); }
    /* np-kick: the cards' blur (and page mode's frosted header) off for real drawn frames, so WebKit drops their blur
       layer and builds a new one */
    :host([np-kick]) #view { --np-scene-blur: none !important; }
    :host([np-kick]) .header { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
    /* light ground (e.g. snow): cards become light frosted glass with dark text while the sheet is low */
    :host([np-sheet][np-lightground]:not([np-up])) #view { --np-cardnow: rgba(255, 255, 255, 0.38); --np-scene-blur: blur(18px) saturate(1.3);
      --np-scene-fg: #1d1d1f; --np-scene-fg2: rgba(0, 0, 0, 0.55);
      --primary-text-color: #1d1d1f; --secondary-text-color: rgba(0, 0, 0, 0.6); --rgb-primary-text-color: 29, 29, 31; }
    :host([np-sheet]) #view > * { grid-area: 1 / 1; }
    /* the transparent gap above the sheet: a margin on the items (not padding on #view: browsers differ in how padding
       counts for the sticky handle) */
    :host([np-sheet]) #view > .np-glass, :host([np-sheet]) #view > .np-handle, :host([np-sheet]) #view > hui-view { margin-top: calc(var(--np-span) + 1px) !important; }
    :host([np-sheet][np-locked]) #view > .np-glass, :host([np-sheet][np-locked]) #view > .np-handle, :host([np-sheet][np-locked]) #view > hui-view { margin-top: 1px !important; }
    :host([np-sheet]) #view > hui-view-background { display: none !important; }
    :host([np-sheet]) #view > hui-view { position: relative; z-index: 1; min-width: 0; padding-bottom: calc(76px + env(safe-area-inset-bottom)); box-sizing: border-box; }
    /* sheet mode: the content starts below the grab handle, never under it */
    :host([np-sheet]:not([np-page])) #view > hui-view { padding-top: 22px; }
    /* hidden pages stay laid out (so they never rebuild or measure 0), invisible, one screen tall so the page does not grow */
    :host([np-sheet]) #view > hui-view[np-hidden] { position: absolute !important; left: 0; right: 0; top: 0; height: var(--np-viewh, calc(100vh - var(--np-high))); overflow: hidden; visibility: hidden; opacity: 0; pointer-events: none; }
    /* switched off on a live dashboard (config changed): the pages we kept stay out of sight */
    :host(:not([np-sheet])) #view > hui-view[np-hidden] { display: none !important; }
    /* the glass: same grid cell as the page, so it is exactly as tall as the content (at least one screen, so the sheet
       can always be pushed up to high, also on a short page) */
    .np-glass { position: relative; z-index: 0; align-self: stretch; min-height: var(--np-viewh, calc(100vh - var(--np-high))); pointer-events: none; opacity: 0;
      background: color-mix(in srgb, var(--primary-background-color) 62%, transparent); -webkit-backdrop-filter: blur(30px) saturate(1.5); backdrop-filter: blur(30px) saturate(1.5);
      border-radius: 40px 40px 0 0; box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.22); }
    /* liquid-glass rim: a fine light edge, brightest along the top and the rounded corners, fading down the sides,
       plus a faint glow just outside it */
    .np-glass { box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.22), 0 -1px 10px rgba(255, 255, 255, 0.04), 0 240px 0 0 color-mix(in srgb, var(--primary-background-color) 80%, transparent); }
    /* liquid glass sheet: light caught on the inner top edge and corners, and a broad soft sheen across the top */
    .np-glass { background-image: radial-gradient(120% 340px at 18% 0%, rgba(255,255,255,.09), rgba(255,255,255,0) 70%);
      box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.22), 0 -1px 10px rgba(255, 255, 255, 0.04), 0 240px 0 0 color-mix(in srgb, var(--primary-background-color) 80%, transparent); }
    :host([np-lightui]) .np-glass { background: rgba(22, 25, 30, 0.7); box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.12), 0 240px 0 0 rgba(22, 25, 30, 0.85); }
    /* the grab handle sticks to the top of the sheet; the content slides under its frosted strip (progressive blur) */
    .np-handle { position: sticky; top: 0; z-index: 2; align-self: start; height: 44px; pointer-events: none; }
    /* fade the layers, never the handle itself: opacity on it makes it a backdrop root and the blur turns into a dark band */
    /* the frosted strip only shows once content has scrolled under it; the grab bar follows the sheet */
    .np-handle > * { opacity: var(--np-h, 0); transition: opacity 160ms; }
    .np-handle::before { opacity: var(--np-g, 0); }
    /* glass rim + inner top light live on the sticky handle: it stays at the sheet's visible top edge while scrolling */
    .np-handle { border-radius: 40px 40px 0 0; box-shadow: inset 0 1px 1px rgba(255,255,255, calc(var(--np-g, 0) * .13)); }
    .np-handle::after { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 0.5px; pointer-events: none; opacity: var(--np-g, 0);
      background: linear-gradient(to bottom, rgba(255,255,255,.26), rgba(255,255,255,.08) 40%, transparent);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
    .np-handle i { position: absolute; inset: 0; border-radius: 40px 40px 0 0; background: linear-gradient(to bottom, rgba(22, 25, 30, 0.45), transparent); }
    .np-handle b { position: absolute; inset: 0; border-radius: 40px 40px 0 0; }
    .np-handle b:nth-child(1) { -webkit-backdrop-filter: blur(1px); backdrop-filter: blur(1px); -webkit-mask: linear-gradient(#000 70%, transparent 100%); mask: linear-gradient(#000 70%, transparent 100%); }
    .np-handle b:nth-child(2) { -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); -webkit-mask: linear-gradient(#000 45%, transparent 80%); mask: linear-gradient(#000 45%, transparent 80%); }
    .np-handle b:nth-child(3) { -webkit-backdrop-filter: blur(5px); backdrop-filter: blur(5px); -webkit-mask: linear-gradient(#000 25%, transparent 60%); mask: linear-gradient(#000 25%, transparent 60%); }
    .np-handle b:nth-child(4) { -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); -webkit-mask: linear-gradient(#000 5%, transparent 40%); mask: linear-gradient(#000 5%, transparent 40%); }
    .np-handle::before { content: ""; position: absolute; z-index: 1; top: 10px; left: 50%; width: 36px; height: 5px; margin-left: -18px; border-radius: 3px; background: rgba(255, 255, 255, 0.3); }
    /* top bounce (scrollTop < 0): the glass springs down but the sticky handle stays put, so JS moves the handle down by
       the same amount (rim and grab bar stay on the glass); its frosted strip is off meanwhile (nothing under it) */
    :host([np-over]) .np-handle > * { opacity: 0 !important; transition: none !important; }
    /* the background behind everything: the picture over a neutral gradient (which also shows without a picture) */
    .np-bg { position: fixed; inset: 0 var(--np-right, 0px) 0 var(--np-left, 0px); z-index: -2; pointer-events: none; background: linear-gradient(165deg, #4a5a74 0%, #2c3648 55%, #1c222d 100%); overflow: hidden; }
    /* below a picture that does not fill the screen (e.g. background_size: 100% auto), the colour of its bottom edge
       carries on, so a lawn simply continues (the lower half only, under the picture) */
    :host([np-sheet]:not([np-page])[np-backdrop="image"]) .np-bg::before { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 50%;
      background: var(--np-lawn, transparent); }
    .np-bg i { position: absolute; inset: 0; background-image: var(--np-bg-img, none); background-position: var(--np-bg-pos, center);
      background-size: var(--np-bg-size, cover); background-repeat: no-repeat; }
    .np-host { position: absolute; inset: 0; }
    /* reads the top safe-area inset (the notch) for the measurements */
    .np-safe { position: absolute; left: 0; top: env(safe-area-inset-top); width: 0; height: 0; }
    .np-greet { position: absolute; left: 20px; right: 20px; top: calc(env(safe-area-inset-top) + 82px); color: #fff; text-shadow: 0 1px 8px rgba(0,0,0,.3);
      font-family: var(--ha-font-family-body, Roboto, sans-serif); }
    .np-greet b { display: block; font-size: 28px; font-weight: 800; line-height: 1.15; }
    .np-greet span { display: block; margin-top: 6px; font-size: 15px; opacity: .92; }
    /* the tab bar (touch-action: no iOS double-tap zoom on a quick second tap) */
    .np-nav, .np-nav button { touch-action: manipulation; }
    .np-nav { position: fixed; left: var(--np-left, 0px); right: var(--np-right, 0px); bottom: 0; z-index: 5; display: flex; justify-content: space-around; align-items: center;
      padding: 6px 0 max(6px, calc(env(safe-area-inset-bottom) - 8px)); background: color-mix(in srgb, var(--primary-background-color) 80%, transparent);
      -webkit-backdrop-filter: blur(16px) saturate(1.4); backdrop-filter: blur(16px) saturate(1.4);
      --np-on: var(--primary-text-color); --np-off: var(--secondary-text-color);
      border-radius: 24px 24px 0 0; overflow: hidden; }
    :host([np-lightui]) .np-nav { background: rgba(24, 27, 32, 0.78); --np-on: #fff; --np-off: rgba(255, 255, 255, 0.7); }
    .np-nav button { flex: 1; border: none; background: none; color: var(--np-off); display: flex; flex-direction: column; align-items: center; gap: 3px;
      font: 500 12px var(--ha-font-family-body, Roboto, sans-serif); cursor: pointer; padding: 3px 0; -webkit-tap-highlight-color: transparent; }
    .np-nav button span { width: 58px; height: 30px; border-radius: 15px; display: grid; place-items: center; transition: background-color 250ms; }
    .np-nav button ha-icon { --mdc-icon-size: 24px; }
    .np-nav button[aria-selected="true"] { color: var(--np-on); font-weight: 700; }
    .np-nav button[aria-selected="true"] span { background: color-mix(in srgb, var(--np-on) 14%, transparent); }
    :host(:not([np-sheet])) .np-bg, :host(:not([np-sheet])) .np-glass, :host(:not([np-sheet])) .np-handle, :host(:not([np-sheet])) .np-nav { display: none; }

    /* ---- page mode: no sheet at all. The whole screen is one scrolling page: the greeting is its big title and scrolls
       away with it, the cards themselves are the glass over the backdrop, and the header turns to frosted glass once the
       page scrolls under it (like an iOS large-title page) ---- */
    :host([np-sheet][np-page]) #view { top: 0 !important; border-radius: 0; }
    :host([np-sheet][np-page]) #view > .np-glass, :host([np-sheet][np-page]) #view > .np-handle { display: none !important; }
    :host([np-sheet][np-page]) #view > hui-view { margin-top: calc(var(--np-page-top, 150px) + 1px) !important; }
    /* (hidden pages stay one screen tall from the top, or a short page could scroll into empty space) */
    :host([np-sheet][np-page]) #view > hui-view[np-hidden] { margin-top: 1px !important; }
    :host([np-sheet][np-page]) #view > .np-greet { position: relative; z-index: 1; left: auto; right: auto; top: auto; align-self: start; min-width: 0;
      margin: calc(env(safe-area-inset-top) + 83px) 20px 0; pointer-events: none; }
    :host([np-sheet][np-page]) .header { transition: background-color 200ms, box-shadow 200ms; }
    :host([np-sheet][np-page][np-scrolled]) .header { background: color-mix(in srgb, var(--primary-background-color) 66%, transparent) !important;
      -webkit-backdrop-filter: blur(20px) saturate(1.6); backdrop-filter: blur(20px) saturate(1.6);
      box-shadow: 0 0.5px 0 color-mix(in srgb, var(--primary-text-color) 14%, transparent) !important; }
    :host([np-sheet][np-page]) { --np-page-rgb: var(--rgb-primary-text-color, 33, 33, 33);
      --np-page-card: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #fff)) 62%, transparent);
      --np-page-fg: var(--primary-text-color); --np-page-fg2: var(--secondary-text-color);
      --np-c1: var(--primary-color, #03a9f4); --np-c2: var(--accent-color, #ff9800); --np-c3: #7c4dff; --np-c4: #00bfa5;
      --np-blob-o: 0.5; }
    @supports (color: hsl(from red h s l)) {
      :host([np-sheet][np-page]) { --np-c3: hsl(from var(--primary-color, #03a9f4) calc(h + 150) s l); --np-c4: hsl(from var(--accent-color, #ff9800) calc(h - 110) s l); }
    }
    :host([np-sheet][np-page][np-lightui]) { --np-blob-o: 0.55; }
    :host([np-sheet][np-page]:not([np-lightui])) { --np-blob-o: 0.4; }
    :host([np-sheet][np-page]) .header { color: var(--primary-text-color) !important; --app-header-text-color: var(--primary-text-color); --sidebar-icon-color: var(--primary-text-color); }
    :host([np-sheet][np-page]) #view { --np-cardnow: var(--np-page-card); --primary-text-color: var(--np-page-fg); --secondary-text-color: var(--np-page-fg2);
      --rgb-primary-text-color: var(--np-page-rgb);
      --np-scene-fg: var(--np-page-fg); --np-scene-fg2: var(--np-page-fg2); }
    :host([np-sheet][np-page]) .np-nav { background: color-mix(in srgb, var(--primary-background-color) 72%, transparent); --np-on: var(--primary-text-color); --np-off: var(--secondary-text-color); }
    :host([np-sheet][np-page]) .np-greet { color: var(--primary-text-color); text-shadow: none; }
    :host([np-sheet][np-page]) .np-bg { background: var(--primary-background-color); }
    :host([np-sheet][np-page][np-backdrop="gradient"]) .np-bg { background: linear-gradient(160deg, color-mix(in srgb, var(--np-c1) 30%, var(--primary-background-color)) 0%,
      var(--primary-background-color) 55%, color-mix(in srgb, var(--np-c2) 26%, var(--primary-background-color)) 100%); }
    /* aurora: a few large soft colour blobs drifting slowly (transform only, so the GPU just moves layers) */
    .np-aurora { position: absolute; inset: 0; overflow: hidden; display: none; }
    :host([np-sheet][np-page][np-backdrop="aurora"]) .np-aurora { display: block; }
    .np-aurora u { position: absolute; width: 95vmax; height: 95vmax; border-radius: 50%; opacity: var(--np-blob-o, 0.5); will-change: transform;
      animation: np-drift-a 38s ease-in-out infinite alternate; }
    .np-aurora u:nth-child(1) { left: -38vmax; top: -40vmax; background: radial-gradient(closest-side, var(--np-c1), transparent); }
    .np-aurora u:nth-child(2) { right: -42vmax; top: -5vmax; background: radial-gradient(closest-side, var(--np-c2), transparent); animation-name: np-drift-b; animation-duration: 46s; }
    .np-aurora u:nth-child(3) { left: -30vmax; bottom: -45vmax; background: radial-gradient(closest-side, var(--np-c3), transparent); animation-name: np-drift-c; animation-duration: 54s; }
    .np-aurora u:nth-child(4) { right: -34vmax; bottom: -30vmax; width: 75vmax; height: 75vmax; background: radial-gradient(closest-side, var(--np-c4), transparent);
      animation-name: np-drift-b; animation-duration: 62s; animation-direction: alternate-reverse; }
    @keyframes np-drift-a { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(22vw, 16vh, 0) scale(1.15); } }
    @keyframes np-drift-b { from { transform: translate3d(0, 0, 0) scale(1.1); } to { transform: translate3d(-20vw, 22vh, 0) scale(0.95); } }
    @keyframes np-drift-c { from { transform: translate3d(0, 0, 0) scale(0.95); } to { transform: translate3d(18vw, -20vh, 0) scale(1.12); } }
    @media (prefers-reduced-motion: reduce) { .np-aurora u { animation: none !important; } }
  `;
  // inside the [np-header-host] element: whatever another script renders into its card simply fills it
  const HOST_CSS = `
    :host { display: block; }
    ha-card { position: absolute; inset: 0; display: block; background: none !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; overflow: hidden; }
    ha-card::before, ha-card::after { display: none !important; }
  `;

  let hui = null, els = null, low = 500, high = 120, lastView = null, viewH = 0;
  const span = () => Math.max(1, low - high);
  // While the sheet is high and you are not dragging its handle, the spacer above it is taken out (np-locked): the page
  // then simply starts at the top, so no scroll or flick can pull the sheet down. Y is the sheet position as if the
  // spacer were always there (0 = low, span = high); scrollTop is that minus the spacer when locked.
  let locked = false;
  // one spare pixel above the resting positions: a pull down then always starts on a page that can still scroll, so
  // iOS hands the gesture to the sheet and the Companion app's pull-to-refresh never starts
  const off = () => (locked ? span() - 1 : -1);
  const topUp = (v) => { if (v && v.scrollTop < 1) v.scrollTop = 1; };
  const getY = (v) => v.scrollTop + off();
  const setY = (v, y) => { if (locked && y < span() - 1) { locked = false; hui.removeAttribute('np-locked'); } v.scrollTop = y - off(); };
  const setLock = (on) => {
    const v = viewEl ? viewEl() : null;
    if (!v || !hui || on === locked) return;
    const y = getY(v);
    if (on && y < span() - 1) return;
    locked = on; hui.toggleAttribute('np-locked', on); setY(v, y); lastY = y;
  };
  const findHui = (root) => {
    for (const n of root.querySelectorAll('*')) {
      if (n.tagName === 'HUI-ROOT') return n;
      if (n.shadowRoot) { const f = findHui(n.shadowRoot); if (f) return f; }
    }
    return null;
  };
  // the dashboard on screen, looked for only in the panel HA shows: on other pages (Settings, Map, History...) this is a
  // few cheap lookups that find no Lovelace panel. Only when HA's page structure is not recognised is everything searched.
  const findDash = () => {
    const ha = document.querySelector('home-assistant');
    const main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
    const ppr = main && main.shadowRoot && main.shadowRoot.querySelector('partial-panel-resolver');
    if (!ppr) return findHui(document);
    for (const p of ppr.querySelectorAll('ha-panel-lovelace')) {
      const r = p.shadowRoot, h = r && (r.querySelector('hui-root') || findHui(r));
      if (h) return h;
    }
    return null;
  };
  const viewEl = () => hui && hui.shadowRoot && hui.shadowRoot.querySelector('#view');
  const views = () => (hui && hui.lovelace && hui.lovelace.config && hui.lovelace.config.views) || [];
  const viewKeys = () => views().map((v, i) => v.path || String(i));
  // the dashboard's own address (no view in it) shows the first view
  const viewPath = () => seg(2) || viewKeys()[0] || '';
  const viewIndex = (path) => viewKeys().indexOf(path);
  const curView = () => {
    const c = hui._viewCache && hui._viewCache[hui._curView];
    return c && c.isConnected ? c : hui.shadowRoot.querySelector('#view > hui-view:last-of-type');
  };
  const ensureView = (i) => {
    const cache = hui._viewCache || (hui._viewCache = {});
    let v = cache[i];
    if (!v) { v = document.createElement('hui-view'); v.index = i; cache[i] = v; }
    v.hass = hui.hass; v.narrow = hui.narrow; v.lovelace = hui.lovelace;
    return v;
  };
  // sheet mode: does this view open with the sheet low? (per view `glass_sheet.start`, else `low_views`, else the first view)
  const isLowView = (path) => {
    if (pageMode) return false;
    const i = viewIndex(path), v = views()[i], st = v && v.glass_sheet && v.glass_sheet.start;
    if (st === 'low' || st === 'high') return st === 'low';
    // low_views: one path or index, or a list of them (an index also matches a view that has a path)
    if (O.low_views != null) { const lv = [].concat(O.low_views).map(String); return lv.includes(path) || (i >= 0 && lv.includes(String(i))); }
    return i === 0;
  };
  // does the view on screen show the greeting? (per view `glass_sheet.greeting`, else `greeting_views`, else the first view)
  const greetHere = () => {
    if (!O.greeting) return false;
    const path = viewPath(), i = viewIndex(path), v = views()[i], g = v && v.glass_sheet && v.glass_sheet.greeting;
    if (g === true || g === false) return g;
    if (O.greeting_views === 'all' || O.greeting_views === true) return true;
    if (O.greeting_views != null) { const gv = [].concat(O.greeting_views).map(String); return gv.includes(path) || (i >= 0 && gv.includes(String(i))); }
    return i <= 0;
  };
  // the view whose first section is measured to fit the low position: the first view that opens low
  const fitKey = () => viewKeys().find(isLowView) || viewKeys()[0] || '';

  // ---- pages ---------------------------------------------------------------------------------------------------
  // Every page that was built stays in #view, hidden when it is not the current one (taking a page out and putting it
  // back makes its cards restyle, which flashes). HA expects its current page to be the last child of #view.
  const patchRoot = (view) => {
    if (view.__npPatched) return;
    view.__npPatched = true;
    const cached = (n) => Object.values(hui._viewCache || {}).includes(n);
    // HA swaps pages with removeChild(lastChild) + appendChild(page): keep cached pages in, just hidden, and switch at once
    view.removeChild = function (n) {
      if (n && n.tagName === 'HUI-VIEW' && n.parentNode === this && cached(n)) { n.setAttribute('np-hidden', ''); return n; }
      return Node.prototype.removeChild.call(this, n);
    };
    view.appendChild = function (n) {
      if (n && n.tagName === 'HUI-VIEW') {
        if (n.parentNode !== this) Node.prototype.appendChild.call(this, n);
        showOnly(n);
        return n;
      }
      return Node.prototype.appendChild.call(this, n);
    };
  };
  const showOnly = (cur) => {
    const view = viewEl();
    if (!view || !cur) return;
    for (const v of view.querySelectorAll(':scope > hui-view')) v.toggleAttribute('np-hidden', v !== cur);
    if (cur.parentNode === view) while (cur.nextSibling) view.insertBefore(cur.nextSibling, cur);
  };
  // pages we show ourselves need fresh states too (every frame, but only while the layout is on: tick starts it, and it
  // stops by itself once the dashboard is switched off or gone)
  let lastHass = null, pushing = false;
  const pushHass = () => {
    if (!hui || !hui.isConnected || !hui.hasAttribute('np-sheet')) { pushing = false; return; }
    requestAnimationFrame(pushHass);
    if (!hui.hass || hui.hass === lastHass) return;
    lastHass = hui.hass;
    for (const v of Object.values(hui._viewCache || {})) if (v.isConnected && v.hass !== hui.hass) v.hass = hui.hass;
  };
  const startPush = () => { if (!pushing) { pushing = true; requestAnimationFrame(pushHass); } };
  // where the sheet goes for a page: views that open high go high; a view that opens low keeps the sheet where it was
  // (low stays low, high stays high)
  const targetFor = (path, wasHigh) => (!isLowView(path) || wasHigh ? span() : 0);
  const goView = (path) => {
    const view = viewEl();
    if (!view || !path) return;
    // tap on the tab you are on: the sheet opens up, or goes back to the top of the page
    if (viewPath() === path) { glideTo(span()); return; }
    const idx = viewIndex(path);
    if (idx < 0) return;
    const wasHigh = getY(view) >= span() - 2;
    const el = ensureView(idx);
    if (el.parentNode !== view) Node.prototype.appendChild.call(view, el);
    hui._curView = idx;
    showOnly(el);
    markNav(path);
    history.pushState(null, '', base() + path);
    // the greeting belongs to some views only: show or hide it (and move page mode's cards) at once, not on the next tick
    { const ha = document.querySelector('home-assistant'); if (ha && ha.hass) greet(ha); measure(view); }
    lastView = path;
    // tell HA about the new address (its _curView already matches, so it does not swap the page itself)
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    // a small rise, no fade (opacity on the page would break the cards' blur for a moment)
    el.animate([{ transform: 'translateY(8px)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    const to = targetFor(path, wasHigh);
    if (wasHigh) {
      lastY = span(); setY(view, span());   // from somewhere in the content: start at the top of the new page
      // an instant write does not stop iOS momentum; a smooth request two frames later does
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!touching && Math.abs(getY(view) - span()) > 0.5) glideTo(span()); }));
    } else if (to > 0) glideTo(to);
  };
  // build every page once in the background, so a tab tap shows it at once
  let prewarmed = false;
  const prewarm = () => {
    const view = viewEl(), cur = curView();
    if (!view || !cur) return;
    views().forEach((v, i) => { const el = ensureView(i); if (el.parentNode !== view) { el.setAttribute('np-hidden', ''); view.insertBefore(el, cur); } });
  };

  // ---- the sheet's movement ------------------------------------------------------------------------------------
  // Let go between low and high and the sheet goes all the way. A strong swipe is left to iOS's own momentum (it moves
  // at the speed of the swipe); a weak one gets a smooth scroll, which iOS runs as a UIKit animation that also stops
  // the momentum. No snap points (they make iOS decelerate every flick fast and stiff).
  // Page mode: the sheet is always high and locked (span 1), there is no handle to drag and nothing to glide to.
  let gliding = false, glideT = 0, touching = false, touchY0 = 0, fingerY0 = 0, fingerS = [], lastY = 0, lastDir = 0, idleT = 0;
  const sheetOn = () => !!hui && hui.hasAttribute('np-sheet');
  const glideTo = (to) => {
    const view = viewEl();
    if (!view) return;
    gliding = true; clearTimeout(glideT); glideT = setTimeout(() => { gliding = false; settle(); }, 900);
    if (to < span() - 1) setLock(false);
    view.scrollTo({ top: to - off(), behavior: 'smooth' });
  };
  // a sheet left resting between low and high (rare: a slow drag that stopped, a tap that stopped a glide)
  const settle = () => {
    const view = viewEl();
    if (!view || touching || !hui.hasAttribute('np-sheet')) return;
    if (!gliding) topUp(view);
    const y = getY(view), s = span();
    if (y > 1 && y < s - 1 && !locked) { const to = lastDir < 0 ? 0 : lastDir > 0 ? s : (y < s / 2 ? 0 : s); glideTo(to === 0 && !mayLower ? s : to); }
    else if (y >= s - 1 && !gliding && touchUsed) setLock(true);   // (mouse/desktop never locks, so a wheel can still lower it)
  };
  // the sheet only comes down when you drag its handle: a scroll in the content stops at the top of the page
  // the grab zone: around the grab bar (top ~10-15px of the sheet), and only while the content is not scrolled under it
  let onHandle = false, touchUsed = false, mayLower = false;
  const onHandleAt = (y) => { const v = viewEl(), r = els && els.handle && els.handle.getBoundingClientRect();
    return !pageMode && !!r && !!v && getY(v) <= span() + 2 && y >= r.top - 10 && y <= r.top + 34; };
  const onTouchStart = (e) => {
    if (!sheetOn()) return;
    touching = true; touchUsed = true; fingerY0 = e.touches[0] ? e.touches[0].clientY : 0; fingerS = [];
    onHandle = onHandleAt(fingerY0);
    setLock(!onHandle);
    topUp(viewEl());
    touchY0 = getY(viewEl());
  };
  const onTouchMove = (e) => {
    const t = e.touches[0];
    if (!t) return;
    const now = performance.now();
    fingerS.push({ t: now, y: t.clientY });
    while (fingerS.length > 2 && now - fingerS[0].t > 100) fingerS.shift();
  };
  const onLift = (e) => {
    if (e.touches && e.touches.length) return;   // another finger is still down
    touching = false;
    if (!sheetOn()) return;
    const view = viewEl(), s = span(), y = getY(view);
    // finger speed at release (px/s, positive = sheet up) and where iOS's momentum would stop (≈ 0.5 × v)
    // (ignored when the finger paused before lifting: then it is the direction of the last movement)
    let v = 0;
    const lastS = fingerS[fingerS.length - 1];
    if (fingerS.length > 1 && performance.now() - lastS.t < 50) { const a = fingerS[0]; if (lastS.t - a.t > 8) v = -(lastS.y - a.y) / (lastS.t - a.t) * 1000; }
    const ct = e.changedTouches && e.changedTouches[0], moved = ct ? ct.clientY - fingerY0 : 0;
    const dir = Math.abs(v) > 150 ? Math.sign(v) : lastDir, land = y + 0.5 * v;
    mayLower = onHandle || touchY0 < s - 1;
    if (y > 1 && y < s - 1 && !locked) {
      let to = dir < 0 ? 0 : dir > 0 ? s : (y < s / 2 ? 0 : s);
      if (to === 0 && !mayLower) to = s;
      if (!((to === s && land >= s - 8) || (to === 0 && land <= 8))) glideTo(to);
    } else if (!pageMode && touchY0 <= 1 && dir > 0 && y >= s - 1 && y < s + window.innerHeight * 0.5) {
      glideTo(s);   // a push up from low that went past high stops at high
    } else if (onHandle && Math.abs(touchY0 - s) <= 8 && y >= s - 1 && moved > 12 && v < -150) {
      glideTo(0);   // a quick pull down from high that iOS had not moved into the zone yet
    }
    clearTimeout(idleT); idleT = setTimeout(settle, 180);
  };
  // glass, handle, greeting and card colour follow the sheet (only opacity and an attribute: cheap)
  let painted = -1;
  const paint = () => {
    const view = viewEl();
    if (!view || !els) return;
    const y = getY(view);
    const ov = locked && view.scrollTop < 0 ? -view.scrollTop : 0;
    hui.toggleAttribute('np-over', ov > 0);
    // page mode: the header turns to frosted glass once the page scrolls under it
    const sc = pageMode && view.scrollTop > 6;
    if (hui.hasAttribute('np-scrolled') !== sc) hui.toggleAttribute('np-scrolled', sc);
    // put the handle exactly on the glass's top edge, measured: whether WebKit keeps the sticky handle pinned during the
    // bounce or lets it travel with the content differs per page, and a fixed +ov moved it twice as fast on some pages
    let ty = 0;
    if (ov > 0) { const cur = els.handle._ty || 0, nat = els.handle.getBoundingClientRect().top - cur; ty = els.glass.getBoundingClientRect().top - nat; if (Math.abs(ty) < 0.5) ty = 0; }
    if (ty !== (els.handle._ty || 0)) { els.handle._ty = ty; els.handle.style.transform = ty ? 'translate3d(0,' + ty.toFixed(1) + 'px,0)' : ''; }
    if (y === painted) return;
    painted = y;
    // (page mode: always fully up, also while the page bounces at the top)
    const f = pageMode ? 1 : Math.min(1, Math.max(0, y / span())), g = Math.min(1, f / 0.35);
    els.glass.style.opacity = g.toFixed(3); els.handle.style.setProperty('--np-g', g.toFixed(3));
    els.handle.style.setProperty('--np-h', Math.min(1, Math.max(0, (y - span()) / 24)).toFixed(3));
    if (pageMode) { els.greet.style.opacity = ''; els.greet.style.transform = ''; }
    else {
      els.greet.style.opacity = Math.max(0, 1 - f * 1.6).toFixed(3);
      els.greet.style.transform = 'translateY(' + (-f * 20).toFixed(1) + 'px)';
    }
    hui.toggleAttribute('np-up', f > 0.35);
  };
  const onScroll = () => {
    if (!sheetOn()) return;
    const view = viewEl(), y = getY(view), prevY = lastY, s = span();
    if (Math.abs(y - prevY) >= 0.5) lastDir = Math.sign(y - prevY);
    lastY = y;
    // momentum coming back up the list stops at the list top (high) instead of running on into the zone
    if (!locked && !touching && !gliding && !onHandle && touchY0 >= s - 1 && prevY >= s - 1 && y < s - 1 && y < prevY) glideTo(s);
    requestAnimationFrame(paint);
    if (!touching) { clearTimeout(idleT); idleT = setTimeout(settle, 180); if (!gliding && view.scrollTop >= 0 && view.scrollTop < 1) requestAnimationFrame(() => { if (!touching && view.scrollTop >= 0) topUp(view); }); }
  };
  const wire = (view) => {
    if (view.__npWired) return;
    view.__npWired = true;
    view.addEventListener('touchstart', onTouchStart, { passive: true });
    view.addEventListener('touchmove', onTouchMove, { passive: true });
    view.addEventListener('touchend', onLift, { passive: true });
    view.addEventListener('touchcancel', onLift, { passive: true });
    view.addEventListener('scroll', onScroll, { passive: true });
  };

  // ---- building and measuring ----------------------------------------------------------------------------------
  const build = () => {
    const sr = hui.shadowRoot;
    if (!sr) return;
    if (sr.querySelector('style[data-np-sheet]')) {   // built before (hui-root came back): pick the parts up again
      const bg = sr.querySelector('.np-bg');
      // (the greeting may sit in #view: page mode)
      if (bg) els = { bg, host: bg.querySelector('.np-host'), safe: bg.querySelector('.np-safe'), greet: sr.querySelector('.np-greet'), glass: sr.querySelector('.np-glass'), handle: sr.querySelector('.np-handle'), nav: sr.querySelector('.np-nav') };
      if (els && (!els.glass || !els.handle || !els.nav || !els.greet || !els.safe)) els = null;
      return;
    }
    const st = document.createElement('style'); st.setAttribute('data-np-sheet', ''); st.textContent = css; sr.appendChild(st);
    const bg = document.createElement('div'); bg.className = 'np-bg';
    bg.innerHTML = '<div class="np-aurora"><u></u><u></u><u></u><u></u></div><i></i><s class="np-safe"></s><div class="np-greet"><b></b><span></span></div>';
    // [np-header-host]: an optional place over the background where another script can render animated content
    const host = document.createElement('div'); host.className = 'np-host'; host.setAttribute('np-header-host', '');
    host.attachShadow({ mode: 'open' }).innerHTML = '<style>' + HOST_CSS + '</style><ha-card np-host></ha-card>';
    bg.insertBefore(host, bg.querySelector('.np-greet'));
    const glass = document.createElement('div'); glass.className = 'np-glass';
    const handle = document.createElement('div'); handle.className = 'np-handle'; handle.innerHTML = '<b></b><b></b><b></b><b></b><i></i>';
    const nav = document.createElement('nav'); nav.className = 'np-nav'; nav.setAttribute('role', 'tablist');
    sr.prepend(bg); sr.appendChild(nav);
    els = { bg, host, safe: bg.querySelector('.np-safe'), greet: bg.querySelector('.np-greet'), glass, handle, nav };
  };
  // the glass and handle go into #view (first, so HA's page stays the last child); HA may rebuild #view.
  // The greeting: in page mode it is the page's title, so it lives in #view and scrolls with the page; in sheet mode it
  // stays on the background above the sheet.
  const placeInView = (view) => {
    if (els.glass.parentNode !== view) { view.prepend(els.glass); painted = -1; }
    if (els.handle.parentNode !== view) view.prepend(els.handle);
    if (pageMode && els.greet.parentNode !== view) { view.prepend(els.greet); painted = -1; }
    else if (!pageMode && els.greet.parentNode !== els.bg) { els.bg.appendChild(els.greet); painted = -1; }
  };
  let navTarget = null;
  const markNav = (path) => { navTarget = path; if (els) for (const b of els.nav.children) b.setAttribute('aria-selected', b.dataset.path === path ? 'true' : 'false'); };
  // which views get a tab: not subviews, not views hidden from this user, not views with glass_sheet.tab: false
  const hasTab = (v) => {
    if (!v || v.subview || (v.glass_sheet && v.glass_sheet.tab === false)) return false;
    const vis = v.visible;
    if (vis === undefined || vis === null || vis === true) return true;
    if (vis === false) return false;
    const uid = hui.hass && hui.hass.user && hui.hass.user.id;
    return Array.isArray(vis) ? vis.some((e) => e && e.user === uid) : true;
  };
  const fillNav = () => {
    const vs = views(), cur = viewPath();
    const key = vs.map((v) => (hasTab(v) ? '' : '-') + v.path + v.icon + v.title).join('|');
    if (els.nav.dataset.key !== key) {
      els.nav.dataset.key = key;
      els.nav.innerHTML = '';
      vs.forEach((v, i) => {
        if (!hasTab(v)) return;
        const b = document.createElement('button');
        b.setAttribute('role', 'tab'); b.dataset.path = v.path || String(i);
        const sp = document.createElement('span'), ic = document.createElement('ha-icon');
        ic.setAttribute('icon', v.icon || 'mdi:circle'); sp.appendChild(ic);
        b.appendChild(sp); b.appendChild(document.createTextNode(v.title || ''));
        b.addEventListener('click', () => goView(b.dataset.path));
        els.nav.appendChild(b);
      });
    }
    if (navTarget && navTarget !== cur) return;
    navTarget = null;
    for (const b of els.nav.children) b.setAttribute('aria-selected', b.dataset.path === cur ? 'true' : 'false');
  };
  let firstRow = null, fitLow = null, rowH0 = 160, fitW = 0;
  const findFirstRow = () => {
    const v = hui._viewCache && hui._viewCache[viewIndex(fitKey())];
    const walk = (root) => {
      for (const n of root.querySelectorAll('*')) {
        if (n.tagName === 'HUI-SECTION') return n;
        if (n.shadowRoot) { const r = walk(n.shadowRoot); if (r) return r; }
      }
      return null;
    };
    return v ? walk(v.shadowRoot || v) : null;
  };
  const measure = (view) => {
    // the fixed layers span the dashboard, not the screen: a docked sidebar (wide screens) stays clear; 0 on a phone
    const hr = hui.getBoundingClientRect(), rtl = getComputedStyle(hui).direction === 'rtl';
    setVar('--np-left', (rtl ? 0 : Math.max(0, Math.round(hr.left))) + 'px');
    setVar('--np-right', (rtl ? Math.max(0, Math.round(document.documentElement.clientWidth - hr.right)) : 0) + 'px');
    const safe = els.safe.offsetTop || 0;
    const navH = els.nav.offsetHeight || 64;
    if (window.innerWidth !== fitW) { fitW = window.innerWidth; fitLow = null; }   // rotated: fit again
    let l, h = Math.round(safe + 76);
    if (pageMode) {
      // page mode: #view is the whole screen and never moves (span 1); the cards start below the greeting, or right
      // below the header without one
      let top = Math.round(safe + 76);
      if (greetHere()) { const gh = els.greet.offsetHeight; if (gh > 0) top = Math.round(safe + 82 + gh + 18); }
      setVar('--np-page-top', top + 'px');
      h = 0; l = 1;
    } else {
      if (!firstRow || !firstRow.isConnected) firstRow = findFirstRow();
      const rr = firstRow && firstRow.isConnected ? firstRow.getBoundingClientRect() : null;
      const real = !!rr && rr.height > 0;   // a page that is not laid out measures 0: keep the last real height
      if (real) rowH0 = rr.height;
      // low: only the first section of the low view shows, just above the tab bar; 16px gap, measured for real
      l = Math.round(Math.max(window.innerHeight * 0.45, window.innerHeight - navH - rowH0 - 28 - 16));
      if (real && viewPath() === fitKey() && getY(view) === 0 && !touching && !gliding) {
        const gap = els.nav.getBoundingClientRect().top - rr.bottom;
        if (Math.abs(gap - 16) > 2) fitLow = low + (gap - 16);
      }
      // (never above 45% of the screen: a first section taller than the screen would leave no low position at all)
      if (fitLow != null) l = Math.round(Math.max(window.innerHeight * 0.45, fitLow));
    }
    const vh = view.clientHeight; if (vh > 100 && (vh !== viewH || !hui.style.getPropertyValue('--np-viewh'))) { viewH = vh; hui.style.setProperty('--np-viewh', vh + 'px'); }
    // a new hui-root (HA rebuilt the dashboard after a reconnect or resume) has none of our sizes: put them back, or
    // #view loses its place and the content slides up over the greeting without the glass
    if (hui.style.getPropertyValue('--np-high') !== high + 'px' || hui.style.getPropertyValue('--np-span') !== span() + 'px') {
      hui.style.setProperty('--np-high', high + 'px'); hui.style.setProperty('--np-span', span() + 'px'); painted = -1;
    }
    if (l !== low || h !== high) {
      if (touching || gliding) return;   // not mid-gesture: next tick
      const oldS = span(), y = getY(view);
      low = l; high = h;
      hui.style.setProperty('--np-high', high + 'px');
      hui.style.setProperty('--np-span', span() + 'px');
      // keep the sheet where it was (high stays high, the list stays where it was)
      if (y > 1) { lastY = Math.max(0, y + span() - oldS); setY(view, lastY); }
      painted = -1;
    }
  };
  const WX = { sunny: 'sunny', 'clear-night': 'clear', partlycloudy: 'partly cloudy', cloudy: 'cloudy', rainy: 'rainy', pouring: 'pouring', snowy: 'snowy', 'snowy-rainy': 'sleet', fog: 'foggy', windy: 'windy', 'windy-variant': 'windy', hail: 'hail', lightning: 'thunder', 'lightning-rainy': 'thunderstorms' };
  const greet = (ha) => {
    if (!greetHere()) { if (els.greet.style.visibility !== 'hidden') els.greet.style.visibility = 'hidden'; return; }
    if (els.greet.style.visibility) els.greet.style.visibility = '';
    const hr = new Date().getHours(), s = ha.hass.states, name0 = ((ha.hass.user && ha.hass.user.name) || 'there').split(' ')[0], name = name0.charAt(0).toUpperCase() + name0.slice(1);
    const hi = (hr < 6 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + ', ' + name + '!';
    // date, weather and how many lights are on
    const parts = [];
    if (O.show_date) parts.push(new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));
    const wid = O.weather_entity === false || O.weather_entity === 'none' ? null
      : typeof O.weather_entity === 'string' && O.weather_entity ? O.weather_entity : Object.keys(s).find((id) => id.startsWith('weather.'));
    const w = wid && s[wid], t = w && w.attributes.temperature;
    if (w && t != null) {
      const unit = w.attributes.temperature_unit || (ha.hass.config && ha.hass.config.unit_system && ha.hass.config.unit_system.temperature) || '°C';
      parts.push((WX[w.state] || w.state) + ', ' + Math.round(t) + ' ' + unit);
    }
    if (O.show_lights) {
      const on = Object.keys(s).filter((id) => id.startsWith('light.') && s[id].state === 'on').length;
      parts.push(on + (on === 1 ? ' light on' : ' lights on'));
    }
    const sub = parts.join(' · ');
    const b = els.greet.querySelector('b'), sp = els.greet.querySelector('span');
    if (b.textContent !== hi) b.textContent = hi;
    if (sp.textContent !== sub) sp.textContent = sub;
  };
  const setVar = (name, val) => {
    if (val == null || val === '') { if (hui.style.getPropertyValue(name)) hui.style.removeProperty(name); }
    else if (hui.style.getPropertyValue(name) !== String(val)) hui.style.setProperty(name, String(val));
  };
  const background = () => {
    const url = bgUrl, isCss = !!url && isCssImage(url);
    const v = url ? (isCss ? url : 'url("' + url.replace(/["\\\n]/g, encodeURIComponent) + '")') : 'none';
    if (hui.style.getPropertyValue('--np-bg-img') !== v) hui.style.setProperty('--np-bg-img', v);
    setVar('--np-bg-pos', O.background_position);
    setVar('--np-bg-size', O.background_size);
    const bd = url ? 'image' : ['aurora', 'gradient', 'none'].includes(O.backdrop) ? O.backdrop : 'aurora';
    if (hui.getAttribute('np-backdrop') !== bd) hui.setAttribute('np-backdrop', bd);
    const cols = Array.isArray(O.backdrop_colors) ? O.backdrop_colors : [];
    for (let i = 0; i < 4; i++) setVar('--np-c' + (i + 1), cols[i]);
    // (the measured colour belongs to one picture: another picture starts without it until it is measured)
    if (lawnOf !== null && lawnOf !== url) lawnClear();
    if (!url || isCss) { lawnFor = null; return; }
    if (url !== lawnFor && Date.now() - lawnTry > 5000 && !(lawnFailUrl === url && lawnFails >= 5)) { if (lawnFor === null) lawnCached(url); lawnFor = url; lawnColour(url); }
  };
  // the colour of the picture's bottom edge: a light one (snow, a bright photo) makes the cards light while the sheet is low
  let lawnFor = null, lawnTry = 0, lawnFails = 0, lawnFailUrl = null;
  const cacheKey = (url) => String(url).split('?')[0];
  // the last good colour for this picture, so a fresh start never shows dark cards on a light picture first
  let lawnOf = null;   // the picture the current --np-lawn / np-lightground belong to
  const lawnApply = (rgb, light, url) => { if (!hui) return; lawnOf = url; hui.style.setProperty('--np-lawn', rgb); hui.toggleAttribute('np-lightground', !!light); };
  const lawnClear = () => { lawnOf = null; if (!hui) return; hui.style.removeProperty('--np-lawn'); hui.removeAttribute('np-lightground'); };
  const lawnCached = (url) => { try { const c = JSON.parse(localStorage.getItem('np-lawn') || 'null'); if (c && c.rgb && c.url === cacheKey(url)) lawnApply(c.rgb, c.light, url); } catch (e) {} };
  const lawnColour = (url) => {
    const img = new Image();
    const fail = () => {   // try again in a while (a few times per picture)
      if (lawnFor === url) { lawnFor = null; lawnTry = Date.now(); lawnFails = lawnFailUrl === url ? lawnFails + 1 : 1; lawnFailUrl = url; }
    };
    img.onerror = fail;
    img.onload = () => {
      try {
        const W = 40, H = 75, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const g = cv.getContext('2d'); g.drawImage(img, 0, 0, W, H);
        const d = g.getImageData(0, H - 4, W, 4).data; let r = 0, gr = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4;
        if (!n || r + gr + b === 0) return fail();
        if (lawnFor === url && hui) {
          const rgb = 'rgb(' + Math.round(r / n) + ', ' + Math.round(gr / n) + ', ' + Math.round(b / n) + ')';
          const light = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / n > 170;
          lawnApply(rgb, light, url);
          try { localStorage.setItem('np-lawn', JSON.stringify({ rgb, light, url: cacheKey(url) })); } catch (e) {}
        }
      } catch (e) { fail(); }
    };
    img.src = url;
  };

  // HA 2026.12 paints an opaque page background (partial-panel-resolver::before, fixed, z -1) above our background:
  // make it see-through while the sheet layout is on
  const mainBg = (on) => {
    const ha = document.querySelector('home-assistant');
    const main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
    if (!main || !main.shadowRoot) return;
    if (on && !main.shadowRoot.getElementById('np-main-bg')) {
      const st = document.createElement('style'); st.id = 'np-main-bg';
      st.textContent = ':host([np-sheet-on]) partial-panel-resolver::before { background: transparent !important; }';
      main.shadowRoot.appendChild(st);
    }
    if (main.hasAttribute('np-sheet-on') !== !!on) main.toggleAttribute('np-sheet-on', !!on);
  };
  let fitDash = null;
  const tick = () => {
    if (!hui || !hui.isConnected) {
      const h = findDash();
      if (!h) { mainBg(false); guard(false); return; }
      if (h !== hui) {
        hui = h; els = null; locked = false; prewarmed = false; lawnFor = null; firstRow = null; painted = -1;
        // another dashboard: forget the previous one's fitted low position (the same dashboard rebuilt keeps it)
        if (dashPath() !== fitDash) { fitDash = dashPath(); fitLow = null; rowH0 = 160; navTarget = null; viewH = 0; }
      }
      lastView = null;   // (re)attached: put the sheet where the page wants it
    }
    const on = ON(hui);
    const ha = document.querySelector('home-assistant');
    const dark = !!(ha && ha.hass && ha.hass.themes && ha.hass.themes.darkMode);
    if (on) refreshOpts(dark);
    if (on && (!els || !els.bg.isConnected)) { els = null; build(); }
    if (!els) { mainBg(false); guard(false); return; }   // a dashboard that did not opt in
    hui.toggleAttribute('np-sheet', on);
    mainBg(on); guard(on);
    if (!on) return;
    startPush();
    hui.toggleAttribute('np-page', pageMode);
    const view = viewEl();
    if (!view) return;
    patchRoot(view); wire(view); placeInView(view);
    // HA empties its page cache when the config changes (reconnect, dashboard save): drop the pages it forgot
    const keep = new Set(Object.values(hui._viewCache || {}));
    let dropped = false;
    const live = view.querySelector(':scope > hui-view:last-of-type');   // (never the page HA shows, cached or not)
    if (keep.size) for (const pv of view.querySelectorAll(':scope > hui-view')) if (!keep.has(pv) && pv !== live) { pv.remove(); dropped = true; }
    if (dropped) { prewarmed = false; firstRow = null; }
    const cur = curView();
    if (cur) showOnly(cur);
    // (the greeting first: page mode measures its height)
    if (ha && ha.hass) { greet(ha); hui.toggleAttribute('np-lightui', !dark); }
    fillNav(); measure(view); background();
    if (!prewarmed && cur) { prewarmed = true; setTimeout(prewarm, 1500); }
    // a page change we did not make ourselves (first load, back button): put the sheet where that page wants it
    const v = viewPath();
    if (v !== lastView) {
      const first = lastView === null, wasHigh = getY(view) >= span() - 2;
      lastView = v;
      setY(view, first ? targetFor(v, false) : (wasHigh ? span() : targetFor(v, false)));
    }
    // page mode: always high, so always locked (also with a mouse)
    if (pageMode && !locked && !touching) setLock(true);
    paint();
  };
  // style the dashboard as soon as HA has rendered it (not up to a second later)
  customElements.whenDefined('hui-root').then(() => {
    const C = customElements.get('hui-root');
    if (!C || C.prototype.__npSheetHooked) return;
    C.prototype.__npSheetHooked = true;
    const fu = C.prototype.firstUpdated;
    C.prototype.firstUpdated = function (cp) {
      if (fu) fu.call(this, cp);
      if (!ON(this)) return;
      try { tick(); } catch (e) {}
      Promise.resolve().then(() => { try { tick(); } catch (e) {} });
    };
  });
  window.addEventListener('location-changed', () => setTimeout(tick, 30));
  window.addEventListener('popstate', () => setTimeout(tick, 30));
  window.addEventListener('resize', tick);
  // Blur after coming back to the app. On iOS the blur is its own native layer next to the element; after the app was
  // in the background that layer can come back dead (the element's colour still paints) or with stale positions.
  // Changing the blur value only re-tunes that same layer, so we make WebKit build NEW ones, and only once frames are
  // drawn again:
  // - our own glass, handle and nav: taken out and put straight back in one task (new renderer, no flash);
  // - cards inside HA's DOM that use --np-scene-blur: their blur 'none' for a couple of drawn frames, then back.
  let armed = false, lastResume = 0, cardT = 0;
  const afterPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const reattach = (el) => {
    const p = el && el.parentNode; if (!p) return;
    const next = el.nextSibling;
    el.remove();                 // a real removal: insertBefore(el, el.nextSibling) alone is skipped as a no-op
    p.insertBefore(el, next);
  };
  const rebuild = () => {
    if (!els || !sheetOn() || document.hidden || touching) return;
    const view = viewEl(), y = view ? view.scrollTop : 0;
    reattach(els.glass); reattach(els.handle); reattach(els.nav);
    if (view && view.scrollTop !== y) view.scrollTop = y;
  };
  const kickCards = () => {
    if (!sheetOn() || document.hidden) return;
    hui.setAttribute('np-kick', '');
    clearTimeout(cardT);
    afterPaint(() => { cardT = setTimeout(() => { if (hui) hui.removeAttribute('np-kick'); }, 50); });
  };
  const resume = () => {
    if (document.hidden) { armed = true; return; }
    if (Date.now() - lastResume < 400) return;
    lastResume = Date.now();
    fitLow = null; painted = -1;
    try { tick(); } catch (e) {}
    afterPaint(rebuild);
    setTimeout(rebuild, 1000);
    setTimeout(() => { rebuild(); kickCards(); }, 3000);
    setTimeout(() => { try { tick(); } catch (e) {} }, 400);
  };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('focus', resume);
  window.addEventListener('blur', () => { armed = true; });
  // HA reconnects after a long background: the frontend redraws a lot, so rebuild once more after that
  window.addEventListener('connection-status', (e) => { if (e.detail === 'connected') { lastResume = 0; resume(); setTimeout(() => { rebuild(); kickCards(); }, 1500); } });
  // first touch after coming back: once the finger lifts (never pull nodes out from under a gesture)
  window.addEventListener('pointerup', () => { if (armed) { armed = false; afterPaint(() => { rebuild(); kickCards(); }); } }, { capture: true, passive: true });
  // Pull-to-refresh guard for the whole dashboard (the strip above the sheet and the header too, not only the sheet): a
  // downward pull is cancelled at its first move unless it starts on the handle or inside something that can still scroll up.
  let gY = 0, gX = 0, gPath = null, gDone = true, gBlock = false;
  const hScroller = (path) => path.some((n) => n instanceof Element && n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX));
  const gStart = (e) => {
    const t = e.touches[0]; gBlock = false; gDone = !t || e.touches.length > 1 || !hui || !hui.hasAttribute('np-sheet');
    if (gDone) return; gY = t.clientY; gX = t.clientX; gPath = e.composedPath();
    // only touches on the sheet dashboard itself: not dialogs, menus or other HA pages (and not when it is gone)
    if (!hui.isConnected || !gPath.includes(hui)) { gDone = true; return; }
  };
  const gMove = (e) => {
    if (gBlock) { if (e.cancelable) e.preventDefault(); return; }
    const t = e.touches[0];
    if (gDone || !t || e.touches.length > 1) return;
    gDone = true;   // WebKit holds the native pan only until this first touchmove is handled: decide now
    const dy = t.clientY - gY, dx = t.clientX - gX;
    if (gPath.some((n) => n instanceof Element && n.hasAttribute('np-free'))) return;   // full-screen layers (e.g. a player) handle their own gestures
    const view = viewEl(), inView = !!view && gPath.includes(view);
    const block = () => { gBlock = true; if (e.cancelable) e.preventDefault(); };
    if (!inView) { if (Math.abs(dy) >= Math.abs(dx)) block(); return; }   // strip above the sheet, header, tab bar: never pull the page
    if (onHandle) return;                                                  // a handle drag: the sheet moves
    if (Math.abs(dx) > Math.abs(dy) || (Math.abs(dy) < 3 && hScroller(gPath))) return;   // sideways rows, sliders
    const y = getY(view), s = span();
    if (y > 1 && y < s - 1) { if (dy > 0) block(); return; }                // sheet on its way: content can't pull it down
    if (y <= 1) return;                                                    // low: up raises the sheet; down only moves the spare px
    if (dy <= 0) return;                                                   // high: scrolling the content up is fine
    if (locked && !onHandle) return;                                      // high + locked: a pull down is only a bounce
    for (const n of gPath) {                                               // high, pulling down: only if something can still scroll up
      if (!(n instanceof Element) || n === document.documentElement || n === document.body) continue;
      if (n === view) { if (view.scrollTop > 1) return; continue; }
      if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight + 1) return;
    }
    block();
  };
  // registered only while a dashboard has the layout on: a non-passive touchmove listener makes every touch scroll wait
  // for the main thread, which the rest of Home Assistant should not pay for
  let guardOn = false;
  const guard = (on) => {
    if (on === guardOn) return;
    guardOn = on;
    if (on) {
      window.addEventListener('touchstart', gStart, { capture: true, passive: true });
      window.addEventListener('touchmove', gMove, { capture: true, passive: false });
    } else {
      window.removeEventListener('touchstart', gStart, { capture: true });
      window.removeEventListener('touchmove', gMove, { capture: true });
      gDone = true; gBlock = false;
    }
  };
  setInterval(tick, 1000);
  tick();
})();
