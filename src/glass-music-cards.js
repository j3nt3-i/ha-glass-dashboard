/*
 * glass-music-cards.js — three Lovelace cards for Google Cast speakers (optionally with Spotify through Spotcast).
 *
 *   custom:glass-music-group-card   A Sonos-style card for a group of speakers that play together: the speaker names,
 *                                   artwork, title and artist, play/pause and ONE volume slider for the group. Moving
 *                                   the group slider moves every playing speaker by the same amount, so their
 *                                   differences stay. Tap the card (or the speaker button) for a sheet with a volume
 *                                   slider per speaker and a tick per speaker to move the music to another speaker or
 *                                   Cast group.
 *   custom:glass-music-shelf-card   A swipeable shelf of big covers (playlists, radio streams, anything). Tap one and a
 *                                   "Where should it play?" sheet opens: tick speakers (or a preset), then Play.
 *   custom:glass-music-mini-player  A small "now playing" bar fixed at the bottom of the screen. Tap it for a
 *                                   full-screen player; swipe it up for an overview with a group card per group of
 *                                   speakers that plays. Hidden while nothing plays.
 *
 * Full documentation: docs/glass-music-cards.md. All options with their defaults:
 *
 * SHARED OPTIONS (any of the three cards)
 *   speakers        []      Every Cast speaker in the house. Each item is an entity id, or
 *                           { entity, name, icon }. name defaults to the entity's friendly_name; icon is
 *                           'speaker' (default), 'display', an mdi:/hass: icon or an SVG path.
 *   groups          []      Cast speaker groups (made in the Google Home app): { entity, name, members: [entity...] }.
 *                           Used to play on, or move music to, a combination of speakers. Without groups only single
 *                           speakers (and presets that resolve to one speaker) can be picked.
 *   spotify         none    The Spotify integration's media_player. Optional: lights up shelf items with
 *                           match_playlist and lets music be moved via Spotify Connect when Spotcast is missing.
 *   presets         auto    Shelf picker shortcuts: { name, subtitle, icon, speakers: [entity...] }. icon is
 *                           'downstairs', 'upstairs', 'house' (default), an mdi: icon or an SVG path. Default: one
 *                           "Everywhere" preset with all speakers when there are 2 or more and a Cast group holds them
 *                           all. presets: [] hides them.
 *
 *   These keys only need to be written ONCE. A card without them uses, in this order: its own config, then
 *   window.glassMusic (an object you can set in a small resource file, see the docs), then the value from another
 *   glass music card that is on the page (the most recently loaded one wins, so keep copies identical). Previews in the
 *   card picker and card editor never share, and a removed card stops sharing.
 *
 * glass-music-group-card
 *   entities        all speakers   The speakers this card is about (entity ids). The card shows the ones that play.
 *   name            none           A fixed title. Default: the names of the speakers that play (or of all of them).
 *   group           none           media_player used for play/pause while it plays (e.g. the Cast group that holds
 *                                  exactly these speakers). Default: the first speaker that plays.
 *   items           []             Same as the shelf's items; only used to restart a stream on other speakers when
 *                                  music is moved (shelf cards on the same view are found by themselves).
 *
 * glass-music-shelf-card
 *   items           (required)     The covers. Each item:
 *     name          (required)     Title under the cover.
 *     key           name           Id written to the pending helper and passed to scripts.
 *     subtitle      none           Grey line under the title.
 *     image         none           Cover image URL. Without it the cover is color + icon.
 *     color         '#5c6bc0'      Cover color when there is no image.
 *     icon          music note     mdi: icon or SVG path, shown when there is no image.
 *     target        none           Like the shelf's target, for this item only.
 *     How it plays (the first one that is set wins; an item without any uses the shelf's script, or is hidden):
 *     media_content_id + media_content_type ('music') + extra   media_player.play_media on the chosen speaker/group.
 *                                  Without extra, Cast metadata (title = name, artist = subtitle, image) is sent;
 *                                  metadata: false turns that off; live: true marks the stream as live (radio).
 *     spotify_uri                  spotcast.play_media on the chosen speaker/group (needs Spotcast; hidden without it).
 *     script + data                Calls the script with data plus { key, target, mode }. Hidden if it doesn't exist.
 *     Playing indicator (optional):
 *     match_title   none           Lit while a speaker plays media whose media_title equals this.
 *     match_playlist none          Lit while the spotify entity plays the playlist with this name (needs spotify).
 *                                  Items with media_content_id also light up when a speaker plays that exact id.
 *   script          none           Default script for items without their own way to play.
 *   target          none           Always play on this media_player: no "where" sheet.
 *   ask_when_busy   true           When other speakers already play, ask "Stop that and play here" or "Play both".
 *   pending         none           input_text helper (max 255). Optional: mirrors the open sheet (value = item key) so
 *                                  it shows on every open dashboard and automations can see what was tapped.
 *   pending_target  none           input_text helper (max 255). Optional: mirrors the "already playing" question
 *                                  (value = the chosen target); an automation can also set it (with pending, in either
 *                                  order) to ask the question.
 *
 * glass-music-mini-player
 *   bottom_offset   16             Distance in px between the bar and the bottom of the screen. When the glass sheet
 *                                  layout's bottom tab bar (glass-sheet.js) is found, the bar sits on top of it instead.
 *
 * CSS variables: --glass-music-sheet-bottom (bottom of the sheets; default 66px above the safe area, which leaves room
 * for a bottom tab bar).
 */
(() => {
  const ACT = ['playing', 'paused', 'buffering'];
  // a light theme (dark text on the page): read from the theme's text colour where the card sits (glass-sheet sets it
  // per surface), else from Home Assistant's dark-mode flag
  const lightAt = (el, h) => {
    const m = el.isConnected && /^\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(getComputedStyle(el).getPropertyValue('--rgb-primary-text-color'));
    if (m) return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128;
    const t = h && h.themes; return !!(t && t.darkMode === false);
  };
  const P = {
    play: 'M8,5.14V19.14L19,12.14L8,5.14Z',
    pause: 'M14,19H18V5H14M6,19H10V5H6V19Z',
    vol: 'M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z',
    note: 'M21,3V15.5A3.5,3.5 0 0,1 17.5,19A3.5,3.5 0 0,1 14,15.5A3.5,3.5 0 0,1 17.5,12C18.04,12 18.55,12.12 19,12.34V6.47L9,8.6V17.5A3.5,3.5 0 0,1 5.5,21A3.5,3.5 0 0,1 2,17.5A3.5,3.5 0 0,1 5.5,14C6.04,14 6.55,14.12 7,14.34V6L21,3Z',
  };
  const SPK = '<svg class="so" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.75" width="12" height="18.5" rx="3.2"/><circle cx="12" cy="14.6" r="3.4"/><circle cx="12" cy="7.4" r="1.15"/></svg>';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(d) + '"/></svg>';
  // an icon from config: 'mdi:…' (any prefix:name) becomes <ha-icon>, an SVG path is drawn, anything else = the fallback path
  const icon = (v, fallback) => {
    if (typeof v === 'string' && /^[a-z0-9_-]+:[a-z0-9_-]+$/i.test(v.trim())) return '<ha-icon icon="' + esc(v.trim()) + '"></ha-icon>';
    if (typeof v === 'string' && /^\s*[Mm][\s\d.,-]/.test(v)) return svg(v);
    return svg(fallback);
  };

  // ---- small Home Assistant helpers that never throw ----
  const st = (h, e) => (h && h.states && typeof e === 'string' && h.states[e]) || null;
  const attrs = (h, e) => { const s = st(h, e); return (s && s.attributes) || {}; };
  const isAct = (h, e) => { const s = st(h, e); return !!s && ACT.includes(s.state); };
  const isOk = (h, e) => { const s = st(h, e); return !!s && s.state !== 'unavailable'; };
  // does a service exist? When hass doesn't tell (no services list), assume it does
  const hasSvc = (h, d, s) => !h || !h.services || !!(h.services[d] && h.services[d][s]);
  const call = (h, domain, service, data) => {
    if (!h || typeof h.callService !== 'function') return;
    try {
      const p = h.callService(domain, service, data);
      if (p && typeof p.catch === 'function') p.catch((e) => console.warn('glass-music: ' + domain + '.' + service + ' failed', (e && e.message) || e));
    } catch (e) { console.warn('glass-music: ' + domain + '.' + service + ' failed', e); }
  };
  const safe = (fn) => { try { fn(); } catch (e) { console.warn('glass-music:', e); } };

  // ---- shared config: own card config > window.glassMusic > another glass music card on the page ----
  // Only cards that are really on the dashboard share their config: previews in the card picker and the card editor
  // don't, and a card that is removed (or loses the key) stops sharing.
  const SHARED = ['speakers', 'groups', 'spotify', 'presets'];
  const REG = { items: new Map(), cfg: new Map() };
  const PREVIEW = ['hui-card-preview', 'hui-card-picker', 'hui-dialog-edit-card', 'hui-dialog-create-card', 'hui-card-element-editor'];
  const inPreview = (el) => { for (let n = el; n; n = n.parentNode || n.host) if (n.localName && PREVIEW.includes(n.localName)) return true; return false; };
  const share = (el) => {
    REG.cfg.delete(el);   // re-added at the end: the most recently (re)configured card wins
    const c = el._c;
    if (c && !c.__internal && el.isConnected && !inPreview(el) && SHARED.some((k) => c[k] != null)) REG.cfg.set(el, c);
  };
  const unshare = (el) => { REG.cfg.delete(el); };
  const fromReg = (k) => { const live = [...REG.cfg.values()]; for (let i = live.length - 1; i >= 0; i--) if (live[i][k] != null) return live[i][k]; return undefined; };
  const glob = () => (window.glassMusic && typeof window.glassMusic === 'object' ? window.glassMusic : {});
  const pick = (c, k) => (c && c[k] != null ? c[k] : glob()[k] != null ? glob()[k] : fromReg(k));
  const sharedOf = (c) => { const o = { __internal: true }; SHARED.forEach((k) => { const v = pick(c, k); if (v != null) o[k] = v; }); return o; };

  const normSpeakers = (v) => (Array.isArray(v) ? v : []).map((s) => (typeof s === 'string' ? { entity: s }
    : s && typeof s === 'object' && typeof s.entity === 'string' ? s : null)).filter(Boolean);
  const normGroups = (v) => (Array.isArray(v) ? v : []).filter((g) => g && typeof g === 'object' && typeof g.entity === 'string' && Array.isArray(g.members))
    .map((g) => ({ entity: g.entity, name: g.name, members: g.members.filter((m) => typeof m === 'string') })).filter((g) => g.members.length);
  const idsOf = (v) => (Array.isArray(v) ? v : []).map((s) => (typeof s === 'string' ? s : s && typeof s.entity === 'string' ? s.entity : null)).filter(Boolean);

  // everything the cards need to know about the speakers, for one config and one hass
  const sysFor = (c, h) => {
    const speakers = normSpeakers(pick(c, 'speakers')), groups = normGroups(pick(c, 'groups'));
    const sp = pick(c, 'spotify'), spotify = typeof sp === 'string' && sp ? sp : null;
    const name = (e) => {
      const s = speakers.find((x) => x.entity === e); if (s && s.name) return String(s.name);
      const g = groups.find((x) => x.entity === e); if (g && g.name) return String(g.name);
      return attrs(h, e).friendly_name || e;
    };
    const bySize = [...groups].sort((x, y) => x.members.length - y.members.length);
    // a set of speakers -> the Cast entity that plays exactly those (one speaker, or a speaker group).
    // No exact group: the smallest group that holds them all (exact: false), so the caller can say so.
    const targetFor = (set) => {
      const a = [...set]; if (!a.length) return null;
      if (a.length === 1) return { entity: a[0], exact: true, name: name(a[0]) };
      const ex = bySize.find((g) => g.members.length === a.length && a.every((e) => g.members.includes(e)));
      if (ex) return { entity: ex.entity, exact: true, name: name(ex.entity), members: ex.members };
      const sup = bySize.find((g) => a.every((e) => g.members.includes(e)));
      return sup ? { entity: sup.entity, exact: false, name: name(sup.entity), members: sup.members } : null;
    };
    const membersOf = (e) => { const g = groups.find((x) => x.entity === e); return g ? g.members : [e]; };
    return { speakers, ids: speakers.map((s) => s.entity), groups, spotify, name, targetFor, membersOf };
  };

  // ---- items: how a shelf item plays ----
  const normItems = (c) => (Array.isArray(c && c.items) ? c.items : []).filter((it) => it && typeof it === 'object' && it.name != null).map((it) => {
    const o = Object.assign({}, it, { key: String(it.key != null ? it.key : it.name), name: String(it.name) });
    if (!o.media_content_id && !o.spotify_uri && !o.script && c.script) o.script = c.script;
    return o;
  });
  const allItems = (c) => { const out = normItems(c); const g = glob(); if (Array.isArray(g.items)) out.push(...normItems(g)); REG.items.forEach((v) => out.push(...v)); return out; };
  const scriptName = (s) => String(s).replace(/^script\./, '');
  const playable = (h, it) => {
    if (it.media_content_id) return true;
    if (it.spotify_uri) return hasSvc(h, 'spotcast', 'play_media');
    if (it.script) return hasSvc(h, 'script', scriptName(it.script));
    return false;
  };
  const castMeta = (it) => {
    const m = { metadataType: 3, title: it.name, artist: it.subtitle || it.name };
    if (it.image) m.images = [{ url: it.image }];
    const x = { metadata: m }; if (it.live) x.stream_type = 'LIVE'; return x;
  };
  const playItem = (h, it, target, mode) => {
    if (!h || !it || !target) return false;
    if (it.media_content_id) {
      const d = { entity_id: target, media_content_id: it.media_content_id, media_content_type: it.media_content_type || 'music' };
      const extra = it.extra && typeof it.extra === 'object' ? it.extra : it.metadata === false ? null : castMeta(it);
      if (extra) d.extra = extra;
      call(h, 'media_player', 'play_media', d); return true;
    }
    if (it.spotify_uri) {
      if (!hasSvc(h, 'spotcast', 'play_media')) return false;
      call(h, 'spotcast', 'play_media', { media_player: { entity_id: target }, spotify_uri: it.spotify_uri }); return true;
    }
    if (it.script) {
      call(h, 'script', scriptName(it.script), Object.assign({}, it.data && typeof it.data === 'object' ? it.data : {}, { key: it.key, target, mode: mode || 'play' }));
      return true;
    }
    return false;
  };
  // the item that is playing on a speaker (to restart it elsewhere)
  const itemFor = (items, a) => items.find((it) => (it.match_title && it.match_title === a.media_title) ||
    (it.media_content_id && (it.media_content_id === a.media_content_id || (it.metadata !== false && !it.extra && it.name === a.media_title))));

  // speakers for a card picked from the card picker: none when a shared config already has them (the card then uses
  // that), otherwise up to 3 Cast media players (the entity registry says which; without it: players with a volume,
  // Spotify left out, ones that report a Cast app first)
  const stubSpeakers = (h) => {
    if (normSpeakers(pick({}, 'speakers')).length) return [];
    const all = Object.keys((h && h.states) || {}).filter((e) => e.startsWith('media_player.'));
    const reg = h && h.entities && typeof h.entities === 'object' ? h.entities : null;
    const cast = reg ? all.filter((e) => reg[e] && reg[e].platform === 'cast') : [];
    if (cast.length) return cast.slice(0, 3);
    const castLike = (e) => { const a = attrs(h, e); return a.app_id != null || a.app_name != null; };
    return all.filter((e) => typeof attrs(h, e).volume_level === 'number' && !/spotify/i.test(e + ' ' + (attrs(h, e).friendly_name || '')))
      .sort((x, y) => castLike(y) - castLike(x)).slice(0, 3);
  };
  const stubWith = (h, o) => { const s = stubSpeakers(h); return s.length ? Object.assign({ speakers: s }, o) : Object.assign({}, o); };

  const STYLE = `
    :host { display: block; }
    .card { cursor: pointer; -webkit-tap-highlight-color: transparent; position: relative; border-radius: 24px; padding: 18px 18px 16px; color: #fff; overflow: hidden;
      background: rgba(var(--rgb-primary-text-color, 232,234,237), 0.07); transition: background-color 300ms; }
    .card.live { background: color-mix(in srgb, var(--tint, #5c6bc0) 26%, rgba(40, 44, 52, 0.55)); }
    .wrap.bare .card { display: none; }
    .card.live.tinted { background: color-mix(in srgb, var(--tint) 78%, rgba(30, 33, 40, 0.6)); }
    .card.tinted input[type=range]::-webkit-slider-runnable-track { background: linear-gradient(to right, rgba(255,255,255,.88) var(--p), rgba(255,255,255,.16) var(--p)); }
    .card.tinted input[type=range]::-moz-range-track { background: linear-gradient(to right, rgba(255,255,255,.88) var(--p), rgba(255,255,255,.16) var(--p)); }
    .card.tinted input[type=range]::-webkit-slider-thumb { background: rgba(20,22,28,.55); }
    .card.tinted .trk.hi .bub { color: rgba(20,22,28,.8); text-shadow: none; }
    .sq { position: relative; }
    .badge { position: absolute; top: 3px; right: 3px; min-width: 16px; height: 16px; padding: 0 4px; box-sizing: border-box; border-radius: 8px; background: #fff; color: #1d2127;
      font-size: 11px; font-weight: 700; line-height: 16px; text-align: center; font-variant-numeric: tabular-nums; }
    .badge:empty { display: none; }
    .names { font-size: 18px; font-weight: 700; line-height: 1.3; margin: 0 0 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row { display: flex; align-items: center; gap: 14px; }
    .art { width: 52px; height: 52px; border-radius: 9px; flex: none; background: rgba(255,255,255,.08) center/cover no-repeat; display: grid; place-items: center; }
    .art svg { width: 28px; height: 28px; fill: rgba(255,255,255,.55); }
    .art.has svg { display: none; }
    .txt { flex: 1; min-width: 0; }
    .t1 { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .t2 { font-size: 14px; color: rgba(255,255,255,.62); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
    button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
    .pp { width: 52px; height: 52px; border-radius: 50%; border: none; cursor: pointer; flex: none; display: grid; place-items: center; padding: 0; color: #fff;
      background: color-mix(in srgb, var(--primary-text-color, #f1f1f1) 9%, transparent); transition: transform 160ms cubic-bezier(.2,.8,.2,1), background-color 200ms; touch-action: manipulation; }
    .pp svg { width: 22px; height: 22px; fill: #fff; }
    .pp:active { transform: scale(.88); background: color-mix(in srgb, var(--primary-text-color, #f1f1f1) 16%, transparent); }
    .card:active:not(:has(.pp:active, .vol:active)) { transform: scale(.99); }
    .card { transition: background-color 300ms, transform 160ms; }
    .vol { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
    .vol > svg { display: none; }
    .num { width: 34px; text-align: right; font-size: 15px; color: rgba(255,255,255,.7); font-variant-numeric: tabular-nums; flex: none; }
    input[type=range] { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: var(--h, 42px); background: none; margin: 0; cursor: pointer; --p: 50%; touch-action: pan-y; }
    input[type=range]::-webkit-slider-runnable-track { height: var(--h, 42px); border-radius: 12px;
      background: linear-gradient(to right, rgb(var(--rgb-indigo, 63, 81, 181)) var(--p), rgba(var(--rgb-indigo, 63, 81, 181), 0.2) var(--p)); }
    input[type=range]::-moz-range-track { height: var(--h, 42px); border-radius: 12px;
      background: linear-gradient(to right, rgb(var(--rgb-indigo, 63, 81, 181)) var(--p), rgba(var(--rgb-indigo, 63, 81, 181), 0.2) var(--p)); }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 6px; height: calc(var(--h, 42px) * .42); margin-top: calc(var(--h, 42px) * .29);
      border-radius: 3px; background: #fff; box-shadow: 0 0 0 4px transparent; transform: translateX(-9px); }
    input[type=range]::-moz-range-thumb { width: 6px; height: 16px; border: 0; border-radius: 3px; background: #fff; transform: translateX(-9px); }
    input[type=range]:disabled { opacity: .5; }
    .scrim { position: fixed; inset: 0; z-index: 30; background: rgba(8, 10, 14, .5); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); opacity: 0; pointer-events: none; transition: opacity 200ms; }
    .sheet { position: fixed; z-index: 31; left: 0; right: 0; margin: 0 auto; width: calc(100% - 24px); max-width: 560px; box-sizing: border-box;
      bottom: var(--glass-music-sheet-bottom, calc(max(6px, env(safe-area-inset-bottom, 0px) - 8px) + 66px)); padding: 18px 18px 14px; border-radius: 28px; color: rgb(var(--gi));
      background: rgba(52, 58, 70, 0.9); -webkit-backdrop-filter: blur(30px) saturate(1.8); backdrop-filter: blur(30px) saturate(1.8);
      box-shadow: inset 0 1px 1px rgba(var(--gi),.22), 0 18px 60px rgba(0,0,0,.55); transform: translateY(24px); opacity: 0; pointer-events: none;
      transition: transform 260ms cubic-bezier(.2,.8,.2,1), opacity 200ms; max-height: calc(100vh - 190px); overflow-y: auto; }
    .open .scrim { opacity: 1; pointer-events: auto; }
    .open .sheet { transform: none; opacity: 1; pointer-events: auto; }
    .sh { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .sh b { font-size: 18px; font-weight: 600; }
    .x { width: 34px; height: 34px; border-radius: 50%; border: none; background: rgba(var(--gi),.12); cursor: pointer; font-size: 16px; }
    .one { padding: 10px 0 4px; }
    .one + .one { border-top: 0.5px solid rgba(var(--gi),.08); }
    .on { font-size: 15px; font-weight: 600; display: flex; justify-content: space-between; }
    .one .vol { margin-top: 6px; --h: 36px; }
    .one.grp { padding-bottom: 12px; border-bottom: 0.5px solid rgba(var(--gi),.14); margin-bottom: 2px; }
    .one.grp + .one { border-top: none; }
    .one.grp .vol { --h: 42px; }
    .one.off .on { color: rgba(var(--gi),.7); }
    .one .on[data-sw] { cursor: pointer; align-items: center; min-height: 32px; }
    .ck { width: 26px; height: 26px; border-radius: 50%; border: 2px solid rgba(var(--gi),.35); box-sizing: border-box; flex: none; display: grid; place-items: center;
      padding: 0; background: none; cursor: pointer; transition: background-color 160ms, border-color 160ms, transform 120ms; -webkit-tap-highlight-color: transparent; }
    .ck.is { background: rgb(var(--gi)); border-color: rgb(var(--gi)); }
    .ck.is::after { content: ''; width: 6px; height: 11px; border: solid rgb(var(--gk)); border-width: 0 2.5px 2.5px 0; transform: translateY(-1px) rotate(45deg); }
    .on[data-sw]:active .ck { transform: scale(.9); }
    .sheet .trk .bub { opacity: 1; font-size: 14px; }
    .note { margin-top: 10px; font-size: 13px; color: rgba(var(--gi),.7); }
    .empty { font-size: 14px; color: rgba(var(--gi),.62); padding: 8px 0; }

    /* light theme (the card's light attribute): a light glass sheet with dark ink */
    .sheet { --gi: 255,255,255; --gk: 29,33,39; }
    :host([light]) .sheet { --gi: 29,33,39; --gk: 255,255,255; background: rgba(250, 250, 252, 0.92); box-shadow: inset 0 1px 1px rgba(255,255,255,.8), 0 18px 60px rgba(0,0,0,.22); }
    :host([light]) .scrim { background: rgba(20, 22, 28, .28); }
    /* light theme: an idle card on the page takes the theme's text colours (playing, it is tinted and stays light on dark) */
    :host([light]) .card:not(.live) { color: var(--primary-text-color, #1d2127); }
    :host([light]) .card:not(.live) .t2, :host([light]) .card:not(.live) .num { color: var(--secondary-text-color, rgba(0,0,0,.6)); }
    :host([light]) .card:not(.live) .art { background-color: rgba(0,0,0,.06); }
    :host([light]) .card:not(.live) .art svg { fill: rgba(0,0,0,.4); }
    :host([light]) .card:not(.live) .pp, :host([light]) .card:not(.live) .sq { color: inherit; }
    :host([light]) .card:not(.live) .pp svg { fill: currentColor; }
    :host([light]) .card:not(.live) .sq svg.so { stroke: currentColor; }
    :host([light]) .card:not(.live) .badge { background: var(--primary-text-color, #1d2127); color: var(--card-background-color, #fff); }
    /* volume: the number only shows while sliding, inside the slider next to the grip; a speaker button in a square */
    .card .vol .num { display: none; }
    .trk { position: relative; flex: 1; min-width: 0; display: flex; }
    .trk input { flex: 1; }
    .bub { position: absolute; top: 50%; left: calc(var(--p, 50%) + 6px); transform: translateY(-50%); font-size: 15px; font-weight: 700; color: #fff;
      font-variant-numeric: tabular-nums; pointer-events: none; opacity: 0; transition: opacity 160ms; text-shadow: 0 1px 4px rgba(0,0,0,.35); }
    .trk.hi .bub { left: auto; right: calc(100% - var(--p, 50%) + 22px); }
    .trk.drag .bub { opacity: 1; }
    .sq { width: 42px; height: 42px; border-radius: 12px; border: none; flex: none; cursor: pointer; display: grid; place-items: center; padding: 0;
      background: color-mix(in srgb, var(--primary-text-color, #f1f1f1) 9%, transparent); color: #fff; transition: transform 160ms; }
    .sq:active { transform: scale(.92); }
    .sq svg.so { width: 20px; height: 20px; fill: none; stroke: #fff; stroke-width: 1.6; stroke-linejoin: round; }
  `;

  // a calm, darkish colour from the album art (like Sonos): average weighted by saturation, lightness kept low so white text stays readable
  const COL = {};
  const artColor = (url) => {
    if (!url) return Promise.resolve(null);
    if (COL[url]) return COL[url];
    COL[url] = new Promise((res) => {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { try {
        const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
        const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const wt = 0.15 + (mx ? (mx - mn) / mx : 0) * (mx > 30 && mx < 245 ? 1 : 0.2); r += d[i] * wt; g += d[i + 1] * wt; b += d[i + 2] * wt; w += wt; }
        r /= w * 255; g /= w * 255; b /= w * 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
        let hh = 0, ss = 0;
        if (dd) { ss = dd / (1 - Math.abs(2 * l - 1)); hh = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; hh = Math.round(hh * 60 + 360) % 360; }
        res('hsl(' + hh + ' ' + Math.round(Math.min(ss, 0.5) * 100) + '% ' + Math.round(Math.max(0.2, Math.min(l, 0.34)) * 100) + '%)');
      } catch (e) { res(null); } };   // e.g. artwork served without CORS headers
      img.onerror = () => res(null);
      img.src = url;
    });
    return COL[url];
  };

  class GlassMusicGroupCard extends HTMLElement {
    static getStubConfig(hass) { return stubWith(hass, {}); }
    setConfig(c) {
      this._c = c && typeof c === 'object' ? c : {};
      share(this);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = '<style>' + STYLE + '</style><div class="wrap"><div class="card"><div class="names"></div>' +
        '<div class="row"><div class="art">' + svg(P.note) + '</div><div class="txt"><div class="t1"></div><div class="t2"></div></div>' +
        '<button class="pp" type="button" aria-label="Play or pause"></button></div>' +
        '<div class="vol">' + svg(P.vol) + '<div class="trk"><input class="gv" type="range" min="0" max="100" step="1" aria-label="Volume"><span class="bub"></span></div>' +
        '<button class="sq" type="button" aria-label="Speakers">' + SPK + '<span class="badge"></span></button><span class="num"></span></div></div>' +
        '<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Speakers"><div class="sh"><b>Speakers</b><button class="x" type="button" aria-label="Close">✕</button></div><div class="list"></div></div></div>';
      const $ = (s) => this.shadowRoot.querySelector(s);
      const open = (o) => $('.wrap').classList.toggle('open', o);
      const openSheet = () => { if (this.onOpen) { this.onOpen(); return; } this._renderList(true); open(true); };
      // the whole card opens the speakers sheet (play/pause and the volume slider keep their own taps)
      const card = $('.card');
      card.setAttribute('role', 'button'); card.tabIndex = 0; card.setAttribute('aria-label', 'Speakers and volume');
      card.addEventListener('click', (e) => { if (e.target.closest('.pp, .vol, .sq')) return; openSheet(); });
      card.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openSheet(); } });
      $('.scrim').addEventListener('click', () => open(false));
      $('.x').addEventListener('click', () => open(false));
      $('.pp').addEventListener('click', () => this._playPause());
      const gv = $('.gv');
      const trk = $('.trk'), bub = $('.bub');
      const showBub = () => { bub.textContent = gv.value; trk.classList.toggle('hi', +gv.value > 78); trk.classList.add('drag'); clearTimeout(this._bubT); };
      const hideBub = () => { clearTimeout(this._bubT); this._bubT = setTimeout(() => trk.classList.remove('drag'), 700); };
      gv.addEventListener('input', () => { this._drag = true; this._fill(gv); $('.num').textContent = gv.value; showBub(); });
      gv.addEventListener('pointerdown', showBub);
      gv.addEventListener('change', () => { this._drag = false; this._setGroup(+gv.value); hideBub(); });
      gv.addEventListener('pointerup', hideBub);
      $('.sq').addEventListener('click', (e) => { e.stopPropagation(); this._renderList(true); open(true); });
      $('.list').addEventListener('click', (e) => { const b = e.target.closest('[data-sw]'); if (b) this._toggle(b.dataset.sw); });
      $('.list').addEventListener('input', (e) => { const r = e.target.closest('input'); if (!r) return; this._dragOne = true; this._fill(r); this._bub(r); });
      $('.list').addEventListener('change', (e) => { const r = e.target.closest('input'); if (!r) return; this._dragOne = false;
        if (r.dataset.e === '__group') { this._setGroup(+r.value); return; }
        call(this._hass, 'media_player', 'volume_set', { entity_id: r.dataset.e, volume_level: (+r.value) / 100 }); });
      if (this._hass) safe(() => this._render());
    }
    connectedCallback() { if (this._c) share(this); }
    disconnectedCallback() { unshare(this); }
    set hass(h) { this._hass = h; safe(() => { this.toggleAttribute('light', lightAt(this, h)); this._render(); }); }
    // used by the mini player: which speakers this card is about right now (they change as speakers join or leave)
    set members(m) {
      m = m || {};
      this._members = { speakers: idsOf(m.speakers), group: m.group || null };
      this._excl = new Set(m.exclude || []);
      if (m.shared) this._c = Object.assign({}, this._c, m.shared);
      if (this._hass) safe(() => this._render());
    }
    set bare(v) { const w = this.shadowRoot && this.shadowRoot.querySelector('.wrap'); if (w) w.classList.toggle('bare', !!v); }
    openSheet() { const w = this.shadowRoot && this.shadowRoot.querySelector('.wrap'); if (!w) return; this._renderList(true); w.classList.add('open'); }
    get isOpen() { const w = this.shadowRoot && this.shadowRoot.querySelector('.wrap'); return !!w && w.classList.contains('open'); }
    _sys() { return sysFor(this._c, this._hass); }
    _ids(sys) {
      if (this._members) return this._members.speakers;
      if (Array.isArray(this._c.entities) && this._c.entities.length) return idsOf(this._c.entities);
      return sys.ids;
    }
    _bub(r) { const t = r.parentNode, b = t && t.querySelector('.bub'); if (!b) return; b.textContent = r.value; t.classList.toggle('hi', +r.value > 78); }
    _fill(r) { r.style.setProperty('--p', r.value + '%'); if (r.parentNode && r.parentNode.classList && r.parentNode.classList.contains('trk')) r.parentNode.style.setProperty('--p', r.value + '%'); }
    _active(sys) { return this._ids(sys || this._sys()).filter((e) => isAct(this._hass, e)); }
    _vol(e) { const v = attrs(this._hass, e).volume_level; return typeof v === 'number' ? v : null; }
    _setGroup(target) {
      if (!this._hass) return;
      const act = this._active().filter((e) => this._vol(e) != null);
      if (!act.length) return;
      const avg = act.reduce((t, e) => t + this._vol(e), 0) / act.length;
      const d = target / 100 - avg;
      act.forEach((e) => call(this._hass, 'media_player', 'volume_set', { entity_id: e, volume_level: Math.round(Math.max(0, Math.min(1, this._vol(e) + d)) * 100) / 100 }));
    }
    _playPause() {
      if (!this._hass) return;
      const act = this._active();
      const g = this._members ? this._members.group : this._c.group;
      const id = g && isAct(this._hass, g) ? g : act.length ? act[0] : null;
      if (id) call(this._hass, 'media_player', 'media_play_pause', { entity_id: id });
    }
    _render() {
      const h = this._hass, root = this.shadowRoot; if (!h || !root || !root.querySelector('.card')) return;
      const $ = (s) => root.querySelector(s);
      const sys = this._sys(), ids = this._ids(sys), act = this._active(sys);
      const lead = act.length ? st(h, act[0]) : null;
      const a = (lead && lead.attributes) || {};
      // one line: a fixed name, or the names of the speakers that play (all of them when nothing plays), cut off with …
      $('.names').textContent = this._c.name ? String(this._c.name) : ids.length ? (act.length ? act : ids).map(sys.name).join(', ') : 'No speakers configured';
      $('.t1').textContent = ids.length ? a.media_title || a.app_name || (lead ? 'Playing' : 'Nothing playing') : 'Add speakers to this card or a shared config';
      $('.t2').textContent = [a.media_artist, a.media_album_name || (a.media_artist ? a.app_name : '')].filter(Boolean).join(' · ');
      const pic = a.entity_picture || '';
      const art = $('.art');
      if (art._pic !== pic) { art._pic = pic; art.style.backgroundImage = pic ? 'url("' + pic + '")' : ''; art.classList.toggle('has', !!pic);
        artColor(pic).then((c) => { if (art._pic !== pic) return; const cd = $('.card'); if (!cd) return; if (c) cd.style.setProperty('--tint', c); else cd.style.removeProperty('--tint'); cd.classList.toggle('tinted', !!c); }); }
      $('.sq .badge').textContent = act.length > 1 ? act.length : '';
      const playing = act.some((e) => { const s = st(h, e); return s && s.state === 'playing'; });
      $('.card').classList.toggle('live', playing);
      $('.pp').innerHTML = svg(playing ? P.pause : P.play);
      const vs = act.map((e) => this._vol(e)).filter((v) => v != null);
      const avg = vs.length ? Math.round(vs.reduce((t, v) => t + v, 0) / vs.length * 100) : 0;
      const gv = $('.gv');
      if (!this._drag) { gv.value = avg; this._fill(gv); $('.num').textContent = avg; }
      if ($('.wrap').classList.contains('open')) this._renderList(false);
    }
    _renderList(force) {
      if (this._dragOne && !force) return;
      const h = this._hass, list = this.shadowRoot && this.shadowRoot.querySelector('.list'); if (!h || !list) return;
      const sys = this._sys(), act = this._active(sys), on = new Set(act);
      const vs = act.map((e) => this._vol(e)).filter((v) => v != null);
      const gp = vs.length ? Math.round(vs.reduce((t, v) => t + v, 0) / vs.length * 100) : 0;
      const slider = (p, e, label) => '<div class="vol">' + svg(P.vol) + '<div class="trk' + (p > 78 ? ' hi' : '') + '" style="--p:' + p + '%"><input type="range" min="0" max="100" step="1" value="' + p + '" style="--p:' + p + '%" data-e="' + esc(e) + '" aria-label="' + esc(label) + '"><span class="bub">' + p + '</span></div></div>';
      const group = act.length > 1 ? '<div class="one grp"><div class="on">Group volume</div>' + slider(gp, '__group', 'Group volume') + '</div>' : '';
      // every speaker with a tick; ticking one on or off moves the music to the speaker or group that fits
      const pool = (sys.ids.length ? sys.ids : this._ids(sys)).filter((e) => isOk(h, e) && !(this._excl && this._excl.has(e)));
      list.innerHTML = group + (pool.length ? '' : '<div class="empty">No speakers available.</div>') + pool.map((e) => {
        const isOn = on.has(e), v = this._vol(e), p = v == null ? 0 : Math.round(v * 100), n = sys.name(e);
        return '<div class="one' + (isOn ? '' : ' off') + '"><div class="on" data-sw="' + esc(e) + '">' + esc(n) +
          '<button class="ck' + (isOn ? ' is' : '') + '" type="button" role="checkbox" aria-checked="' + isOn + '" aria-label="' + esc(n) + '"></button></div>' +
          (isOn ? slider(p, e, 'Volume ' + n) : '') + '</div>';
      }).join('') + (this._note ? '<div class="note">' + esc(this._note) + '</div>' : '');
    }
    _toggle(entity) {
      const h = this._hass; if (!h) return;
      const sys = this._sys(), act = this._active(sys); if (!act.length) return;
      const lead = attrs(h, act[0]);
      const want = new Set(act); if (want.has(entity)) want.delete(entity); else want.add(entity);
      const say = (t) => { this._note = t; this._renderList(true); clearTimeout(this._noteT); this._noteT = setTimeout(() => { this._note = ''; }, 7000); };
      if (!want.size) { act.forEach((e) => call(h, 'media_player', 'turn_off', { entity_id: e })); say('Stopped.'); return; }
      const t = sys.targetFor(want);
      if (!t) { say('There is no speaker group for that combination.'); return; }
      const extra = t.exact ? '' : ' (no group for exactly these, so ' + t.name + ')';
      const before = {}; act.forEach((e) => { const v = this._vol(e); if (v != null) before[e] = v; });
      const vals = Object.values(before), avg = vals.length ? vals.reduce((x, v) => x + v, 0) / vals.length : 0.2;
      const restore = () => (t.members || [t.entity]).forEach((e) => call(h, 'media_player', 'volume_set', { entity_id: e, volume_level: Math.round((before[e] != null ? before[e] : avg) * 100) / 100 }));
      if (!this._move(sys, lead, t, act)) { say('This music can\'t be moved to other speakers.'); return; }
      setTimeout(restore, 4000); setTimeout(restore, 9000);
      say('Switching to ' + [...want].map(sys.name).join(' + ') + extra + '…');
    }
    // move what plays to target t: Spotify is transferred (Spotcast, else Spotify Connect); a known item or a stream URL restarts there
    _move(sys, lead, t, act) {
      const h = this._hass;
      if (/spotify/i.test(lead.app_name || '')) {
        if (h.services && h.services.spotcast && h.services.spotcast.transfer_playback) {
          call(h, 'spotcast', 'transfer_playback', { media_player: { entity_id: t.entity } }); return true;
        }
        const src = attrs(h, t.entity).friendly_name, list = attrs(h, sys.spotify).source_list;
        if (sys.spotify && src && Array.isArray(list) && list.includes(src)) { call(h, 'media_player', 'select_source', { entity_id: sys.spotify, source: src }); return true; }
        return false;
      }
      const keep = sys.membersOf(t.entity);
      const stopOld = () => act.filter((e) => e !== t.entity && !keep.includes(e)).forEach((e) => call(h, 'media_player', 'turn_off', { entity_id: e }));
      const it = itemFor(allItems(this._c), lead);
      if (it && playable(h, it)) { stopOld(); return playItem(h, it, t.entity, 'replace'); }
      const id = lead.media_content_id;
      if (typeof id === 'string' && /^https?:\/\//i.test(id)) {
        stopOld();
        const d = { entity_id: t.entity, media_content_id: id, media_content_type: lead.media_content_type || 'music' };
        if (lead.media_title) d.extra = { metadata: { metadataType: 3, title: lead.media_title, artist: lead.media_artist || lead.media_title } };
        call(h, 'media_player', 'play_media', d); return true;
      }
      return false;
    }
    getCardSize() { return 3; }
    getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  }
  if (!customElements.get('glass-music-group-card')) customElements.define('glass-music-group-card', GlassMusicGroupCard);

  // glass-music-shelf-card — a swipeable row of big square covers with the name bold underneath and a grey line under
  // that (like the shelves in YouTube Music / Spotify). A tap opens the "Where should it play?" sheet.
  const SHELF = `
    :host { display: block; }
    .row { display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; scrollbar-width: none;
      margin: 0 -16px; padding: 2px 16px 4px; scroll-padding-left: 16px; }
    .row::-webkit-scrollbar { display: none; }
    .it { flex: 0 0 140px; min-width: 0; scroll-snap-align: start; cursor: pointer; border: none; background: none; padding: 0; text-align: left; color: var(--primary-text-color, #fff);
      font: inherit; -webkit-tap-highlight-color: transparent; }
    .it[hidden] { display: none; }
    .cv { position: relative; width: 140px; height: 140px; border-radius: 10px; overflow: hidden; background: rgba(255,255,255,.08) center/cover no-repeat;
      display: grid; place-items: center; transition: transform 160ms cubic-bezier(.2,.8,.2,1), box-shadow 200ms; }
    .cv svg { width: 54px; height: 54px; fill: rgba(255,255,255,.92); }
    .cv ha-icon { --mdc-icon-size: 54px; color: rgba(255,255,255,.92); }
    .it:active .cv { transform: scale(.96); }
    .it.on .cv { box-shadow: 0 0 0 2.5px var(--primary-text-color, #fff); }
    .cv::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(0,0,0,.55), rgba(0,0,0,.25) 70%); opacity: 0; transition: opacity 300ms; }
    .it.playing .cv::after { opacity: 1; }
    .eq { position: absolute; z-index: 1; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; gap: 4px; align-items: flex-end; height: 38px;
      opacity: 0; transition: opacity 300ms; filter: drop-shadow(0 0 8px rgba(255,255,255,.45)); }
    .it.playing .eq { opacity: 1; }
    .eq i { width: 6px; height: 30%; border-radius: 3px; background: #fff; transform-origin: bottom; }
    .it.playing .eq i { animation: shelfeq 1s cubic-bezier(.45,.05,.55,.95) infinite alternate; }
    .eq i:nth-child(1) { animation-duration: 1.7s !important; animation-delay: -.4s !important; }
    .eq i:nth-child(2) { animation-duration: 1.3s !important; animation-delay: -1s !important; }
    .eq i:nth-child(3) { animation-duration: 2.1s !important; animation-delay: -.2s !important; }
    .eq i:nth-child(4) { animation-duration: 1.5s !important; animation-delay: -1.3s !important; }
    .eq i:nth-child(5) { animation-duration: 1.9s !important; animation-delay: -.7s !important; }
    @keyframes shelfeq { 0% { height: 18%; } 30% { height: 85%; } 55% { height: 40%; } 80% { height: 100%; } 100% { height: 28%; } }
    @media (prefers-reduced-motion: reduce) { .it.playing .eq i { animation: none; height: 60%; } }
    .nm { margin-top: 9px; font-size: 15px; font-weight: 600; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .empty { font-size: 14px; color: var(--secondary-text-color, rgba(255,255,255,.62)); padding: 8px 0; }
    .empty[hidden] { display: none; }

    .scrim { position: fixed; inset: 0; z-index: 30; background: rgba(8, 10, 14, .5); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); opacity: 0; pointer-events: none; transition: opacity 200ms; }
    .sheet { position: fixed; z-index: 31; left: 0; right: 0; margin: 0 auto; width: calc(100% - 24px); max-width: 560px; box-sizing: border-box; color: rgb(var(--gi));
      bottom: var(--glass-music-sheet-bottom, calc(max(6px, env(safe-area-inset-bottom, 0px) - 8px) + 66px)); padding: 18px 18px 16px; border-radius: 28px;
      background: rgba(52, 58, 70, 0.9); -webkit-backdrop-filter: blur(30px) saturate(1.8); backdrop-filter: blur(30px) saturate(1.8);
      box-shadow: inset 0 1px 1px rgba(var(--gi),.22), 0 18px 60px rgba(0,0,0,.55); transform: translateY(24px); opacity: 0; pointer-events: none;
      transition: transform 260ms cubic-bezier(.2,.8,.2,1), opacity 200ms; max-height: calc(100vh - 190px); overflow-y: auto; }
    .scrim.show { opacity: 1; pointer-events: auto; }
    .sheet.show { transform: none; opacity: 1; pointer-events: auto; }
    .hd { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; }
    .hd .pic { width: 64px; height: 64px; border-radius: 10px; flex: none; background: rgba(var(--gi),.08) center/cover no-repeat; display: grid; place-items: center; }
    .hd .pic svg { width: 30px; height: 30px; fill: #fff; }
    .hd .pic ha-icon { --mdc-icon-size: 30px; color: #fff; }
    .hd .ti { flex: 1; min-width: 0; }
    .hd b { display: block; font-size: 20px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hd span { display: block; font-size: 14px; color: rgba(var(--gi),.62); margin-top: 2px; }
    .x { width: 36px; height: 36px; border-radius: 50%; border: none; background: rgba(var(--gi),.12); color: rgb(var(--gi)); cursor: pointer; font: inherit; font-size: 16px; flex: none; align-self: flex-start; }
    .lbl { font-size: 13px; font-weight: 600; letter-spacing: .3px; text-transform: uppercase; color: rgba(var(--gi),.55); margin: 4px 2px 8px; }
    .where { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 18px; }
    .wt { border: none; border-radius: 18px; padding: 14px 8px 12px; cursor: pointer; color: rgb(var(--gi)); font: inherit; text-align: center;
      background: rgba(var(--gi),.08); transition: transform 160ms cubic-bezier(.2,.8,.2,1), background-color 200ms; -webkit-tap-highlight-color: transparent; }
    .wt:active { transform: scale(.95); background: rgba(var(--gi),.14); }
    .wt .ic { width: 52px; height: 52px; border-radius: 50%; margin: 0 auto 8px; display: grid; place-items: center; background: rgba(var(--gi),.12); }
    .wt .ic svg { width: 28px; height: 28px; fill: rgb(var(--gi)); }
    .wt .ic ha-icon { --mdc-icon-size: 28px; color: rgb(var(--gi)); }
    .wt .ic svg.fl { width: 30px; height: 30px; overflow: visible; fill: none; }
    .wt .ic svg.fl .s { fill: none; stroke: rgb(var(--gi)); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .wt .ic svg.fl .f { fill: rgba(var(--gi),.85); }
    .wt .ic svg.fl .w { stroke-width: 1.5; opacity: .85; }
    .wt b { display: block; font-size: 14px; font-weight: 600; }
    .wt span { display: block; font-size: 11.5px; color: rgba(var(--gi),.55); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .one { display: flex; align-items: center; gap: 12px; width: 100%; border: none; background: none; color: rgb(var(--gi)); font: inherit; cursor: pointer; text-align: left;
      padding: 10px 6px; border-radius: 14px; -webkit-tap-highlight-color: transparent; }
    .one:active { background: rgba(var(--gi),.08); }
    .one + .one { border-top: 0.5px solid rgba(var(--gi),.08); border-radius: 0; }
    .one .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: rgba(var(--gi),.08); flex: none; }
    .one .ic svg { width: 20px; height: 20px; fill: rgba(var(--gi),.9); }
    .one .ic ha-icon { --mdc-icon-size: 20px; color: rgba(var(--gi),.9); }
    .one b { flex: 1; font-size: 15px; font-weight: 600; }
    .one .now { display: none; align-items: flex-end; gap: 2px; height: 14px; }
    .one.playing .now { display: flex; }
    .one .now i { width: 3px; border-radius: 1.5px; background: #3ddc84; animation: shelfeq 1.6s ease-in-out infinite alternate; height: 40%; }
    .one .now i:nth-child(2) { animation-duration: 1.2s; } .one .now i:nth-child(3) { animation-duration: 1.9s; }

    .wt.sel { background: rgba(var(--gi),.22); box-shadow: inset 0 0 0 1.5px rgba(var(--gi),.7); }
    .wt.na, .one.na { opacity: .35; pointer-events: none; }
    .one .ck { width: 24px; height: 24px; border-radius: 50%; border: 2px solid rgba(var(--gi),.35); box-sizing: border-box; flex: none; display: grid; place-items: center; margin-left: 10px; }
    .one.sel .ck { background: rgb(var(--gi)); border-color: rgb(var(--gi)); }
    .one.sel .ck::after { content: ''; width: 6px; height: 11px; border: solid rgb(var(--gk)); border-width: 0 2.5px 2.5px 0; transform: translateY(-1px) rotate(45deg); }
    .btn.play { margin-top: 16px; }
    .btn.play:disabled { background: rgba(var(--gi),.12); color: rgba(var(--gi),.5); cursor: default; }
    .hint, .nospk { font-size: 12.5px; color: rgba(var(--gi),.6); margin: 8px 2px 0; min-height: 0; }
    .ask p { margin: 0 2px 14px; font-size: 15px; color: rgba(var(--gi),.75); line-height: 1.4; }
    .btn { display: block; width: 100%; height: 50px; border: none; border-radius: 16px; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; color: rgb(var(--gi)); margin-top: 8px; }
    .btn.pri { background: rgba(var(--gi),.92); color: rgb(var(--gk)); }
    .btn.sec { background: rgba(var(--gi),.1); }
    .btn:active { transform: scale(.98); }
    /* light theme (the card's light attribute): a light glass sheet with dark ink */
    .sheet { --gi: 255,255,255; --gk: 29,33,39; }
    :host([light]) .sheet { --gi: 29,33,39; --gk: 255,255,255; background: rgba(250, 250, 252, 0.92); box-shadow: inset 0 1px 1px rgba(255,255,255,.8), 0 18px 60px rgba(0,0,0,.22); }
    :host([light]) .scrim { background: rgba(20, 22, 28, .28); }
    .sb { margin-top: 2px; font-size: 13px; color: var(--secondary-text-color, rgba(255,255,255,.6)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  `;
  const IC = {
    speaker: 'M17,2H7C5.89,2 5,2.89 5,4V20A2,2 0 0,0 7,22H17A2,2 0 0,0 19,20V4C19,2.89 18.1,2 17,2M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8C10.89,8 10,7.1 10,6C10,4.89 10.89,4 12,4M12,20A5,5 0 0,1 7,15A5,5 0 0,1 12,10A5,5 0 0,1 17,15A5,5 0 0,1 12,20M12,12A3,3 0 0,0 9,15A3,3 0 0,0 12,18A3,3 0 0,0 15,15A3,3 0 0,0 12,12Z',
    display: 'M19,18H5V6H19M21,4H3C1.89,4 1,4.89 1,6V18A2,2 0 0,0 3,20H21A2,2 0 0,0 23,18V6C23,4.89 22.1,4 21,4Z',
  };
  // preset icons: a house outline with two floors; the floor(s) that will play are filled
  const floorSvg = (lower, upper, waves) => '<svg class="fl" viewBox="0 0 28 28" aria-hidden="true">' +
    (upper ? '<rect x="7" y="12" width="14" height="6" rx="1" class="f"/>' : '') + (lower ? '<rect x="7" y="18" width="14" height="6" rx="1" class="f"/>' : '') +
    '<path d="M4 13.5 14 5.5l10 8" class="s"/><rect x="7" y="11.5" width="14" height="12.5" rx="2" class="s"/><path d="M7 18h14" class="s"/>' +
    (waves ? '<path d="M24.5 7.5a5 5 0 0 1 0 6M26.6 5.6a8 8 0 0 1 0 9.8" class="s w"/>' : '') + '</svg>';
  const FLOOR = { downstairs: floorSvg(true, false), upstairs: floorSvg(false, true), house: floorSvg(true, true, true) };
  const presetIcon = (v) => FLOOR[v] || (v ? icon(v, P.note) : FLOOR.house);
  const speakerIcon = (v) => (IC[v] ? svg(IC[v]) : icon(v, IC.speaker));
  const BAD = ['', 'unknown', 'unavailable'];

  class GlassMusicShelfCard extends HTMLElement {
    static getStubConfig(hass) {
      return stubWith(hass, { items: [{ name: 'My stream', subtitle: 'Radio', media_content_id: 'https://example.com/stream.mp3', media_content_type: 'music', live: true }] });
    }
    setConfig(c) {
      this._c = c && typeof c === 'object' ? c : {};
      share(this);
      const items = this._items = normItems(this._c);
      if (this.isConnected && !inPreview(this)) REG.items.set(this, items);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = '<style>' + SHELF + '</style><div class="row" role="list">' + items.map((it, i) =>
        '<button class="it" type="button" role="listitem" data-i="' + i + '" aria-label="' + esc(it.name) + '">' +
        '<div class="cv" style="' + (it.image ? 'background-image:url(&quot;' + esc(it.image) + '&quot;)' : 'background-color:' + esc(it.color || '#5c6bc0')) + '">' +
        (it.image ? '' : icon(it.icon, P.note)) + '<span class="eq"><i></i><i></i><i></i><i></i><i></i></span></div>' +
        '<div class="nm">' + esc(it.name) + '</div>' + (it.subtitle ? '<div class="sb">' + esc(it.subtitle) + '</div>' : '') + '</button>').join('') + '</div>' +
        '<div class="empty"' + (items.length ? ' hidden' : '') + '>' + (items.length ? 'None of these items can play. Each needs media_content_id, spotify_uri (with Spotcast) or an existing script.' : 'Add items to this shelf.') + '</div>' +
        '<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Where should it play?"><div class="hd"><div class="pic"></div><div class="ti"><b></b><span></span></div>' +
        '<button class="x" type="button" aria-label="Close">✕</button></div>' +
        '<div class="pick"><div class="where"></div><div class="lbl">Speakers</div><div class="spks"></div>' +
        '<button class="btn pri play" type="button"></button><div class="hint"></div></div>' +
        '<div class="ask"><p></p><button class="btn pri" type="button" data-m="replace">Stop that and play here</button><button class="btn sec" type="button" data-m="both">Play both</button></div></div>';
      const $ = (q) => this.shadowRoot.querySelector(q);
      this._sel = new Set(); this._sig = null; this._pre = []; this._openKey = null; this._askTarget = null; this._lastPend = undefined; this._lastTgt = undefined;
      $('.scrim').addEventListener('click', () => this._close());
      $('.x').addEventListener('click', () => this._close());
      // tick speakers (or a preset), then Play: the Cast entity that plays exactly that set is picked behind the scenes
      $('.where').addEventListener('click', (e) => { const b = e.target.closest('[data-pre]'); if (!b) return;
        const m = (this._pre[+b.dataset.pre] || []).filter((x) => isOk(this._hass, x)); const same = m.length === this._sel.size && m.every((x) => this._sel.has(x));
        this._sel = same ? new Set() : new Set(m); this._paintPick(); });
      $('.spks').addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (!b) return;
        const x = b.dataset.pick; if (!isOk(this._hass, x)) return; if (this._sel.has(x)) this._sel.delete(x); else this._sel.add(x); this._paintPick(); });
      $('.play').addEventListener('click', () => { const it = this._current(); const t = this._hass && sysFor(this._c, this._hass).targetFor(this._sel); if (it && t) this._start(it, t.entity, 'ask'); });
      this.shadowRoot.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
        const it = this._current(); if (it && this._askNow) this._start(it, this._askNow, b.dataset.m); }));
      $('.row').addEventListener('click', (e) => {
        const b = e.target.closest('.it'); if (!b || !this._hass) return;
        const it = this._items[+b.dataset.i]; if (!it) return;
        const fixed = it.target || this._c.target;
        if (fixed && st(this._hass, fixed)) { this._start(it, fixed, 'ask'); return; }
        this._open(it.key);
      });
      if (this._hass) safe(() => this._paint());
    }
    connectedCallback() { if (this._items && !inPreview(this)) REG.items.set(this, this._items); if (this._c) share(this); }
    disconnectedCallback() { REG.items.delete(this); unshare(this); }
    set hass(h) { this._hass = h; safe(() => { this.toggleAttribute('light', lightAt(this, h)); this._paint(); }); }
    _set(entity, value) { if (entity && st(this._hass, entity)) call(this._hass, 'input_text', 'set_value', { entity_id: entity, value }); }
    _open(key) {
      this._openKey = key; this._askTarget = null;
      if (this._c.pending) this._set(this._c.pending, key);
      safe(() => this._paint());
    }
    _close() {
      this._openKey = null; this._askTarget = null;
      const ids = [this._c.pending, this._c.pending_target].filter((e) => typeof e === 'string' && st(this._hass, e) && !BAD.includes(st(this._hass, e).state));
      if (ids.length) call(this._hass, 'input_text', 'set_value', { entity_id: ids, value: '' });
      safe(() => this._paint());
    }
    // the item whose sheet is open. This card keeps it itself; when the optional helpers exist, a change in them (made on
    // another screen or by an automation) wins, so every open dashboard shows the same sheet and question.
    _syncHelpers() {
      const p = this._c.pending && st(this._hass, this._c.pending);
      if (p && this._lastPend !== p.state) {
        this._lastPend = p.state;
        this._openKey = this._items.some((x) => x.key === p.state) ? p.state : null;
        if (this._openKey == null) this._askTarget = null;
        else {
          // a sheet opens: a target that is already waiting (an automation may set pending_target first) asks right away
          const w = this._c.pending_target && st(this._hass, this._c.pending_target);
          if (w && !BAD.includes(w.state)) { this._askTarget = w.state; this._lastTgt = w.state; }
        }
      }
      const t = this._c.pending_target && st(this._hass, this._c.pending_target);
      if (t && this._lastTgt !== t.state) { this._lastTgt = t.state; this._askTarget = BAD.includes(t.state) ? null : t.state; }
    }
    _openKeyNow() { this._syncHelpers(); return this._openKey; }
    _current() { const k = this._openKeyNow(); return k == null ? null : this._items.find((x) => x.key === k) || null; }
    // speakers that already play and are not part of the target
    _busy(sys, target) { const keep = sys.membersOf(target); return sys.ids.filter((e) => e !== target && !keep.includes(e) && isAct(this._hass, e)); }
    _start(it, target, mode) {
      const h = this._hass; if (!h || !it || !target) return;
      const sys = sysFor(this._c, h), others = this._busy(sys, target);
      if (mode === 'ask' && this._c.ask_when_busy !== false && others.length) {
        if (this._openKeyNow() !== it.key) this._open(it.key);
        this._askTarget = target;
        if (this._c.pending_target) this._set(this._c.pending_target, target);
        safe(() => this._paint()); return;
      }
      if (mode === 'replace' && others.length) call(h, 'media_player', 'turn_off', { entity_id: others });
      playItem(h, it, target, mode === 'ask' ? 'play' : mode);
      this._close();
    }
    _presets(sys) {
      const pr = pick(this._c, 'presets');
      if (Array.isArray(pr)) return pr.filter((p) => p && typeof p === 'object' && p.name != null).map((p) => ({ name: String(p.name), subtitle: p.subtitle, icon: p.icon, speakers: idsOf(p.speakers) }));
      // default: one "Everywhere" preset, only when a Cast group can play on all speakers
      if (sys.ids.length < 2) return [];
      const t = sys.targetFor(new Set(sys.ids));
      return t ? [{ name: 'Everywhere', subtitle: t.exact ? 'All speakers' : t.name, icon: 'house', speakers: sys.ids }] : [];
    }
    // (re)build the speaker list and presets when they change (they can come from another card that loads later)
    _buildPick(sys) {
      const root = this.shadowRoot, pre = this._presets(sys);
      const sig = JSON.stringify([sys.speakers.map((s) => [s.entity, sys.name(s.entity), s.icon]), pre]);
      if (sig === this._sig) return; this._sig = sig;
      this._pre = pre.map((p) => p.speakers);
      const where = root.querySelector('.where');
      where.style.display = pre.length ? '' : 'none';
      where.style.gridTemplateColumns = 'repeat(' + Math.max(1, Math.min(3, pre.length)) + ', minmax(0, 1fr))';
      where.innerHTML = pre.map((p, i) => '<button class="wt" type="button" data-pre="' + i + '"><div class="ic">' + presetIcon(p.icon) + '</div><b>' + esc(p.name) + '</b><span>' +
        esc(p.subtitle != null ? p.subtitle : p.speakers.map(sys.name).join(', ')) + '</span></button>').join('');
      root.querySelector('.lbl').style.display = sys.speakers.length ? '' : 'none';
      root.querySelector('.spks').innerHTML = sys.speakers.length ? sys.speakers.map((s) => '<button class="one" type="button" data-pick="' + esc(s.entity) + '"><div class="ic">' + speakerIcon(s.icon) +
        '</div><b>' + esc(sys.name(s.entity)) + '</b><span class="now"><i></i><i></i><i></i></span><span class="ck"></span></button>').join('')
        : '<div class="nospk">No speakers configured. Add speakers to this card or a shared config, or set target.</div>';
    }
    _paint() {
      const h = this._hass, root = this.shadowRoot; if (!h || !root || !root.querySelector('.row')) return;
      const sys = sysFor(this._c, h), sp = sys.spotify ? st(h, sys.spotify) : null;
      const players = sys.ids.length ? sys.ids.concat(sys.groups.map((g) => g.entity)) : Object.keys(h.states || {}).filter((e) => e.startsWith('media_player.'));
      const playingAttr = (k, v) => players.some((e) => { const s = st(h, e); return !!s && s.state === 'playing' && s.attributes && s.attributes[k] === v; });
      const norm = (t) => String(t || '').trim().toLowerCase();
      const openKey = this._openKeyNow();
      let visible = 0;
      root.querySelectorAll('.it').forEach((b) => {
        const it = this._items[+b.dataset.i]; if (!it) return;
        const ok = playable(h, it); b.hidden = !ok; if (ok) visible++;
        b.classList.toggle('on', openKey === it.key);
        const playing = (!!it.match_playlist && !!sp && sp.state === 'playing' && norm(sp.attributes && sp.attributes.media_playlist) === norm(it.match_playlist)) ||
          (!!it.match_title && playingAttr('media_title', it.match_title)) || (!!it.media_content_id && playingAttr('media_content_id', it.media_content_id));
        b.classList.toggle('playing', playing);
      });
      root.querySelector('.empty').hidden = visible > 0;
      // the sheet: choose where, or (a target waits) the "already playing" question
      const it = this._current();
      this._askNow = it ? this._askTarget : null;
      const asking = !!this._askNow;
      const sheet = root.querySelector('.sheet'), scrim = root.querySelector('.scrim');
      [sheet, scrim].forEach((n) => n.classList.toggle('show', !!it));
      const pic = root.querySelector('.hd .pic');
      if (!it) { pic._k = null; this._askTarget = null; return; }
      this._buildPick(sys);
      if (pic._k !== it.key) {
        // a new sheet starts with the speakers that play right now ticked
        this._sel = new Set(sys.ids.filter((e) => { const s = st(h, e); return !!s && s.state === 'playing'; }));
        pic._k = it.key;
        pic.style.background = it.image ? 'center/cover no-repeat url("' + String(it.image).replace(/"/g, '%22') + '")' : (it.color || '#5c6bc0');
        pic.innerHTML = it.image ? '' : icon(it.icon, P.note);
      }
      root.querySelector('.hd b').textContent = it.name;
      root.querySelector('.hd span').textContent = asking ? 'Already playing elsewhere' : 'Where should it play?';
      root.querySelector('.pick').style.display = asking ? 'none' : '';
      root.querySelector('.ask').style.display = asking ? '' : 'none';
      if (asking) {
        const others = this._busy(sys, this._askNow).map(sys.name);
        root.querySelector('.ask p').textContent = (others.length ? 'Already playing on ' + others.join(', ') + '.' : 'Something else is already playing.') + ' Stop it, or play both?';
      }
      root.querySelectorAll('.one[data-pick]').forEach((b) => { const s = st(h, b.dataset.pick); b.classList.toggle('playing', !!s && s.state === 'playing'); });
      this._paintPick();
    }
    _paintPick() {
      const root = this.shadowRoot, sel = this._sel, h = this._hass; if (!root || !h) return;
      const sys = sysFor(this._c, h);
      root.querySelectorAll('[data-pick]').forEach((b) => { b.classList.toggle('sel', sel.has(b.dataset.pick)); b.classList.toggle('na', !isOk(h, b.dataset.pick)); });
      root.querySelectorAll('[data-pre]').forEach((b) => { const m = (this._pre[+b.dataset.pre] || []).filter((e) => isOk(h, e));
        b.classList.toggle('sel', !!m.length && m.length === sel.size && m.every((e) => sel.has(e))); b.classList.toggle('na', !m.length); });
      const t = sys.targetFor(sel), btn = root.querySelector('.play'), hint = root.querySelector('.pick > .hint');
      btn.disabled = !t;
      btn.textContent = t ? 'Play on ' + [...sel].map(sys.name).join(' + ') : sel.size > 1 ? 'No speaker group for these' : 'Choose speakers';
      hint.textContent = t && !t.exact ? 'No speaker group for exactly these, so it plays on ' + t.name + '.' : '';
    }
    getCardSize() { return 3; }
    getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  }
  if (!customElements.get('glass-music-shelf-card')) customElements.define('glass-music-shelf-card', GlassMusicShelfCard);

  // glass-music-mini-player — a small player at the bottom (like Sonos): album art, title, artist, a speaker icon with the
  // number of speakers and play/pause, in the colour of the album art. Tap it or swipe it up: a full-screen "Now playing"
  // page slides up over everything (like Spotify's player): big artwork, controls, volume, the speakers, and an overview
  // with a card for every group that plays. Drag the page down (or the chevron) to close. Nothing plays: the bar hides.
  const PX = { prev: 'M6,18V6H8V18H6M9.5,12L18,6V18L9.5,12Z', next: 'M16,18H18V6H16M6,18L14.5,12L6,6V18Z', down: 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z' };
  const RANGE = (h) => `
    input[type=range] { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: ${h}px; background: none; margin: 0; cursor: pointer; touch-action: none; }
    input[type=range]::-webkit-slider-runnable-track { height: ${h}px; border-radius: 10px; background: linear-gradient(to right, rgba(255,255,255,.88) var(--p), rgba(255,255,255,.16) var(--p)); }
    input[type=range]::-moz-range-track { height: ${h}px; border-radius: 10px; background: linear-gradient(to right, rgba(255,255,255,.88) var(--p), rgba(255,255,255,.16) var(--p)); }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 5px; height: ${Math.round(h * .44)}px; margin-top: ${Math.round(h * .28)}px; border-radius: 3px; background: rgba(20,22,28,.55); transform: translateX(-8px); }
    input[type=range]::-moz-range-thumb { width: 5px; height: ${Math.round(h * .44)}px; border: 0; border-radius: 3px; background: rgba(20,22,28,.55); transform: translateX(-8px); }
    .trk { position: relative; display: flex; --p: 50%; }
    .bub { position: absolute; top: 50%; left: calc(var(--p) + 6px); transform: translateY(-50%); font-size: 14px; font-weight: 700; color: #fff; pointer-events: none; font-variant-numeric: tabular-nums; }
    .trk.hi .bub { left: auto; right: calc(100% - var(--p) + 18px); color: rgba(20,22,28,.8); }`;
  const MINI = `
    :host { display: block; height: 0; }
    :host([active]) { height: 92px; }
    button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
    .bar { position: fixed; z-index: 20; left: 0; right: 0; margin: 0 auto; width: calc(100% - 24px); max-width: 560px; box-sizing: border-box;
      bottom: var(--mb, 80px); padding: 7px 12px 10px; border-radius: 22px; color: #fff; cursor: pointer; -webkit-tap-highlight-color: transparent;
      background: color-mix(in srgb, var(--tint, rgb(52, 58, 70)) 92%, transparent); -webkit-backdrop-filter: blur(30px) saturate(1.6); backdrop-filter: blur(30px) saturate(1.6);
      box-shadow: inset 0 1px 1px rgba(255,255,255,.16), 0 10px 36px rgba(0,0,0,.45); transition: background-color 700ms, transform 200ms, opacity 200ms; touch-action: none; }
    :host(:not([active])) .bar { opacity: 0; transform: translateY(20px); pointer-events: none; }
    :host([expanded]) .bar { opacity: 0; pointer-events: none; }
    .bar.drag { transition: none; }
    .grip { width: 36px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.32); margin: 0 auto 8px; }
    .row { display: flex; align-items: center; gap: 12px; }
    .art { width: 50px; height: 50px; border-radius: 7px; flex: none; background: rgba(255,255,255,.1) center/cover no-repeat; display: grid; place-items: center; }
    .art svg { width: 26px; height: 26px; fill: rgba(255,255,255,.6); } .art.has svg { display: none; }
    .txt { flex: 1; min-width: 0; }
    .t1 { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .t2 { font-size: 13.5px; color: rgba(255,255,255,.72); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
    .sq { position: relative; width: 42px; height: 42px; border: none; background: none; padding: 0; flex: none; cursor: pointer; display: grid; place-items: center; }
    .sq svg.so { width: 23px; height: 23px; fill: none; stroke: #fff; stroke-width: 1.6; stroke-linejoin: round; }
    .badge { position: absolute; top: 2px; right: 1px; min-width: 17px; height: 17px; padding: 0 4px; box-sizing: border-box; border-radius: 9px; background: #fff; color: #1d2127;
      font-size: 11px; font-weight: 700; line-height: 17px; text-align: center; font-variant-numeric: tabular-nums; }
    .pp { width: 46px; height: 46px; border-radius: 50%; border: none; cursor: pointer; flex: none; display: grid; place-items: center; padding: 0; background: rgba(255,255,255,.14); transition: transform 160ms; }
    .pp svg { width: 22px; height: 22px; fill: #fff; } .pp:active { transform: scale(.88); }
  `;
  const PAGE = `
    :host { position: fixed; inset: 0; z-index: 10; pointer-events: none; font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif); -webkit-font-smoothing: antialiased; }
    button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; border: none; background: none; padding: 0; cursor: pointer; }
    .pg { position: absolute; inset: 0; color: #fff; pointer-events: auto; transform: translateY(var(--cy, 100%)); opacity: 0; visibility: hidden; border-radius: 24px 24px 0 0; overflow: hidden;
      transition: transform 380ms cubic-bezier(.2,.8,.2,1), opacity 260ms 80ms, border-radius 380ms, visibility 0s 380ms; background: #141417; --glass-music-sheet-bottom: max(14px, env(safe-area-inset-bottom, 0px)); }
    :host([open]) .pg { transform: none; opacity: 1; visibility: visible; border-radius: 0; transition: transform 380ms cubic-bezier(.2,.8,.2,1), opacity 160ms, border-radius 380ms, visibility 0s; }
    .pg.drag { transition: none !important; }
    .bg { position: absolute; inset: 0; background: linear-gradient(180deg, var(--tint, #3a3f4b) 0%, color-mix(in srgb, var(--tint, #3a3f4b) 55%, #141417) 42%, #141417 80%); transition: background 700ms; }
    .sc { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
      padding: calc(env(safe-area-inset-top, 0px) + 6px) 22px calc(env(safe-area-inset-bottom, 0px) + 28px); box-sizing: border-box; }
    .in { max-width: 520px; margin: 0 auto; }
    .top { display: flex; align-items: center; justify-content: space-between; height: 52px; touch-action: none; }
    .top .grip { position: absolute; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 6px); width: 38px; height: 5px; margin-left: -19px; border-radius: 3px; background: rgba(255,255,255,.35); }
    .dn { width: 40px; height: 40px; display: grid; place-items: center; margin-left: -8px; }
    .dn svg { width: 30px; height: 30px; fill: #fff; }
    .top b { font-size: 15px; font-weight: 700; letter-spacing: .2px; }
    .top i { width: 40px; }
    .hero { width: 100%; aspect-ratio: 1; max-width: 400px; margin: 18px auto 0; border-radius: 10px; background: rgba(255,255,255,.08) center/cover no-repeat;
      box-shadow: 0 20px 50px rgba(0,0,0,.45); display: grid; place-items: center; }
    .hero svg { width: 30%; height: 30%; fill: rgba(255,255,255,.4); } .hero.has svg { display: none; }
    .meta { margin-top: 26px; }
    .meta .t1 { font-size: 22px; font-weight: 700; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta .t2 { font-size: 16px; color: rgba(255,255,255,.7); margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ctl { display: flex; align-items: center; justify-content: center; gap: 34px; margin: 22px 0 6px; }
    .ctl .sk svg { width: 38px; height: 38px; fill: #fff; } .ctl .sk:active { transform: scale(.88); }
    .ctl .big { width: 70px; height: 70px; border-radius: 50%; background: #fff; display: grid; place-items: center; transition: transform 160ms; }
    .ctl .big svg { width: 32px; height: 32px; fill: #141417; } .ctl .big:active { transform: scale(.92); }
    .vol { margin-top: 18px; }
    ${RANGE(34)}
    .spk { display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 16px; padding: 12px 14px; border-radius: 16px; background: rgba(255,255,255,.1); text-align: left; }
    .spk:active { background: rgba(255,255,255,.16); }
    .spk svg.so { width: 22px; height: 22px; fill: none; stroke: #fff; stroke-width: 1.6; stroke-linejoin: round; flex: none; }
    .spk span { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .spk small { font-size: 13px; color: rgba(255,255,255,.65); flex: none; }
    .all, .ply { display: none; }
    :host([mode=all]) .all, :host([mode=player]) .ply { display: block; animation: npin 260ms ease; }
    @keyframes npin { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    .cards { display: flex; flex-direction: column; gap: 12px; }
    .dn.back svg { transform: rotate(90deg); }
  `;
  class GlassMusicMiniPlayer extends HTMLElement {
    static getStubConfig(hass) { return stubWith(hass, {}); }
    setConfig(c) {
      this._c = c && typeof c === 'object' ? c : {};
      share(this);
      if (this.shadowRoot) { if (this.isConnected) this._place(); if (this._hass) this.hass = this._hass; return; }
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = '<style>' + MINI + '</style>' +
        '<div class="bar" role="button" tabindex="0" aria-label="Now playing, open"><div class="grip"></div>' +
        '<div class="row"><div class="art">' + svg(P.note) + '</div><div class="txt"><div class="t1"></div><div class="t2"></div></div>' +
        '<button class="sq" type="button" aria-label="Speakers">' + SPK + '<span class="badge"></span></button>' +
        '<button class="pp" type="button" aria-label="Play or pause"></button></div></div>';
      const $ = (q) => this.shadowRoot.querySelector(q);
      this._cards = []; this._mode = 'player'; this._sel = null; this._sess = [];
      const bar = $('.bar');
      // tap = the player of what plays; swipe up = everything that plays (just the player when only one thing plays)
      bar.addEventListener('click', (e) => { if (this._justDragged || e.target.closest('.pp')) return; this._open(true, 'player'); });
      bar.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === bar) { e.preventDefault(); this._open(true, 'player'); } });
      $('.pp').addEventListener('click', (e) => { e.stopPropagation(); this._cmd('media_play_pause', this._sess[0]); });
      let y0 = null, t0 = 0, dy = 0, on = false;
      bar.addEventListener('touchstart', (e) => { if (e.target.closest('.pp') || !(this._sess && this._sess.length)) { y0 = null; return; }
        y0 = e.touches[0].clientY; t0 = e.timeStamp; dy = 0; on = false; }, { passive: true });
      bar.addEventListener('touchmove', (e) => {
        if (y0 == null) return; dy = y0 - e.touches[0].clientY;
        if (!on) { if (dy < 6) return; on = true; if (!this._page) this._buildPage(); this._setMode(this._sess.length > 1 ? 'all' : 'player', this._sess[0]); this._setCy(); }
        if (e.cancelable) e.preventDefault(); this._drive(Math.max(0, Math.min(1, dy / this._cy)));
      }, { passive: false });
      const end = (e) => { if (!on) { y0 = null; return; } const v = dy / Math.max(1, e.timeStamp - t0);
        this._settle(dy / this._cy > 0.3 || v > 0.5); y0 = null; on = false; this._justDragged = true; setTimeout(() => { this._justDragged = false; }, 350); };
      bar.addEventListener('touchend', end); bar.addEventListener('touchcancel', end);
      this._onResize = () => this._place();
      if (this._hass) this.hass = this._hass;
    }
    _sys() { return sysFor(this._c, this._hass); }
    // the page lives on <body>, above HA's header and tab bar. Two modes: "all" (a card per group that plays, like Sonos)
    // and "player" (one group big, like Spotify). A card in "all" opens its player; the back arrow returns to "all".
    _buildPage() {
      // np-free: the glass sheet layout (glass-sheet.js) leaves touches on this layer alone
      const host = document.createElement('div'); host.setAttribute('np-free', ''); host.className = 'glass-music-page';
      host.attachShadow({ mode: 'open' }).innerHTML = '<style>' + PAGE + '</style><div class="pg" role="dialog" aria-label="Now playing"><div class="bg"></div><div class="sc"><div class="in">' +
        '<div class="top"><span class="grip"></span><button class="dn" type="button" aria-label="Close">' + svg(PX.down) + '</button><b class="ttl">Now playing</b><i></i></div>' +
        '<div class="all"><div class="cards"></div></div>' +
        '<div class="ply"><div class="hero">' + svg(P.note) + '</div><div class="meta"><div class="t1"></div><div class="t2"></div></div>' +
        '<div class="ctl"><button class="sk" data-c="media_previous_track" aria-label="Previous">' + svg(PX.prev) + '</button>' +
        '<button class="big" data-c="media_play_pause" aria-label="Play or pause"></button>' +
        '<button class="sk" data-c="media_next_track" aria-label="Next">' + svg(PX.next) + '</button></div>' +
        '<div class="vol"><div class="trk"><input type="range" min="0" max="100" step="1" aria-label="Volume"><span class="bub"></span></div></div>' +
        '<button class="spk" type="button">' + SPK + '<span></span><small>Speakers</small></button><div class="lead"></div></div>' +
        '</div></div></div>';
      const r = host.shadowRoot, $ = (q) => r.querySelector(q);
      r.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => this._cmd(b.dataset.c, this._selSess())));
      $('.dn').addEventListener('click', () => { if (this._mode === 'player' && this._sess.length > 1) this._setMode('all'); else this._open(false); });
      $('.spk').addEventListener('click', () => { if (this._pcard) this._pcard.openSheet(); });
      this._wireVol($('.trk'));
      // the speakers sheet of the player: a group card that only shows its sheet
      this._pcard = document.createElement('glass-music-group-card'); this._pcard.setConfig(Object.assign(sharedOf(this._c), { entities: [] })); this._pcard.bare = true;
      $('.lead').appendChild(this._pcard);
      // drag down to close: from the top bar always, from the content when it is scrolled to the top
      const pg = $('.pg'), sc = $('.sc'); let y0 = null, dy = 0, on = false;
      pg.addEventListener('touchstart', (e) => { if (e.target.closest('.trk, .spk, glass-music-group-card') && !e.target.closest('.top')) { y0 = null; return; }
        y0 = e.touches[0].clientY; dy = 0; on = false; this._fromTop = !!e.target.closest('.top'); }, { passive: true });
      pg.addEventListener('touchmove', (e) => {
        if (y0 == null) return; dy = e.touches[0].clientY - y0;
        if (!on) { if (dy > 6 && (this._fromTop || sc.scrollTop <= 0)) { on = true; this._setCy(); } else if (Math.abs(dy) > 6) { y0 = null; return; } else return; }
        if (e.cancelable) e.preventDefault(); this._drive(1 - Math.max(0, dy) / this._cy);
      }, { passive: false });
      const end = () => { if (!on) { y0 = null; return; } this._settle(dy < 110); y0 = null; on = false; };
      pg.addEventListener('touchend', end); pg.addEventListener('touchcancel', end);
      document.body.appendChild(host);
      this._page = host;
    }
    _setMode(m, set) {
      this._mode = m; if (set) this._sel = set.slice();
      if (!this._page) return;
      const r = this._page.shadowRoot;
      this._page.setAttribute('mode', m);
      r.querySelector('.sc').scrollTop = 0;
      const back = m === 'player' && this._sess && this._sess.length > 1, dn = r.querySelector('.dn');
      dn.classList.toggle('back', back); dn.setAttribute('aria-label', back ? 'Everything that plays' : 'Close');
      if (this._hass) safe(() => this._paint());
    }
    connectedCallback() { if (this._c) share(this); if (this._onResize) window.addEventListener('resize', this._onResize); if (this.shadowRoot) this._place(); }
    disconnectedCallback() {
      unshare(this);
      if (this._onResize) window.removeEventListener('resize', this._onResize);
      // keep the page while HA only moves this card around; drop it when the card is really gone
      const nav = this._lastNav;
      setTimeout(() => { if (!this.isConnected && this._page) { this._page.remove(); this._page = null; this._pcard = null; this._cards = []; if (nav) nav.style.translate = ''; } }, 1000);
    }
    _open(o, mode) {
      if (o && !(this._sess && this._sess.length)) return;
      if (o && !this._page) this._buildPage();
      if (!this._page) return;
      if (o) this._setMode(mode || 'player', this._sess[0]);
      this._setCy();
      if (o) requestAnimationFrame(() => requestAnimationFrame(() => this._settle(true))); else this._settle(false);
    }
    // the bottom tab bar of the glass sheet layout (glass-sheet.js), when it is used: the bar sits on it and it sinks away
    _nav() {
      let n = this;
      while (n) { const r = n.getRootNode(); if (!r || !r.host) return null; if (r.host.localName === 'hui-root') return r.querySelector('.np-nav'); n = r.host; }
      return null;
    }
    _setCy() { const b = this.shadowRoot.querySelector('.bar').getBoundingClientRect(); this._cy = Math.max(120, b.top || innerHeight - 200); this._page.style.setProperty('--cy', this._cy + 'px'); }
    _drive(p) {
      if (!this._page) return;
      const pg = this._page.shadowRoot.querySelector('.pg'), bar = this.shadowRoot.querySelector('.bar'), nav = this._nav();
      pg.classList.add('drag'); pg.style.visibility = 'visible'; pg.style.transform = 'translateY(' + Math.round((1 - p) * this._cy) + 'px)';
      pg.style.opacity = Math.min(1, p * 3); pg.style.borderRadius = Math.round(24 * (1 - p)) + 'px ' + Math.round(24 * (1 - p)) + 'px 0 0';
      bar.classList.add('drag'); bar.style.opacity = Math.max(0, 1 - p * 3);
      if (nav) { nav.style.transition = 'none'; nav.style.translate = '0 ' + Math.round(p * 110) + '%'; }
    }
    _settle(open) {
      if (!this._page) return;
      const pg = this._page.shadowRoot.querySelector('.pg'), bar = this.shadowRoot.querySelector('.bar'), nav = this._nav();
      pg.classList.remove('drag'); ['transform', 'opacity', 'visibility', 'borderRadius'].forEach((k) => { pg.style[k] = ''; });
      bar.classList.remove('drag'); bar.style.opacity = '';
      this._page.toggleAttribute('open', open); this.toggleAttribute('expanded', open);
      this._lastNav = nav;
      if (nav) { nav.style.transition = 'translate 380ms cubic-bezier(.2,.8,.2,1)'; nav.style.translate = open ? '0 110%' : ''; }
    }
    _place() {
      // the tab bar sits at the bottom of the screen: its height, not its box (it slides away while the player page is open)
      const nav = this._nav(), h = nav && nav.offsetHeight;
      if (h) { this.style.setProperty('--mb', Math.round(h + 8) + 'px'); return; }
      const off = Number(this._c && this._c.bottom_offset);
      this.style.setProperty('--mb', 'calc(' + (Number.isFinite(off) ? off : 16) + 'px + env(safe-area-inset-bottom, 0px))');
    }
    _wireVol(trk) {
      const gv = trk.querySelector('input');
      gv.addEventListener('input', () => { this._drag = true; this._paintVol(+gv.value); });
      gv.addEventListener('change', () => { this._drag = false; this._setVol(+gv.value); });
    }
    // the group shown in the player: the one that shares the most speakers with what was picked (they move around)
    _selSess() {
      const ss = this._sess || []; if (!ss.length) return null; if (!this._sel) return ss[0];
      let best = ss[0], bo = -1; ss.forEach((x) => { const o = x.filter((e) => this._sel.includes(e)).length; if (o > bo) { bo = o; best = x; } });
      return best;
    }
    _cmd(svc, s) { if (!s || !this._hass) return; const t = this._sys().targetFor(new Set(s)); call(this._hass, 'media_player', svc, { entity_id: t && t.exact ? t.entity : s[0] }); }
    set hass(h) {
      this._hass = h;
      safe(() => {
        if (!this.shadowRoot || !this._cards) return;
        // what plays: speakers in the same group report the same music, so group them by it
        const by = new Map();
        this._sys().ids.forEach((e) => { if (!isAct(h, e)) return; const a = attrs(h, e);
          const k = [a.app_name, a.media_title, a.media_artist].join('|'); if (!by.has(k)) by.set(k, []); by.get(k).push(e); });
        const isPlaying = (set) => set.some((e) => { const s = st(h, e); return !!s && s.state === 'playing'; });
        this._sess = [...by.values()].sort((x, y) => isPlaying(y) - isPlaying(x));
        // (placed again whenever music starts: the tab bar it sits above may not have existed the first time)
        const was = this.hasAttribute('active');
        this.toggleAttribute('active', this._sess.length > 0);
        if (!this._placed || (!was && this._sess.length)) { this._placed = true; requestAnimationFrame(() => this._place()); }
        const sheetOpen = this._cards.some((c) => c.el.isOpen) || (this._pcard && this._pcard.isOpen);
        if (!this._sess.length && this._page && !sheetOpen) this._open(false);
        if (this._page && this._mode === 'all' && this._sess.length === 1 && !sheetOpen) this._setMode('player', this._sess[0]);
        this._paint();
      });
    }
    _info(s) {
      const h = this._hass, a = attrs(h, s[0]);
      return { a, playing: s.some((e) => { const x = st(h, e); return !!x && x.state === 'playing'; }), pic: a.entity_picture || '',
        title: a.media_title || a.app_name || 'Playing', sub: [a.media_artist, a.media_album_name || (a.media_artist ? a.app_name : '')].filter(Boolean).join(' · ') };
    }
    _art(el, pic, tintEl) {
      if (el._pic === pic) return; el._pic = pic; el.style.backgroundImage = pic ? 'url("' + pic + '")' : ''; el.classList.toggle('has', !!pic);
      artColor(pic).then((c) => { if (el._pic !== pic) return; if (c) tintEl.style.setProperty('--tint', c); else tintEl.style.removeProperty('--tint'); });
    }
    _paint() {
      const h = this._hass, lead = this._sess && this._sess[0]; if (!h || !lead) return;
      const sys = this._sys();
      // the mini bar: what plays first
      const L = this._info(lead), R = this.shadowRoot;
      R.querySelector('.t1').textContent = L.title; R.querySelector('.t2').textContent = L.sub;
      this._art(R.querySelector('.art'), L.pic, R.querySelector('.bar'));
      R.querySelector('.badge').textContent = lead.length;
      R.querySelector('.pp').innerHTML = svg(L.playing ? P.pause : P.play);
      if (!this._page) return;
      const r = this._page.shadowRoot, s = this._selSess(), S = this._info(s), pg = r.querySelector('.pg');
      r.querySelector('.ttl').textContent = this._mode === 'all' ? 'Now playing' : s.map(sys.name).join(', ');
      // the page takes the colour of what it shows: the picked group in the player, the first group in the overview
      this._art(r.querySelector('.hero'), S.pic, this._mode === 'player' ? pg : document.createElement('i'));
      if (this._mode === 'all') { if (pg._tp !== L.pic) artColor(L.pic).then((c) => { if (c) pg.style.setProperty('--tint', c); else pg.style.removeProperty('--tint'); }); pg._tp = L.pic; r.querySelector('.hero')._pic = null; }
      else pg._tp = null;
      r.querySelector('.ply .t1').textContent = S.title; r.querySelector('.ply .t2').textContent = S.sub;
      r.querySelector('.big').innerHTML = svg(S.playing ? P.pause : P.play);
      r.querySelector('.spk span').textContent = s.map(sys.name).join(', ');
      const shared = sharedOf(this._c);
      const others = this._sess.filter((x) => x !== s).flat(), t = sys.targetFor(new Set(s));
      if (this._pcard) { this._pcard.members = { speakers: s, group: t && t.exact ? t.entity : null, exclude: others, shared }; this._pcard.hass = h; }
      this._syncCards(sys, shared);
      if (!this._drag) { const vs = s.map((e) => attrs(h, e).volume_level).filter((v) => typeof v === 'number');
        this._paintVol(vs.length ? Math.round(vs.reduce((x, v) => x + v, 0) / vs.length * 100) : 0); }
    }
    _paintVol(v) {
      if (!this._page) return;
      const t = this._page.shadowRoot.querySelector('.trk'); t.style.setProperty('--p', v + '%'); t.classList.toggle('hi', v > 80); t.querySelector('.bub').textContent = v;
      if (!this._drag) t.querySelector('input').value = v;
    }
    _setVol(target) {
      const h = this._hass, s = this._selSess(); if (!h || !s) return;
      const vs = s.map((e) => [e, attrs(h, e).volume_level]).filter((x) => typeof x[1] === 'number'); if (!vs.length) return;
      const d = target / 100 - vs.reduce((t, x) => t + x[1], 0) / vs.length;
      vs.forEach(([e, v]) => call(h, 'media_player', 'volume_set', { entity_id: e, volume_level: Math.round(Math.max(0, Math.min(1, v + d)) * 100) / 100 }));
    }
    // overview: a group card per group that plays; a card keeps following "its" speakers as they join or leave
    _syncCards(sys, shared) {
      const box = this._page.shadowRoot.querySelector('.all .cards'), h = this._hass, used = new Set();
      const next = this._sess.map((set) => {
        let best = null, bo = 0;
        this._cards.forEach((c) => { if (used.has(c)) return; const o = set.filter((e) => c.set.includes(e)).length; if (o > bo) { bo = o; best = c; } });
        if (!best) { const el = document.createElement('glass-music-group-card'); el.setConfig(Object.assign({}, shared, { entities: set })); best = { el, set }; }
        used.add(best); best.set = set; return best;
      });
      this._cards.forEach((c) => { if (!used.has(c) && c.el.isOpen) next.push(c); });   // music being moved: keep its open sheet
      this._cards = next;
      next.forEach((c) => {
        const others = next.filter((o) => o !== c).flatMap((o) => o.set), t = sys.targetFor(new Set(c.set));
        c.el.members = { speakers: c.set, group: t && t.exact ? t.entity : null, exclude: others, shared };
        c.el.onOpen = () => this._setMode('player', c.set);
        c.el.hass = h;
      });
      [...box.children].forEach((n) => { if (!next.some((c) => c.el === n)) n.remove(); });
      next.forEach((c, i) => { if (box.children[i] !== c.el) box.insertBefore(c.el, box.children[i] || null); });
    }
    getCardSize() { return 1; }
    getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  }
  if (!customElements.get('glass-music-mini-player')) customElements.define('glass-music-mini-player', GlassMusicMiniPlayer);

  window.customCards = window.customCards || [];
  [
    { type: 'glass-music-group-card', name: 'Glass music group card', description: 'Sonos-style card for a group of Cast speakers: artwork, play/pause, one group volume slider and a speaker sheet', preview: true },
    { type: 'glass-music-shelf-card', name: 'Glass music shelf card', description: 'Swipeable shelf of playlists and streams with a "Where should it play?" sheet', preview: true },
    { type: 'glass-music-mini-player', name: 'Glass music mini player', description: 'Now-playing bar at the bottom of the screen that opens a full-screen player', preview: false },
  ].forEach((c) => { if (!window.customCards.some((x) => x && x.type === c.type)) window.customCards.push(c); });
})();
