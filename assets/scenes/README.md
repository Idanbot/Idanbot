# Workstation scenes

The renderer embeds one static WebP per header. SVG layers add glass effects,
desk lighting, scrolling logs, charts, indicators and coffee steam. Rendering
uses only Node.js 22. The separate visual checks use Chrome.

The [rotating stations](../../config/stations.json) each have a day and night
pair named `<scene>-light.webp` and `<scene>-dark.webp`. The station determines
the view, pixel horizon and local time. Both GitHub themes show the same time
of day. GitHub's theme controls the frame, labels, player and footer palette.

| Station ID | Panorama | Horizon |
| --- | --- | --- |
| `sapporo` | Odori Park and TV Tower | City |
| `tel-aviv` | Mediterranean promenade and hotels | Coastal |
| `davos` | Alpine valley and church spire | Alpine |
| `ushuaia` | Beagle Channel and lighthouse | Coastal |
| `jerusalem` | Old City walls and the Dome of the Rock | City |
| `torshavn` | Turf-roofed houses on the harbor | Coastal |
| `haifa` | Bahá'í Gardens and Haifa Bay | Coastal |
| `kyoto` | Yasaka Pagoda and Higashiyama rooftops | City |
| `dubai` | Burj Khalifa and Dubai Fountain | City |
| `new-york` | Midtown Manhattan across the East River | City |

The original generic views remain as fallbacks for custom coordinates,
missing assets, and manual weather previews without a station:

| World | Files | Weather |
| --- | --- | --- |
| Coastal | `coastal-dark.webp`, `coastal-light.webp` | Clear, partly cloudy |
| City | `city-dark.webp`, `city-light.webp` | Fog, rain, thunderstorm |
| Alpine | `alpine-dark.webp`, `alpine-light.webp` | Snow |

## Replacing the artwork

- Use **3280 x 1400** raster images. This is exactly twice the **1640 x 700**
  SVG coordinate system in each dimension, displayed at **820 x 350** on GitHub.
  Keep the 82:35 aspect ratio to avoid cropping. The player and horizon are
  entirely vector; their viewBoxes are 820 x 132 and 820 x 110.
- Keep the camera and desk fixed. Swap the view inside the three panes, leaving
  the monitors, arms, speakers and rack in front. Do not bake in weather effects
  or labels. Dark is night and light is day.
- [scene-masks.json](../../config/scene-masks.json) uses **1640 x 700** coordinates.
  Divide measurements on the full raster by two. White window rectangles admit
  weather; the named occluder polygons cut holes for the foreground. LED and steam
  coordinates are centers. Monitor panels and cursors use top-left positions.
  Desk cutouts keep the window reflections off the hardware and chair.
- Optimize the source image to **less than 400,000 bytes** before committing.
  The renderer checks file signatures and size in `.webp`, `.png`, `.jpg` order.
  The inline base64 in the resulting SVG is about a third larger.
- If a station image is missing or unusable, the renderer tries its generic
  world, another world in the same lighting, then the opposite lighting, with a warning. The palette and weather
  stay unchanged. No usable images is a build error.

## Rendering locally

From the repository root, using Node.js 22:

```sh
node --test
node scripts/check-profile.mjs
node scripts/render-profile.mjs --station=kyoto --weather=rain --phase=twilight --temp=19
node scripts/render-profile.mjs --station=haifa --weather=auto
node scripts/render-profile.mjs --weather=auto --output-dir=generated/designs
```

Open any of the six SVGs in `generated/designs/` in a browser. This default
output directory is ignored by Git. Append `#still` to an SVG URL to freeze
its motion. The artwork also honors reduced-motion preferences.

- `--station`: optional station ID from the table above. Omit for normal rotation.
- `--phase`: `auto` (default) or any phase from the table below. The workflow
  also accepts a manual `phase_override`.
- `--weather`: `auto` (default), `clear`, `partly_cloudy`, `fog`, `rain`,
  `thunderstorm`, or `snow`. Explicit weather runs offline.
- `--temp`: optional Celsius override. A missing temperature is omitted.
- `--date`: UTC day for the [track rotation](../../config/tracks.json); it
  does not request historical weather.
- `--state-file`: location of the rotation history. Auto mode defaults to
  `.weather.json` in the output directory. Manual previews leave this history
  untouched unless you explicitly pass a state file.

The offline browser check samples all stations, phases and effects across
both themes and all three panels. It checks that the images decode, text fits and the window mask
keeps weather off both monitors and the rack. Set `CHROME_BIN` if your
Chrome or Chromium executable is not named `google-chrome`.

## Weather and publishing

Weather data by [Open-Meteo](https://open-meteo.com/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The renderer
rounds temperatures and groups weather codes into six animated effects.

The [Daily profile workflow](../../.github/workflows/daily-profile.yml) runs
at minute 11 of every even UTC hour (`11 */2 * * *`) or on manual dispatch.
The track changes once per UTC day. The header shows the weather station,
not the profile owner's location.

The renderer compares the actual run time with the selected station's sunrise
and sunset. These are estimates for the art, not astronomical twilight times.
If solar data is missing, stale or invalid, the clock uses that station's
IANA time zone, including daylight saving. This also works for offline previews
and cached readings. Without a known location or API time zone, it uses UTC.

| Phase | Solar window | Local fallback |
| --- | --- | --- |
| `night` | Rest of the night | 22:00 to 04:00 |
| `dawn` | Two hours before sunrise | 04:00 to 06:00 |
| `sunrise` | First two hours after sunrise | 06:00 to 08:00 |
| `daylight` | Between sunrise and dusk phases | 08:00 to 16:00 |
| `dusk` | Two hours before sunset | 16:00 to 18:00 |
| `twilight` | First two hours after sunset | 18:00 to 20:00 |
| `evening` | Two to four hours after sunset | 20:00 to 22:00 |

Adjacent days cover transitions across midnight. Dawn takes precedence on
short summer nights. The [lighting presets](../../scripts/lib/daylight.mjs)
use SVG color curves, directional light behind the glass and matching desk
reflections to create five intermediate views from each day/night pair.

One [forecast request](https://open-meteo.com/en/docs) retrieves current
conditions and solar times for all [ten stations](../../config/stations.json).
The renderer prefers a different
effect, not just a different WMO code. Among eligible stations it picks the
least recently shown, so skipped stations keep their turn. If all match the previous
effect, the station advances without inventing weather. Leave `WEATHER_LAT`
and `WEATHER_LON` unset for rotation; supplying both pins a single location.

On failure or an 8-second timeout, the header marks the last good reading
`CACHED`. With no valid saved reading, the renderer defaults to clear coastal
weather without a temperature. Neither manual values nor fallback data can
overwrite the last real observation. [Palettes](../../config/palettes.json)
follow the displayed weather in both themes.

After merging the renderer to `main`, run **Actions > Daily profile > Run
workflow** once to populate the new README links. The six SVGs in
`generated/designs/` and the rotation state in `generated/weather.json` are
published together on `generated-assets` only when changed. Do not merge that
branch back into `main`.
