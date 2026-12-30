import masks from "../../config/scene-masks.json" with { type: "json" };

export const workspaceCss = `
  @keyframes logs { to { transform:translateY(-48px) } }
  @keyframes history { 0%,100% {opacity:.65} 50% {opacity:1} }
  .logs { animation:logs 24s steps(8) infinite }
  .history { animation:history 6s ease-in-out infinite }
  .sample { animation:history 5s ease-in-out infinite }`;

function logStream(p, ink, forecast, zone) {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
  const rows = forecast.slice(0, 8).map(({ time: at, temp, rain }, i) => `<g transform="translate(0 ${i * 6})">
    <rect x="2" y="1" width="3" height="3" fill="${i % 3 ? p.ledPrimary : p.ledSecondary}"/>
    <text x="9" y="4.5" fill="${ink}">${time.format(at * 1000)}</text>
    <text x="49" y="4.5" fill="${p.accent}">${temp.toFixed(1)}°C</text>
    <text x="95" y="4.5" fill="${ink}">${rain === null ? "" : rain + "%"}</text>
  </g>`).join("");
  return `<g class="logs" font-size="4.8">${rows}<g transform="translate(0 48)">${rows}</g></g>`;
}

function trace(p, { width, height }, forecast) {
  const temps = forecast.map(row => row.temp);
  const min = Math.min(...temps) - 1;
  const range = Math.max(...temps) + 1 - min;
  const line = temps.map((t, i) => {
    const x = width * i / (temps.length - 1);
    return `${x.toFixed(1)},${(height * (1 - (t - min) / range)).toFixed(1)}`;
  }).join(" ");
  return `<g class="history">
    <polygon points="0,${height} ${line} ${width},${height}" fill="${p.accent}" opacity=".18"/>
    <polyline points="${line}" stroke="${p.ledPrimary}" stroke-width="1.6" fill="none"/>
  </g>`;
}

function bars(p, { width, height }, forecast) {
  const step = width / forecast.length;
  return forecast.map(({ rain }, i) => {
    const h = Math.max(1, Math.round(height * rain / 100));
    return `<rect class="sample" x="${i * step}" y="${height - h}" width="${step - 2}" height="${h}"
      fill="${p.ledPrimary}" style="animation-delay:-${i * .2}s"/>`;
  }).join("");
}

export function monitors({ palette, lighting, clock, forecast = [] }) {
  if (forecast.length < 2) return "";
  const dark = lighting.mode === "dark";
  const panels = masks.monitors;
  function panel({ x, y, width, height, skew = 0 }, contents) {
    return `<g transform="translate(${x} ${y}) skewY(${skew})">
      <svg width="${width}" height="${height}" overflow="hidden">
        <rect width="100%" height="100%" fill="${dark ? "#17252e" : "#f9f6ec"}" opacity=".97"/>
        ${contents}
      </svg>
    </g>`;
  }
  return `<g id="screens" opacity=".94">
    ${forecast.length >= 8 ? panel(panels.logs, logStream(palette, dark ? "#b8ced9" : "#445057", forecast, clock.zone)) : ""}
    ${panel(panels.trace, trace(palette, panels.trace, forecast))}
    ${forecast.every(row => row.rain !== null) ? panel(panels.bars, bars(palette, panels.bars, forecast)) : ""}
  </g>`;
}

export function ambientLight({ weather, lighting, palette: p }) {
  const { desk } = masks;
  const sunny = weather === "clear" && lighting.mode === "light";
  const shade = {
    clear: lighting.lightX ? lighting.sky[1] : sunny ? "#ffc35c" : p.accentAlt,
    partly_cloudy: p.glow, fog: "#bdd6ce",
    snow: "#91dcff", rain: p.ledPrimary, thunderstorm: "#98b9fc",
  }[weather];
  const polygon = points => `<polygon points="${points.join(" ")}"/>`;
  return `<defs>
    <mask id="table"><g fill="white">${polygon(desk.surface)}</g>
        <g fill="black">${Object.values(desk.occluders).map(polygon).join("")}</g>
    </mask>
      <filter id="diffuse" x="-10%" y="-30%" width="120%" height="160%">
        <feGaussianBlur stdDeviation="18 5"/>
      </filter>
    <linearGradient id="reflection" x2="0" y2="1">
      <stop stop-color="${shade}"/><stop offset="1" stop-color="${shade}" stop-opacity=".07"/>
    </linearGradient>
    <radialGradient id="cast" cx="50%" cy="44%" r="59%">
        <stop offset=".42" stop-color="${shade}" stop-opacity="0"/>
        <stop offset=".72" stop-color="${shade}" stop-opacity=".62"/>
        <stop offset="1" stop-color="${shade}" stop-opacity=".1"/>
    </radialGradient>
  </defs>
  <g id="room-light">
    <rect width="1640" height="700" fill="url(#cast)" opacity="${weather === "snow" ? .24 : .11}"/>
    <g mask="url(#table)">
        <g fill="url(#reflection)" filter="url(#diffuse)" opacity="${sunny ? .46 : .33}">${desk.spill.map(polygon).join("")}</g>
    </g>
    ${weather === "thunderstorm" ? `<g class="flash">
      <rect width="1640" height="700" fill="#c5e6ff" opacity=".58"/>
        <g mask="url(#table)" fill="#d3f6ff" filter="url(#diffuse)">${desk.spill.map(polygon).join("")}</g>
    </g>` : ""}
  </g>`;
}
