# Glass music cards

<img src="images/card-music.jpg" width="320" alt="A group card for the Downstairs speakers"> <img src="images/card-music-shelf.jpg" width="320" alt="A shelf of radio stations and playlists">

Three Lovelace cards for Google Cast speakers, with optional Spotify support through Spotcast. They are all in one
file, `src/glass-music-cards.js`.

| Card | What it does |
| --- | --- |
| `custom:glass-music-group-card` | A Sonos-style card for a group of speakers that play together: the speaker names, artwork, title and artist, play/pause and **one volume slider for the group**. Moving the group slider moves every playing speaker by the same amount, so a speaker that was 10% louder stays 10% louder. Tap the card for a sheet with a volume slider per speaker and a tick per speaker to move the music to other speakers. |
| `custom:glass-music-shelf-card` | A swipeable shelf of big covers: playlists, radio streams, anything that can play. Tap a cover and a "Where should it play?" sheet opens: tick speakers (or tap a preset such as "Everywhere"), then Play. If other speakers are already playing, it asks "Stop that and play here" or "Play both". |
| `custom:glass-music-mini-player` | A small "now playing" bar fixed at the bottom of the screen, tinted with the colour of the album art. Tap it for a full-screen player (artwork, previous/play/next, volume, speakers). Swipe it up for an overview with a group card for every group of speakers that is playing. The bar hides while nothing plays. |

The cards follow your theme. On a dark theme they are white text on dark glass; on a light theme the shelf titles and an idle group card take the theme's text colours and the *Where should it play?* and *Speakers* sheets turn to light glass with dark text. The mini player, the Now playing page and a playing group card always take the colour of the album art, with white text.

## Requirements

- Home Assistant with the **Google Cast** integration, and your Cast speakers (Google Nest/Home speakers, Chromecast
  Audio, Nest Hub displays, and so on) as `media_player` entities.
- **Optional: Cast speaker groups.** Speaker groups you create in the Google Home app show up in Home Assistant as their
  own `media_player`. A Cast device can only play one stream, so to play on two speakers at once in sync you need a group
  that holds exactly (or at least) those speakers. Without groups everything works on single speakers.
- **Optional: Spotcast** (the HACS integration, v6 or later). Needed for shelf items with `spotify_uri` and to move a
  Spotify session to other speakers. It uses the services `spotcast.play_media` and `spotcast.transfer_playback`.
  Without Spotcast, Spotify items are hidden.
- **Optional: the Spotify integration.** Its `media_player` lets shelf items light up while their playlist plays
  (`match_playlist`), and lets the group card move a Spotify session with Spotify Connect when Spotcast is missing
  (only to devices Spotify already lists as a source).

## Install

Installed Glass Dashboard through HACS or with `dist/ha-glass-dashboard.js`? Skip steps 1 and 2: the cards are already
included. Use them only if you want just these cards, and never load both.

1. Copy `src/glass-music-cards.js` to `<config>/www/glass-music-cards.js`.
2. Settings > Dashboards > ⋮ > Resources > Add resource: URL `/local/glass-music-cards.js`, type **JavaScript module**.
   (Don't see **Resources**? Turn on **Advanced mode** in your user profile.)
3. Reload the browser. The three cards appear in the card picker (the mini player has no preview there).

## Speakers and groups: shared config

All three cards need to know your speakers. You don't have to repeat the list on every card. A card looks for
`speakers`, `groups`, `spotify` and `presets` in this order:

1. its own config;
2. `window.glassMusic`, if you define it (see below);
3. the value from another glass music card that is on the page (the most recently loaded one wins, so if you put the
   keys on several cards, keep them identical). Previews in the card picker and the card editor don't count, and a card
   you remove (or that loses the key) stops sharing.

A card you add from the card picker only gets a `speakers` list filled in when no shared speakers are found yet.

The simplest setup is to put `speakers` and `groups` on the mini player (or any one card) and leave them off the
others. That works as long as that card is on the same view. If your music cards are spread over several views, use one
of these instead:

- **YAML anchors** (dashboards in YAML mode, or pasted into the raw configuration editor, which expands them on save):

  ```yaml
  - type: custom:glass-music-mini-player
    speakers: &speakers
      - media_player.kitchen_nest_mini
      - media_player.lounge_speaker
    groups: &groups
      - entity: media_player.downstairs
        members: [media_player.kitchen_nest_mini, media_player.lounge_speaker]
  - type: custom:glass-music-shelf-card
    speakers: *speakers
    groups: *groups
    items: [...]
  ```

- **`window.glassMusic`** in a small extra resource file, for example `<config>/www/glass-music-config.js`, added as a
  JavaScript module resource **before** `glass-music-cards.js`:

  ```js
  window.glassMusic = {
    speakers: [
      { entity: 'media_player.lounge_speaker', name: 'Lounge' },
      { entity: 'media_player.kitchen_nest_mini', name: 'Kitchen' },
      { entity: 'media_player.bedroom_display', name: 'Bedroom', icon: 'display' },
    ],
    groups: [
      { entity: 'media_player.downstairs', name: 'Downstairs', members: ['media_player.lounge_speaker', 'media_player.kitchen_nest_mini'] },
    ],
    spotify: 'media_player.spotify_account',
  };
  ```

### Shared options

| Option | Default | Description |
| --- | --- | --- |
| `speakers` | `[]` | Every Cast speaker you want the cards to use. Each item is an entity id, or `{ entity, name, icon }`. `name` defaults to the entity's friendly name. `icon` is `speaker` (default), `display`, an icon such as `mdi:speaker-wireless`, or an SVG path. |
| `groups` | `[]` | Cast speaker groups: `{ entity, name, members }`. `members` lists the speaker entity ids in the group. `name` defaults to the friendly name. |
| `spotify` | none | The Spotify integration's `media_player`. Optional. |
| `presets` | auto | Shortcuts in the shelf's "Where should it play?" sheet: `{ name, subtitle, icon, speakers }`. `icon` is `downstairs`, `upstairs`, `house` (default; a little house with the floor(s) filled in), an `mdi:` icon or an SVG path. `subtitle` defaults to the speaker names. Default: one "Everywhere" preset with all speakers when you have two or more and one of your `groups` contains all of them. `presets: []` hides them. |

### How speakers are combined

When you pick a set of speakers (in the shelf sheet, or by ticking speakers in a group card's sheet), the cards choose
the Cast entity to play on:

- one speaker: that speaker;
- several speakers: the group whose `members` are **exactly** those speakers;
- no exact group: the **smallest** group that contains all of them, and the card says so ("No speaker group for exactly
  these, so it plays on Everywhere");
- no group contains them all: Play is disabled ("No speaker group for these").

So create a Google Home speaker group for every combination you actually use, and list it under `groups`.

## glass-music-group-card

| Option | Default | Description |
| --- | --- | --- |
| `entities` | all `speakers` | The speakers this card is about. The card shows the ones that play (playing, paused or buffering). |
| `name` | none | A fixed title. By default the title is the names of the speakers that play, or of all of them when nothing plays. |
| `group` | none | `media_player` used for play/pause while it plays, typically the Cast group that holds exactly these speakers. By default play/pause goes to the first speaker that plays. |
| `items` | `[]` | Same format as the shelf's `items`. Only used to restart a stream on other speakers when you move the music. Shelf cards that are on the same view are found automatically, so you rarely need this. |
| plus the shared options | | |

**The speakers sheet.** Tap the card. It shows a "Group volume" slider (when two or more speakers play) and every
speaker from `speakers` with a tick and, when it plays, its own volume slider. Ticking a speaker on or off moves the
music:

- **Spotify** (the speaker's `app_name` contains "Spotify"): `spotcast.transfer_playback` to the new speaker or group;
  without Spotcast, `media_player.select_source` on the `spotify` entity when the target is in its source list.
- **A shelf item** (matched by `match_title`, `media_content_id`, or its name as the Cast title): the item is started on
  the new target.
- **Any other stream** with an `http(s)` `media_content_id`: the same URL is started on the new target.
- Otherwise: "This music can't be moved to other speakers."

Speakers that played before and are not part of the new target are turned off. The volumes they had are restored on the
new target after 4 and 9 seconds (new speakers get the average).

## glass-music-shelf-card

| Option | Default | Description |
| --- | --- | --- |
| `items` | required | The covers, see below. |
| `script` | none | Default script for items that have no way to play of their own. |
| `target` | none | Always play on this `media_player`. Tapping a cover then starts it right away, without the "where" sheet. |
| `ask_when_busy` | `true` | When other speakers already play, ask "Stop that and play here" (turns them off) or "Play both". `false` always plays alongside. |
| `pending` | none | `input_text` helper, see [Helpers](#helpers-optional). |
| `pending_target` | none | `input_text` helper, see [Helpers](#helpers-optional). |
| plus the shared options | | |

### Items

| Option | Default | Description |
| --- | --- | --- |
| `name` | required | Title under the cover. |
| `key` | `name` | Id written to the `pending` helper and passed to scripts. |
| `subtitle` | none | Grey line under the title. |
| `image` | none | Cover image URL. |
| `color` | `#5c6bc0` | Cover colour when there is no image. |
| `icon` | music note | `mdi:` icon or SVG path, shown when there is no image. |
| `target` | none | Like the shelf's `target`, for this item only. |
| `match_title` | none | The cover shows an equalizer while a speaker plays media whose `media_title` is exactly this. |
| `match_playlist` | none | The cover shows an equalizer while the `spotify` entity plays a playlist with this name (case and spaces around it are ignored). Needs `spotify`. |

How an item plays. Set **one** of these; the first one found wins. An item with none of them uses the shelf's `script`,
or is hidden.

| Option | Default | Description |
| --- | --- | --- |
| `media_content_id` | none | Calls `media_player.play_media` on the chosen speaker or group. Items with a `media_content_id` also light up while a speaker plays that exact id. |
| `media_content_type` | `music` | Passed to `play_media`. |
| `extra` | Cast metadata | Passed to `play_media` as `extra`. By default the card sends Cast metadata so the speaker (and these cards) show a proper title and image: `{ metadata: { metadataType: 3, title: name, artist: subtitle or name, images: [{ url: image }] } }`. |
| `metadata` | `true` | `false` sends no `extra` at all. |
| `live` | `false` | `true` adds `stream_type: LIVE` to the Cast metadata (radio). |
| `spotify_uri` | none | Calls `spotcast.play_media` with `{ media_player: { entity_id: <target> }, spotify_uri }`. Spotcast wakes sleeping Cast devices, which the Spotify integration can't. Hidden without Spotcast. |
| `script` | none | Calls that script with `data` plus `key`, `target` (the chosen entity) and `mode` (`play`, `replace` or `both`). Hidden if the script doesn't exist. |
| `data` | `{}` | Extra variables for `script`. |

When the user answers "Stop that and play here", the card itself turns the other speakers off before it starts the
item; `mode` is passed to scripts for information only.

## glass-music-mini-player

| Option | Default | Description |
| --- | --- | --- |
| `bottom_offset` | `16` | Distance in px between the bar and the bottom of the screen (the safe area is added). |
| plus the shared options | | |

Put it anywhere on the view (for example at the end); the bar positions itself fixed at the bottom and reserves 92 px
in the layout while it shows. When the glass sheet layout of this repository (`glass-sheet.js`) is used, the bar sits on
top of its bottom tab bar and the tab bar slides away while the full-screen player is open.

The full-screen player is added to the page's `<body>`, above Home Assistant's header. Close it by dragging it down or
with the chevron.

## Styling

| CSS variable | Default | Description |
| --- | --- | --- |
| `--glass-music-sheet-bottom` | 66 px above the safe area | Where the sheets (speakers, "where should it play") sit. The default leaves room for a bottom tab bar. Set it in your theme, e.g. `glass-music-sheet-bottom: 16px`. |

## Helpers (optional)

The shelf card works without any helpers. Two `input_text` helpers add sharing between screens:

- **`pending`** holds the key of the item whose "Where should it play?" sheet is open. The card writes it when a cover is
  tapped and clears it when the sheet closes. Every dashboard that shows the shelf opens the same sheet, and automations
  can react to it (for example to open the sheet from a button, set the helper to an item's key).
- **`pending_target`** holds the chosen target while the card asks "Stop that and play here, or play both?". Other screens
  then show the same question. An automation can also set it (together with `pending`, in either order) to make the
  card ask.

Create them under Settings > Devices & services > Helpers > Text, or in YAML:

```yaml
input_text:
  glass_music_pending:
    name: Music pending item
    max: 255
  glass_music_pending_target:
    name: Music pending target
    max: 255
```

```yaml
type: custom:glass-music-shelf-card
pending: input_text.glass_music_pending
pending_target: input_text.glass_music_pending_target
items: [...]
```

If a helper is configured but doesn't exist, the card simply works without it.

## Scripts (optional)

Most items don't need a script: `media_content_id` and `spotify_uri` play directly. A script is useful when one item has
to do more (set a volume first, pick a stream by time of day, use another integration). The card calls it with `key`,
`target` and `mode`.

A generic example that keeps the list of streams in Home Assistant instead of in the dashboard:

```yaml
script:
  glass_music_play:
    alias: Play music item
    mode: restart
    fields:
      key:
        description: Item key from the shelf card
        required: true
        selector:
          text:
      target:
        description: Speaker or Cast group to play on
        required: true
        selector:
          entity:
            domain: media_player
      mode:
        description: play, replace or both (the card already turned other speakers off for replace)
        required: false
        selector:
          text:
    variables:
      library:
        news:
          name: News radio
          url: https://example.com/news-stream.mp3
          logo: https://example.com/news-logo.png
        focus:
          name: Focus playlist
          spotify_uri: spotify:playlist:REPLACE_WITH_PLAYLIST_ID
      item: "{{ library.get(key) }}"
    sequence:
      - condition: template
        value_template: "{{ item is not none and target not in ['', none] }}"
      - if:
          - condition: template
            value_template: "{{ item.spotify_uri is defined }}"
        then:
          - action: spotcast.play_media
            data:
              media_player:
                entity_id: "{{ target }}"
              spotify_uri: "{{ item.spotify_uri }}"
        else:
          - action: media_player.play_media
            target:
              entity_id: "{{ target }}"
            data:
              media_content_id: "{{ item.url }}"
              media_content_type: music
              extra:
                metadata:
                  metadataType: 3
                  title: "{{ item.name }}"
                  artist: "{{ item.name }}"
                  images:
                    - url: "{{ item.logo }}"
                stream_type: LIVE
```

```yaml
type: custom:glass-music-shelf-card
script: script.glass_music_play   # used by every item below
items:
  - name: News radio
    key: news
    match_title: News radio       # the Cast title the script sets
  - name: Focus
    key: focus
    match_playlist: Focus playlist
```

## Group volume as a helper (optional)

The group card's volume slider needs nothing in Home Assistant: the card moves the speakers itself. If you also want a
group volume that voice assistants, physical knobs or other cards can use, these two automations keep an
`input_number` and the playing speakers in step, with the same "keep the differences" behaviour.

```yaml
input_number:
  music_group_volume:
    name: Music group volume
    min: 0
    max: 100
    step: 1
    unit_of_measurement: "%"

automation:
  - alias: "Music: group volume moves all playing speakers"
    description: >-
      Moves every playing speaker by the same amount, so their differences stay. Only reacts to changes made by a
      person, not to the sync automation below.
    mode: restart
    trigger:
      - platform: state
        entity_id: input_number.music_group_volume
    condition:
      - condition: template
        value_template: >-
          {{ trigger.to_state.context.user_id is not none and trigger.from_state is not none
             and trigger.to_state.state != trigger.from_state.state }}
    action:
      - variables:
          speakers:
            - media_player.lounge_speaker
            - media_player.kitchen_nest_mini
            - media_player.bedroom_display
          playing: >-
            {% set ns = namespace(l=[]) %}
            {% for e in speakers %}
              {% if states(e) in ['playing', 'paused', 'buffering'] and state_attr(e, 'volume_level') is number %}
                {% set ns.l = ns.l + [e] %}
              {% endif %}
            {% endfor %}
            {{ ns.l }}
          wanted: "{{ (trigger.to_state.state | float(0)) / 100 }}"
      - condition: template
        value_template: "{{ playing | count > 0 }}"
      - variables:
          average: "{{ (playing | map('state_attr', 'volume_level') | sum) / (playing | count) }}"
      - repeat:
          for_each: "{{ playing }}"
          sequence:
            - action: media_player.volume_set
              target:
                entity_id: "{{ repeat.item }}"
              data:
                volume_level: >-
                  {{ [0, [1, (state_attr(repeat.item, 'volume_level') | float(0)) + wanted - average] | min] | max | round(2) }}
              continue_on_error: true

  - alias: "Music: group volume follows the speakers"
    description: Keeps the group volume at the average of the playing speakers. Never moves the speakers itself.
    mode: restart
    trigger:
      - platform: state
        entity_id: &music_speakers
          - media_player.lounge_speaker
          - media_player.kitchen_nest_mini
          - media_player.bedroom_display
        attribute: volume_level
      - platform: state
        entity_id: *music_speakers
    action:
      - delay:
          milliseconds: 800
      - variables:
          speakers: *music_speakers
          playing: >-
            {% set ns = namespace(l=[]) %}
            {% for e in speakers %}
              {% if states(e) in ['playing', 'paused', 'buffering'] and state_attr(e, 'volume_level') is number %}
                {% set ns.l = ns.l + [e] %}
              {% endif %}
            {% endfor %}
            {{ ns.l }}
      - condition: template
        value_template: "{{ playing | count > 0 }}"
      - variables:
          average: "{{ ((playing | map('state_attr', 'volume_level') | sum) / (playing | count) * 100) | round(0) }}"
      - condition: template
        value_template: "{{ (states('input_number.music_group_volume') | float(-1)) != average }}"
      - action: input_number.set_value
        target:
          entity_id: input_number.music_group_volume
        data:
          value: "{{ average }}"
```

(YAML anchors such as `&music_speakers` only work inside one YAML file. In the automation editor, write the list out.
The examples use the `trigger:` / `platform:` / `condition:` / `action:` keys, which work on Home Assistant 2024.8 and
later; newer versions also accept `triggers:` / `trigger:` / `conditions:` / `actions:`.)

## Example

A full example is in [`examples/glass-music-cards.yaml`](../examples/glass-music-cards.yaml). The short version:

```yaml
type: vertical-stack
cards:
  - type: custom:glass-music-mini-player
    speakers:
      - entity: media_player.lounge_speaker
        name: Lounge
      - entity: media_player.kitchen_nest_mini
        name: Kitchen
      - entity: media_player.bedroom_display
        name: Bedroom
        icon: display
    groups:
      - entity: media_player.downstairs
        name: Downstairs
        members: [media_player.lounge_speaker, media_player.kitchen_nest_mini]
      - entity: media_player.whole_house
        name: Whole house
        members: [media_player.lounge_speaker, media_player.kitchen_nest_mini, media_player.bedroom_display]
  - type: custom:glass-music-group-card
    name: Downstairs
    entities: [media_player.lounge_speaker, media_player.kitchen_nest_mini]
    group: media_player.downstairs
  - type: custom:glass-music-shelf-card
    items:
      - name: News radio
        subtitle: Radio
        image: https://example.com/news-logo.png
        media_content_id: https://example.com/news-stream.mp3
        live: true
      - name: Focus
        subtitle: Playlist
        spotify_uri: spotify:playlist:REPLACE_WITH_PLAYLIST_ID
```

## Troubleshooting

- **A card says "No speakers configured".** It found no `speakers` in its own config, in `window.glassMusic` or on another
  card on the page. Only cards on the view you have open share their config, and a card hidden by `visibility:` conditions
  or inside a `conditional` card doesn't share either. Put the keys on a card that is always shown, or use a YAML anchor
  or `window.glassMusic`.
- **A cover is missing.** It has no way to play that works here: a `spotify_uri` without Spotcast installed, a `script`
  that doesn't exist, or none of `media_content_id`, `spotify_uri`, `script`.
- **"No speaker group for these".** Create a speaker group with those speakers in the Google Home app and add it to
  `groups`.
- **Album art has no colour tint.** The tint is read from the artwork in the browser; artwork served without CORS headers
  can't be read, and the card stays neutral.
- **Spotify can't be moved.** Install Spotcast, or start Spotify on that device once from the Spotify app so it appears
  in the Spotify integration's source list.
