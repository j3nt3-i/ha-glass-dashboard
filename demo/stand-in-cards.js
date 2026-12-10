// Stand-ins for the Mushroom cards on the author's own Home view, for demo/phone.html only (not part of the bundle).
// The real dashboard uses Mushroom template cards for the scenes and Mushroom light cards for the rooms; these copy
// their look closely enough for the demo and the screenshots, with the same glass colours from glass-sheet:
//   - demo-scenes: a row of scene tiles you swipe sideways; a tap switches the lights of that scene;
//   - demo-room: a room title, its temperature on the right next to a power button, and a light tile with a brightness slider per lamp.
// They talk to the fake hass of phone.html through callService('light', 'turn_on' | 'turn_off' | 'toggle', ...) and
// callService('scene', 'turn_on', ...).
(() => {
  if (customElements.get('demo-scenes')) return;   // (also defines demo-title)
  const COLORS = { orange: '255, 152, 0', 'deep-orange': '255, 87, 34', amber: '255, 193, 7', teal: '0, 150, 136', 'deep-purple': '103, 58, 183', blue: '33, 150, 243' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  class DemoScenes extends HTMLElement {
    setConfig(c) { this._c = c || {}; this._r = null; }
    getCardSize() { return 3; }
    set hass(h) { this._h = h; this._render(); }
    _render() {
      if (!this._h || !this._c) return;
      if (!this.shadowRoot) {
        this.attachShadow({ mode: 'open' }).innerHTML = `<style>
          :host { display: block; margin: 0 -12px; }
          .row { display: flex; gap: 10px; overflow-x: auto; padding: 6px 12px 12px; scrollbar-width: none; scroll-padding-inline: 12px; }
          .row::-webkit-scrollbar { display: none; }
          button { flex: 0 0 128px; height: 140px; box-sizing: border-box; padding: 14px 14px 16px; border: 0; border-radius: 28px; cursor: pointer;
            display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center;
            background: var(--ha-card-background, var(--card-background-color)); color: var(--np-scene-fg, #fff); font: inherit;
            -webkit-backdrop-filter: var(--np-scene-blur, none); backdrop-filter: var(--np-scene-blur, none);
            transition: transform 160ms cubic-bezier(.2,.8,.2,1), background-color 250ms; -webkit-tap-highlight-color: transparent; }
          button:active { transform: scale(.95); }
          .ic { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: #1d1d1f;
            background: color-mix(in srgb, rgb(var(--c)) 45%, #fff); --mdc-icon-size: 22px; }
          b { font-size: 17px; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; }
          small { font-size: 13px; line-height: 1.3; color: var(--np-scene-fg2, rgba(255,255,255,.72)); margin-top: -6px; }
          button.on { background: color-mix(in srgb, rgb(var(--c)) 50%, #fff); color: #1d1d1f; }
          button.on small { color: rgba(0,0,0,.55); }
          button.on .ic { background: #fff; animation: pop .5s cubic-bezier(.2,.8,.2,1); }
          @keyframes pop { 35% { transform: scale(1.18); } 65% { transform: scale(.94); } }
        </style><div class="row"></div>`;
        this.shadowRoot.querySelector('.row').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          this._h.callService('scene', 'turn_on', { entity_id: b.dataset.id });
        });
      }
      const s = this._h.states, active = s['input_text.demo_active_scene'] && s['input_text.demo_active_scene'].state;
      const html = (this._c.scenes || []).map((x) => {
        const n = ((s[x.entity] && s[x.entity].attributes.entity_id) || []).length;
        return `<button type="button" data-id="${esc(x.entity)}" class="${active === x.entity ? 'on' : ''}" style="--c:${COLORS[x.color] || COLORS.orange}">
          <span class="ic"><ha-icon icon="${esc(x.icon)}"></ha-icon></span><b>${esc(x.name)}</b><small>${n} ${n === 1 ? 'device' : 'devices'}</small></button>`;
      }).join('');
      if (html !== this._r) { this._r = html; this.shadowRoot.querySelector('.row').innerHTML = html; }
    }
  }

  class DemoRoom extends HTMLElement {
    setConfig(c) { this._c = c || {}; this._built = false; }
    getCardSize() { return 4; }
    set hass(h) { this._h = h; this._render(); }
    _build() {
      const c = this._c;
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host { display: block; }
        .head { display: flex; align-items: center; gap: 10px; padding: 14px 4px 6px; }
        .head h2 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.01em; color: var(--primary-text-color); }
        .head span { margin-left: auto; font-size: 15px; color: var(--secondary-text-color); }
        .pw { margin-left: -4px; width: 36px; height: 36px; border: 0; padding: 0; display: grid; place-items: center; cursor: pointer; --mdc-icon-size: 22px;
          background: none; color: rgb(189, 189, 189); transition: transform 120ms ease-out, color 250ms; -webkit-tap-highlight-color: transparent; }
        .pw.on { color: rgb(255, 193, 7); }
        .pw:active { transform: scale(.92); }
        :host-context(html:not(.light)) .pw { filter: saturate(.78) brightness(.8); }
        .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .l:active:not(:has(.sl:active)) { transform: scale(.94); }
        .l { box-sizing: border-box; padding: 12px; border-radius: var(--ha-card-border-radius, 12px); min-width: 0;
          background: var(--ha-card-background, var(--card-background-color));
          border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color)); box-shadow: var(--ha-card-box-shadow, none);
          display: flex; flex-direction: column; gap: 12px; transition: transform 160ms cubic-bezier(.2,.8,.2,1); }
        .top { display: flex; align-items: center; gap: 12px; min-width: 0; cursor: pointer; }
        .ic { flex: none; width: 36px; height: 36px; border-radius: var(--mush-icon-border-radius, 50%); display: grid; place-items: center; --mdc-icon-size: 20px;
          background: rgba(158, 158, 158, .2); color: rgb(158, 158, 158); transition: background-color 250ms, color 250ms, transform 80ms; }
        .ic:active { transform: scale(.88); }
        .on .ic { background: rgba(var(--lc), .2); color: rgb(var(--lc)); }
        .t { min-width: 0; display: flex; flex-direction: column; }
        .t b { font-size: 14px; font-weight: 700; line-height: 1.5; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .t small { font-size: 12px; font-weight: 500; line-height: 1.5; color: rgba(255, 255, 255, .62); }
        :host-context(html:not(.light)) .sl, :host-context(html:not(.light)) .ic { filter: saturate(.78) brightness(.82); }
        .sl { position: relative; height: 42px; border-radius: var(--mush-control-border-radius, 12px); overflow: hidden; background: rgba(255, 255, 255, .14); touch-action: pan-y; cursor: pointer; }
        .sl i { position: absolute; inset: 0 auto 0 0; width: var(--v, 0%); background: rgb(var(--lc)); transition: width 120ms; }
        .sl i::after { content: ""; position: absolute; right: 6px; top: 50%; width: 4px; height: 50%; translate: 0 -50%; border-radius: 2px; background: rgba(255,255,255,.85); }
        .off .sl i { width: 0; }
        .dragging .sl i { width: var(--v, 0%) !important; transition: none; }
        .sw .sl { display: none; }
      </style><div class="head"><h2></h2><span></span><button type="button" class="pw" aria-label="Switch the room"><ha-icon icon="mdi:power"></ha-icon></button></div><div class="grid"></div>`;
      const sr = this.shadowRoot;
      sr.querySelector('h2').textContent = c.name || '';
      sr.querySelector('.pw').addEventListener('click', () => {
        const on = this._ids().filter((id) => this._h.states[id] && this._h.states[id].state === 'on');
        this._h.callService('homeassistant', on.length ? 'turn_off' : 'turn_on', { entity_id: on.length ? on : this._ids() });
      });
      const grid = sr.querySelector('.grid');
      for (const l of c.lights || []) {
        const el = document.createElement('div');
        el.className = 'l' + (l.entity.startsWith('switch.') ? ' sw' : '');
        el.dataset.id = l.entity;
        el.innerHTML = `<div class="top"><span class="ic"><ha-icon icon="${esc(l.icon || 'mdi:lightbulb')}"></ha-icon></span><div class="t"><b>${esc(l.name)}</b><small></small></div></div><div class="sl" role="slider" aria-label="${esc(l.name)} brightness"><i></i></div>`;
        el.querySelector('.top').addEventListener('click', () => this._h.callService(l.entity.split('.')[0], 'toggle', { entity_id: l.entity }));
        const sl = el.querySelector('.sl');
        const setFrom = (x) => { const r = sl.getBoundingClientRect(); const p = Math.max(1, Math.min(100, Math.round((x - r.left) / r.width * 100))); el.style.setProperty('--v', p + '%'); return p; };
        // a sideways drag sets the brightness; an up/down swipe is left to the page (like Mushroom's slider); a tap sets it too
        sl.addEventListener('pointerdown', (e) => {
          const x0 = e.clientX, y0 = e.clientY; let p = null, state = 'wait';
          const mv = (ev) => {
            const dx = ev.clientX - x0, dy = ev.clientY - y0;
            if (state === 'wait') {
              if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { state = 'scroll'; return done(false); }
              if (Math.abs(dx) > 6) { state = 'drag'; try { sl.setPointerCapture(ev.pointerId); } catch (er) {} el.classList.add('dragging'); }
            }
            if (state === 'drag') p = setFrom(ev.clientX);
          };
          const done = (send) => {
            sl.removeEventListener('pointermove', mv); sl.removeEventListener('pointerup', up); sl.removeEventListener('pointercancel', cancel);
            el.classList.remove('dragging');
            if (send && p != null) this._h.callService('light', 'turn_on', { entity_id: l.entity, brightness_pct: p });
            else this._render();
          };
          const up = (ev) => { if (state === 'wait') p = setFrom(ev.clientX); done(state !== 'scroll'); };
          const cancel = () => done(false);
          sl.addEventListener('pointermove', mv); sl.addEventListener('pointerup', up); sl.addEventListener('pointercancel', cancel);
        });
        grid.appendChild(el);
      }
      this._built = true;
    }
    _ids() { return (this._c.lights || []).map((l) => l.entity); }
    _render() {
      if (!this._h || !this._c) return;
      if (!this._built) this._build();
      const s = this._h.states, sr = this.shadowRoot;
      const t = this._c.temperature && s[this._c.temperature] && s[this._c.temperature].attributes.current_temperature;
      sr.querySelector('.head span').textContent = t != null ? (Math.round(t * 10) / 10) + ' °C' : '';
      let any = false;
      for (const el of sr.querySelectorAll('.l')) {
        const st = s[el.dataset.id]; if (!st) continue;
        const on = st.state === 'on'; any = any || on;
        el.classList.toggle('on', on); el.classList.toggle('off', !on);
        const rgb = (st.attributes.rgb_color || [255, 183, 77]).join(', ');
        el.style.setProperty('--lc', rgb);
        const pct = Math.round((st.attributes.brightness || 0) / 2.55);
        if (on && !el.classList.contains('dragging')) el.style.setProperty('--v', Math.max(1, pct) + '%');
        el.querySelector('small').textContent = on ? (el.classList.contains('sw') ? 'On' : pct + '%') : 'Off';
      }
      sr.querySelector('.pw').classList.toggle('on', any);
    }
  }

  // a section title like the Mushroom title card on the real dashboard
  class DemoTitle extends HTMLElement {
    setConfig(c) { this._c = c || {}; }
    set hass(h) {
      if (this.shadowRoot) return;
      this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block}h2{margin:0;padding:14px 4px 2px;font-size:22px;font-weight:700;letter-spacing:-0.01em;color:var(--primary-text-color)}</style><h2></h2>';
      this.shadowRoot.querySelector('h2').textContent = this._c.title || '';
    }
  }

  customElements.define('demo-scenes', DemoScenes);
  customElements.define('demo-title', DemoTitle);
  customElements.define('demo-room', DemoRoom);
})();
