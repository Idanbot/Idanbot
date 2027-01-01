import { escapeXml, repeat, svg } from "./svg.mjs";

const css = `
  @keyframes bus { 0%,100% { opacity:.25 } 20%,45% { opacity:1 } }
  .bus { animation:bus 2.8s steps(1) infinite }
  .label { font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif }
  .emoji { font-family:"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif }`;

const stackRows = [
  {
    group: "CLOUD",
    items: [
      ["AWS", "#FF9900"],
      ["GCP", "#4285F4"],
      ["Terraform", "#997AFF"],
      ["Kubernetes", "#5888FF"],
      ["Docker", "#2496ED"],
    ],
  },
  {
    group: "CI/CD",
    items: [
      ["Argo CD", "#EF7B4D"],
      ["Ansible", "#FF4949"],
      ["GitHub Actions", "#499AFF"],
      ["Jenkins", "#E06055"],
      ["Linux", "#FCC624"],
    ],
  },
  {
    group: "LANGS",
    items: [
      ["Rust", "#F18752"],
      ["Go", "#00ADD8"],
      ["TypeScript", "#4596E0"],
      ["Python", "#FFD343"],
      ["Java", "#F89820"],
    ],
  },
  {
    group: "DATA",
    items: [
      ["PostgreSQL", "#6699C7"],
      ["Redis", "#F45245"],
      ["ScyllaDB", "#6CD5E7"],
      ["MongoDB", "#47A248"],
      ["Kafka", "#9BA8B4"],
      ["RabbitMQ", "#FF6600"],
    ],
  },
];

export function weatherEmoji(weather, weatherCode, dark) {
  if (Number.isInteger(weatherCode)) {
    if (weatherCode === 0) return dark ? "🌙" : "☀️";
    if (weatherCode === 1) return dark ? "🌙" : "🌤️";
    if (weatherCode === 2) return dark ? "☁️" : "⛅";
    if (weatherCode === 3) return "☁️";
    if (weatherCode === 45 || weatherCode === 48) return "🌫️";
    if (weatherCode >= 51 && weatherCode <= 57) return "🌦️";
    if ((weatherCode >= 61 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) return "🌧️";
    if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) return "❄️";
    if ([95, 96, 99].includes(weatherCode)) return "⛈️";
  }
  switch (weather) {
    case "clear": return dark ? "🌙" : "☀️";
    case "partly_cloudy": return dark ? "☁️" : "⛅";
    case "fog": return "🌫️";
    case "rain": return "🌧️";
    case "thunderstorm": return "⛈️";
    case "snow": return "❄️";
    default: return "🌡️";
  }
}

function rackEar(p, x, height) {
  return `<g transform="translate(${x} 0)">
    <rect x="-18" y="1" width="36" height="${height - 2}" rx="6" fill="${p.surfaceAlt}" stroke="${p.border}"/>
    ${[22, height - 22].map((y) => `<g transform="translate(0 ${y})">
      <rect x="-11" y="-6" width="22" height="12" rx="6" fill="${p.bg}" stroke="${p.border}"/>
      <circle r="5" fill="${p.surfaceAlt}" stroke="${p.textSecondary}" stroke-opacity=".5"/>
      <path d="M-2.5 2.5l5-5" stroke="${p.textSecondary}" stroke-width="1.6"/>
    </g>`).join("")}
    ${repeat(7, (i) => `<rect x="-7" y="${54 + 9 * i}" width="14" height="3" rx="1.5" fill="${p.bg}"/>`)}
  </g>`;
}

function pillWidth(label) {
  let chars = 0;
  for (const c of label) chars += /[MWGDOQ]/.test(c) ? 7.0 : /[A-Z]/.test(c) ? 6.2 : /[ilI1.]/.test(c) ? 3.2 : 5.4;
  return Math.ceil(22 + chars);
}

function stackBay(p) {
  const rows = stackRows.map((row, rowIdx) => {
    const y = 47 + rowIdx * 27;
    let x = 109;
    const pills = row.items.map(([label, dot]) => {
      const w = pillWidth(label);
      const pill = `<g transform="translate(${x} ${y})">
        <rect width="${w}" height="21" rx="4.5" fill="${p.surface}" stroke="${p.border}" stroke-opacity=".8"/>
        <circle cx="9" cy="10.5" r="2.6" fill="${dot}"/>
        <text class="label" x="16.5" y="14" font-size="9.6" font-weight="600" fill="${p.textPrimary}">${escapeXml(label)}</text>
      </g>`;
      x += w + 5;
      return pill;
    }).join("");
    return `<text x="67" y="${y + 14}" font-size="9.2" font-weight="700" fill="${p.textSecondary}">${row.group}</text>${pills}`;
  }).join("");

  return `<rect x="57" y="13" width="466" height="148" rx="7" fill="${p.bg}" stroke="${p.border}"/>
    <circle cx="72" cy="29" r="3.2" fill="${p.accent}"/>
    <text x="82" y="33" font-size="11" font-weight="700" fill="${p.accent}">CORE STACK // INFRA &amp; RUNTIME</text>
    <text x="511" y="33" text-anchor="end" font-size="9.5" fill="${p.textSecondary}">GCP PCA · K8S · IAC</text>
    <path d="M67 38h445" stroke="${p.border}" stroke-opacity=".5"/>
    ${rows}`;
}

function formatUtc(now) {
  const d = now instanceof Date && Number.isFinite(+now) ? now : new Date();
  const iso = d.toISOString();
  return `${iso.slice(5, 10)} ${iso.slice(11, 16)} UTC`;
}

function weatherBay(state) {
  const { palette: p, weather, weatherCode, temp, wind, humidity, pressure, clock = {}, lighting = {}, cached, now } = state;
  const dark = lighting.mode === "dark";
  const emoji = weatherEmoji(weather, weatherCode, dark);
  const place = state.station
    ? `${state.station}${clock.country ? `, ${clock.country}` : ""}`
    : (state.world ?? "Station").replace(/^./, c => c.toUpperCase());
  const condition = weather.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
  const phaseLabel = state.phase ? state.phase.replace(/^./, c => c.toUpperCase()) : null;
  const subline = phaseLabel && (condition.length + phaseLabel.length + 3) <= 19
    ? `${condition} · ${phaseLabel}`
    : condition;
  const placeSize = place.length > 12 ? 10 : 11;
  const tempText = temp == null ? "—" : `${Math.round(temp)}°C`;
  const statusTag = cached ? "CACHED" : Number.isInteger(weatherCode) ? `WMO ${weatherCode}` : (clock.season ?? "LIVE").toUpperCase();

  const metrics = [
    ["WIND", wind == null ? "—" : `${Math.round(wind)} km/h`],
    ["HUMID", humidity == null ? "—" : `${Math.round(humidity)}%`],
    ["LOCAL", clock.local ?? "—"],
    clock.sunset
      ? ["SUNSET", clock.sunset]
      : pressure != null
      ? ["PRESS", `${Math.round(pressure)} hPa`]
      : ["SEASON", (clock.season ?? "—").toUpperCase()],
  ];

  const cards = metrics.map(([k, v], i) => {
    const x = 544 + (i % 2) * 106;
    const y = 85 + Math.floor(i / 2) * 26;
    return `<g transform="translate(${x} ${y})">
      <rect width="100" height="21" rx="4" fill="${p.surface}" stroke="${p.border}" stroke-opacity=".7"/>
      <text x="7" y="13.5" font-size="8.2" fill="${p.textSecondary}">${k}</text>
      <text x="93" y="13.5" text-anchor="end" font-size="8.8" font-weight="700" fill="${p.textPrimary}">${escapeXml(v)}</text>
    </g>`;
  }).join("");

  return `<rect x="533" y="13" width="228" height="148" rx="7" fill="${p.bg}" stroke="${p.border}"/>
    <circle class="pulse" cx="548" cy="29" r="3.2" fill="${cached ? p.ledSecondary : p.ledPrimary}"/>
    <text x="558" y="33" font-size="11" font-weight="700" fill="${p.ledPrimary}">WEATHER // LIVE</text>
    <text x="750" y="33" text-anchor="end" font-size="9" fill="${p.textSecondary}">${escapeXml(statusTag)}</text>
    <path d="M544 38h206" stroke="${p.border}" stroke-opacity=".5"/>
    <g transform="translate(544 44)">
      <rect width="206" height="35" rx="5" fill="${p.surface}" stroke="${p.border}" stroke-opacity=".75"/>
      <text class="emoji" x="10" y="23.5" font-size="16">${emoji}</text>
      <text class="label" x="34" y="15.5" font-size="${placeSize}" font-weight="700" fill="${p.textPrimary}">${escapeXml(place)}</text>
      <text x="34" y="28" font-size="8.5" fill="${p.textSecondary}">${escapeXml(subline)}</text>
      <text x="198" y="23" text-anchor="end" font-size="14.5" font-weight="700" fill="${p.accent}">${escapeXml(tempText)}</text>
    </g>
    ${cards}
    <g transform="translate(544 139)">
      <rect class="bus" x="2" y="5" width="5" height="5" rx="1.2" fill="${p.ledPrimary}"/>
      <text x="12" y="10.5" font-size="8.4" fill="${p.textSecondary}">UPDATED ${escapeXml(formatUtc(now))}</text>
    </g>`;
}

export function renderStackRack(state) {
  const p = state.palette;
  const height = 174;
  return svg({
    width: 820, height, scale: 2,
    title: `Idanbot core stack and live weather telemetry for ${state.station ?? state.world}`, css,
    body: `<defs>
      <linearGradient id="rack-chassis" x2="0" y2="1">
        <stop stop-color="${p.surfaceAlt}"/><stop offset=".4" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.surfaceAlt}"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="818" height="${height - 2}" rx="7" fill="url(#rack-chassis)" stroke="${p.border}" stroke-width="2"/>
    ${rackEar(p, 19, height)}${rackEar(p, 801, height)}
    <path d="M39 5h742" stroke="${p.textSecondary}" stroke-opacity=".23"/>
    <circle class="pulse" cx="47" cy="23" r="6" fill="${p.ledSecondary}" opacity=".22"/>
    <circle cx="47" cy="23" r="2.8" fill="${p.ledSecondary}"/>
    ${stackBay(p)}
    ${weatherBay(state)}`,
  });
}
