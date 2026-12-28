import masks from "../../config/scene-masks.json" with { type: "json" };
import { randomSequence, repeat } from "./svg.mjs";

export const workspaceCss = `
  @keyframes logs { to { transform:translateY(-48px) } }
  @keyframes history { to { transform:translateX(-50%) } }
  @keyframes sample { 0%,100% { transform:scaleY(.24) } 45% { transform:scaleY(1) } 80% { transform:scaleY(.55) } }
  .logs { animation:logs 16s steps(8) infinite }
  .history { transform-box:fill-box; animation:history 12s linear infinite }
  .sample { transform-box:fill-box; transform-origin:bottom; animation:sample 3s steps(8) infinite }`;

function logStream(p, ink) {
  const routes = ["/health", "/api/jobs", "/status", "/metrics", "/api/logs", "/health", "/api/tasks", "/ready"];
  const rows = routes.map((route, i) => `<g transform="translate(0 ${i * 6})">
    <rect x="2" y="1" width="3" height="3" fill="${i % 3 ? p.ledPrimary : p.ledSecondary}"/>
    <text x="9" y="4.5" fill="${ink}">GET  ${route}</text>
    <text x="79" y="4.5" fill="${p.accent}">200</text>
    <text x="103" y="4.5" fill="${ink}">${(13 * i) % 17 + 1}ms</text>
  </g>`).join("");
  // Two identical sequences make the last animated frame line up with the first.
  return `<g class="logs" font-size="4.8">${rows}<g transform="translate(0 48)">${rows}</g></g>`;
}

function trace(p, { width, height }, random) {
  const values = Array.from({ length: 36 }, (_, i) => i % 9 === 4 ? 2 + random(7) : height - 3 - random(8));
  const line = repeat(73, i => `${(width * i / 36).toFixed(1)},${values[i % 36]} `);
  return `<g class="history">
    <polygon points="0,${height} ${line}${width * 2},${height}" fill="${p.accent}" opacity=".18"/>
    <polyline points="${line}" stroke="${p.ledPrimary}" stroke-width="1.6" fill="none"/>
  </g>`;
}

function bars(p, { width, height }, random) {
  return repeat(Math.floor(width / 3), i => {
    const h = 5 + random(height - 5);
    return `<rect class="sample" x="${i * 3}" y="${height - h}" width="2" height="${h}"
      fill="${i % 8 ? p.ledPrimary : p.accentAlt}" style="animation-delay:-${random(3000)}ms;animation-duration:${2200 + random(1800)}ms"/>`;
  });
}

export function monitors({ palette, lighting }) {
  const dark = lighting.mode === "dark";
  const panels = masks.monitors;
  const random = randomSequence(521);
  function panel({ x, y, width, height, skew = 0 }, contents) {
    return `<g transform="translate(${x} ${y}) skewY(${skew})">
      <svg width="${width}" height="${height}" overflow="hidden">
        <rect width="100%" height="100%" fill="${dark ? "#17252e" : "#f9f6ec"}" opacity=".97"/>
        ${contents}
      </svg>
    </g>`;
  }
  return `<g id="screens" opacity=".94">
    ${panel(panels.logs, logStream(palette, dark ? "#b8ced9" : "#445057"))}
    ${panel(panels.trace, trace(palette, panels.trace, random))}
    ${panel(panels.bars, bars(palette, panels.bars, random))}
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
