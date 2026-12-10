# Glass Vacuum Card

<img src="images/card-vacuum.jpg" width="320" alt="The vacuum card: battery, bin and status, the robot, and Clean and Dock buttons">

A robot vacuum card for Home Assistant, modelled on the Roborock app.

- **Idle:** battery, bin and status tiles, with a top-down picture of the robot. A green LED pulses while it charges.
- **Clean** opens a *Start cleaning* panel. Choose *Whole house* or *Rooms* (pick one or more), set suction and cleaning mode, then press **Start · Kitchen**, **Start · 2 rooms** and so on.
- **Off it goes:** when it starts, the robot in the picture backs out of its dock and drives up over the tiles, which fade, before the map comes in. When it has docked again it comes back from the top over the map, and the tiles return. (Not with reduced motion.)
- **While it cleans:** a live floor plan that follows the robot and shows the path it drove as a glowing line, like the Roborock app (swipe to pan, pinch to zoom), the percentage done next to the status (*Cleaning · Kitchen · 42% done*), and a mode bar (*Vacuum · Balanced ›*) for changing suction and mode. **Pause** and **Resume** are on the main button. The panel shows which rooms were picked. They are greyed out because they can't change mid-run, and the room the robot is in has a pulsing **Now** label.
- **Dock** sends it home.
- **Cog (robot panel):** switches for auto-empty, do not disturb and child lock, *Empty bin now* (tap twice to confirm), voice volume and maintenance counters. *All settings* opens Home Assistant's own dialog for the vacuum.

The card has a frosted "glass" look that follows your theme: dark glass with white text on a dark theme, light glass with dark text on a light one. The map always sits on a dark surface, like a screen, so the glowing floor plan stays readable. It fits the rest of the `ha-glass-dashboard` cards, but it also works on its own.

## Requirements

- Home Assistant with a `vacuum` entity.
- **Recommended: the official [Roborock integration](https://www.home-assistant.io/integrations/roborock/).** The card looks up the other entities of the vacuum's device in Home Assistant's entity registry and picks the helpers by the names the Roborock integration gives them internally (its translation keys), so renamed entities are still found. What a robot offers differs per model: the Q-series has an *Empty dustbin* button, auto-empty and a cleaning mode select, and the S-series has *Dust emptying* and one map picture per saved floor. Parts your robot doesn't have are hidden. See [How entities are found](#how-entities-are-found).
- **Other vacuum integrations** work too, but set their helper entities by hand. These features need nothing extra:
  - status
  - suction (from `fan_speed_list` / `fan_speed`)
  - Clean, Pause, Resume and Dock
  - battery, when the integration has a battery sensor (device class *battery*) on the vacuum's device. If yours doesn't, set `battery:`. Before Home Assistant 2026.8, the vacuum's own `battery_level` attribute is used as a last fallback. Newer versions removed that attribute.
  - the map, when the integration has an `image` (or `camera`) entity on the vacuum's device. Use `map_style: image` for maps that don't come from Roborock.

  For everything else (cleaning mode, auto-empty and so on), set the entities you have in the options below. Anything you don't have is simply hidden.
- Room cleaning needs Home Assistant **2026.3** or newer (the `vacuum.clean_area` action) and an integration that supports it. See [Rooms](#rooms).

## Install

Installed Glass Dashboard through HACS or with `dist/ha-glass-dashboard.js`? Skip steps 1 and 2: the card is already
included. Use them only if you want just this one component, and never load both.

1. Copy `src/glass-vacuum-card.js` to `/config/www/glass-vacuum-card.js`.
2. Add it as a dashboard resource. Go to **Settings → Dashboards → ⋮ → Resources → Add resource**, enter URL `/local/glass-vacuum-card.js` and choose type **JavaScript module**. (Don't see **Resources**? Turn on **Advanced mode** in your user profile.)
3. Reload the browser, then add a card:

```yaml
type: custom:glass-vacuum-card
entity: vacuum.roborock_s8
```

## Options

Only `entity` is required. For every entity option:

- **Explicit entity id:** the card uses it as given. This always wins.
- **`false`:** switches the part off.
- **Not set:** the card looks for it, as described in [How entities are found](#how-entities-are-found). The *Default* column shows the name it tries last, where `<p>` is the vacuum's object id (the part after `vacuum.`).
- **Entity that doesn't exist:** the part is hidden. The card shows no error.

| Option | Default | Description |
|---|---|---|
| `entity` | **required** | The vacuum entity. |
| `name` | friendly name of the vacuum, else `Vacuum` | Title of the card. |
| `entity_prefix` | object id of `entity` | Prefix for the `<p>` names below. Set it if your helper entities are named differently from the vacuum, for example `vacuum.robot` but `sensor.roborock_s8_battery`. When set, these names are tried before the device lookup. |
| `battery` | `sensor.<p>_battery` | Battery level in %. The device lookup takes the sensor with device class *battery*. Last fallback: the vacuum's `battery_level` attribute (Home Assistant before 2026.8). |
| `status` | `sensor.<p>_status` | Detailed status, used for *charging* and *fully charged*. Falls back to the vacuum state. Without it, *docked and below 100 %* counts as charging. |
| `current_room` | `sensor.<p>_current_room` | Room the robot is in. Shows as *Cleaning · Kitchen* and as the **Now** label on the matching room. A room matches when the sensor's state equals its `name` or `area`, ignoring case and `_`. |
| `progress` | `sensor.<p>_cleaning_progress` | Percentage done, shown next to the status while it runs (*· 42% done*). |
| `mode` | `select.<p>_cleaning_mode` | Cleaning mode select. `vacuum`, `mop` and `vac_and_mop` get icons and nice labels. Other options are shown as they are, except `customized` (the app's per-room settings): it can't be picked in the card, but shows as *Custom* in the mode bar when it is active. |
| `dustbin` | `button.<p>_empty_dustbin` | *Empty bin now* in the robot panel. Accepts a `button` (pressed), a `script` or a `switch` (turned on). |
| `auto_empty` | `switch.<p>_dust_collection` | Auto-empty switch. Also drives the *Bin: Auto / Manual* tile. |
| `dnd` | `switch.<p>_do_not_disturb` | Do not disturb switch. |
| `child_lock` | `switch.<p>_child_lock` | Child lock switch. |
| `volume` | `number.<p>_volume` | Voice volume slider. Accepts a `number` or an `input_number`. |
| `map` | `image.<p>_map` | `image` or `camera` entity with the live map. Shown while the robot works. Tap the robot picture to peek at it when idle. Without a map, the battery, bin and status tiles stay in place while it runs. |
| `map_style` | `plan` | `plan` redraws a Roborock map as a clean blueprint-style floor plan and follows the robot. The path the robot drove (the light blue line Roborock draws in the map while it cleans) comes along as a glowing line. It needs solid room colours, as on the Roborock Q-series map; the robot is drawn where it finds a small white dot. On a map with a white background the picture is shown as it is. `image` always shows the map picture unchanged. Use `image` for non-Roborock maps, or when the plan looks wrong. |
| `room_labels` | `{}` | Plan style only: labels per room colour in the map picture, for example `{ '217,136,128': Living room }`. Find a room's colour with any colour picker on the map image. |
| `maintenance` | main brush, side brush, filter, sensors | List of `{ name, entity }`. The default finds the Roborock *time left* sensors (else *time used*) for the main brush, side brush, filter and sensors, or uses `sensor.<p>_main_brush_time_left` / `_side_brush_…` / `_filter_…` / `_sensor_…`, falling back to `…_time_used`. The unit comes from the entity (default `h`). Set `false` to hide. |
| `rooms` | `[]` | Rooms for room cleaning. See [Rooms](#rooms). |
| `job_helper` | none | An `input_text` that remembers which rooms were started. See [Job helper](#job-helper-optional). |
| `image` | built-in drawing | URL of your own top-down robot picture, for example `/local/robot.png`. |
| `led` | `{ x: 50, y: 18.5 }` with the built-in drawing, hidden with your own `image` | Position of the green charging LED, in % of the picture's width and height. Set `false` to hide it. |

## How entities are found

For each entity option you don't set, the card tries these in order and takes the first entity that exists:

1. **The vacuum's device.** The card reads Home Assistant's entity registry and looks at the other entities on the same device as the vacuum. It picks them by the Roborock integration's translation keys:

   | Option | Roborock translation keys |
   |---|---|
   | `status` | `status`, `q7_status`, `a01_status` |
   | `current_room` | `current_room` |
   | `progress` | `clean_percent` |
   | `mode` | `cleaning_mode` |
   | `dustbin` | `empty_dustbin` (button), `dust_emptying` (switch) |
   | `auto_empty` | `dust_collection` |
   | `dnd` | `dnd_switch` |
   | `child_lock` | `child_lock` |
   | `volume` | `volume` |
   | `map` | `map` |
   | `maintenance` | `main_brush_time_left` / `main_brush_life`, and the same for `side_brush`, `filter` and `sensor` |

   The battery is the sensor with device class *battery*. For the map, if no image has the `map` key, the card takes the image named after the robot's selected map (the S-series has one image per saved floor), else the first `image` and then the first `camera` on the device.
2. **The `<p>` name** from the *Default* column, for example `sensor.<p>_battery`.

With `entity_prefix` set, step 2 comes first. Helpers of other integrations usually have other translation keys, so apart from the battery and the map, set them by hand.

## Rooms

```yaml
rooms:
  - name: Kitchen
    area: kitchen
    icon: mdi:silverware-fork-knife
  - name: Living room
    area: living_room
    icon: mdi:sofa
```

- `name`: label in the card.
- `area` (required): a **Home Assistant area id**. Find it in the URL at **Settings → Areas** (for example `/config/areas/area/living_room`).
- `icon`: optional, any `mdi:` icon.

When you press **Start** with rooms picked, the card calls:

```yaml
action: vacuum.clean_area
target:
  entity_id: vacuum.roborock_s8
data:
  cleaning_area_id: [kitchen, living_room]
```

For this to work:

1. You need Home Assistant **2026.3** or newer, which added the `vacuum.clean_area` action, and a vacuum integration that supports it. The Roborock integration does. To check, open **Developer tools → Actions** and look for *Vacuum: Clean area*.
2. Link the robot's rooms (map segments) to your Home Assistant areas. Do this in the vacuum entity's settings in Home Assistant, which map each segment to an area. Every area you list in `rooms` must be linked to a segment.

**Whole house** calls `vacuum.start`. Without `rooms`, the card only offers Whole house.

## Job helper (optional)

While the robot runs, the panel shows which rooms were started. Without a helper, only the browser that pressed **Start** knows the selection, and it forgets it when the page reloads. On other devices, or when the run was started elsewhere (the vendor app, a schedule), no rooms are ticked. The room the robot is in still shows **Now**.

To show the picked rooms on every device:

1. Create a text helper. Go to **Settings → Devices & services → Helpers → Create helper → Text**, name it `Glass vacuum job` and set **Maximum length** to `255`. This gives `input_text.glass_vacuum_job`.
2. Add it to the card:

   ```yaml
   job_helper: input_text.glass_vacuum_job
   ```

   On Start, the card writes `<area,area,…>|<timestamp>` to the helper (`full|<timestamp>` for Whole house). The timestamp makes every start a state change.
3. Add an automation that clears the helper after the robot has been docked for 2 minutes. With the helper set and empty during a run, the panel says *Started outside this dashboard*.

```yaml
alias: Vacuum - clear job after docking
triggers:
  - trigger: state
    entity_id: vacuum.roborock_s8
    to: docked
    for: "00:02:00"
actions:
  - action: input_text.set_value
    target:
      entity_id: input_text.glass_vacuum_job
    data:
      value: ""
  # Optional: put the cleaning mode back to "vacuum" after every run
  # (useful if you mop only now and then). Remove if you don't want this,
  # or if your robot has no cleaning mode select.
  - action: select.select_option
    target:
      entity_id: select.roborock_s8_cleaning_mode
    data:
      option: vacuum
mode: single
```

## Robot picture

By default the card shows a neutral drawing of a robot vacuum seen from above. The card shows the top ~58 % of the square picture, peeking up from the bottom of the card. To use a photo of your own robot:

- Take or find a **top-down** picture: robot seen straight from above, front at the top.
- Crop it **square**, with the robot filling the frame. Give it a **transparent background**, as a PNG or WebP.
- Put it in `/config/www/` and set `image: /local/robot.png`.
- To have the charging LED on your photo, set `led: { x: …, y: … }` to its position in % of the picture. Measure it in any image editor.

Use only pictures you are allowed to use. Product photos from manufacturers are usually copyrighted. If the image fails to load, the card falls back to the drawing.

## Example

See [`examples/glass-vacuum-card.yaml`](../examples/glass-vacuum-card.yaml).

```yaml
type: custom:glass-vacuum-card
entity: vacuum.roborock_s8
name: Robot
job_helper: input_text.glass_vacuum_job
rooms:
  - { name: Kitchen, area: kitchen, icon: mdi:silverware-fork-knife }
  - { name: Living room, area: living_room, icon: mdi:sofa }
  - { name: Hallway, area: hallway, icon: mdi:door }
```

A non-Roborock vacuum with a camera map and only a few extras. Set the helper entities by hand:

```yaml
type: custom:glass-vacuum-card
entity: vacuum.my_robot
map: camera.my_robot_map
map_style: image
battery: sensor.my_robot_battery
mode: false
maintenance:
  - { name: Filter, entity: sensor.my_robot_filter_left }
```
