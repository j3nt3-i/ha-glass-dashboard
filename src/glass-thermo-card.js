// glass-thermo-card: one card per thermostat, as simple as a phone thermostat tile.
// A round badge with the room temperature and the room name on top; below it the target temperature, large, between
// two round minus/plus buttons. While the thermostat is heating (or cooling) the whole card takes a soft tint.
// Several quick taps are sent as one command; the chosen value stays visible until the thermostat reports it.
// Range thermostats (heat_cool / auto with target_temp_low + target_temp_high) show the range, and minus/plus move the
// whole range. Modes without a target (fan_only, dry) disable the buttons. Colours follow a light or a dark theme.
//
// Config:
//   type: custom:glass-thermo-card
//   entity: climate.bedroom            (required)
//   name: Bedroom                      (optional, default: the entity's friendly name)
//   sensor: sensor.bedroom_thermometer_temperature (optional, room temperature; default: the thermostat's current_temperature)
//   heating: binary_sensor.boiler      (optional, "is it heating right now"; default: the hvac_action attribute)
//   step: 0.5                          (optional, default: the entity's target_temp_step, else 0.5 for °C / 1 for °F)
(() => {
  if (customElements.get('glass-thermo-card')) return;
  const ICONS = {
    thermo: 'M15 13V5A3 3 0 0 0 9 5V13A5 5 0 1 0 15 13M12 4A1 1 0 0 1 13 5V8H11V5A1 1 0 0 1 12 4Z',
    minus: 'M19 13H5V11H19V13Z',
    plus: 'M19 13H13V19H11V13H5V11H11V5H13V11H19V13Z',
    heat: 'M17.66 11.2C17.43 10.9 17.15 10.64 16.89 10.38C16.22 9.78 15.46 9.35 14.82 8.72C13.33 7.26 13 4.85 13.95 3C13 3.23 12.17 3.75 11.46 4.32C8.87 6.4 7.85 10.07 9.07 13.22C9.11 13.32 9.15 13.42 9.15 13.55C9.15 13.77 9 13.97 8.8 14.05C8.57 14.15 8.33 14.09 8.14 13.93C8.08 13.88 8.04 13.83 8 13.76C6.87 12.33 6.69 10.28 7.45 8.64C5.78 10 4.87 12.3 5 14.47C5.06 14.97 5.12 15.47 5.29 15.97C5.43 16.57 5.7 17.17 6 17.7C7.08 19.43 8.95 20.67 10.96 20.92C13.1 21.19 15.39 20.8 17.03 19.32C18.86 17.66 19.5 15 18.56 12.72L18.43 12.46C18.22 12 17.66 11.2 17.66 11.2M14.5 17.5C14.22 17.74 13.76 18 13.4 18.1C12.28 18.5 11.16 17.94 10.5 17.28C11.69 17 12.4 16.12 12.61 15.23C12.78 14.43 12.46 13.77 12.33 13C12.21 12.26 12.23 11.63 12.5 10.94C12.69 11.32 12.89 11.7 13.13 12C13.9 13 15.11 13.44 15.37 14.8C15.41 14.94 15.43 15.08 15.43 15.23C15.46 16.05 15.1 16.95 14.5 17.5H14.5Z',
  };
  // smooth (iOS-style "squircle") corners: native corner-shape where the browser has it, otherwise a clip-path built from a
  // superellipse for the card's real size (kept up to date with a ResizeObserver)
  const SQ_R = 56, SQ_N = 4;
  const squirclePath = (w, h) => {
    const r = Math.min(SQ_R, w / 2, h / 2), pts = [], k = 10;
    const corner = (cx, cy, a0) => { for (let i = 0; i <= k; i++) { const t = (a0 + i / k * 90) * Math.PI / 180;
      const c = Math.cos(t), s = Math.sin(t);
      pts.push([cx + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / SQ_N), cy + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / SQ_N)]); } };
    corner(w - r, r, 270); corner(w - r, h - r, 0); corner(r, h - r, 90); corner(r, r, 180);
    return 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
  };
  const NATIVE_SQ = !!(window.CSS && window.CSS.supports && window.CSS.supports('corner-shape', 'squircle'));
  const num = (v) => typeof v === 'number' && isFinite(v);
  const cap = (t) => { t = String(t).replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
  const round1 = (n) => Math.round(n * 10) / 10;
  // the thermostat's target: one temperature, a low/high range (always in heat_cool mode), or nothing (fan_only, dry, ...)
  const targetOf = (a, mode) => {
    const range = num(a.target_temp_low) && num(a.target_temp_high) ? { low: a.target_temp_low, high: a.target_temp_high } : null;
    return range && (mode === 'heat_cool' || !num(a.temperature)) ? range : num(a.temperature) ? a.temperature : null;
  };
  const sameTarget = (x, y) => x != null && y != null && (typeof x === 'number' ? x === y : typeof y === 'object' && x.low === y.low && x.high === y.high);
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>';
  const CSS = `
    :host { display: block; }
    .card { display: block; box-sizing: border-box; padding: 12px; border-radius: 28px; border: none; box-shadow: var(--ha-card-box-shadow, none); transition: background-color 400ms ease;
      container-type: inline-size;
      --c: 150, 150, 150;
      /* accent colours for text: soft and light on a dark theme, deeper on a light theme so they keep enough contrast */
      --heat: 233, 150, 132; --heat-on: 255, 138, 101; --cool: 100, 181, 246; --heat-a: 0.28; --cool-a: 0.24;
      --card: var(--ha-card-background, var(--card-background-color, #2b2b2b));
      --ink: var(--primary-text-color, #f1f1f1); --sub: var(--secondary-text-color, #a0a0a0);
      --soft: color-mix(in srgb, var(--ink) 7%, var(--card));
      color: var(--ink); background: var(--card); }
    .card.light { --heat: 168, 58, 34; --heat-on: 168, 48, 12; --cool: 13, 92, 175; --heat-a: 0.18; --cool-a: 0.16; }
    /* while heating the whole card takes a light red tint (works on a light and a dark card) */
    .card.heating { --c: var(--rgb-deep-orange, 255, 87, 34); background: color-mix(in srgb, rgb(var(--c)) 14%, var(--card));
      --soft: color-mix(in srgb, rgb(var(--c)) 22%, var(--card)); }
    .card.cooling { --c: var(--rgb-blue, 33, 150, 243); background: color-mix(in srgb, rgb(var(--c)) 14%, var(--card));
      --soft: color-mix(in srgb, rgb(var(--c)) 22%, var(--card)); }
    .card.gone { opacity: 0.6; }
    .top { display: flex; align-items: center; gap: 12px; }
    /* round badge with the room temperature: neutral, soft red in heat mode, blue in cool mode */
    .badge { flex: none; width: 46px; height: 46px; border-radius: 50%; border: none; padding: 0; cursor: pointer; display: grid; place-items: center;
      background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--ink); font: inherit; font-size: 16px; font-weight: 500; letter-spacing: -0.01em;
      font-variant-numeric: tabular-nums; transition: background-color 400ms, color 400ms; -webkit-tap-highlight-color: transparent; }
    .badge small { font-size: 0.68em; font-weight: 500; letter-spacing: 0; }
    .badge small.deg { font-size: 0.6em; vertical-align: top; position: relative; top: 0.05em; margin-left: 1px; }
    .badge > span { display: block; white-space: nowrap; line-height: 1; }
    .m-heat .badge { background: rgba(227, 139, 121, 0.22); color: rgb(var(--heat)); }
    .m-cool .badge { background: rgba(100, 181, 246, 0.22); color: rgb(var(--cool)); }
    .heating .badge { background: rgba(var(--rgb-deep-orange, 255, 87, 34), var(--heat-a)); color: rgb(var(--heat-on)); }
    .cooling .badge { background: rgba(var(--rgb-blue, 33, 150, 243), var(--cool-a)); color: rgb(var(--cool)); }
    .m-off .badge, .gone .badge { background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--sub); }
    .txt { flex: 1; min-width: 0; cursor: pointer; }
    .name { display: block; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .info { display: block; margin-top: 1px; font-size: 12px; color: var(--sub); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ctl { padding: 24px 0 12px; text-align: center; }
    .mode { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--sub); margin-bottom: -4px; min-height: 14px; position: relative; z-index: 1; }
    .m-heat .mode { color: rgb(var(--heat)); }
    .heating .mode { color: rgb(var(--heat-on)); }
    .cooling .mode, .m-cool .mode { color: rgb(var(--cool)); }
    .m-off .mode, .gone .mode { color: var(--sub); }
    .row { display: flex; align-items: center; justify-content: center; gap: 12px; }
    .temp { flex: none; width: 2.3em; text-align: center; white-space: nowrap; font-size: 46px; line-height: 1; font-weight: 600; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
    .temp small { font-size: 0.55em; font-weight: 600; letter-spacing: 0; }
    .temp.range { width: auto; min-width: 2.3em; font-size: 30px; }
    .unit { margin-top: -2px; font-size: 14px; color: var(--sub); }
    /* filled round buttons */
    .btn { flex: none; width: 58px; height: 58px; border-radius: 50%; border: none; cursor: pointer; display: grid; place-items: center; color: inherit;
      background: color-mix(in srgb, var(--ink) 7%, transparent); transition: transform 160ms cubic-bezier(.2,.8,.2,1), background-color 200ms;
      -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
    .btn:active { transform: scale(0.88); background: color-mix(in srgb, var(--ink) 14%, transparent); }
    .btn:disabled { opacity: 0.35; cursor: default; }
    .btn svg { width: 22px; height: 22px; fill: currentColor; }
    /* narrow tiles (two side by side on a phone): smaller buttons and number so the row still fits */
    @container (max-width: 250px) {
      .row { gap: 6px; } .btn { width: 44px; height: 44px; } .btn svg { width: 20px; height: 20px; }
      .temp { font-size: 36px; } .temp.range { font-size: 22px; } }
    @container (max-width: 190px) {
      .row { gap: 4px; } .btn { width: 36px; height: 36px; } .btn svg { width: 18px; height: 18px; }
      .temp { font-size: 28px; } .temp.range { font-size: 15px; } }
    button:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
    .card.instant, .card.instant * { transition: none !important; }
    @media (prefers-reduced-motion: reduce) { .card *, .card { animation: none !important; transition: none !important; } }
  `;
  class ThermoCard extends HTMLElement {
    setConfig(config) {
      if (!config || !config.entity) throw new Error('glass-thermo-card: entity is required');
      // a send still waiting from the previous config must not go to a newly typed entity (card editor preview)
      clearTimeout(this._sendT);
      clearTimeout(this._clearT);
      this._sending = false;
      this._c = Object.assign({}, config);
      this._pending = null;
      this._shown = null;
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = '<style>' + CSS + '</style><ha-card class="card">' +
        '<div class="top"><button class="badge" type="button"></button><div class="txt"><span class="name"></span><span class="info"></span></div></div>' +
        '<div class="ctl"><div class="mode"></div>' +
        '<div class="row"><button class="btn down" type="button" aria-label="Lower temperature">' + svg(ICONS.minus) + '</button>' +
        '<div class="temp"></div><button class="btn up" type="button" aria-label="Raise temperature">' + svg(ICONS.plus) + '</button></div>' +
        '<div class="unit"></div></div></ha-card>';
      const card = this.shadowRoot.querySelector('.card');
      if (NATIVE_SQ) { card.style.borderRadius = SQ_R + 'px'; card.style.cornerShape = 'squircle'; card.style.setProperty('corner-shape', 'squircle'); }
      else {
        card.style.borderRadius = '0';
        if (this._ro) this._ro.disconnect();
        this._ro = new ResizeObserver(() => { const w = card.offsetWidth, h = card.offsetHeight; if (w && h) card.style.clipPath = "path('" + squirclePath(w, h) + "')"; });
        this._ro.observe(card);
      }
      const $ = (s) => this.shadowRoot.querySelector(s);
      $('.down').addEventListener('click', () => this._step(-1));
      $('.up').addEventListener('click', () => this._step(1));
      const more = () => this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: this._c.entity } }));
      $('.badge').addEventListener('click', more);
      $('.txt').addEventListener('click', more);
      if (this._hass) this._render();
    }
    set hass(hass) {
      this._hass = hass;
      if (this._c) this._render();
    }
    // the theme check needs the card on the page, so draw again once it is
    connectedCallback() { if (this._c && this._hass) this._render(); }
    _unit() { const h = this._hass; return (h && h.config && h.config.unit_system && h.config.unit_system.temperature) || '°C'; }
    _step(dir) {
      const st = this._hass && this._hass.states[this._c.entity];
      if (!st) return;
      const a = st.attributes;
      const cur = this._pending != null ? this._pending : targetOf(a, st.state);
      if (cur == null) return;
      const f = this._unit() === '°F';
      // Home Assistant's own fallbacks when the entity leaves these out
      const lo = num(a.min_temp) ? a.min_temp : f ? 45 : 7, hi = num(a.max_temp) ? a.max_temp : f ? 95 : 35;
      const step = Number(this._c.step) || (num(a.target_temp_step) ? a.target_temp_step : f ? 1 : 0.5);
      let data;
      if (typeof cur === 'number') {
        this._pending = Math.min(hi, Math.max(lo, round1(cur + dir * step)));
        data = { temperature: this._pending };
      } else {
        // range: move low and high together, keeping the gap, and stop at min_temp / max_temp
        const d = Math.min(hi - cur.high, Math.max(lo - cur.low, dir * step));
        if (dir * d <= 0) return;
        this._pending = { low: round1(cur.low + d), high: round1(cur.high + d) };
        data = { target_temp_low: this._pending.low, target_temp_high: this._pending.high };
      }
      this._render();
      // several quick taps become one command
      clearTimeout(this._sendT);
      clearTimeout(this._clearT);
      const ent = this._c.entity;
      this._sending = true;
      this._sendT = setTimeout(() => {
        this._sending = false;
        this._hass.callService('climate', 'set_temperature', Object.assign({ entity_id: ent }, data));
        // keep showing the chosen value until the thermostat reports it (or 8 s pass)
        clearTimeout(this._clearT);
        this._clearT = setTimeout(() => { this._pending = null; this._render(); }, 8000);
      }, 700);
    }
    // one decimal at most, with the user's decimal separator (split on it again when drawing the small decimals).
    // Follows the profile's number format first, then the language; worked out again when the locale changes.
    _dec() {
      const loc = (this._hass && this._hass.locale) || null;
      if (this._sep && this._sepLoc === loc) return this._sep;
      const nf = loc && loc.number_format;
      let sep = '';
      if (nf === 'decimal_comma' || nf === 'space_comma') sep = ',';
      else if (nf === 'comma_decimal' || nf === 'none') sep = '.';
      else {
        const lang = nf === 'system' ? undefined : (loc && loc.language) || navigator.language || 'en';
        try { sep = (1.5).toLocaleString(lang).charAt(1); } catch (e) { sep = ''; }
      }
      this._sep = sep || '.';
      this._sepLoc = loc;
      return this._sep;
    }
    // light theme = dark text; read from the resolved text colour, else from Home Assistant's dark-mode flag
    _light() {
      const card = this.shadowRoot.querySelector('.card');
      const col = this.isConnected ? getComputedStyle(card).color : '';
      let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(col), k = 1;
      if (!m) { m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(col); k = 255; }
      if (m) return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) * k < 128;
      const t = this._hass && this._hass.themes;
      return !!(t && t.darkMode === false);
    }
    _fmt(n) { return round1(n).toString().replace('.', this._dec()); }
    _render() {
      const h = this._hass, c = this._c, st = h.states[c.entity], root = this.shadowRoot;
      if (!root || !root.querySelector('.card')) return;
      const $ = (s) => root.querySelector(s);
      const a = (st && st.attributes) || {};
      const gone = !st || ['unavailable', 'unknown'].includes(st.state);
      const mode = gone ? 'off' : st.state;
      const hs = c.heating && h.states[c.heating];
      const action = a.hvac_action;
      const heating = !gone && mode !== 'off' && (hs ? hs.state === 'on' : action === 'heating' || action === 'preheating');
      const cooling = !gone && mode !== 'off' && !heating && action === 'cooling';
      const real = targetOf(a, mode);
      if (this._pending != null && !this._sending && sameTarget(this._pending, real)) this._pending = null;
      const target = this._pending != null ? this._pending : real;
      const ss = c.sensor && h.states[c.sensor];
      const now = ss && !isNaN(parseFloat(ss.state)) ? parseFloat(ss.state) : a.current_temperature;
      const sep = this._dec();
      const light = this._light();
      // a theme switch (or the first look at the theme once on the page) changes colours at once, without the fade
      if (this._wasLight !== undefined && light !== this._wasLight) {
        this._instant = true;
        cancelAnimationFrame(this._raf);
        this._raf = requestAnimationFrame(() => { this._raf = requestAnimationFrame(() => {
          this._instant = false; const el = root.querySelector('.card'); if (el) el.classList.remove('instant'); }); });
      }
      this._wasLight = light;
      const active = !gone && mode !== 'off';
      $('.card').className = 'card m-' + mode + (heating ? ' heating' : '') + (cooling ? ' cooling' : '') + (gone ? ' gone' : '') +
        (light ? ' light' : '') + (this._instant ? ' instant' : '');
      if (num(now) && !gone) { const [w, d] = this._fmt(now).split(sep); $('.badge').innerHTML = '<span>' + w + (d ? '<small>' + sep + d + '</small>' : '') + '<small class="deg">°</small></span>'; } else $('.badge').textContent = '–';
      $('.badge').setAttribute('aria-label', 'Details for ' + (c.name || a.friendly_name || c.entity));
      $('.name').textContent = c.name || a.friendly_name || c.entity;
      // "Idle" only when we know it is idle; without hvac_action (and no heating sensor) show the mode instead
      const status = mode === 'off' ? 'Off' : heating ? (!hs && action === 'preheating' ? 'Preheating' : 'Heating') : cooling ? 'Cooling'
        : hs ? 'Idle' : action ? cap(action) : cap(mode);
      $('.info').textContent = gone ? 'Unavailable' : 'Current temp · ' + status;
      $('.mode').textContent = gone ? '' : mode === 'off' ? 'Off' : target == null ? cap(mode)
        : typeof target === 'object' ? 'Keep between' : mode === 'cool' ? 'Cool to' : mode === 'heat' ? 'Heat to' : 'Set to';
      const unit = this._unit();
      if ($('.unit').textContent !== unit) $('.unit').textContent = unit;
      const isRange = active && target != null && typeof target === 'object';
      const shown = !active || target == null ? '–' : isRange ? this._fmt(target.low) + ' – ' + this._fmt(target.high) : this._fmt(target);
      if (shown !== this._shown) {
        const el = $('.temp');
        el.classList.toggle('range', isRange);
        if (shown === '–' || isRange) el.textContent = shown;
        else {
          // the decimal part is drawn smaller than the whole degrees
          const [whole, dec] = shown.split(sep);
          el.innerHTML = whole + (dec ? '<small>' + sep + dec + '</small>' : '');
        }
        this._shown = shown;
      }
      $('.down').disabled = $('.up').disabled = !active || target == null;
    }
    static getStubConfig(hass) {
      const id = Object.keys((hass && hass.states) || {}).find((e) => e.startsWith('climate.'));
      return { entity: id || 'climate.example' };
    }
    getCardSize() { return 5; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }
  }
  customElements.define('glass-thermo-card', ThermoCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'glass-thermo-card', name: 'Glass Thermostat Card', preview: true, description: 'Room temperature badge, big target temperature between minus and plus, soft tint while heating or cooling.' });
})();
