# Glass Thermostat Card

<img src="images/card-thermo.jpg" width="360" alt="Two thermostat tiles: heating to 21.5 degrees and idle at 19">

A thermostat tile that does one thing well: show the room temperature and let you nudge the target up or down.

- A round badge with the current room temperature, next to the room name and what the thermostat is doing
  (Heating / Cooling / Idle / Off, or whatever the thermostat reports).
- The target temperature, large, between two round **−** and **+** buttons.
- While the thermostat heats, the whole card takes a soft orange tint; while it cools, a soft blue one.
- Several quick taps are sent as **one** `climate.set_temperature` call. The chosen value stays visible until the
  thermostat reports it, so the number never jumps back.
- Tap the badge or the name to open the normal more-info dialog.
- Smooth "squircle" corners (native `corner-shape` where the browser supports it, a clip-path otherwise).
- Uses Home Assistant's temperature unit and your profile's number format (decimal comma or point).
- Follows a light or a dark theme: the heat and cool colours are deeper on a light theme so they stay readable.
- Fits narrow tiles: when two cards sit side by side on a phone, the buttons and the number get smaller.

## Options

| Option    | Required | Default                                                     | Description                                                     |
|-----------|----------|-------------------------------------------------------------|-----------------------------------------------------------------|
| `entity`  | yes      |                                                             | A `climate.*` entity.                                           |
| `name`    | no       | the entity's friendly name                                  | Name shown on the card.                                         |
| `sensor`  | no       | the thermostat's `current_temperature`                      | A temperature sensor to show as the room temperature instead.   |
| `heating` | no       | the thermostat's `hvac_action` attribute                    | A `binary_sensor` that is `on` while the heating actually runs. |
| `step`    | no       | the entity's `target_temp_step`, else 0.5 (°C) or 1 (°F)    | How much one tap changes the target.                            |

## Example

```yaml
type: custom:glass-thermo-card
entity: climate.bedroom
name: Bedroom
sensor: sensor.bedroom_thermometer_temperature
step: 0.5
```

## Good to know

- **Heating or idle?** The card reads the thermostat's `hvac_action` attribute. Not every thermostat reports it; then
  the card shows the mode (for example "Heat") instead of Heating or Idle, and it doesn't tint. If you have a sensor
  that tells whether the heating runs (a boiler relay, a smart plug), set it as `heating:`.
- **Range thermostats.** In `heat_cool` (or `auto`) mode with a low and a high target (`target_temp_low` /
  `target_temp_high`), the card shows the range, and **−** / **+** move both ends together, keeping the gap between
  them. To change only one end, open the more-info dialog.
- **Modes without a target** (such as `fan_only` or `dry`) show "–" and the buttons are disabled.
