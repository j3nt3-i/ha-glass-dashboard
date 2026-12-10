/*
 * Glass Vacuum Card — a robot-vacuum card for Home Assistant, modelled on the Roborock app.
 *
 * Idle: battery / bin / status tiles and a top-down picture of the robot. Busy: a live floor plan that follows the
 * robot, a mode bar (cleaning mode + suction) and Pause / Resume. "Clean" opens a "Start cleaning" panel: Whole house
 * or Rooms (pick one or more), suction, mode and a Start button. While it runs the panel shows which rooms were picked
 * (greyed, they cannot change mid-run) with a pulsing "Now" on the room it is in. The cog opens a robot panel with
 * auto-empty / do not disturb / child lock switches, "Empty bin now", volume and maintenance counters.
 *
 * Works out of the box with the Home Assistant Roborock integration: the helper entities below are found on the
 * vacuum's own device (entity registry, matched by the Roborock integration's translation keys, the battery by its
 * device class). When that finds nothing the card tries the object-id suffix shown below (vacuum.<p> ->
 * sensor.<p>_battery, ...). An explicit entity id always wins, and `false` switches a part off. A missing entity
 * simply hides its part of the card. Other vacuum integrations: status, suction (fan_speed_list) and Clean / Pause /
 * Resume / Dock always work; the battery is found when the integration gives it device_class battery on the vacuum's
 * device (older HA: the vacuum's battery_level attribute); set the other helper entities by hand.
 *
 * Options (all optional except `entity`):
 *   type: custom:glass-vacuum-card
 *   entity: vacuum.robot              (required) the vacuum entity
 *   name: <friendly name>             title; defaults to the vacuum's friendly name, else "Vacuum"
 *   entity_prefix: <object id>        prefix for the suffix fallback below; default = the part after "vacuum.".
 *                                     When set, the suffix names are tried before the device lookup.
 *   battery: sensor.<p>_battery       battery %; device lookup: a sensor with device_class battery;
 *                                     last fallback the vacuum's battery_level attribute (older HA)
 *   status: sensor.<p>_status         detailed status (charging, ...); falls back to the vacuum state
 *   current_room: sensor.<p>_current_room   room the robot is in ("Cleaning · Kitchen", pulsing "Now" on that room)
 *   progress: sensor.<p>_cleaning_progress  % done, shown next to the status while it runs ("· 42% done")
 *   mode: select.<p>_cleaning_mode    cleaning mode select (vacuum / mop / vac_and_mop ...)
 *   dustbin: button.<p>_empty_dustbin "Empty bin now" (button, script or switch; asks for a second tap)
 *   auto_empty: switch.<p>_dust_collection   auto-empty switch (also the "Bin: Auto / Manual" tile)
 *   dnd: switch.<p>_do_not_disturb    do not disturb switch
 *   child_lock: switch.<p>_child_lock child lock switch
 *   volume: number.<p>_volume         voice volume slider
 *   map: image.<p>_map                image or camera entity with the live map (shown while it works); device
 *                                     lookup: the image with translation key "map", else the image named after the
 *                                     selected map, else the first image (then camera) on the device
 *   map_style: plan                   plan = redraw a Roborock map as a clean blueprint-style floor plan, with the path
 *                                     it drove as a glowing line (falls back to
 *                                     the picture as is when it can't find rooms and the robot in it);
 *                                     image = always show the map picture as is
 *   room_labels: {}                   plan style only: { 'r,g,b': 'Label' } room colour in the map -> label
 *   maintenance: (found)              list of { name, entity } (hours); default: main brush, side brush, filter and
 *                                     sensors, found on the device (time left, else time used) or as
 *                                     sensor.<p>_<part>_time_left / _time_used
 *   rooms: []                         rooms for room cleaning, e.g.
 *                                       rooms:
 *                                         - { name: Kitchen, area: kitchen, icon: mdi:silverware-fork-knife }
 *                                         - { name: Living room, area: living_room, icon: mdi:sofa }
 *                                     `area` (required) is a Home Assistant area id. Rooms are started with the
 *                                     action vacuum.clean_area (HA 2026.3+, cleaning_area_id: [areas]); map the
 *                                     robot's rooms to your HA areas in the vacuum entity's settings. Without rooms
 *                                     only Whole house shows.
 *   job_helper: (none)                input_text that remembers which rooms were started, so every device shows them
 *                                     while it runs. The card writes "<area,area|full>|<timestamp>" on Start; an
 *                                     automation should clear it after docking (see docs/glass-vacuum-card.md).
 *                                     Without it only the device that pressed Start shows the picked rooms.
 *   image: (built-in drawing)         URL of your own top-down robot picture (transparent PNG/WebP), e.g. /local/robot.png
 *   led: { x: 50, y: 18.5 }           position (in % of the picture) of the green charging LED; `false` hides it.
 *                                     Defaults to the drawing's button; hidden for your own image unless set.
 *
 * Every entity option accepts `false` to switch off the found / derived default.
 */
(() => {
  if (customElements.get('glass-vacuum-card')) return;
  const FAN_IC = { quiet: 'M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z', balanced: 'M3,13H5V11H3V13M7,17H9V7H7V17M11,21H13V3H11V21M15,17H17V7H15V17M19,13H21V11H19V13Z', turbo: 'M7,2V13H10V22L17,10H13L17,2H7Z', max: 'M17.66 11.2C17.43 10.9 17.15 10.64 16.89 10.38C16.22 9.78 15.46 9.35 14.82 8.72C13.33 7.26 13 4.85 13.95 3C13 3.23 12.17 3.75 11.46 4.32C8.87 6.4 7.85 10.07 9.07 13.22C9.11 13.32 9.15 13.42 9.15 13.55C9.15 13.77 9 13.970 8.8 14.05C8.57 14.15 8.33 14.09 8.14 13.93C8.080 13.88 8.04 13.83 8 13.76C6.87 12.33 6.69 10.28 7.45 8.64C5.78 10 4.87 12.3 5 14.47C5.06 14.97 5.12 15.47 5.29 15.97C5.43 16.57 5.7 17.17 6 17.7C7.08 19.43 8.95 20.67 10.96 20.92C13.1 21.19 15.39 20.8 17.03 19.32C18.86 17.66 19.5 15 18.56 12.72L18.43 12.46C18.22 12 17.66 11.2 17.66 11.2Z', max_plus: 'M2.81,14.12L5.64,11.29L8.17,10.79C11.39,6.41 17.55,4.22 19.78,4.22C19.78,6.45 17.59,12.61 13.21,15.83L12.71,18.36L9.88,21.19L9.17,17.66C7.76,17.66 7.76,17.66 7.05,16.950C6.34,16.24 6.34,16.24 6.34,14.83L2.81,14.12M5.64,16.95L7.05,18.36L4.39,21.03H2.97V19.61L5.64,16.95Z' };
  Object.assign(FAN_IC, { vacuum: 'M12,11A1,1 0 0,0 11,12A1,1 0 0,0 12,13A1,1 0 0,0 13,12A1,1 0 0,0 12,11M12.5,2C17,2 17.11,5.57 14.75,6.75C13.76,7.24 13.32,8.29 13.13,9.22C13.61,9.42 14.030,9.73 14.35,10.13C18.05,8.13 22.03,8.92 22.03,12.5C22.03,17 18.46,17.1 17.28,14.73C16.78,13.74 15.72,13.3 14.79,13.11C14.59,13.59 14.28,14 13.88,14.34C15.87,18.03 15.08,22 11.5,22C7,22 6.91,18.42 9.27,17.24C10.25,16.75 10.69,15.71 10.89,14.79C10.4,14.59 9.97,14.27 9.65,13.87C5.96,15.85 2,15.07 2,11.5C2,7 5.56,6.89 6.74,9.26C7.24,10.25 8.29,10.68 9.22,10.87C9.41,10.39 9.73,9.97 10.14,9.65C8.15,5.96 8.94,2 12.5,2Z', mop: 'M12,20A6,6 0 0,1 6,14C6,10 12,3.25 12,3.25C12,3.25 18,10 18,14A6,6 0 0,1 12,20Z', vac_and_mop: 'M12,16L19.36,10.27L21,9L12,2L3,9L4.63,10.27M12,18.54L4.62,12.81L3,14.070L12,21.07L21,14.07L19.37,12.8L12,18.54Z', customized: 'M3,17V19H9V17H3M3,5V7H13V5H3M13,21V19H21V17H13V15H11V21H13M7,9V11H3V13H7V15H9V9H7M21,13V11H11V13H21M15,9H17V7H21V5H17V3H15V9Z' });
  const BIN_IC = 'M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M9,8V17H11V8H9M13,8V17H15V8H13Z';
  const P = {
    play: 'M8,5.14V19.14L19,12.14L8,5.14Z',
    pause: 'M14,19H18V5H14M6,19H10V5H6V19Z',
    dock: 'M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z',
    house: 'M12,3L2,12H5V20H19V12H22L12,3M12,7.7L17,12.2V18H15V14H9V18H7V12.2L12,7.7Z',
    check: 'M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z',
    gear: 'M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z',
  };
  // default robot: a neutral top-down drawing (square, the card shows the top ~58% of it)
  const ROBOT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs>' +
    '<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f7f9"/><stop offset="1" stop-color="#a7aeb7"/></linearGradient>' +
    '<radialGradient id="top" cx="42%" cy="34%" r="72%"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eef0f3"/><stop offset=".86" stop-color="#d9dde2"/><stop offset="1" stop-color="#bcc2ca"/></radialGradient>' +
    '<radialGradient id="cap" cx="40%" cy="30%" r="78%"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#e3e6ea"/><stop offset="1" stop-color="#c2c7ce"/></radialGradient>' +
    '<radialGradient id="sheen" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
    '<filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter></defs>' +
    '<circle cx="200" cy="200" r="194" fill="url(#rim)"/>' +                                             // side wall
    '<circle cx="200" cy="200" r="194" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="1.2"/>' +
    '<circle cx="200" cy="200" r="186" fill="url(#top)"/>' +                                             // top cover
    '<path d="M135 21.4 A190 190 0 0 1 265 21.4" fill="none" stroke="#2a2f36" stroke-width="6" stroke-linecap="round"/>' +   // front sensor window
    '<path d="M29.6 120.5 L44.2 127.3 A172 172 0 0 1 355.8 127.3 L370.4 120.5" fill="none" stroke="#a9b0b8" stroke-width="2.2" stroke-linejoin="round"/>' +   // bumper seam
    '<path d="M47 130.6 A169 169 0 0 1 353 130.6" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.4"/>' +
    '<path d="M312.6 265 A130 130 0 0 1 87.4 265" fill="none" stroke="#c4c9cf" stroke-width="1.6"/>' +   // bin lid seam
    '<ellipse cx="150" cy="118" rx="96" ry="52" transform="rotate(-28 150 118)" fill="url(#sheen)" opacity=".45"/>' +   // sheen
    '<circle cx="205" cy="157" r="52" fill="#000" opacity=".2" filter="url(#soft)"/>' +                 // lidar turret
    '<circle cx="200" cy="152" r="49" fill="#b4bac2"/>' +
    '<circle cx="200" cy="150" r="45" fill="url(#cap)"/>' +
    '<circle cx="200" cy="150" r="34" fill="none" stroke="#c8cdd3" stroke-width="1.6"/>' +
    '<path d="M171 132 A34 34 0 0 1 214 119" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/>' +
    '<circle cx="200" cy="74" r="13" fill="#d4d8dd" stroke="#b1b7bf" stroke-width="1.5"/>' +           // power button (LED sits here)
    '<circle cx="200" cy="74" r="8" fill="#eceef1"/>' +
    '</svg>';
  const ROBOT_URL = 'data:image/svg+xml,' + encodeURIComponent(ROBOT_SVG);
  const ROBOT_LED = { x: 50, y: 18.5 };
  // helper entities. d: domains it may have (the first one is used for the suffix name), s: object-id suffix after
  // the vacuum's object id (last fallback), k: translation keys of the Home Assistant Roborock integration (V1, Q7 and
  // Q10 models), matched against the entities on the vacuum's own device. The battery has no translation key: it is
  // found by its device class.
  const DERIVE = {
    battery: { d: ['sensor'], s: '_battery', k: [] },
    status: { d: ['sensor'], s: '_status', k: ['status', 'q7_status', 'a01_status'] },
    current_room: { d: ['sensor'], s: '_current_room', k: ['current_room'] },
    progress: { d: ['sensor'], s: '_cleaning_progress', k: ['clean_percent'] },
    mode: { d: ['select'], s: '_cleaning_mode', k: ['cleaning_mode'] },
    dustbin: { d: ['button', 'switch', 'script'], s: '_empty_dustbin', k: ['empty_dustbin', 'dust_emptying'] },
    auto_empty: { d: ['switch', 'input_boolean'], s: '_dust_collection', k: ['dust_collection'] },
    dnd: { d: ['switch', 'input_boolean'], s: '_do_not_disturb', k: ['dnd_switch'] },
    child_lock: { d: ['switch', 'input_boolean'], s: '_child_lock', k: ['child_lock'] },
    volume: { d: ['number', 'input_number'], s: '_volume', k: ['volume'] },
    map: { d: ['image', 'camera'], s: '_map', k: ['map'] },
  };
  // maintenance counters: label, object-id part, translation-key part (<part>_time_left, else <part>_life = time used)
  const MAINT = [['Main brush', '_main_brush', 'main_brush'], ['Side brush', '_side_brush', 'side_brush'], ['Filter', '_filter', 'filter'], ['Sensors', '_sensor', 'sensor']];
  const NONE = ['unknown', 'unavailable', ''];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pretty = (s) => { s = String(s || '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
  // ---- map: a Roborock map picture redrawn as a clean floor plan: resampled to a 10 cm grid, holes and notches
  // closed, every room colour and the outer wall as straight rectilinear outlines, the robot as a dot ----
  const WALL = [93, 109, 126];
  const DOCK = ['160,195,173', '97,181,172'];
  // the path it drove: a Roborock map draws it in one light blue (147,194,238) while it cleans; drawn again as a
  // glowing line on the plan
  const drawTrail = (o, d, w, h, PAD, CS, CELL) => {
    const m = document.createElement('canvas'); m.width = w; m.height = h; const g = m.getContext('2d'), id = g.createImageData(w, h); let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] === 147 && d[i + 1] === 194 && d[i + 2] === 238 && d[i + 3] > 10) { id.data[i] = id.data[i + 1] = id.data[i + 2] = id.data[i + 3] = 255; n++; }
    if (n < 10) return;
    g.putImageData(id, 0, 0);
    const k = CS / CELL, t = document.createElement('canvas'); t.width = Math.ceil(w * k); t.height = Math.ceil(h * k);
    const tg = t.getContext('2d'); tg.imageSmoothingEnabled = true; tg.drawImage(m, 0, 0, t.width, t.height);
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#c4f1ff'; tg.fillRect(0, 0, t.width, t.height);
    o.save(); o.globalAlpha = 0.8; o.shadowColor = 'rgba(111,224,255,.95)'; o.shadowBlur = 12; o.drawImage(t, PAD, PAD); o.restore();
  };
  const planFromMap = (img, labels) => {
    labels = labels || {};
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const src = document.createElement('canvas'); src.width = w; src.height = h;
    const sg = src.getContext('2d'); sg.drawImage(img, 0, 0);
    const d = sg.getImageData(0, 0, w, h).data;
    const isWall = (r, g, b) => Math.abs(r - WALL[0]) < 12 && Math.abs(g - WALL[1]) < 12 && Math.abs(b - WALL[2]) < 12;
    const isWhite = (r, g, b) => r > 225 && g > 225 && b > 225;
    // pass 1: which colours are rooms (any solid colour covering enough pixels that is not wall, robot, dock or dark)
    const hist = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (isWall(r, g, b) || isWhite(r, g, b) || r + g + b < 40) continue;
      const k = r + ',' + g + ',' + b; if (DOCK.includes(k)) continue;
      hist.set(k, (hist.get(k) || 0) + 1);
    }
    const keys = [...hist].filter((e) => e[1] >= 500).map((e) => e[0]);
    if (!keys.length) return null;   // not a map this understands: the card shows the picture as is
    const CELL = 8, gw = Math.ceil(w / CELL), gh = Math.ceil(h / CELL);
    const cnt = {}; keys.forEach((k) => { cnt[k] = new Uint16Array(gw * gh); });
    const floorCnt = new Uint16Array(gw * gh), whiteCnt = new Uint16Array(gw * gh);
    const stat = {}; let rx = 0, ry = 0, rn = 0, dx = 0, dy = 0, dn = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const px = (i / 4) % w, py = Math.floor(i / 4 / w), gi = Math.floor(py / CELL) * gw + Math.floor(px / CELL);
      const r = d[i], g = d[i + 1], b = d[i + 2], k = r + ',' + g + ',' + b;
      if (cnt[k]) { cnt[k][gi]++; floorCnt[gi]++; const st = stat[k] || (stat[k] = { n: 0, x: 0, y: 0 }); st.n++; st.x += px; st.y += py; }
      else if (isWall(r, g, b)) floorCnt[gi]++;
      else if (isWhite(r, g, b)) { rx += px; ry += py; rn++; whiteCnt[gi]++; }
      else if (DOCK.includes(k)) { dx += px; dy += py; dn++; }
    }
    // the robot is a small white dot. No white at all, or a lot of it (a white or light background, as in many
    // non-Roborock maps): not a map this understands, so the card shows the picture as is
    if (rn > Math.max(400, w * h * 0.01)) return null;   // lots of white = a white background, not a robot dot
    for (let j = 0; j < floorCnt.length; j++) floorCnt[j] += whiteCnt[j];
    const half = CELL * CELL / 2;
    const grid = (c) => { const m = new Uint8Array(gw * gh); for (let j = 0; j < m.length; j++) m[j] = c[j] > half ? 1 : 0; return m; };
    const morph = (m, r, dil) => { const o = new Uint8Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let v = dil ? 0 : 1;
        for (let yy = Math.max(0, y - r); yy <= Math.min(gh - 1, y + r) && (dil ? !v : v); yy++)
          for (let xx = Math.max(0, x - r); xx <= Math.min(gw - 1, x + r); xx++) { const s = m[yy * gw + xx]; if (dil && s) { v = 1; break; } if (!dil && !s) { v = 0; break; } }
        o[y * gw + x] = v; }
      return o; };
    const clean = (m, r) => morph(morph(morph(morph(m, r, true), r, false), r, false), r, true);   // close, then open
    const outline = (m) => {   // largest boundary loop, collinear points merged
      const E = new Map(); const at = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh) ? 0 : m[y * gw + x];
      const add = (a, b) => { const k = a[0] + ',' + a[1]; (E.get(k) || E.set(k, []).get(k)).push(b); };
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { if (!at(x, y)) continue;
        if (!at(x, y - 1)) add([x, y], [x + 1, y]); if (!at(x + 1, y)) add([x + 1, y], [x + 1, y + 1]);
        if (!at(x, y + 1)) add([x + 1, y + 1], [x, y + 1]); if (!at(x - 1, y)) add([x, y + 1], [x, y]); }
      let best = [];
      while (E.size) { const sk = E.keys().next().value; let cur = sk.split(',').map(Number); const loop = [cur];
        for (;;) { const k = cur[0] + ',' + cur[1], arr = E.get(k); if (!arr) break; const nx = arr.pop(); if (!arr.length) E.delete(k);
          if (nx[0] + ',' + nx[1] === sk) break; loop.push(nx); cur = nx; }
        if (loop.length > best.length) best = loop; }
      return best.filter((p, i) => { const a = best[(i - 1 + best.length) % best.length], c = best[(i + 1) % best.length];
        return !((a[0] === p[0] && p[0] === c[0]) || (a[1] === p[1] && p[1] === c[1])); });
    };
    const CS = 24, PAD = 40;   // canvas px per 10 cm cell
    const out = document.createElement('canvas'); out.width = gw * CS + PAD * 2; out.height = gh * CS + PAD * 2;
    const o = out.getContext('2d');
    const path = (pts) => { o.beginPath(); pts.forEach((p, i) => (i ? o.lineTo : o.moveTo).call(o, PAD + p[0] * CS, PAD + p[1] * CS)); o.closePath(); };
    // grid: every 0.5 m, stronger every metre
    o.lineWidth = 1.5;
    for (let x = 0, n = 0; x <= gw; x += 5, n++) { o.strokeStyle = n % 2 ? 'rgba(90,200,255,.06)' : 'rgba(90,200,255,.13)'; o.beginPath(); o.moveTo(PAD + x * CS, 0); o.lineTo(PAD + x * CS, out.height); o.stroke(); }
    for (let y = 0, n = 0; y <= gh; y += 5, n++) { o.strokeStyle = n % 2 ? 'rgba(90,200,255,.06)' : 'rgba(90,200,255,.13)'; o.beginPath(); o.moveTo(0, PAD + y * CS); o.lineTo(out.width, PAD + y * CS); o.stroke(); }
    // rooms: faint panes with a thin edge
    keys.forEach((k) => { if (!stat[k] || stat[k].n < 500) return; const pts = outline(clean(grid(cnt[k]), 2)); if (pts.length < 4) return;
      path(pts); o.fillStyle = 'rgba(79,200,255,.11)'; o.fill(); o.lineWidth = 3; o.strokeStyle = 'rgba(111,224,255,.55)'; o.stroke(); });
    // outer wall: thick and glowing
    const fl = new Uint8Array(gw * gh); for (let j = 0; j < fl.length; j++) fl[j] = floorCnt[j] > CELL * CELL * 0.35 ? 1 : 0;
    const outer = outline(clean(fl, 3));
    if (outer.length > 3) { path(outer); o.lineJoin = 'miter'; o.shadowColor = 'rgba(47,184,255,.9)'; o.shadowBlur = 22; o.lineWidth = 10; o.strokeStyle = '#6fe0ff'; o.stroke(); o.shadowBlur = 0; }
    drawTrail(o, d, w, h, PAD, CS, CELL);
    // labels (room_labels: map colour -> name)
    const fs = Math.round(out.width / 15); o.textAlign = 'center'; o.textBaseline = 'middle';
    for (const k in stat) { const st = stat[k]; if (st.n < 500 || !labels[k]) continue;
      const cx = PAD + st.x / st.n / CELL * CS, cy = PAD + st.y / st.n / CELL * CS;
      o.shadowColor = 'rgba(0,0,0,.55)'; o.shadowBlur = fs * 0.4;
      o.fillStyle = '#fff'; o.font = '700 ' + fs + 'px Roboto, sans-serif'; o.fillText(String(labels[k]), cx, cy); }
    o.shadowBlur = 0;
    // dock and robot
    const P = (x, y) => [PAD + x / CELL * CS, PAD + y / CELL * CS];
    if (dn > 20) { const [x, y] = P(dx / dn, dy / dn); o.fillStyle = 'rgba(61,220,132,.9)'; o.beginPath(); o.roundRect(x - CS * 0.9, y - CS * 0.5, CS * 1.8, CS, CS * 0.3); o.fill(); }
    if (rn > 20) { const [x, y] = P(rx / rn, ry / rn);
      o.fillStyle = 'rgba(111,224,255,.25)'; o.beginPath(); o.arc(x, y, CS * 2.2, 0, Math.PI * 2); o.fill();
      o.shadowColor = 'rgba(111,224,255,1)'; o.shadowBlur = 18; o.fillStyle = '#fff'; o.beginPath(); o.arc(x, y, CS * 1.05, 0, Math.PI * 2); o.fill();
      o.shadowBlur = 0; o.lineWidth = 5; o.strokeStyle = '#2fb8ff'; o.stroke(); out.robot = { x: x / out.width, y: y / out.height }; }
    return out;
  };
  const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  // a light theme (dark text on the page): read from the theme's text colour where the card sits (glass-sheet sets it
  // per surface), else from Home Assistant's dark-mode flag
  const lightAt = (el, h) => {
    const m = el.isConnected && /^\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(getComputedStyle(el).getPropertyValue('--rgb-primary-text-color'));
    if (m) return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128;
    const t = h && h.themes; return !!(t && t.darkMode === false);
  };
  const STYLE = `
    :host { display: block; }
    .card { display: block; box-sizing: border-box; padding: 0 0 96px; border: none !important; box-shadow: none !important; overflow: visible; background: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
      --card: var(--ha-card-background, var(--card-background-color, #2b2b2b));
      --ink: var(--primary-text-color, #f1f1f1); --sub: var(--secondary-text-color, #a0a0a0);
      --acc: 66, 133, 244; color: var(--ink); }
    /* title row: 22px bold on the left, status small on the right */
    .head { display: flex; align-items: center; gap: 10px; padding: 20px 0 8px 12px; }
    .cog { flex: none; order: 3; width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; display: grid; place-items: center; color: var(--sub); background: color-mix(in srgb, var(--ink) 7%, transparent); -webkit-tap-highlight-color: transparent; }
    .cog svg { width: 20px; height: 20px; fill: currentColor; }
    .cog:active { transform: scale(0.9); }
    .name { flex: none; font-size: 22px; font-weight: 700; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .status { order: 2; flex: 1; min-width: 0; justify-content: flex-end; font-size: 15px; color: var(--sub); display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; }
    .status .st { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .status .dot, .status .bt { flex: none; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: color-mix(in srgb, var(--ink) 35%, transparent); }
    .busy .dot { background: rgb(var(--acc)); box-shadow: 0 0 0 0 rgba(var(--acc), .6); animation: pulse 1.6s infinite; }
    @keyframes pulse { 70% { box-shadow: 0 0 0 7px rgba(var(--acc), 0); } 100% { box-shadow: 0 0 0 0 rgba(var(--acc), 0); } }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); margin: 16px 0 6px; }
    .stat { text-align: center; position: relative; }
    .val { font-size: 30px; font-weight: 400; line-height: 1.1; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
    .val sup { font-size: 0.45em; vertical-align: top; position: relative; top: 0.15em; margin-left: 1px; color: var(--sub); }
    .lbl { margin-top: 2px; font-size: 12px; color: var(--sub); }
    .map { position: relative; margin: 6px -4px 4px; height: 230px; display: grid; place-items: center; }
    .map { overflow: hidden; } .map > img { display: block; width: 100%; height: 230px; object-fit: contain; image-rendering: auto; filter: saturate(0.9); transition: opacity 300ms; }
    .map.empty > img { display: none; }
    .map .none { display: none; font-size: 13px; color: var(--sub); }
    .map.empty .none { display: block; }
    .pills { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding: 12px 8px 10px; }
    .rooms-off .pills { display: none; }
    /* Whole house / Rooms switch: the chosen one in white with a blue line under it */
    .picker { margin: 12px 0 0; border-radius: 24px; background: color-mix(in srgb, var(--ink) 7%, transparent); padding: 4px; transition: padding 200ms; }
    .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    .tab { position: relative; border: none; background: none; cursor: pointer; font: inherit; font-size: 15px; font-weight: 500; color: var(--sub); padding: 10px 0 12px; border-radius: 20px; -webkit-tap-highlight-color: transparent; transition: background-color 200ms, color 200ms; }
    .tab.on { background: color-mix(in srgb, var(--ink) 10%, transparent); }
    .tab.on { color: var(--ink); }
    .tab.on::after { content: ''; position: absolute; left: 38%; right: 38%; bottom: 4px; height: 3px; border-radius: 2px; background: rgb(var(--acc)); }
    .pills::-webkit-scrollbar { display: none; }
    .pill { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 19px; border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent); cursor: pointer;
      font: inherit; font-size: 14px; font-weight: 500; color: var(--ink); background: transparent;
      transition: background-color 200ms, color 200ms, transform 160ms cubic-bezier(.2,.8,.2,1); -webkit-tap-highlight-color: transparent; }
    .pill:active { transform: scale(0.94); }
    .pill ha-icon { --mdc-icon-size: 18px; opacity: .8; }
    .pill svg { width: 18px; height: 18px; fill: currentColor; opacity: .8; }
    .pill.on { background: rgb(var(--acc)); border-color: transparent; color: #fff; }
    .pill.on ha-icon, .pill.on svg { opacity: 1; }

    /* rooms as a list inside the picker: icon, name, a round check on the right */
    .pills { flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 2px; padding: 8px 4px 4px; }
    .pill { justify-content: flex-start; height: 52px; padding: 0 14px; border-radius: 18px; border: none; font-size: 15px; gap: 12px; text-align: left; }
    .pill .nm { flex: 1; }
    .pill .ck { flex: none; width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box; border: 2px solid color-mix(in srgb, var(--ink) 35%, transparent); display: grid; place-items: center; transition: background-color 200ms, border-color 200ms; }
    .pill .ck svg { width: 14px; height: 14px; fill: #fff; opacity: 0; transition: opacity 150ms; }
    .pill ha-icon { --mdc-icon-size: 20px; }
    .pill.on { background: rgba(var(--acc), 0.18); color: var(--ink); }
    .pill.on .ck { background: rgb(var(--acc)); border-color: rgb(var(--acc)); }
    .pill.on .ck svg { opacity: 1; }
    /* Clean and Dock stay in view just above the tab bar while the page scrolls */
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; position: fixed; z-index: 4; left: 0; right: 0; margin: 0 auto; max-width: 560px; box-sizing: border-box; padding: 0 16px;
      bottom: calc(max(6px, env(safe-area-inset-bottom, 0px) - 8px) + 66px); }
    /* (glass sheet layout) hidden while the sheet is pulled down; they slide up with the sheet */
    .actions { transition: transform 260ms cubic-bezier(.2,.8,.2,1), opacity 200ms; }
    .low .actions { transform: translateY(30px); opacity: 0; pointer-events: none; }
    .act.dock { background: color-mix(in srgb, var(--ink) 12%, #1d2127); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
    .act { height: 64px; border-radius: 22px; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 10px;
      font: inherit; font-size: 17px; font-weight: 500; color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent);
      transition: transform 160ms cubic-bezier(.2,.8,.2,1), background-color 200ms; -webkit-tap-highlight-color: transparent; }
    .act:active { transform: scale(0.95); }
    .act svg { width: 24px; height: 24px; fill: currentColor; }
    /* on its way home: the house turns into a spinner */
    .act .spin { display: none; width: 20px; height: 20px; margin: 2px; box-sizing: border-box; border-radius: 50%; border: 2.5px solid currentColor; border-right-color: transparent; animation: rb-spin .9s linear infinite; }
    .act.dock.going svg { display: none; }
    .act.dock.going .spin { display: block; }
    @keyframes rb-spin { to { transform: rotate(360deg); } }
    .act.go { background: rgb(var(--acc)); color: #fff; }
    /* disabled stays solid (it floats over the list), only greyer */
    .act:disabled { cursor: default; }
    .act.go:disabled { background: color-mix(in srgb, rgb(var(--acc)) 35%, #1d2127); color: rgba(255,255,255,.55); }
    .act.dock:disabled { color: var(--sub); }
    .actions::before { content: ''; position: absolute; left: 0; right: 0; top: -22px; bottom: -12px; z-index: -1; pointer-events: none;
      background: linear-gradient(to bottom, transparent, rgba(22, 25, 30, 0.85) 45%); }
    .sub { display: block; font-size: 12px; font-weight: 400; opacity: .8; margin-top: 1px; }
    .act .t { text-align: left; line-height: 1.15; }


    /* the mode bar (while running): what it is doing, tap to change it */
    .modebar { display: flex; align-items: center; gap: 12px; width: 100%; box-sizing: border-box; height: 52px; margin-top: 12px; padding: 0 16px; border: none; border-radius: 20px; cursor: pointer;
      font: inherit; font-size: 15px; color: var(--ink); text-align: left; background: color-mix(in srgb, var(--ink) 7%, transparent); -webkit-tap-highlight-color: transparent; transition: transform 160ms; }
    .modebar:active { transform: scale(0.98); }
    .modebar .ic { display: inline-flex; align-items: center; gap: 2px; color: var(--ink); flex: none; }
    .modebar .ic ha-icon { --mdc-icon-size: 22px; }
    .modebar .ic .plus { font-size: 16px; opacity: .7; margin: 0 1px; }
    .modebar .mt { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .modebar .mt b { font-weight: 500; }
    .modebar .mt span { color: var(--sub); }
    .modebar .chev { flex: none; color: var(--sub); font-size: 20px; line-height: 1; }
    /* settings panel (cog): floats above the tab bar, like the Clean/Dock row */
    .scrim { position: fixed; inset: 0; z-index: 8; background: rgba(0,0,0,.45); opacity: 0; pointer-events: none; transition: opacity 220ms; }
    .panel { position: fixed; z-index: 9; left: 0; right: 0; margin: 0 auto; max-width: 560px; box-sizing: border-box; width: calc(100% - 24px);
      bottom: calc(max(6px, env(safe-area-inset-bottom, 0px) - 8px) + 66px); padding: 16px 16px 18px; border-radius: 28px;
      background: rgba(30, 34, 40, 0.94); -webkit-backdrop-filter: blur(24px) saturate(1.4); backdrop-filter: blur(24px) saturate(1.4);
      box-shadow: 0 10px 40px rgba(0,0,0,.35); transform: translateY(24px); opacity: 0; pointer-events: none; transition: transform 260ms cubic-bezier(.2,.8,.2,1), opacity 200ms; }
    .open .scrim { opacity: 1; pointer-events: auto; }
    .open .panel { transform: none; opacity: 1; pointer-events: auto; }
    .ph { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .ph b { font-size: 18px; font-weight: 700; }
    .x { width: 34px; height: 34px; border-radius: 50%; border: none; background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--ink); font-size: 18px; cursor: pointer; }
    .sec { margin: 14px 0 8px; font-size: 13px; color: var(--sub); }
    .seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; }
    .opt { min-width: 0; padding: 0 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; height: 40px; border-radius: 14px; border: none; cursor: pointer; font: inherit; font-size: 13px; font-weight: 500;
      color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent); transition: background-color 200ms; -webkit-tap-highlight-color: transparent; }
    .opt.on { background: rgb(var(--acc)); color: #fff; }
    .row2 { display: flex; align-items: center; justify-content: space-between; height: 48px; margin-top: 6px; font-size: 15px; }
    .sw { width: 50px; height: 30px; border-radius: 15px; border: none; cursor: pointer; position: relative; background: color-mix(in srgb, var(--ink) 20%, transparent); transition: background-color 200ms; }
    .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; transition: transform 200ms; }
    .sw.on { background: rgb(var(--acc)); } .sw.on::after { transform: translateX(20px); }
    .wide { width: 100%; height: 46px; margin-top: 12px; border-radius: 16px; border: none; cursor: pointer; font: inherit; font-size: 15px; font-weight: 500; color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent); }
    .wide:active, .opt:active { transform: scale(.97); }
    .more { display: block; margin: 12px auto 0; border: none; background: none; color: var(--sub); font: inherit; font-size: 13px; cursor: pointer; text-decoration: underline; }

    .card:not(.p-dev) .g-dev, .card.p-dev .g-clean { display: none; }
    .g-dev .wide { margin-top: 4px; }
    .vol { width: 55%; accent-color: rgb(var(--acc)); }
    .mrow { display: flex; justify-content: space-between; height: 36px; align-items: center; font-size: 15px; }
    .mv { color: var(--sub); font-variant-numeric: tabular-nums; }

    .idle .map > img, .idle .map > .none { display: none !important; }
    /* the picture / map sits in its own frosted card, so it also looks right over a background picture */
    .map { margin: 6px 0 4px !important; border-radius: 28px; background: var(--np-cardnow, rgba(20, 24, 28, 0.5));
      -webkit-backdrop-filter: var(--np-scene-blur, blur(16px) saturate(1.5)); backdrop-filter: var(--np-scene-blur, blur(16px) saturate(1.5)); }
    @keyframes rb-led { 50% { opacity: .25; } }

    /* while it works: a big map to follow it, and no Full/Rooms choice (it cannot be changed mid-clean) */
    .map { cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .working .map { height: 380px; touch-action: none; }
    .working .map > img { height: 380px; width: auto; max-width: none; object-fit: fill; transition: transform 900ms cubic-bezier(.2,.8,.2,1), transform-origin 900ms ease; }
    .working .picker { display: none; }

    /* the map lies tilted like a floor plan on a table */


    .card.p-dev .g-clean, .card.p-dev .g-start, .card.p-dev .start { display: none; }
    .card:not(.p-start) .g-start, .card:not(.p-start) .start { display: none; }
    .card:not(.running) .modebar { display: none !important; }   /* idle: mode lives in the start panel; while running the bar opens suction + mode */
    .running .modebar { margin: 12px 0 0; }
    /* while running the panel also shows what it is cleaning, greyed out: that can't change mid-run */
    .card.running:not(.p-dev):not(.p-start) .g-start, .card.running:not(.p-dev):not(.p-start) .g-start .picker { display: block !important; }
    .running .g-start .tabs, .running .g-start .pills { pointer-events: none; }
    .running .g-start .tab:not(.on), .running .g-start .pill:not(.on) { opacity: .45; }
    .g-start .note { display: none; margin: 2px 4px 4px; font-size: 12px; color: var(--sub); }
    .running .g-start .note { display: block; }
    .pill .now { display: none; flex: none; font-size: 11px; font-weight: 600; color: rgb(var(--acc)); align-items: center; gap: 5px; }
    .pill.at .now { display: inline-flex; }
    .pill .now::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: rgb(var(--acc)); animation: vc-now 1.4s ease-in-out infinite; }
    @keyframes vc-now { 50% { opacity: .3; } }
    .panel { max-height: calc(100vh - 190px); overflow-y: auto; overscroll-behavior: contain; }
    .panel .picker { margin-top: 0; }
    .wide.start { background: rgb(var(--acc)); color: #fff; height: 52px; font-size: 16px; margin-top: 16px; }
    .wide.start:disabled { opacity: .45; }
    /* the picture is as big as the map */
    .idle .map { height: 440px !important; padding: 0 !important; display: flex; align-items: center; justify-content: center; }
    .working .map { height: 440px !important; }
    .working .map > img { height: 440px !important; }

    /* Clean and Dock sit right under the card, in the page */
    .actions { position: static !important; transform: none !important; opacity: 1 !important; pointer-events: auto !important; padding: 0 !important; margin: 14px 0 0 !important; max-width: none !important; }
    .actions::before { display: none; }
    .card { padding-bottom: 8px !important; }
    .idle .map { height: 400px !important; }
    .working .map, .working .map > img { height: 400px !important; }


    /* ---- hero (idle): stats, a big headline, suction, the robot seen from above peeking up from the bottom ---- */
    .hero { display: none; }
    .idle .hero { display: flex; flex-direction: column; position: absolute; inset: 0; padding: 20px 18px 0; box-sizing: border-box; }
    .idle .map { display: block !important; height: 440px !important; padding: 0 !important; overflow: hidden; }
    .idle:not(.running) .head .status { visibility: hidden; }   /* running without a map: the status stays in the head */
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .stat { display: flex; flex-direction: column; gap: 4px; padding: 10px 10px 10px 12px; border-radius: 18px; border: none; text-align: left; font: inherit; color: var(--ink);
      background: color-mix(in srgb, var(--ink) 7%, transparent); min-width: 0; -webkit-tap-highlight-color: transparent; }
    button.stat { cursor: pointer; }
    button.stat:active { transform: scale(.97); }
    .stat .lb { font-size: 11px; font-weight: 500; letter-spacing: .3px; color: var(--sub); text-transform: uppercase; }
    .stat .vl { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .stat svg { width: 15px; height: 15px; fill: currentColor; flex: none; opacity: .85; }
    .batt { position: relative; flex: none; width: 22px; height: 11px; border-radius: 3.5px; border: 1.5px solid currentColor; box-sizing: border-box; opacity: .9; }
    .batt::after { content: ''; position: absolute; right: -4px; top: 2.5px; width: 2px; height: 3px; border-radius: 0 1px 1px 0; background: currentColor; }
    .batt b { position: absolute; left: 1px; top: 1px; bottom: 1px; border-radius: 1.5px; background: #3ddc84; width: calc((100% - 2px) * var(--lvl, 1)); }
    .batt.low b { background: #ff6b5a; }
    .sd { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--sub); }
    .charging .sd { background: #3ddc84; animation: rb-led 2s ease-in-out infinite; }
    .full .sd { background: #3ddc84; }
    .fans { display: flex; gap: 4px; padding: 4px; border-radius: 22px; background: color-mix(in srgb, var(--ink) 7%, transparent); }
    .fan { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 9px 2px 8px; border: none; border-radius: 18px; background: none;
      color: var(--sub); font: inherit; font-size: 11.5px; font-weight: 500; cursor: pointer; transition: background-color 200ms, color 200ms; -webkit-tap-highlight-color: transparent; }
    .fan svg { width: 20px; height: 20px; fill: currentColor; }
    .fan.on { background: color-mix(in srgb, var(--ink) 14%, transparent); color: var(--ink); }
    .top { position: absolute; left: 50%; bottom: 0; width: 90%; max-width: 330px; aspect-ratio: 1; transform: translate(-50%, 50%); }
    .top .timg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 -6px 22px rgba(0,0,0,.35)); }
    .top .led { position: absolute; left: var(--led-x, 50%); top: var(--led-y, 18.5%); width: 9px; height: 9px; margin-left: -4.5px; margin-top: -4.5px; border-radius: 50%; border: 2px solid #3ddc84; box-sizing: border-box; opacity: 0; box-shadow: 0 0 8px #3ddc84; transition: opacity 400ms; }
    .charging .top .led { opacity: 1; animation: rb-led 2s ease-in-out infinite; }
    .full .top .led { opacity: 1; }
    .top.noled .led { display: none; }
    /* seen live: it backs out of its dock and drives straight up over the tiles, which fade, then the map comes in. Back
       home it comes down from the top over the map, the map fades and the tiles return. (translate on its own, so the
       layout's !important transform stays.) While it comes back the card keeps the map and lays the robot over it. */
    .leaving .top { animation: rb-leave 2.4s forwards; }
    .leaving .hero .stats { animation: rb-tiles-out 2.4s forwards; }
    .arriving .hero { display: flex; flex-direction: column; position: absolute; inset: 0; padding: 20px 18px 0; box-sizing: border-box; pointer-events: none; z-index: 1; }
    .arriving .hero .stats, .arriving .hero .fans { visibility: hidden; }
    .arriving .top { animation: rb-arrive 2.4s both; }
    .arriving .map > img { animation: rb-map-out 2.4s forwards; }
    .back .hero .stats { animation: rb-tiles-in .6s ease-out both; }
    .leaving .top .led, .arriving .top .led { opacity: 0 !important; animation: none !important; }
    @keyframes rb-leave { 0% { translate: 0 0; animation-timing-function: ease-out; } 12% { translate: 0 6%; animation-timing-function: ease-in; } 100% { translate: 0 -175%; } }
    @keyframes rb-arrive { 0% { translate: 0 -175%; animation-timing-function: ease-out; } 82% { translate: 0 5%; animation-timing-function: ease-in-out; } 100% { translate: 0 0; } }
    @keyframes rb-tiles-out { 0%, 48% { opacity: 1; transform: none; } 68%, 100% { opacity: 0; transform: translateY(-8px) scale(.97); } }
    @keyframes rb-tiles-in { from { opacity: 0; transform: translateY(-8px) scale(.97); } to { opacity: 1; transform: none; } }
    @keyframes rb-map-out { 0%, 70% { opacity: 1; } 100% { opacity: 0; } }
    /* tiles share the row; a tile without an entity is hidden */
    .stats { display: flex !important; } .stats > .stat { flex: 1 1 0; }

    /* hero: only the stats and the robot; suction lives in the start dialog */
    .idle .hero .fans { display: none; }
    .idle .map { height: 400px !important; }
    .top { transform: translate(-50%, 42%) !important; }
    /* the dialog's choices look like the suction bar: icon above the label, one rounded track */
    .panel .seg { display: flex; gap: 4px; padding: 4px; border-radius: 22px; background: color-mix(in srgb, var(--ink) 7%, transparent); flex-wrap: nowrap; }
    .panel .seg .opt { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; height: auto; padding: 9px 2px 8px; border: none; border-radius: 18px;
      background: none; color: var(--sub); font: inherit; font-size: 11.5px; font-weight: 500; white-space: nowrap; }
    .panel .seg .opt svg { width: 20px; height: 20px; fill: currentColor; }
    .panel .seg .opt.on { background: color-mix(in srgb, var(--ink) 14%, transparent); color: var(--ink); }

    /* Whole house / Rooms in the same style as suction and mode */
    .panel .tabs { gap: 4px; }
    .panel .tab { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 9px 2px 8px; border-radius: 18px; font-size: 11.5px; font-weight: 500; }
    .panel .tab svg { width: 20px; height: 20px; fill: currentColor; }
    .panel .tab.on { background: color-mix(in srgb, var(--ink) 14%, transparent); }
    .panel .tab.on::after { display: none; }

    /* robot panel tiles: same track; a switched-on tile is lit */
    .panel .tiles { display: grid; grid-template-columns: repeat(4, 1fr); }
    .panel .tiles > span { display: contents; }
    .panel .tiles .opt { white-space: normal; text-align: center; line-height: 1.15; padding: 10px 2px; }
    .panel .tiles .opt:active { transform: scale(.96); }

    /* robot panel: independent switches as separate tiles (each one on or off), and the bin as its own action */
    .toggles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .toggles > span { display: contents; }
    .tg { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px; border: none; border-radius: 20px; text-align: left; cursor: pointer;
      font: inherit; color: var(--ink); background: color-mix(in srgb, var(--ink) 7%, transparent); transition: background-color 200ms, transform 160ms; -webkit-tap-highlight-color: transparent; }
    .tg:active { transform: scale(.96); }
    .tg .ti { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; margin-bottom: 8px; background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--sub); transition: background-color 200ms, color 200ms; }
    .tg .ti svg { width: 19px; height: 19px; fill: currentColor; }
    .tg .tl { font-size: 13px; font-weight: 600; line-height: 1.15; }
    .tg .ts { font-size: 12px; color: var(--sub); }
    .tg .ts::after { content: 'Off'; }
    .tg.on { background: color-mix(in srgb, rgb(var(--acc)) 22%, transparent); }
    .tg.on .ti { background: rgb(var(--acc)); color: #fff; }
    .tg.on .ts::after { content: 'On'; }
    .wide.s-bin { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 10px; }
    .wide.s-bin svg { width: 18px; height: 18px; fill: currentColor; }
    .wide.s-bin.ask { background: rgba(255, 107, 90, 0.22); color: #ffb3a8; }

    /* the dialog stands apart: the page behind dims and blurs, the sheet itself is lighter with a fine edge */
    .scrim { background: rgba(8, 10, 14, .5); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
    .panel { background: rgba(44, 49, 58, 0.97); border: 0.5px solid rgba(255,255,255,.10);
      box-shadow: 0 -2px 0 rgba(255,255,255,.04) inset, 0 18px 60px rgba(0,0,0,.6), 0 2px 10px rgba(0,0,0,.3); }

    /* dialog: the same glass rim, light along the top edge */
    .panel { border-color: rgba(255,255,255,.08); box-shadow: inset 0 0.5px 0 rgba(255,255,255,.22), 0 0 14px rgba(255,255,255,.035), 0 18px 60px rgba(0,0,0,.6), 0 2px 10px rgba(0,0,0,.3); }
    /* the picker lives in the start dialog now: never hidden by the map state */
    .panel .picker { display: block !important; }

    /* liquid glass dialog: see-through with a strong blur, light caught along the inner edges (thickness), a soft
       specular sheen from the top left, a darker inner bottom edge */
    .panel { background: radial-gradient(130% 55% at 12% 0%, rgba(255,255,255,.12), rgba(255,255,255,0) 60%), radial-gradient(90% 40% at 100% 100%, rgba(255,255,255,.06), transparent 70%), rgba(52, 58, 70, 0.55);
      -webkit-backdrop-filter: blur(30px) saturate(1.8) brightness(1.05); backdrop-filter: blur(30px) saturate(1.8) brightness(1.05); border: none;
      box-shadow: inset 0 1px 1px rgba(255,255,255,.30), inset 1px 0 1px rgba(255,255,255,.08), inset -1px 0 1px rgba(255,255,255,.06), inset 0 -1px 1px rgba(0,0,0,.30),
        inset 0 0 22px rgba(255,255,255,.05), 0 18px 60px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.25); }
    /* light theme (the card's light attribute): light glass with dark ink; the map keeps a dark surface, like a screen,
       so the glowing floor plan (and a Roborock map picture) stays readable */
    :host([light]) .act.dock { background: color-mix(in srgb, var(--ink) 7%, rgba(255, 255, 255, 0.72)); }
    :host([light]) .act.go:disabled { background: color-mix(in srgb, rgb(var(--acc)) 35%, #e4e7ec); color: rgba(255,255,255,.85); }
    :host([light]) .actions::before { background: linear-gradient(to bottom, transparent, rgba(246, 247, 249, 0.85) 45%); }
    :host([light]) .scrim { background: rgba(20, 22, 28, .28); }
    :host([light]) .panel { background: radial-gradient(130% 55% at 12% 0%, rgba(255,255,255,.7), rgba(255,255,255,0) 60%), rgba(250, 250, 252, 0.84);
      box-shadow: inset 0 1px 1px rgba(255,255,255,.9), inset 0 -1px 1px rgba(0,0,0,.06), 0 18px 60px rgba(0,0,0,.22), 0 2px 10px rgba(0,0,0,.08); }
    :host([light]) .wide.s-bin.ask { background: rgba(211, 47, 47, 0.12); color: #b3261e; }
    :host([light]) .working .map { background: rgba(14, 20, 28, 0.9); }
    :host([light]) .arriving .map { animation: rb-dark-out 2.4s forwards; }   /* (the dark fades with the map as it comes home) */
    @keyframes rb-dark-out { 0%, 62% { background-color: rgba(14, 20, 28, 0.9); } 100% { background-color: var(--np-cardnow, rgba(255, 255, 255, 0.5)); } }
    :host([light]) .map { transition: background-color 600ms ease; }   /* (light tiles <-> dark map, softly) */
    button:focus-visible { outline: 2px solid rgb(var(--acc)); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `;
  class GlassVacuumCard extends HTMLElement {
    static getStubConfig(hass) {
      const ids = Object.keys((hass && hass.states) || {}).filter((e) => e.startsWith('vacuum.'));
      return { entity: ids[0] || 'vacuum.robot' };
    }
    setConfig(config) {
      if (!config || !config.entity) throw new Error('glass-vacuum-card: entity is required');
      this._c = Object.assign({}, config);
      this._c.rooms = (Array.isArray(config.rooms) ? config.rooms : []).filter((r) => r && typeof r === 'object');
      // vacuum.clean_area starts rooms by Home Assistant area: a room without one could be picked but never started
      this._c.rooms.forEach((r, i) => { if (!r.area) throw new Error('glass-vacuum-card: rooms[' + i + '] needs an `area` (a Home Assistant area id)'); });
      this._prefix = config.entity_prefix || String(config.entity).split('.').slice(1).join('.');
      this._sel = new Set();
      this._mode = 'full';
      this._job = ''; this._wasRunning = false;
      this._pic = null; this._goKey = null; this._ik = null; this._mt = null;
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      const rooms = this._c.rooms.map((r, i) => '<button class="pill room" data-i="' + i + '" type="button">' + (r.icon ? '<ha-icon icon="' + esc(r.icon) + '"></ha-icon>' : '') + '<span class="nm">' + esc(r.name || r.area || '') + '</span><span class="now">Now</span><span class="ck">' + svg(P.check) + '</span></button>').join('');
      this.shadowRoot.innerHTML = '<style>' + STYLE + '</style><ha-card class="card">' +
        '<div class="head"><button class="cog" type="button" aria-label="Settings">' + svg(P.gear) + '</button><div class="name"></div><div class="status"><span class="dot"></span><span class="st"></span><span class="bt"></span></div></div>' +
        '<div class="map empty"><div class="hero"><div class="stats">' + '<div class="stat s-bat"><span class="lb">Battery</span><span class="vl"><i class="batt"><b></b></i><span class="bv"></span></span></div>' + '<button class="stat s-binstat" type="button"><span class="lb">Bin</span><span class="vl"><svg viewBox="0 0 24 24"><path d="' + BIN_IC + '"/></svg><span class="nv"></span></span></button>' + '<div class="stat s-st"><span class="lb">Status</span><span class="vl"><span class="sd"></span><span class="sv"></span></span></div></div>' + '<div class="fans" role="radiogroup" aria-label="Suction"></div>' + '<div class="top"><img class="timg" alt=""><span class="led"></span></div></div><img alt="Map"><div class="none">No map yet</div></div>' +
        '<button class="modebar" type="button"><span class="ic"></span><span class="mt"></span><span class="chev">›</span></button>' +
        '<div class="picker"><div class="tabs" role="tablist"><button class="tab t-full" type="button" role="tab">' + svg(P.house) + 'Whole house</button><button class="tab t-rooms" type="button" role="tab"><svg viewBox="0 0 24 24"><path d="M3,11H11V3H3M5,5H9V9H5M13,21H21V13H13M15,15H19V19H15M3,21H11V13H3M5,15H9V19H5M13,3V11H21V3M19,9H15V5H19Z"/></svg>Rooms</button></div>' +
        '<div class="pills">' + rooms + '</div></div>' +
        '<div class="actions"><button class="act go" type="button"></button><button class="act dock" type="button">' + svg(P.dock) + '<i class="spin" aria-hidden="true"></i><span class="t">Dock<span class="sub dsub"></span></span></button></div>' +
        '<div class="scrim"></div><div class="panel" role="dialog" aria-label="Vacuum settings"><div class="ph"><b class="ptitle">Settings</b><button class="x" type="button" aria-label="Close">✕</button></div>' +
        '<div class="g-start"><div class="sec s-what">What to clean</div></div>' +
        '<div class="g-clean"><div class="sec s-fanh">Suction</div><div class="seg s-fan"></div>' +
        '<div class="sec s-modeh">Mode</div><div class="seg s-mode"></div></div>' +
        '<div class="g-dev">' +
        '<div class="toggles"><span class="r-auto"><button class="tg s-auto" type="button"><span class="ti"><svg viewBox="0 0 24 24"><path d="M12,4C14.1,4 16.1,4.8 17.6,6.3C20.7,9.4 20.7,14.5 17.6,17.6C15.8,19.5 13.3,20.2 10.9,19.9L11.4,17.9C13.1,18.1 14.9,17.5 16.2,16.2C18.5,13.9 18.5,10.1 16.2,7.7C15.1,6.6 13.5,6 12,6V10.6L7,5.6L12,0.6V4M6.3,17.6C3.7,15 3.3,11 5.1,7.9L6.6,9.4C5.5,11.6 5.9,14.4 7.8,16.2C8.3,16.7 8.9,17.1 9.6,17.4L9,19.4C8,19 7.1,18.4 6.3,17.6Z"/></svg></span><span class="tl">Auto-empty</span><span class="ts"></span></button></span><span class="r-dnd"><button class="tg s-dnd" type="button"><span class="ti"><svg viewBox="0 0 24 24"><path d="M17.75,4.09L15.22,6.03L16.13,9.09L13.5,7.28L10.87,9.09L11.78,6.03L9.25,4.09L12.44,4L13.5,1L14.56,4L17.75,4.09M21.25,11L19.61,12.25L20.2,14.23L18.5,13.06L16.8,14.23L17.39,12.25L15.75,11L17.81,10.95L18.5,9L19.19,10.95L21.25,11M18.97,15.95C19.8,15.87 20.69,17.05 20.16,17.8C19.84,18.25 19.5,18.67 19.08,19.07C15.17,23 8.84,23 4.94,19.07C1.03,15.17 1.03,8.83 4.94,4.93C5.34,4.53 5.76,4.17 6.21,3.85C6.96,3.32 8.14,4.21 8.06,5.04C7.79,7.9 8.75,10.87 10.95,13.06C13.14,15.26 16.1,16.22 18.97,15.95Z"/></svg></span><span class="tl">Do not disturb</span><span class="ts"></span></button></span><span class="r-lock"><button class="tg s-lock" type="button"><span class="ti"><svg viewBox="0 0 24 24"><path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z"/></svg></span><span class="tl">Child lock</span><span class="ts"></span></button></span></div>' +
        '<button class="wide s-bin" type="button"><svg viewBox="0 0 24 24"><path d="M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M9,8V17H11V8H9M13,8V17H15V8H13Z"/></svg>Empty bin now</button>' +
        '<div class="row2 r-vol"><span>Volume</span><input class="vol" type="range" min="0" max="100" step="1" aria-label="Volume"></div>' +
        '<div class="sec s-mainth">Maintenance</div><div class="maint"></div>' +
        '</div>' +
        '<button class="wide start" type="button"></button>' +
        '<button class="more" type="button">All settings</button></div>' +
        '</ha-card>';
      const $ = (s) => this.shadowRoot.querySelector(s);
      const hide = (el) => { if (el) el.style.setProperty('display', 'none', 'important'); };
      $('.g-start').appendChild($('.picker'));
      { const n = document.createElement('div'); n.className = 'note'; $('.g-start').appendChild(n); }
      // without rooms there is nothing to pick: only Whole house
      if (!this._c.rooms.length) { hide($('.picker')); hide($('.s-what')); hide($('.g-start .note')); }
      // the robot picture: your own image, or the built-in drawing (also the fallback when your image fails to load)
      const timg = $('.timg'), own = !!this._c.image;
      timg.onerror = () => { if (timg.src !== ROBOT_URL) { timg.src = ROBOT_URL; } };
      timg.src = own ? String(this._c.image) : ROBOT_URL;
      const led = this._c.led === false ? null : (this._c.led && typeof this._c.led === 'object') ? this._c.led : own ? null : ROBOT_LED;
      if (led) { $('.top').style.setProperty('--led-x', (+led.x || 50) + '%'); $('.top').style.setProperty('--led-y', (+led.y || 0) + '%'); }
      else $('.top').classList.add('noled');
      $('.t-full').addEventListener('click', () => { this._mode = 'full'; this._sel.clear(); this._render(); });
      $('.t-rooms').addEventListener('click', () => { this._mode = 'rooms'; this._render(); });
      this.shadowRoot.querySelectorAll('.room').forEach((b) => b.addEventListener('click', () => {
        const i = +b.dataset.i; if (this._sel.has(i)) this._sel.delete(i); else this._sel.add(i); this._render(); }));
      $('.go').addEventListener('click', () => { const st = this._hass && this._hass.states[this._c.entity], v = st ? st.state : '';
        if (v === 'cleaning' || v === 'paused') this._go(); else this._openP(true, 'start'); });
      $('.dock').addEventListener('click', () => this._call('vacuum', 'return_to_base', {}));
      // one panel, three kinds: 'start' (Clean), 'clean' (mode bar while running: suction + mode), 'dev' (cog: the robot itself)
      const openP = (o, kind) => { const card = $('.card'); if (kind) { card.classList.toggle('p-dev', kind === 'dev'); card.classList.toggle('p-start', kind === 'start'); $('.ptitle').textContent = kind === 'dev' ? 'Robot' : kind === 'start' ? 'Start cleaning' : 'Cleaning'; } card.classList.toggle('open', o); };
      this._openP = openP;
      $('.cog').addEventListener('click', () => openP(true, 'dev'));
      $('.s-binstat').addEventListener('click', (e) => { e.stopPropagation(); openP(true, 'dev'); });
      $('.fans').addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('.fan'); if (b) this._call('vacuum', 'set_fan_speed', { fan_speed: b.dataset.v }); });
      $('.start').addEventListener('click', () => { this._go(); openP(false); });
      // tap the picture to peek at the map (and tap again to follow the robot); it falls back by itself after a minute
      this._gestures($('.map'));
      $('.map').addEventListener('click', () => { if (this._moved) { this._moved = false; return; } if (this._arriveTill > Date.now()) return; const st = this._hass && this._hass.states[this._c.entity];
        if (st && ['cleaning', 'returning', 'paused'].includes(st.state)) return;
        if (!this._pic) return;   // no map: nothing to peek at
        this._peek = ((this._peek || 0) + 1) % 3; clearTimeout(this._peekT);
        if (this._peek) { this._loadMap(this._pic + (this._pic.includes('?') ? '&' : '?') + 't=' + Date.now()); this._peekT = setTimeout(() => { this._peek = 0; this._render(); this._zoomTo(); }, 60000); }
        this._render(); this._zoomTo(); });
      $('.modebar').addEventListener('click', () => openP(true, 'clean'));
      $('.scrim').addEventListener('click', () => openP(false));
      $('.x').addEventListener('click', () => openP(false));
      $('.more').addEventListener('click', () => { openP(false); this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: this._c.entity } })); });
      $('.s-fan').addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b) this._call('vacuum', 'set_fan_speed', { fan_speed: b.dataset.v }); });
      $('.s-mode').addEventListener('click', (e) => { const b = e.target.closest('.opt'), id = this._ent('mode'); if (b && id) this._svc('select', 'select_option', { entity_id: id, option: b.dataset.v }); });
      const toggle = (key) => { const id = this._ent(key); if (id) this._svc(id.split('.')[0] === 'input_boolean' ? 'input_boolean' : 'switch', 'toggle', { entity_id: id }); };
      $('.s-dnd').addEventListener('click', () => toggle('dnd'));
      $('.s-auto').addEventListener('click', () => toggle('auto_empty'));
      $('.s-lock').addEventListener('click', () => toggle('child_lock'));
      // empty the bin only after a second tap: the first one asks "Tap again to empty" for 4 seconds
      $('.s-bin').addEventListener('click', (e) => { e.stopPropagation(); const b = e.currentTarget, id = this._ent('dustbin'); if (!id) return;
        if (!b.classList.contains('ask')) { b.classList.add('ask'); b._t = b.lastChild.textContent; b.lastChild.textContent = 'Tap again to empty the bin'; clearTimeout(b._k);
          b._k = setTimeout(() => { b.classList.remove('ask'); b.lastChild.textContent = b._t; }, 4000); return; }
        clearTimeout(b._k); b.classList.remove('ask'); b.lastChild.textContent = 'Emptying…';
        const dd = id.split('.')[0];   // a button is pressed, a script or switch (Roborock S-series "Dust emptying") turned on
        this._svc(dd === 'script' || dd === 'switch' ? dd : 'button', dd === 'script' || dd === 'switch' ? 'turn_on' : 'press', { entity_id: id });
        b._k = setTimeout(() => { b.lastChild.textContent = b._t; }, 3000); });
      $('.vol').addEventListener('change', (e) => { const id = this._ent('volume'); if (id) this._svc(id.split('.')[0] === 'input_number' ? 'input_number' : 'number', 'set_value', { entity_id: id, value: +e.target.value }); });
      if (this._hass) this._render();
    }
    connectedCallback() {
      if (this._onScroll) return;
      let raf = 0;
      this._onScroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; this._lowCheck(); }); };
      window.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
      window.addEventListener('resize', this._onScroll);
      this._lowT = setInterval(() => this._lowCheck(), 700);
      this._lowCheck();
    }
    disconnectedCallback() {
      if (this._mapT) { clearInterval(this._mapT); this._mapT = null; }
      clearTimeout(this._peekT);
      // (a drive-off or drive-in in progress: stopped, so no timer renders this card while it is away)
      clearTimeout(this._leaveT); clearTimeout(this._arriveT); clearTimeout(this._backT); this._leaveTill = this._arriveTill = 0;
      this._idleWas = this._runWas = undefined;   // (back on screen later: no replay of what happened meanwhile)
      const c = this.shadowRoot && this.shadowRoot.querySelector('.card'); if (c) c.classList.remove('leaving', 'arriving', 'back');
      if (!this._onScroll) return;
      window.removeEventListener('scroll', this._onScroll, { capture: true });
      window.removeEventListener('resize', this._onScroll);
      clearInterval(this._lowT); this._onScroll = null;
    }
    // for the glass sheet layout: the card is "low" when it starts in the lower part of the screen (sheet pulled down)
    _lowCheck() {
      const card = this.shadowRoot && this.shadowRoot.querySelector('.card'); if (!card) return;
      const low = this.getBoundingClientRect().top > window.innerHeight * 0.45;
      if (card.classList.contains('low') !== low) card.classList.toggle('low', low);
    }
    set hass(h) { this._hass = h; this.toggleAttribute('light', lightAt(this, h)); if (this._c) this._render(); }
    // entity for an option: the configured id; else found on the vacuum's device; else the object-id suffix name
    // (with an explicit entity_prefix the suffix name is tried first). null when off or not in HA
    _ent(key) {
      const h = this._hass, v = this._c && this._c[key];
      if (!h || !h.states || v === false || v === null || v === 'none') return null;
      if (typeof v === 'string' && v) return h.states[v] ? v : null;
      if (v !== undefined || !DERIVE[key]) return null;
      const byName = () => { const id = DERIVE[key].d[0] + '.' + this._prefix + DERIVE[key].s; return h.states[id] ? id : null; };
      return this._c.entity_prefix ? byName() || this._find(key) : this._find(key) || byName();
    }
    // the other entities on the vacuum's device, from the entity registry (hass.entities); cached per registry update
    _siblings() {
      const h = this._hass, reg = h && h.entities, me = this._c.entity;
      if (!reg) return [];
      if (this._sib && this._sib.reg === reg && this._sib.me === me) return this._sib.list;
      const dev = reg[me] && reg[me].device_id;
      const list = !dev ? [] : Object.keys(reg).map((k) => reg[k])
        .filter((e) => e && e.device_id === dev && e.entity_id && e.entity_id !== me)
        .sort((a, b) => (a.entity_id < b.entity_id ? -1 : a.entity_id > b.entity_id ? 1 : 0));
      this._sib = { reg, me, list };
      return list;
    }
    // device lookup for one option: battery by device class, the rest by the Roborock translation keys; for the map
    // also any image (then camera) on the device, preferring the one named after the selected map (Roborock S-series
    // has one image per saved map)
    _find(key) {
      const h = this._hass, def = DERIVE[key], all = this._siblings();
      const sib = all.filter((e) => h.states[e.entity_id] && def.d.includes(e.entity_id.split('.')[0]));
      if (key === 'battery') { const b = sib.find((e) => (h.states[e.entity_id].attributes || {}).device_class === 'battery'); return b ? b.entity_id : null; }
      for (const k of def.k) { const e = sib.find((x) => x.translation_key === k); if (e) return e.entity_id; }
      if (key !== 'map' || !sib.length) return null;
      const se = all.find((x) => x.translation_key === 'selected_map'), cur = se && h.states[se.entity_id] && h.states[se.entity_id].state;
      const nm = (e) => String((h.states[e.entity_id].attributes || {}).friendly_name || e.name || '');
      const hit = cur && !NONE.includes(cur) && sib.find((e) => nm(e) === cur || nm(e).endsWith(' ' + cur));
      return (hit || sib.find((e) => e.entity_id.startsWith('image.')) || sib[0]).entity_id;
    }
    _maint() {
      const h = this._hass, m = this._c.maintenance;
      if (m === false || m === null) return [];
      if (Array.isArray(m)) return m.filter((x) => x && x.entity && h.states[x.entity]).map((x) => ({ name: x.name || x.entity, entity: x.entity, tail: '' }));
      const out = [];
      const sib = this._siblings().filter((e) => e.entity_id.startsWith('sensor.') && h.states[e.entity_id]);
      MAINT.forEach(([name, part, tk]) => {
        const found = () => { for (const [k, tail] of [[tk + '_time_left', ' left'], [tk + '_life', ' used']]) { const e = sib.find((x) => x.translation_key === k); if (e) return { entity: e.entity_id, tail }; } return null; };
        const named = () => { for (const kind of ['_time_left', '_time_used']) { const id = 'sensor.' + this._prefix + part + kind; if (h.states[id]) return { entity: id, tail: kind === '_time_left' ? ' left' : ' used' }; } return null; };
        const hit = this._c.entity_prefix ? named() || found() : found() || named();
        if (hit) out.push({ name, entity: hit.entity, tail: hit.tail });
      });
      return out;
    }
    _svc(domain, service, data) { if (this._hass) this._hass.callService(domain, service, data); }
    _call(domain, service, data) { this._svc(domain, service, Object.assign({ entity_id: this._c.entity }, data)); }
    _go() {
      if (!this._hass) return;
      const st = this._hass.states[this._c.entity]; const s = st ? st.state : '';
      if (s === 'cleaning') return this._call('vacuum', 'pause', {});
      if (s === 'paused') return this._call('vacuum', 'start', {});
      const areas = this._mode === 'rooms' ? [...this._sel].sort((a, b) => a - b).map((i) => this._c.rooms[i] && this._c.rooms[i].area).filter((a) => a) : [];
      if (this._mode === 'rooms' && !areas.length) return;
      // remember what was started, so the running panel can show it (on every device when a job helper is set)
      this._job = areas.length ? areas.join(',') : 'full';
      const jh = this._ent('job_helper');
      if (jh) this._svc('input_text', 'set_value', { entity_id: jh, value: this._job + '|' + Date.now() });
      if (areas.length) this._call('vacuum', 'clean_area', { cleaning_area_id: areas }); else this._call('vacuum', 'start', {});
      this._sel.clear(); this._render();
    }
    // load the map picture, turn it into the floor plan, show it (falls back to the picture as is)
    _loadMap(url) {
      const im = new Image();
      im.onload = () => {
        const out = this.shadowRoot && this.shadowRoot.querySelector('.map > img'); if (!out) return;
        let c = null;
        if (this._c.map_style !== 'image') { try { c = planFromMap(im, this._c.room_labels); } catch (e) { c = null; } }
        if (c) { try { out.src = c.toDataURL('image/png'); this._robotAt = c.robot || null; } catch (e) { out.src = url; this._robotAt = null; } }
        else { out.src = url; this._robotAt = null; }
        this._zoomTo();
      };
      im.onerror = () => {};
      im.src = url;
    }
    // follow mode: zoom in on the robot (while cleaning, or on the 2nd tap when idle)
    _zoomTo() {
      const im = this.shadowRoot && this.shadowRoot.querySelector('.map > img'); if (!im) return;
      const st = this._hass && this._hass.states[this._c.entity];
      const working = this.shadowRoot.querySelector('.card.working');
      if (!working) { im.style.transform = ''; this._v = null; return; }
      const follow = this._peek === 2 || (st && ['cleaning', 'returning'].includes(st.state) && !this._peek);
      // a swipe or pinch of yours wins for 20 seconds, then it follows the robot again
      if (this._v && this._v.manual > Date.now()) { this._applyV(im); return; }
      if (follow && this._robotAt) {
        const mp = im.parentElement, S = 2.4, px = im.offsetWidth * this._robotAt.x, py = im.offsetHeight * this._robotAt.y;
        this._v = { s: S, tx: mp.clientWidth / 2 - im.offsetLeft - px * S, ty: mp.clientHeight / 2 - im.offsetTop - py * S, manual: 0 };
      } else this._v = { s: 1, tx: 0, ty: 0, manual: 0 };
      this._applyV(im);
    }
    _applyV(im) { const v = this._v; im.style.transformOrigin = '0 0'; im.style.transform = 'translate(' + v.tx.toFixed(1) + 'px, ' + v.ty.toFixed(1) + 'px) scale(' + v.s.toFixed(3) + ')'; }
    // swipe to move through the map, pinch to zoom (only while the map is shown)
    _gestures(mp) {
      const pts = new Map(); let start = null; this._moved = false;
      const im = () => mp.querySelector(':scope > img');
      const snap = () => { const a = [...pts.values()]; const v = this._v || { s: 1, tx: 0, ty: 0 };
        start = { v: Object.assign({}, v), a: a.map((p) => ({ x: p.x, y: p.y })), d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0,
          m: a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } : { x: a[0].x, y: a[0].y } }; };
      mp.addEventListener('pointerdown', (e) => { if (!this.shadowRoot.querySelector('.card.working') || this._arriveTill > Date.now()) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { mp.setPointerCapture(e.pointerId); } catch (err) {} if (pts.size === 1) this._moved = false; snap();
        const i = im(); if (i) i.style.transition = 'none'; });
      mp.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId) || !start) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const a = [...pts.values()], r = mp.getBoundingClientRect(), i = im(); if (!i) return;
        const m = a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } : a[0];
        const k = a.length > 1 && start.d ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / start.d : 1;
        const s = Math.max(1, Math.min(5, start.v.s * k)), kk = s / start.v.s;
        const ox = start.m.x - r.left - i.offsetLeft, oy = start.m.y - r.top - i.offsetTop;   // gesture centre, image coords at scale 0
        const tx = ox - (ox - start.v.tx) * kk + (m.x - start.m.x), ty = oy - (oy - start.v.ty) * kk + (m.y - start.m.y);
        if (Math.abs(m.x - start.m.x) + Math.abs(m.y - start.m.y) > 6 || k !== 1) this._moved = true;
        this._v = { s, tx, ty, manual: Date.now() + 20000 }; this._applyV(i); });
      const end = (e) => { pts.delete(e.pointerId); if (pts.size) snap(); else { start = null; const i = im(); if (i) i.style.transition = ''; } };
      mp.addEventListener('pointerup', end); mp.addEventListener('pointercancel', end);
    }
    _num(id) { const s = id && this._hass.states[id]; const n = s ? parseFloat(s.state) : NaN; return isNaN(n) ? null : n; }
    _render() {
      const h = this._hass, c = this._c, root = this.shadowRoot; if (!h || !h.states || !root || !root.querySelector('.card')) return;
      const $ = (s) => root.querySelector(s);
      const show = (el, on) => { if (el) el.style.display = on ? '' : 'none'; };
      const card = $('.card');
      const st = h.states[c.entity]; const s = st ? st.state : 'unavailable';
      const attrs = (st && st.attributes) || {};
      const statusId = this._ent('status'), ss = statusId && h.states[statusId];
      const ssv = ss && !NONE.includes(ss.state) ? ss.state : '';
      const label = pretty(ssv || s);
      const busy = s === 'cleaning' || s === 'returning';
      const running = busy || s === 'paused';
      // remember the local job only for the run it started
      if (running) this._wasRunning = true; else if (this._wasRunning) { this._wasRunning = false; this._job = ''; }
      const mapId = this._ent('map'), m = mapId && h.states[mapId];
      const pic = m && !NONE.includes(m.state) ? m.attributes.entity_picture : null;
      if (!pic && this._peek) { this._peek = 0; clearTimeout(this._peekT); }
      // the map while it is busy, or when tapped to peek; without a map picture the tiles stay, also while it runs
      const idleNow = !this._peek && (!running || !pic);
      // seen live: the robot drives off (up, over the tiles) before the map comes in, and comes back from the top over
      // the map once it has docked; meanwhile the card keeps the layout it had
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const stopLeave = () => { clearTimeout(this._leaveT); this._leaveTill = 0; card.classList.remove('leaving'); };
      const stopArrive = () => { clearTimeout(this._arriveT); this._arriveTill = 0; card.classList.remove('arriving'); };
      if (this._idleWas === true && !idleNow && running && this._arriveTill > Date.now()) stopArrive();   // off again while coming back: straight to the map
      else if (this._idleWas === true && !idleNow && running && !calm) {
        stopArrive(); this._leaveTill = Date.now() + 2400; card.classList.add('leaving');
        this._leaveT = setTimeout(() => { stopLeave(); if (this.isConnected) this._render(); }, 2450);
      }
      const home = s === 'docked' || ssv === 'charging' || ssv === 'charging_complete';   // (not when it stops or gets stuck in a room)
      if (this._idleWas === false && idleNow && this._runWas && !running && home && pic && !calm) {
        stopLeave(); this._arriveTill = Date.now() + 2400; card.classList.add('arriving');
        this._arriveT = setTimeout(() => {
          stopArrive(); card.classList.add('back'); clearTimeout(this._backT);
          this._backT = setTimeout(() => card.classList.remove('back'), 700); if (this.isConnected) this._render();
        }, 2450);
      }
      this._idleWas = idleNow; this._runWas = running;
      const idle = (idleNow || this._leaveTill > Date.now()) && !(this._arriveTill > Date.now());
      card.classList.toggle('idle', idle);
      const batId = this._ent('battery');
      const bat = batId ? this._num(batId) : (typeof attrs.battery_level === 'number' ? attrs.battery_level : null);
      // charging: the detailed status says so; without a status sensor: docked and not full yet
      const chargingRaw = statusId ? ssv === 'charging' || ssv === 'charging_complete' : s === 'docked';
      const full = chargingRaw && bat != null && bat >= 100;
      const charging = chargingRaw && !full && (statusId ? ssv === 'charging' : bat != null);
      card.classList.toggle('charging', charging);
      card.classList.toggle('full', full);
      card.classList.toggle('busy', busy);
      card.classList.toggle('working', !idle);
      card.classList.toggle('running', running);
      if (!this._zq) { this._zq = true; requestAnimationFrame(() => { this._zq = false; this._zoomTo(); }); }
      if (!idle && !this._mapT) this._mapT = setInterval(() => { const im = this.shadowRoot && this.shadowRoot.querySelector('.map > img'); if (im && this._pic) this._loadMap(this._pic + (this._pic.includes('?') ? '&' : '?') + 't=' + Date.now()); }, 10000);
      if (idle && this._mapT) { clearInterval(this._mapT); this._mapT = null; }
      $('.name').textContent = c.name || attrs.friendly_name || 'Vacuum';
      const roomId = this._ent('current_room'), roomS = roomId && h.states[roomId];
      const room = roomS && !NONE.includes(roomS.state) ? roomS.state : '';
      const prog = this._num(this._ent('progress'));
      $('.st').textContent = full ? 'Fully charged' : label + (busy && room ? ' · ' + room : '') + (running && prog != null ? ' · ' + Math.round(prog) + '% done' : '');
      $('.bt').textContent = bat == null ? '' : '· ' + Math.round(bat) + '%';
      // hero tiles
      show($('.s-bat'), bat != null);
      const bl = bat == null ? 1 : Math.max(0, Math.min(1, bat / 100));
      $('.batt').style.setProperty('--lvl', bl.toFixed(2)); $('.batt').classList.toggle('low', bl < 0.2);
      $('.bv').textContent = bat == null ? '–' : Math.round(bat) + '%';
      const aeId = this._ent('auto_empty'), ae = aeId && h.states[aeId];
      show($('.s-binstat'), !!ae);
      $('.nv').textContent = ae ? (ae.state === 'on' ? 'Auto' : 'Manual') : '–';
      $('.sv').textContent = full ? 'Charged' : label;
      const LBL = { quiet: 'Quiet', balanced: 'Balanced', turbo: 'Turbo', max: 'Max', max_plus: 'Max+', off: 'Off', vac_and_mop: 'Both', vacuum: 'Vacuum', mop: 'Mop', customized: 'Custom' };
      const fans = (Array.isArray(attrs.fan_speed_list) ? attrs.fan_speed_list : []).filter((f) => f !== 'off'), fcur = attrs.fan_speed;
      const fk = fans.join('|') + '#' + fcur, fe = $('.fans');
      if (fe._k !== fk) { fe._k = fk; fe.innerHTML = fans.map((f) => '<button class="fan' + (f === fcur ? ' on' : '') + '" data-v="' + esc(f) + '" type="button" role="radio" aria-checked="' + (f === fcur) + '">' + (FAN_IC[f] ? '<svg viewBox="0 0 24 24"><path d="' + FAN_IC[f] + '"/></svg>' : '') + esc(LBL[f] || pretty(f)) + '</button>').join(''); }
      // settings panel
      const fill = (el, opts, cur) => { const k = opts.join('|') + '#' + cur; if (el._k === k) return; el._k = k;
        el.innerHTML = opts.map((o) => '<button class="opt' + (o === cur ? ' on' : '') + '" data-v="' + esc(o) + '" type="button">' + (FAN_IC[o] ? '<svg viewBox="0 0 24 24"><path d="' + FAN_IC[o] + '"/></svg>' : '') + esc(LBL[o] || pretty(o)) + '</button>').join(''); };
      fill($('.s-fan'), fans, fcur);
      show($('.s-fanh'), fans.length); show($('.s-fan'), fans.length);
      const modeId = this._ent('mode'), ms = modeId && h.states[modeId];
      const MO = ['vacuum', 'mop', 'vac_and_mop', 'customized'];
      const modeOpts = ((ms && Array.isArray(ms.attributes.options) && ms.attributes.options) || []).filter((o) => o !== 'customized').sort((a, b) => (MO.indexOf(a) + 1 || 99) - (MO.indexOf(b) + 1 || 99));
      fill($('.s-mode'), modeOpts, ms && ms.state);
      show($('.s-modeh'), modeOpts.length); show($('.s-mode'), modeOpts.length);
      // mode bar (while running): icons and text for the cleaning mode and suction; hidden when there is neither
      const mode = ms && !NONE.includes(ms.state) ? ms.state : '';
      const mb = $('.modebar');
      if (!fans.length && !modeOpts.length) mb.style.setProperty('display', 'none', 'important'); else mb.style.removeProperty('display');
      const icons = mode === 'mop' ? ['mdi:water-outline'] : mode === 'vac_and_mop' ? ['mdi:broom', 'mdi:water-outline'] : ['mdi:broom'];
      const ik = icons.join();
      if (this._ik !== ik) { this._ik = ik; $('.modebar .ic').innerHTML = icons.map((i) => '<ha-icon icon="' + i + '"></ha-icon>').join('<span class="plus">+</span>'); }
      const modeName = mode ? ({ vac_and_mop: 'Vacuum & mop', vacuum: 'Vacuum', mop: 'Mop', customized: 'Custom' }[mode] || pretty(mode)) : 'Suction';
      const fanName = fcur ? (LBL[fcur] || pretty(fcur)) : '';
      $('.modebar .mt').innerHTML = '<b>' + esc(modeName) + '</b>' + (fanName && mode !== 'mop' ? '<span> · ' + esc(fanName) + '</span>' : '');
      // robot panel
      const sw = (cls, row, key) => { const id = this._ent(key), e = id && h.states[id]; show($(row), !!e); $(cls).classList.toggle('on', !!(e && e.state === 'on')); };
      sw('.s-dnd', '.r-dnd', 'dnd'); sw('.s-auto', '.r-auto', 'auto_empty'); sw('.s-lock', '.r-lock', 'child_lock');
      show($('.s-bin'), !!this._ent('dustbin'));
      const volId = this._ent('volume'), vo = volId && h.states[volId]; show($('.r-vol'), !!vo);
      if (vo && root.activeElement !== $('.vol')) { $('.vol').min = vo.attributes.min != null ? vo.attributes.min : 0; $('.vol').max = vo.attributes.max != null ? vo.attributes.max : 100; $('.vol').value = parseFloat(vo.state) || 0; }
      const mlist = this._maint();
      const mt = mlist.map((x) => { const e = h.states[x.entity]; const v = e ? parseFloat(e.state) : NaN; const unit = (e && e.attributes.unit_of_measurement) || 'h';
        return '<div class="mrow"><span>' + esc(x.name) + '</span><span class="mv">' + (isNaN(v) ? '–' : Math.round(v) + ' ' + esc(unit) + x.tail) + '</span></div>'; }).join('');
      if (this._mt !== mt) { this._mt = mt; $('.maint').innerHTML = mt; }
      show($('.s-mainth'), mlist.length);
      // the map: the image entity's picture changes (new token) whenever the map updates
      $('.map').classList.toggle('empty', !pic);
      if (pic && pic !== this._pic) { this._pic = pic; this._loadMap(pic); }
      if (!pic) this._pic = null;
      // what to clean: your choice, or while running what was started (greyed, it can't change mid-run)
      let dMode = this._mode, dSel = this._sel;
      if (running) {
        const jh = this._ent('job_helper');
        let jv = jh ? String(h.states[jh].state || '').split('|')[0] : this._job;
        if (NONE.includes(jv)) jv = '';
        if (jv === 'full') { dMode = 'full'; dSel = new Set(c.rooms.map((r, i) => i)); }   // whole house: every room ticked
        else if (jv) { const a = jv.split(','); dMode = 'rooms'; dSel = new Set(c.rooms.map((r, i) => (a.includes(String(r.area)) ? i : -1)).filter((i) => i >= 0)); }
        else { dMode = 'rooms'; dSel = new Set(); }   // unknown (started elsewhere): only the room it is in shows "Now"
        $('.s-what').textContent = 'Cleaning now';
        $('.g-start .note').textContent = !jv && jh ? 'Started outside this dashboard. Rooms can\'t be changed while it cleans.' : 'Rooms can\'t be changed while it cleans.';
      } else $('.s-what').textContent = 'What to clean';
      const norm = (x) => String(x || '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
      card.classList.toggle('rooms-off', dMode !== 'rooms' && !running);   // while running the rooms always show (with the one it is in)
      $('.t-full').classList.toggle('on', dMode === 'full'); $('.t-rooms').classList.toggle('on', dMode === 'rooms');
      root.querySelectorAll('.room').forEach((b) => { const r = c.rooms[+b.dataset.i] || {};
        b.classList.toggle('on', dSel.has(+b.dataset.i));
        b.classList.toggle('at', running && !!room && (norm(room) === norm(r.name) || norm(room) === norm(r.area))); });
      const names = [...this._sel].sort((a, b) => a - b).map((i) => (c.rooms[i] && (c.rooms[i].name || c.rooms[i].area)) || '');
      const go = $('.go');
      const sel = this._mode === 'rooms' ? (names.length === 1 ? names[0] : names.length ? names.length + ' rooms' : '') : 'Whole house';
      const sb = $('.start'); if (sb) { sb.textContent = sel ? 'Start · ' + sel : 'Pick rooms'; sb.disabled = !sel; }
      const what = s === 'cleaning' ? ['Pause', P.pause, 'Cleaning'] : s === 'paused' ? ['Resume', P.play, 'Paused'] : ['Clean', P.play, 'Choose & start'];
      const key = what.join('|');
      if (key !== this._goKey) { this._goKey = key; go.innerHTML = svg(what[1]) + '<span class="t">' + what[0] + '<span class="sub">' + what[2] + '</span></span>'; }
      go.disabled = s === 'unavailable';
      $('.dsub').textContent = s === 'docked' ? 'Docked' : s === 'returning' ? 'On its way' : 'Go home';
      $('.dock').disabled = s === 'docked' || s === 'unavailable';
      $('.dock').classList.toggle('going', s === 'returning');
    }
    getCardSize() { return 9; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }
  }
  customElements.define('glass-vacuum-card', GlassVacuumCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'glass-vacuum-card', name: 'Glass Vacuum Card', description: 'Robot vacuum card in the style of the Roborock app: status, battery, live map, room cleaning, clean and dock.', preview: false });
})();
