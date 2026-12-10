# glass-sheet

<img src="images/page-light.jpg" width="240" alt="Page mode: a glass page over a colour backdrop, in a light theme"> <img src="images/sheet-low.jpg" width="240" alt="Sheet mode: the sheet resting low over a picture"> <img src="images/sheet-high.jpg" width="240" alt="Sheet mode: the sheet slid up">

Try every option in the [playground](https://j3nt3-i.github.io/ha-glass-dashboard/demo/playground.html): it builds the config for you.

A phone-first layout for a Home Assistant dashboard. `glass-sheet.js` turns one Lovelace dashboard into an app-like
screen:

- a **bottom tab bar** built from the dashboard's views;
- the view content on **frosted glass**, with native scrolling, the iOS bounce, and a guard that stops the Companion
  app's pull-to-refresh from firing by accident;
- a **greeting** at the top ("Good morning, Alex!") with the date, the weather and how many lights are on;
- behind it all, either your own **background picture** or an ambient colour **backdrop**.

It has two modes:

| Mode | When | What you get |
| --- | --- | --- |
| `sheet` | default when a background picture is set | The picture is a fixed background (like the map in a maps app). The content sits on a glass sheet that rests **low** (picture visible) or **high** (a strip of the picture stays above it). Drag the sheet by its handle; let go halfway and it goes all the way. |
| `page` | default without a picture | No sheet and no handle: a normal page. The greeting is its big title and scrolls away with it, the cards are glass over a slowly drifting colour backdrop made from your theme colours, and the header turns to frosted glass once you scroll. |

It is a plain JavaScript module with no dependencies. It does not add a card: it restyles the dashboard it is enabled
on and leaves every other dashboard alone.

## Install

Installed Glass Dashboard through HACS or with `dist/ha-glass-dashboard.js`? Skip steps 1 and 2: glass-sheet is
already included. Use them only if you want just this one component, and never load both.

1. Copy `src/glass-sheet.js` to `<config>/www/glass-sheet.js`.
2. In Home Assistant go to **Settings > Dashboards**, open the three-dot menu, choose **Resources** and add (don't see
   **Resources**? Turn on **Advanced mode** in your user profile):
   - URL: `/local/glass-sheet.js`
   - Resource type: **JavaScript module**
3. Enable it on a dashboard (next section) and reload the page.

After updating the file, add a version query to the resource URL (for example `/local/glass-sheet.js?v=2`) so browsers
and the Companion app pick up the new copy.

## Enable it on a dashboard

The layout is opt-in per dashboard. Open the dashboard, choose **Edit**, then the three-dot menu > **Raw configuration
editor**, and add a top-level `glass_sheet:` key next to `views:`.

All defaults (page mode, aurora backdrop). An empty `glass_sheet:` key, for example with every option commented
out, also switches it on with the defaults:

```yaml
glass_sheet: true
views:
  - title: Home
    path: home
    icon: mdi:home
    cards: []
```

With a background picture (sheet mode) and a few options:

```yaml
glass_sheet:
  background: /local/house.jpg          # put the file in <config>/www/
  background_dark: /local/house-night.jpg
  background_position: center top
  weather_entity: weather.home
  low_views: [home]                     # opens with the sheet low; the others open high
views:
  - title: Home
    path: home
    icon: mdi:home
    type: sections
    sections: []
  - title: Climate
    path: climate
    icon: mdi:thermostat
    type: sections
    sections: []
  - title: Media
    path: media
    icon: mdi:music
    type: sections
    sections: []
    glass_sheet:
      start: low                        # per-view override
```

Complete examples: [`examples/glass-sheet-dashboard.yaml`](../examples/glass-sheet-dashboard.yaml) (sheet mode) and
[`examples/glass-sheet-page-mode.yaml`](../examples/glass-sheet-page-mode.yaml) (page mode).

### Fallback: enable it from JavaScript

Some dashboards cannot hold extra keys, for example strategy-generated dashboards. For those, set a global in a small
resource or script of your own. It is read every second, so the load order does not matter:

```js
window.glassSheet = {
  dashboards: ['my-dashboard'],   // URL paths: the part after the first "/", e.g. /my-dashboard/home
  background: '/local/house.jpg', // any option below except `enabled` can be set here too
};
```

Options in `window.glassSheet` act as defaults for every enabled dashboard; a dashboard's own `glass_sheet:` options
win. `glass_sheet: false` (or `glass_sheet: { enabled: false }`) in a dashboard's own config turns it off even when it
is listed. `enabled` in `window.glassSheet` has no effect: leave a dashboard out of `dashboards` instead.

## Options

All options are optional.

| Option | Default | Description |
| --- | --- | --- |
| `mode` | `sheet` with a picture, otherwise `page` | `sheet` or `page` (see above). |
| `background` | none | Picture URL (for example `/local/house.jpg`) or a CSS gradient (`linear-gradient(...)`). |
| `background_dark` | `background` | Picture used while Home Assistant's theme is in dark mode. |
| `background_position` | `center` | CSS `background-position` of the picture, e.g. `center top`. |
| `background_size` | `cover` | CSS `background-size` of the picture. |
| `backdrop` | `aurora` | Page mode without a picture: `aurora` (drifting colour blobs), `gradient` (a still gradient) or `none` (the plain theme background). |
| `backdrop_colors` | theme colours | Up to 4 CSS colours for the backdrop. Default: `--primary-color`, `--accent-color` and two hues derived from them. |
| `low_views` | the first view | Sheet mode: a view path or index (counting from 0), or a list of them, for the views that open with the sheet low. All other views open high. |
| `greeting` | `true` | Show the greeting at the top. |
| `greeting_views` | the first view | Which views show the greeting: a view path or index, a list of them, or `all`. |
| `weather_entity` | the first `weather.*` entity | Weather shown in the greeting. `none` hides the weather. |
| `show_date` | `true` | Show the date in the greeting. |
| `show_lights` | `true` | Show how many `light.*` entities are on. |
| `enabled` | `true` | `false` switches the layout off for this dashboard. Only in the dashboard's own `glass_sheet:`. |

Per view, in the view's own config:

| Option | Default | Description |
| --- | --- | --- |
| `glass_sheet.start` | from `low_views` | `low` or `high`: where the sheet opens for this view (sheet mode). |
| `glass_sheet.tab` | `true` | `false` hides the view from the tab bar. |
| `glass_sheet.greeting` | from `greeting_views` | `true` or `false`: show the greeting on this view. |

## How views become tabs

Every view gets a tab, in the order of the dashboard, using the view's `icon` (default `mdi:circle`) and `title`. Keep
titles short: a phone fits about five tabs. Views get no tab when they are a subview (`subview: true`), when their
`visible` setting hides them from the current user, or when they set `glass_sheet: { tab: false }`. They can still be
opened with a `navigate` action.

Tapping the tab you are already on raises the sheet (sheet mode) or scrolls back to the top. Every view is built once in
the background, so switching tabs is instant. The browser's back button works as usual.

## Sheet mode

- The **low** position is fitted so that the first section of the first low view just shows above the tab bar (at most
  down to 45% of the screen). Put the things you want to see at a glance, such as scenes, in that first section.
  Fitting needs a sections view (`type: sections`); for other view types (masonry, panel, sidebar) the sheet uses a
  fixed low position.
- The **high** position leaves a strip of the picture visible under the header.
- The sheet only comes down when you drag its **handle**. A scroll inside the content stops at the top of the page.
- When the bottom edge of the picture is light (snow, a bright photo), cards are drawn as light glass with dark text
  while the sheet is low. This needs a picture on the same origin as Home Assistant (for example `/local/...`).
- A picture that does not fill the screen (for example `background_size: 100% auto` for a drawing as wide as the
  screen) is continued below with the colour of its bottom edge (in the lower half of the screen; same origin needed
  too), so a lawn simply goes on.
- The header text, greeting and cards use white text, which suits most photos. A dark or busy picture works best.

## Page mode

- It is a normal page, not a sheet: there is no glass panel, no handle and nothing to drag. The whole screen scrolls.
- The greeting is the page's big title and scrolls away with the content (or the cards start right below the header
  when `greeting: false`). Once the page scrolls under the header, the header turns to frosted glass.
- Text and cards follow your theme, in light and dark mode. Cards are drawn semi-transparent, so the backdrop glows
  through them.
- The `aurora` backdrop is four large soft blobs that drift very slowly. They only move with `transform`, so the GPU
  handles them cheaply, and they stand still when the device asks for reduced motion.
- You can still set a `background` picture with `mode: page`. It then replaces the backdrop.

## Notes

- **Phones first.** It is designed for phones and the Companion app (portrait). It also runs on a tablet or a desktop
  browser, where the sheet moves with the mouse wheel. With Home Assistant's sidebar docked, the background, the
  content and the tab bar start at the sidebar's edge. It is not designed for wide screens, though.
- **iOS bounce.** The content area keeps the native rubber-band bounce (`overscroll-behavior-y: contain`). One spare
  pixel at the top keeps iOS scrolling the content instead of starting the Companion app's pull-to-refresh. Pulls on
  the header, the strip above the sheet and the tab bar are cancelled for the same reason. Layers that set the
  attribute `np-free` (for example a full-screen player) are left alone.
- **Card styling.** Inside the content area the script sets these CSS variables, which cards can read (for example
  with card_mod): `--np-cardnow` (the current card fill), `--np-scene-blur` (a backdrop blur for cards on the
  picture), and `--np-scene-fg` and `--np-scene-fg2` (primary and secondary text colours for those cards). The text
  colours are always set: white by default, dark while the sheet is low on a light picture, and the theme's text
  colours in page mode.
- **Advanced hooks.**
  - Another script can supply the background picture at runtime by writing
    `localStorage['np-house-last'] = JSON.stringify({ house: '<url>' })`. It is read every second and takes precedence
    over `background`. This is useful for a picture that changes with the time of day or the weather.
  - The background holds an element with the attribute `np-header-host`. Its shadow root contains an empty
    `<ha-card np-host>` that fills the screen, where another script can render animated content.
- **Coming back to the app.** iOS sometimes drops blur layers after an app has been in the background. The script
  rebuilds its own glass layers when the app comes back, and briefly toggles `--np-scene-blur` for cards that use it.

## Known limitations

- **Editing.** The dashboard editor's view tabs are hidden while the layout is on. To edit a view, open it with the
  bottom tabs and use the editor as usual. For big changes, the raw configuration editor is easiest.
- **Strategy dashboards** generate their own config, so `glass_sheet:` cannot be added there. Use `window.glassSheet`.
- **Turning it on or off** on a dashboard that is already open needs a page reload.
- **English only.** The greeting and the date are in English.
- **Light groups** count as lights, so a group and its members are counted separately in "lights on".
- **Home Assistant internals.** The script works with Home Assistant's own dashboard elements (`hui-root`, `#view`,
  `hui-view`) and its page cache. A future frontend release can change those. If the layout breaks after an update,
  remove the resource and the dashboard works as a normal dashboard again.
- The script registers one CSS custom property (`--np-cardnow`) and uses the `np-` prefix for its attributes, classes
  and variables.
