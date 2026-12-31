import stations from "../../config/stations.json" with { type: "json" };

// The desk and the world outside share an exposure, independent of GitHub's UI theme.
// Curves remap shadows, midtones and highlights in sRGB without flattening the skyline.
export const phases = {
  dawn: {
    start: 4, mode: "dark", sky: ["#575486", "#ffb59f"], lightX: 645,
    curves: ["0.03 .30 .70 .91 1", ".03 .29 .60 .80 .98", ".09 .43 .73 .88 1"],
  },
  sunrise: {
    start: 6, mode: "light", sky: ["#827cc4", "#ffcf72"], lightX: 645,
    curves: [".04 .33 .69 .94 1", ".02 .22 .48 .76 .99", ".04 .18 .34 .56 .86"],
  },
  daylight: { start: 8, mode: "light", sky: ["#60bdea", "#e6f7ff"] },
  dusk: {
    start: 16, mode: "light", sky: ["#58367f", "#ff754b"], lightX: 976,
    curves: [".04 .22 .54 .84 1", ".02 .15 .31 .55 .91", ".08 .22 .37 .5 .82"],
  },
  twilight: {
    start: 18, mode: "dark", sky: ["#30216f", "#fa6990"], lightX: 976,
    curves: [".02 .26 .63 .91 1", "0 .18 .42 .78 .99", ".04 .41 .75 .93 1"],
  },
  evening: {
    start: 20, mode: "dark", sky: ["#12378b", "#538fff"], lightX: 976,
    curves: ["0 .19 .47 .81 1", "0 .28 .60 .84 1", ".04 .46 .77 .95 1"],
  },
  night: { start: 22, mode: "dark", sky: ["#081333", "#31456c"] },
};

function sunTimes(daily, now, timeZone) {
  if (!Array.isArray(daily?.sunrise) || !Array.isArray(daily.sunset)) return {};
  const calendar = new Intl.DateTimeFormat("en-CA", { timeZone });
  const today = calendar.format(now);
  const days = daily.sunrise.map((rise, i) => ({ rise, set: daily.sunset[i] }))
    .filter(({ rise, set }) => Number.isInteger(rise) && Number.isInteger(set)
      && rise < set && set - rise < 86400 && Math.abs(rise - now / 1000) < 2 * 86400);
  const current = days.find(({ rise }) => calendar.format(rise * 1000) === today);
  return { current, days };
}

function solarPhase({ current, days }, now) {
  if (!current) return;
  // Work in absolute seconds: DST and twilight across midnight need no offset arithmetic.
  const t = now / 1000;
  const span = 2 * 3600;
  if (t >= current.rise && t < current.set) {
    const edge = Math.min(span, (current.set - current.rise) / 2);
    if (t < current.rise + edge) return "sunrise";
    if (t >= current.set - edge) return "dusk";
    return "daylight";
  }
  // On short summer nights, the approaching sunrise takes priority over evening.
  if (days.some(({ rise }) => t < rise && t >= rise - span)) return "dawn";
  if (days.some(({ set }) => t >= set && t < set + span)) return "twilight";
  if (days.some(({ set }) => t >= set && t < set + 2 * span)) return "evening";
  return "night";
}

export const seasons = ["winter", "spring", "summer", "autumn"];

export function stationTime({ override = "auto", now, scene, daily, timeZone, season }) {
  const station = stations.find(s => s.scene === scene);
  const zone = station?.timeZone ?? timeZone ?? "UTC";
  const sun = sunTimes(daily, now, zone);
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const local = clock.format(now);
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "numeric" }).format(now));
  const shift = station?.latitude < 0 ? 2 : 0;
  const localSeason = seasons[(Math.floor(month / 3) + shift) % seasons.length];
  if (season !== undefined && !seasons.includes(season)) throw new Error(`Unknown --season: ${season}`);
  const hour = Number(local.slice(0, 2));
  let phase = solarPhase(sun, now) ?? Object.keys(phases).findLast(key => phases[key].start <= hour) ?? "night";
  if (override !== "auto") {
    if (!Object.hasOwn(phases, override)) throw new Error(`Unknown --phase: ${override}`);
    phase = override;
  }
  return {
    phase, local, zone, country: station?.country, season: season ?? localSeason,
    sunset: sun.current ? clock.format(sun.current.set * 1000) : null,
  };
}

export function resolvePhase(options) {
  return stationTime(options).phase;
}

export function workstationImage(image, { curves }) {
  const filter = curves ? `<defs>
    <filter id="exposure" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
      <feComponentTransfer>
        ${curves.map((values, i) => `<feFunc${"RGB"[i]} type="table" tableValues="${values}"/>`).join("")}
      </feComponentTransfer>
    </filter>
  </defs>` : "";
  const attr = curves ? 'filter="url(#exposure)"' : "";
  if (typeof image === "object" && image.room) {
    return `${filter}<image x="256" y="60" width="1128" height="408" preserveAspectRatio="xMidYMid slice"
    ${attr} href="${image.panorama}"/>`;
  }
  const href = typeof image === "object" ? image.panorama : image;
  return `${filter}<image width="1640" height="700" preserveAspectRatio="xMidYMid slice"
    ${attr} href="${href}"/>`;
}

export function roomForeground(image) {
  if (typeof image !== "object" || !image.room) return "";
  return `<image id="room-foreground" width="1640" height="700" href="${image.room}"/>`;
}

// Keep the horizon glow inside the glass and below the weather layer.
export function skyLight({ sky, lightX }) {
  if (!lightX) return "";
  return `<defs>
    <linearGradient id="sky-light" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="390">
      <stop stop-color="${sky[0]}" stop-opacity=".65"/>
      <stop offset=".43" stop-color="${sky[1]}" stop-opacity=".26"/>
      <stop offset="1" stop-color="${sky[1]}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="horizon-light" gradientUnits="userSpaceOnUse" cx="${lightX}" cy="200" r="390"
      gradientTransform="translate(0 100) scale(1 .5)">
      <stop stop-color="${sky[1]}" stop-opacity=".65"/>
      <stop offset="1" stop-color="${sky[1]}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1640" height="470" fill="url(#sky-light)"/>
  <rect width="1640" height="470" fill="url(#horizon-light)"/>`;
}
