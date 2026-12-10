# Glass Dashboard for Home Assistant

A phone-first, app-like look for Home Assistant: a bottom tab bar, content on frosted glass, and a handful of custom
cards designed to match. Everything is plain JavaScript with no dependencies and no build step.

**[Try it in your browser](https://j3nt3-i.github.io/ha-glass-dashboard/demo/playground.html)** · [Website](https://j3nt3-i.github.io/ha-glass-dashboard/) · Made by [Jente Insing](https://github.com/j3nt3-i)

![Four phones: a home page with scene tiles on a glass sheet over a drawn house at dusk; the climate tab with three thermostats; the vacuum tab; the music tab](docs/images/overview.jpg)

| Component | What it does |
| --- | --- |
| [**glass-sheet**](docs/glass-sheet.md) | Turns one dashboard into an app-like screen: a bottom tab bar from your views, a greeting with date, weather and lights on, and the content on frosted glass with native iOS scrolling and bounce. With your own background picture, the content sits on a glass **sheet** you can slide down to see the picture. Without one, it is a normal scrolling **page** (no sheet, no handle) with glass cards over a slowly drifting colour backdrop made from your theme. |
| [**glass-vacuum-card**](docs/glass-vacuum-card.md) | A robot vacuum card in the style of the vendor apps: battery and status, the live map with the path it drove while it cleans, room picking, suction and mode, and which rooms it is cleaning right now. Works out of the box with the Home Assistant Roborock integration. |
| [**glass-music-cards**](docs/glass-music-cards.md) | Three cards for Cast speakers (and optionally Spotify): a Sonos-style card per group of speakers with one volume slider that keeps their differences, a shelf of radio stations and playlists to start, and a mini player that sits above the tab bar. |
| [**glass-thermo-card**](docs/glass-thermo-card.md) | A simple thermostat tile: room temperature, a big target between − and +, and a soft tint while it heats or cools. |

You can use the cards on any dashboard; they don't need glass-sheet. glass-sheet also works with the cards you
already have.

### Page or sheet

| No picture: a glass page | With a picture: a glass sheet |
| --- | --- |
| <img src="docs/images/page-light.jpg" width="260" alt="The climate tab as a glass page in a light theme"> <img src="docs/images/page-scrolled.jpg" width="260" alt="The music tab scrolled, with a frosted header"> | <img src="docs/images/sheet-low.jpg" width="260" alt="The sheet resting low over a drawing of a house"> <img src="docs/images/sheet-high.jpg" width="260" alt="The sheet slid up"> |

### Your house, in any weather

The picture can follow the weather. Here a script picks one of 56 drawings of a house from Home Assistant's weather,
the sun and the snow on the ground ([try it](https://j3nt3-i.github.io/ha-glass-dashboard/demo/playground.html#bg=house)):

![The same house in sun, rain at dusk, snow, fog and a clear night, behind the glass sheet](docs/images/weather.jpg)

## Requirements

- Home Assistant **2026.3** or newer. That release added the `vacuum.clean_area` action the vacuum card uses for room
  cleaning, and glass-sheet relies on the current dashboard frontend (see [Good to know](#good-to-know)).

## Install

### HACS (custom repository)

1. In HACS, open the three-dot menu > **Custom repositories**.
2. Add `https://github.com/j3nt3-i/ha-glass-dashboard` with type **Dashboard**.
3. Install **Glass Dashboard**. HACS adds the resource `ha-glass-dashboard.js` for you (it holds all components).
   That only works when your dashboard resources are managed in the UI. If you keep them in YAML
   (`lovelace: resources:`), add it yourself:

   ```yaml
   - url: /hacsfiles/ha-glass-dashboard/ha-glass-dashboard.js
     type: module
   ```

4. Reload the browser. In the Companion app, clear its frontend cache too:
   - **iOS:** **Settings > Companion app > Debugging > Reset frontend cache**.
   - **Android:** **Settings > Companion app > Troubleshooting > Reset frontend cache** (in older app versions it is
     under **Debugging**), then force-stop the app and open it again.

### Manual

1. Download [`dist/ha-glass-dashboard.js`](dist/ha-glass-dashboard.js) and put it in `<config>/www/`.
2. **Settings > Dashboards >** three-dot menu > **Resources > Add resource** (don't see **Resources**? Turn on
   **Advanced mode** in your user profile):
   - URL: `/local/ha-glass-dashboard.js?v=1`
   - Type: **JavaScript module**

   Resources in YAML instead? Add `- url: /local/ha-glass-dashboard.js?v=1` with `type: module`.
3. Reload. After an update, raise the `?v=` number so phones fetch the new file.

Only want one component? Load the file you need from [`src/`](src) instead of the bundle, in the same way. Load
either the bundle or `src/` files, never both: whichever loads first wins and the other is silently ignored, so a
forgotten copy in `www/` can hide an update.

## Quick start

Enable the glass layout on a dashboard: open it, **Edit** > three-dot menu > **Raw configuration editor**, and add
one line at the top, next to `views:`:

```yaml
glass_sheet: true
views:
  - title: Home
    path: home
    icon: mdi:home
    type: sections
    max_columns: 1
    sections:
      - type: grid
        cards:
          - type: custom:glass-thermo-card
            entity: climate.living_room
          - type: custom:glass-vacuum-card
            entity: vacuum.robot
  - title: Music
    path: music
    icon: mdi:music
    cards:
      - type: custom:glass-music-shelf-card
        speakers: [media_player.kitchen_nest_mini, media_player.lounge_speaker]
        items:
          - name: Jazz radio
            media_content_id: https://example.com/jazz.mp3
```

Each view becomes a tab (its `icon` and `title` are used). Want your own picture behind it? Add
`glass_sheet: { background: /local/house.jpg }` and the page turns into a sliding sheet. All options are in the
[glass-sheet docs](docs/glass-sheet.md); full examples are in [`examples/`](examples).

## Good to know

- **Made for phones.** It is designed for the Companion app and mobile browsers in portrait. It works on a desktop,
  but that isn't where it shines.
- **Themes.** Everything follows your light or dark theme. On a light theme the thermostat's heat and cool colours get
  deeper so they stay readable, the music and vacuum panels turn to light glass with dark text, and the vacuum's map keeps
  a dark surface so the glowing floor plan stays readable. The mini player and a playing group card keep the colour of
  the album art.
- **Frontend internals.** glass-sheet hooks into parts of the Home Assistant dashboard frontend that are not a public
  API (`hui-root`, `ha-tab-group`, `partial-panel-resolver`). It was last checked on Home Assistant 2026.12 and may
  need an update after a frontend release. The cards only use the normal card API.
- **Mushroom for the tiles.** The scene and lamp tiles on the home page copy the look of
  [Mushroom](https://github.com/piitaya/lovelace-mushroom) cards (template and light cards), which the author's own
  dashboard uses; the screenshots and the demo show look-alike stand-ins. Mushroom is not part of this package and not
  needed for it: install it separately from HACS if you want that look. glass-sheet puts any card on glass.
- **English UI.** Labels are in English for now. Translations are welcome.
- **Your entity names.** The vacuum card finds its battery, status, map and other helpers on the vacuum's own device,
  the way the Roborock integration creates them. For other integrations, set them by hand. See each component's docs.

## Development

The sources live in [`src/`](src). `./build.sh` bundles them into `dist/ha-glass-dashboard.js` (it needs `node` for
a syntax check); commit the rebuilt bundle with your change, since that is the file HACS installs. The
[`demo/`](demo) pages render cards with fake data, so you can try changes without Home Assistant. From the
repository root (the demo pages load `../dist` and `../src`), run:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/demo/`. [`demo/index.html`](demo/index.html) shows every card from the bundle, so
run `./build.sh` after changing `src/`; `demo/thermo.html` and `demo/vacuum.html` load the single files from `src/`.

[`demo/phone.html`](demo/phone.html) runs glass-sheet itself with the cards on a stand-in Home Assistant dashboard (its
options are listed at the top of the file), and [`demo/playground.html`](demo/playground.html) puts that phone next to
a settings panel; both are on the [website](https://j3nt3-i.github.io/ha-glass-dashboard/) too. The screenshots in `docs/images` come from
[`demo/screenshots.mjs`](demo/screenshots.mjs) (Node 22+ and Chrome; run it while the server above is running).
The house drawings come from mijn-huis-header; serve both repositories side by side for the full effect (the top of the script explains). The scene and lamp tiles on the demo's home page are stand-ins for the Mushroom cards on the author's dashboard ([`demo/stand-in-cards.js`](demo/stand-in-cards.js)). The radio logos and playlist covers in [`demo/art`](demo/art) are made up for the demo.

To publish an update, rebuild, commit and create a GitHub release with a version tag (for example `v1.0.1`). HACS
then offers versioned updates; without releases it tracks every commit on the default branch.

## License

[MIT](LICENSE), © 2026 [Jente Insing](https://github.com/j3nt3-i). The house drawings, as seen in `docs/images/overview.jpg`, `docs/images/weather.jpg` and the
playground, come from [mijn-huis-header](https://github.com/j3nt3-i/mijn-huis-header) and are not covered by this
license.
