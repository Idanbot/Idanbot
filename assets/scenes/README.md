# Workstation scenes

The renderer embeds one static WebP per header. SVG layers add glass effects,
desk lighting, scrolling logs, charts, indicators and coffee steam. Rendering
uses only Node.js 22. The separate visual checks use Chrome.

Each of the ten [rotating stations](../../config/stations.json) has 16 painted
views: four seasons with four lighting conditions each, for 160 images total.
Files follow `<scene>-<season>-<view>.webp`, for example `haifa-winter-sunrise.webp`.

| View | Local phases |
| --- | --- |
| `light` | Daylight |
| `dark` | Night, plus dawn, twilight and evening with SVG lighting |
| `sunrise` | Sunrise |
| `dusk` | Dusk |

Both GitHub themes show the same season and time of day. GitHub's theme
controls the frame, labels, player and footer palette.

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

The renderer uses the station's local calendar. In the northern hemisphere
winter starts in December, spring in March, summer in June and autumn in
September. Ushuaia is six months out of phase. The season changes the
landscape independently of the weather: for example, winter means greener
terraces in Haifa and snow-covered mountains in Davos. Live weather effects
are added on top.

The [landscape layer](../../scripts/lib/landscape.mjs) runs behind the
monitors. The footer adds the Sapporo train and Haifa harbor crane. Monitor
overlays use the next 12 hourly temperature and precipitation probability
samples, leaving the underlying artwork visible when data is missing.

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
  If a landmark moves between seasons, adjust its animation anchor under
  `landmarks` for that station and season.
- Optimize the source image to **less than 400,000 bytes** before committing.
  The renderer checks file signatures and size in `.webp`, `.png`, `.jpg` order.
  The inline base64 in the resulting SVG is about a third larger.
- If a sunrise or dusk image is missing, the renderer tries the same station's
  daylight or night view for that season. It then tries other seasons at that
  station, starting with summer, before using generic worlds in the requested
  or opposite lighting. A fallback emits a warning without changing the
  weather or palette. No usable images is a build error.

## Rendering locally

From the repository root, using Node.js 22:

```sh
node --test
node scripts/check-profile.mjs
node scripts/render-profile.mjs --station=kyoto --weather=rain --phase=twilight --temp=19
node scripts/render-profile.mjs --station=kyoto --weather=clear --season=autumn --phase=sunrise
node scripts/render-profile.mjs --station=haifa --weather=auto
node scripts/render-profile.mjs --weather=auto --output-dir=generated/designs
```

Open any of the six SVGs in `generated/designs/` in a browser. This default
output directory is ignored by Git. Append `#still` to an SVG URL to freeze
its motion. The artwork also honors reduced-motion preferences.

- `--station`: optional station ID from the table above. Omit for normal rotation.
- `--season`: optional `winter`, `spring`, `summer` or `autumn` override.
- `--at`: ISO time, e.g. `2026-12-29T08:11:00Z`, for deterministic offline
  previews. This does not request a historical forecast.
- `--phase`: `auto` (default) or any phase from the table below. The workflow
  also accepts a manual `phase_override`.
- `--weather`: `auto` (default), `clear`, `partly_cloudy`, `fog`, `rain`,
  `thunderstorm`, or `snow`. Explicit weather runs offline.
- `--temp`: optional Celsius override. A missing temperature is omitted.
- `--date`: optional UTC date for a repeatable catalog preview. It selects a
  track by day without changing the shuffle bag or requesting historical weather.
- `--song-page`: optional output path for the track's Markdown listening page.
- `--scheduled`: skip a two-hour slot already published with live weather.
- `--state-file`: location of the weather and shuffle history. Auto mode defaults
  to `.weather.json` in the output directory. Offline previews use a repeatable
  pick for the slot. Pass the same state file across previews to test a full bag.

The Node tests check every station, season and painted view for missing,
duplicate or oversized files. The offline browser check samples all stations,
seasons, phases and effects across both themes, and checks every track and
cover. It checks that the images decode, text fits and the window mask keeps
weather off both monitors and the rack. Set `CHROME_BIN` if your
Chrome or Chromium executable is not named `google-chrome`.

## Weather and publishing

Weather data by [Open-Meteo](https://open-meteo.com/) and
[MET Norway](https://api.met.no/weatherapi/locationforecast/2.0/documentation), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The renderer
rounds temperatures and groups weather codes into six animated effects.

The [Daily profile workflow](../../.github/workflows/daily-profile.yml)
targets minute 11 of every even UTC hour. GitHub Actions also schedules
retries 30 and 70 minutes later, e.g. 00:11, 00:41 and 01:21 UTC. GitHub
can delay or drop triggers. Each run checks the actual time against
`lastSuccessSlot` in the published state. A duplicate skips weather, testing
and publication. A cached/default render leaves the slot open. Dispatching
manually bypasses the check. No external scheduler or token is required.

The player draws one random track per published two-hour slot. All
[30 tracks](../../config/tracks.json) play once before the bag refills, and
the first track of a new bag cannot be the last track of the previous one.
At 12 updates per day a full cycle takes 2.5 days. Missed slots cost no tracks.

`generated/weather.json` stores the music slot and played track IDs under
`rotation`. Retries and manual refreshes in the same slot keep the song,
even if a weather outage requires a second render. GitHub Actions publishes
this history, both player themes and the listening page in the same commit.
On the [listening page](https://github.com/Idanbot/Idanbot/blob/generated-assets/generated/rotation.md),
the player and song title open the exact Spotify track. Apple Music is also linked.
The [30 original pixel covers](../records/) use the corresponding catalog ID
as a filename. No streaming service is contacted during rendering.

The header shows the weather station, not the profile owner's location.
`LOCAL` is the local render time, not a running clock. The footer leaves out
sunset or temperature when that value is unavailable.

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
reflections for dawn, twilight and evening. Sunrise and dusk have their own artwork.

One [forecast request](https://open-meteo.com/en/docs) retrieves current
conditions, hourly predictions and solar times for all [ten stations](../../config/stations.json).
The renderer prefers a different
effect, not just a different WMO code. Among eligible stations it picks the
least recently shown, so skipped stations keep their turn. If all match the previous
effect, the station advances without inventing weather. Leave `WEATHER_LAT`
and `WEATHER_LON` unset for rotation; supplying both pins a single location.

Open-Meteo gets up to three attempts for transient errors (8 seconds per
request, 0.5 and 1 second backoffs). A short Retry-After is honored. Permanent
errors or a wait longer than 4 seconds go straight to a single MET Norway
forecast for the least recently displayed station or the pinned location.
Both sources are keyless. If both fail, the renderer marks the last good
reading `CACHED`. Without one it falls back to clear weather without a
temperature. Manual values and defaults never replace a real reading.

After merging the renderer to `main`, run **Actions > Daily profile > Run
workflow** once to populate the new README links. The six SVGs in
`generated/designs/`, `generated/rotation.md` and `generated/weather.json` are
published together on `generated-assets` only when changed. Do not merge that
branch back into `main`.
