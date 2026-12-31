import masks from "../../config/scene-masks.json" with { type: "json" };
import { escapeXml, randomSequence, repeat } from "./svg.mjs";

export const workspaceCss = `
  @keyframes logs { to { transform:translateY(-48px) } }
  @keyframes termScroll { to { transform:translateY(-39px) } }
  @keyframes waveShift { to { transform:translateX(-89px) } }
  @keyframes scopeShift { to { transform:translateX(-92px) } }
  @keyframes scanX { 0% { transform:translateX(0) } 100% { transform:translateX(86px) } }
  @keyframes barBounce { 0%,100% { transform:scaleY(.72) } 40% { transform:scaleY(1.12) } 70% { transform:scaleY(.86) } }
  @keyframes loadBar { 0%,100% { transform:scaleX(.46) } 45% { transform:scaleX(.95) } 75% { transform:scaleX(.64) } }
  @keyframes packet { to { stroke-dashoffset:-36 } }
  @keyframes spin360 { to { transform:rotate(360deg) } }
  @keyframes typeClip {
    0%,8% { clip-path:inset(0 100% 0 0) }
    62%,88% { clip-path:inset(0 0 0 0) }
    96%,100% { clip-path:inset(0 100% 0 0) }
  }
  @keyframes caretMove {
    0%,8% { transform:translateX(0); opacity:1 }
    62%,88% { transform:translateX(76px); opacity:1 }
    96%,100% { transform:translateX(0); opacity:.2 }
  }
  @keyframes treeStep { 0%,100% { transform:translateY(0) } 33% { transform:translateY(14px) } 66% { transform:translateY(28px) } }
  @keyframes rowScan { to { transform:translateY(42px) } }
  @keyframes lampGlow { 0%,100% { opacity:.52 } 50% { opacity:.86 } }
  @keyframes viewCycle {
    0%,31% { opacity:1 }
    33%,98% { opacity:0 }
    100% { opacity:1 }
  }
  @keyframes tabGlow {
    0%,31% { opacity:1 }
    33%,98% { opacity:.3 }
    100% { opacity:1 }
  }
  .logs { animation:logs 24s steps(8) infinite }
  .term-stream { animation:termScroll 19.5s steps(6) infinite }
  .history-wave { animation:waveShift 12s linear infinite }
  .scope-wave { animation:scopeShift 7s linear infinite }
  .scanline { animation:scanX 6s linear infinite }
  .sample { transform-box:fill-box; transform-origin:bottom; animation:barBounce 4.4s ease-in-out infinite }
  .load-bar { transform-box:fill-box; transform-origin:left; animation:loadBar 5.5s ease-in-out infinite }
  .packet { stroke-dasharray:4 14; animation:packet 2.4s linear infinite }
  .spin { transform-box:fill-box; transform-origin:center; animation:spin360 6s linear infinite }
  .radar-sweep { transform-box:fill-box; transform-origin:center; animation:spin360 4.5s linear infinite }
  .type-line { animation:typeClip 8s steps(19) infinite }
  .caret { animation:caretMove 8s steps(19) infinite }
  .tree-sel { animation:treeStep 15s steps(1) infinite }
  .row-scan { animation:rowScan 14s steps(7) infinite }
  .lamp-glow { animation:lampGlow 5.4s ease-in-out infinite }
  .view-1 { animation:viewCycle 30s linear 0s infinite }
  .view-2 { opacity:0; animation:viewCycle 30s linear -20s infinite }
  .view-3 { opacity:0; animation:viewCycle 30s linear -10s infinite }
  .tab-1 { animation:tabGlow 30s linear 0s infinite }
  .tab-2 { opacity:.3; animation:tabGlow 30s linear -20s infinite }
  .tab-3 { opacity:.3; animation:tabGlow 30s linear -10s infinite }
  #still:target .view-1 { opacity:1!important }
  #still:target .view-2, #still:target .view-3 { opacity:0!important }
  #still:target .tab-1 { opacity:1!important }
  #still:target .tab-2, #still:target .tab-3 { opacity:.3!important }
  @media (prefers-reduced-motion:reduce) {
    .view-1, .tab-1 { opacity:1!important }
    .view-2, .view-3 { opacity:0!important }
    .tab-2, .tab-3 { opacity:.3!important }
  }`;

function clipText(value, max) {
  const s = String(value ?? "");
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

function logStream(p, ink, forecast, zone, station) {
  if (forecast.length >= 8) {
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
    const rows = forecast.slice(0, 8).map(({ time: at, temp, rain }, i) => `<g transform="translate(0 ${i * 6})">
      <rect x="2" y="1" width="3" height="3" fill="${i % 3 ? p.ledPrimary : p.ledSecondary}"/>
      <text x="9" y="4.5" fill="${ink}">${time.format(at * 1000)}</text>
      <text x="49" y="4.5" fill="${p.accent}">${temp.toFixed(1)}°C</text>
      <text x="95" y="4.5" fill="${ink}">${rain === null ? "" : rain + "%"}</text>
    </g>`).join("");
    return `<g class="logs scroll-stream" font-size="4.8">${rows}<g transform="translate(0 48)">${rows}</g></g>`;
  }
  const tag = clipText(station ?? "homelab", 9).toLowerCase();
  const lines = [
    ["k3s-01", "ready", "12ms"],
    ["argo-cd", "synced", "0err"],
    ["tele-hm", "active", "200"],
    ["echo-q", "worker", "14ms"],
    ["monast", "sqlite", "ok"],
    ["traefik", "tls-ok", "443"],
    [tag, "sensor", "live"],
    ["prom-db", "scrape", "99%"],
  ];
  const rows = lines.map(([svc, st, val], i) => `<g transform="translate(0 ${i * 6})">
    <rect x="2" y="1" width="3" height="3" fill="${i % 3 ? p.ledPrimary : p.ledSecondary}"/>
    <text x="9" y="4.5" fill="${ink}">${escapeXml(svc)}</text>
    <text x="52" y="4.5" fill="${p.accent}">${escapeXml(st)}</text>
    <text x="95" y="4.5" fill="${ink}">${escapeXml(val)}</text>
  </g>`).join("");
  return `<g class="logs scroll-stream" font-size="4.8">${rows}<g transform="translate(0 48)">${rows}</g></g>`;
}

function portraitAnimations(p, dark, forecast, zone, station) {
  const bg = dark ? "#16242d" : "#f7f4ea";
  const ink = dark ? "#b8ced9" : "#445057";
  const { logs } = masks.monitors;

  // 8 animated mini health cards overlaid transparently over the portrait middle 2x4 grid
  const cards = repeat(8, (i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const cx = 410 + col * 32;
    const cy = 353 + row * 27;
    const color = i % 3 === 0 ? p.ledSecondary : p.ledPrimary;
    return `<g transform="translate(${cx} ${cy})" opacity=".86">
      <circle class="pulse" cx="25" cy="1.5" r="1.3" fill="${color}" style="animation-delay:-${i * .45}s"/>
      <rect x="1" y="15.5" width="24" height="1.8" rx=".9" fill="${dark ? "#223642" : "#dbe3e6"}" opacity=".7"/>
      <rect class="load-bar" x="1" y="15.5" width="22" height="1.8" rx=".9" fill="${color}" style="animation-duration:${4.2 + (i % 4) * .8}s;animation-delay:-${i * .7}s"/>
    </g>`;
  });

  // Top file tree selector + active editor line & git diff gutter (transparent additive)
  const editorOverlay = `
    <g transform="translate(406 218) skewY(-2.4)">
      <rect class="tree-sel" width="42" height="6.5" rx="1" fill="${p.accent}" opacity=".2"/>
    </g>
    <g transform="translate(454 228) skewY(-2.4)">
      <rect class="row-scan" width="80" height="5.5" fill="${p.ledPrimary}" opacity=".1"/>
      ${[12, 34, 62].map((y, i) =>
        `<rect class="pulse" x="1" y="${y}" width="1.6" height="9" fill="${i === 1 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * 1.1}s"/>`
      ).join("")}
    </g>`;

  // Middle 2x4 cards in perspective (pure SVG transform for cross-browser parity)
  const cardsGroup = `<g transform="translate(409 351) skewY(-2.4) translate(-409 -351)">${cards}</g>`;

  // Bottom scrolling log stream
  const logsPanel = `<g transform="translate(${logs.x} ${logs.y}) skewY(${logs.skew ?? 0})">
    <svg width="${logs.width}" height="${logs.height}" overflow="hidden">
      <rect width="100%" height="100%" fill="${bg}" opacity=".95"/>
      ${logStream(p, ink, forecast, zone, station)}
    </svg>
  </g>`;

  return `${editorOverlay}${cardsGroup}${logsPanel}`;
}

function ideLeftHalf(p, dark, station, commits = []) {
  const bg = dark ? "#16232c" : "#f7f4ea";
  const ink = dark ? "#b8ced9" : "#445057";
  const dim = dark ? "#6f8a99" : "#6c7b83";
  const place = clipText(station ?? "homelab", 10).toLowerCase();

  const defaultRows = [
    ["$", "k9s -n homelab", ""],
    ["✓", "tele-home-sup", "1/1"],
    ["✓", "cf-orange-echo", "200"],
    ["✓", "the-monastery", "1/1"],
    ["↻", `sync:${place}`, "ok"],
    ["✓", "argo-rollout", "99%"],
  ];
  const termRows = commits.length >= 3
    ? [
      ["$", "git log --oneline", ""],
      ...commits.slice(0, 5).map(c => ["●", clipText(`${c.repo}: ${c.msg}`, 22), "ok"]),
    ]
    : defaultRows;

  const renderedRows = termRows.map(([icon, text, tag], i) => `<g transform="translate(0 ${i * 6.5})">
    <text x="2" y="5" fill="${icon === "$" ? p.accent : icon === "↻" ? p.ledSecondary : p.ledPrimary}">${escapeXml(icon)}</text>
    <text x="9" y="5" fill="${ink}">${escapeXml(text)}</text>
    <text x="142" y="5" text-anchor="end" fill="${dim}">${escapeXml(tag)}</text>
  </g>`).join("");

  return `
    <!-- Ultrawide IDE file explorer active highlight -->
    <rect class="tree-sel" x="617" y="274" width="39" height="6.5" rx="1" fill="${p.accent}" opacity=".2"/>
    <!-- Ultrawide IDE code editor live typing line + git gutter -->
    <g id="ide-editor">
      <rect class="row-scan" x="664" y="274" width="146" height="6" fill="${p.ledPrimary}" opacity=".09"/>
      ${[272, 294, 318, 336].map((y, i) =>
        `<rect class="pulse" x="664.5" y="${y}" width="1.8" height="8" fill="${i % 2 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .8}s"/>`
      ).join("")}
      <g class="type-line" transform="translate(677 346)">
        <rect width="14" height="2.6" rx="1" fill="${p.accent}"/>
        <rect x="17" width="22" height="2.6" rx="1" fill="${p.ledPrimary}"/>
        <rect x="42" width="12" height="2.6" rx="1" fill="${p.ledSecondary}"/>
        <rect x="57" width="18" height="2.6" rx="1" fill="${ink}" opacity=".85"/>
      </g>
      <rect class="caret" x="677" y="345.2" width="3" height="4.2" fill="${p.ledPrimary}"/>
    </g>
    <!-- Ultrawide IDE bottom terminal scrolling stream -->
    <g transform="translate(664 366)">
      <svg width="146" height="41" overflow="hidden">
        <rect width="146" height="41" rx="2" fill="${bg}" opacity=".94"/>
        <g class="term-stream scroll-stream" font-size="4.9">${renderedRows}<g transform="translate(0 39)">${renderedRows}</g></g>
      </svg>
    </g>`;
}

function buildPolyline(values, width, height) {
  const min = Math.min(...values) - 1;
  const range = Math.max(2, Math.max(...values) + 1 - min);
  return values.map((v, i) => {
    const x = width * i / Math.max(1, values.length - 1);
    const y = height * (1 - (v - min) / range);
    return `${x.toFixed(1)},${Math.max(2, Math.min(height - 2, y)).toFixed(1)}`;
  }).join(" ");
}

function view1Observability(state, dark) {
  const { palette: p, forecast = [], temp, wind, humidity, weather } = state;
  const bg = dark ? "#16232c" : "#f7f4ea";
  const grid = dark ? "#2a414f" : "#d8e0e3";
  const ink = dark ? "#b8ced9" : "#445057";
  const { trace: tr, bars: br } = masks.monitors;

  // 1. Live animated Service Mesh packets overlaid transparently on the 6 painted nodes
  const edges = [
    "M866 305L842 323", "M866 305L872 328", "M866 305L894 312",
    "M842 323L872 328", "M842 323L859 343", "M872 328L894 312",
    "M872 328L897 336", "M859 343L897 336",
  ];
  const nodes = [
    [866, 305, p.ledPrimary], [842, 323, p.ledPrimary], [872, 328, p.ledSecondary],
    [859, 343, p.ledPrimary], [894, 312, p.ledSecondary], [897, 336, p.ledPrimary],
  ];
  const mesh = `<g fill="none" stroke-width="1.2" opacity=".88">
    ${edges.map((d, i) => `<path class="packet" d="${d}" stroke="${i % 3 === 0 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .35}s"/>`).join("")}
  </g>
  ${nodes.map(([x, y, c], i) => `<circle class="pulse" cx="${x}" cy="${y}" r="4.5" fill="none" stroke="${c}" stroke-width=".9" style="animation-delay:-${i * .5}s"/>`).join("")}`;

  // 2. Top 4 KPI tiles live accents + scanning pod table highlight
  const kpiOverlay = [824, 847, 870, 893].map((x, i) =>
    `<rect class="pulse" x="${x}" y="274" width="20" height="1.8" rx=".9" fill="${i === 1 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .6}s"/>`
  ).join("");
  const tableScan = `<g transform="translate(823 366)">
    <rect class="row-scan" width="91" height="5.5" fill="${p.accent}" opacity=".14"/>
    ${repeat(6, (i) => `<rect class="pulse" x="1.5" y="${2 + i * 6.8}" width="2.2" height="2.2" fill="${i === 2 ? p.ledSecondary : p.ledPrimary}" style="animation-delay:-${i * .45}s"/>`)}
  </g>`;

  // 3. Right-Top Chart: live wind/humidity sweep OR sweeping scanline over painted dual chart
  const winds = forecast.map(r => r.wind).filter(v => v != null);
  const topChart = `<g transform="translate(932 271)">
    <svg width="89" height="29" overflow="hidden">
      ${winds.length >= 2 ? `<rect width="89" height="29" fill="${bg}" opacity=".94"/>
        <path d="M0 10h89M0 20h89" stroke="${grid}" stroke-width=".6" opacity=".6"/>
        <polyline points="${buildPolyline(winds, 89, 29)}" fill="none" stroke="${p.accentAlt}" stroke-width="1.3"/>` : ""}
      <g class="scanline">
        <line x1="0" y1="0" x2="0" y2="29" stroke="${p.ledPrimary}" stroke-width="1.2" opacity=".75"/>
        <rect x="-6" y="0" width="6" height="29" fill="${p.ledPrimary}" opacity=".12"/>
      </g>
    </svg>
  </g>`;

  // 4. Right-Mid Trace (temperature forecast with scrolling wave + .history class for visual check)
  const temps = forecast.length >= 2 ? forecast.map(r => r.temp) : [12, 13, 15, 14, 16, 18, 17, 15, 14, 13, 12, 12];
  const line = buildPolyline(temps, tr.width, tr.height);
  const lastY = line.split(" ").at(-1).split(",")[1];
  const midTrace = `<g transform="translate(${tr.x} ${tr.y})">
    <svg width="${tr.width}" height="${tr.height}" overflow="hidden">
      <rect width="100%" height="100%" fill="${bg}" opacity=".95"/>
      <path d="M0 9h89M0 18h89" stroke="${grid}" stroke-width=".6" opacity=".65"/>
      <g class="history">
        <g class="history-wave">
          <polygon points="0,${tr.height} ${line} ${tr.width},${tr.height}" fill="${p.accent}" opacity=".18"/>
          <polyline points="${line}" stroke="${p.ledPrimary}" stroke-width="1.5" fill="none"/>
          <g transform="translate(${tr.width} 0)">
            <polygon points="0,${tr.height} ${line} ${tr.width},${tr.height}" fill="${p.accent}" opacity=".18"/>
            <polyline points="${line}" stroke="${p.ledPrimary}" stroke-width="1.5" fill="none"/>
          </g>
        </g>
        <circle class="pulse" cx="${tr.width - 2.5}" cy="${lastY}" r="2.2" fill="${p.ledSecondary}"/>
      </g>
    </svg>
  </g>`;

  // 5. Right-Bottom Bars (hourly precipitation with real scaleY bounce!)
  const rains = forecast.length >= 2 && forecast.every(r => r.rain !== null)
    ? forecast.map(r => r.rain)
    : weather === "thunderstorm" ? [55, 70, 90, 95, 85, 65, 50, 40, 60, 75, 50, 35]
    : weather === "rain" || weather === "snow" ? [40, 55, 75, 80, 60, 45, 50, 65, 70, 45, 30, 25]
    : [12, 18, 28, 22, 35, 42, 30, 20, 25, 38, 28, 16];
  const step = br.width / rains.length;
  const barEls = rains.map((rain, i) => {
    const h = Math.max(2, Math.round(br.height * Math.max(8, rain) / 100));
    return `<rect class="sample" x="${(i * step).toFixed(1)}" y="${br.height - h}" width="${Math.max(2, step - 2).toFixed(1)}" height="${h}"
      fill="${i % 4 === 3 ? p.accent : p.ledPrimary}" style="animation-duration:${3.2 + (i % 5) * .6}s;animation-delay:-${i * .28}s"/>`;
  }).join("");
  const bottomBars = `<g transform="translate(${br.x} ${br.y})">
    <svg width="${br.width}" height="${br.height}" overflow="hidden">
      <rect width="100%" height="100%" fill="${bg}" opacity=".95"/>
      <path d="M0 10h89M0 20h89" stroke="${grid}" stroke-width=".6" opacity=".55"/>
      ${barEls}
    </svg>
  </g>`;

  // Optional tiny telemetry readout badge in top-right when live values exist
  const statLine = [
    temp != null ? `${Math.round(temp)}°` : null,
    wind != null ? `${Math.round(wind)}k` : null,
    humidity != null ? `${Math.round(humidity)}%` : null,
  ].filter(Boolean).join(" ");
  const statTag = statLine ? `<text x="1020" y="261.5" text-anchor="end" font-size="4.6" fill="${ink}">${escapeXml(statLine)}</text>` : "";

  return `<g class="view-1">${mesh}${kpiOverlay}${tableScan}${topChart}${midTrace}${bottomBars}${statTag}</g>`;
}

function view2HomelabK8s(state, dark) {
  const { palette: p } = state;
  const bg = dark ? "#142029" : "#f6f3e8";
  const card = dark ? "#1c2d39" : "#ebe7d9";
  const border = dark ? "#2e4656" : "#cdd6d9";
  const ink = dark ? "#d8eaef" : "#22343e";
  const dim = dark ? "#7d9ba8" : "#5c6f78";

  const nodes = [
    ["k3s-node-1", 62, 54],
    ["k3s-node-2", 48, 68],
    ["rpi-edge", 36, 42],
  ];
  const nodeCards = nodes.map(([name, cpu, mem], i) => {
    const y = 24 + i * 32;
    return `<g transform="translate(6 ${y})">
      <rect width="90" height="27" rx="3" fill="${card}" stroke="${border}" stroke-width=".7"/>
      <circle class="pulse" cx="7" cy="8" r="1.8" fill="${p.ledPrimary}" style="animation-delay:-${i * .6}s"/>
      <text x="13" y="9.5" font-size="5" font-weight="700" fill="${ink}">${name}</text>
      <text x="85" y="9.5" text-anchor="end" font-size="4.5" fill="${p.accent}">READY</text>
      <text x="6" y="17" font-size="4.2" fill="${dim}">CPU</text>
      <rect x="20" y="14" width="64" height="2.6" rx="1" fill="${bg}"/>
      <rect class="load-bar" x="20" y="14" width="${Math.round(64 * cpu / 100)}" height="2.6" rx="1" fill="${p.ledPrimary}" style="animation-delay:-${i * .9}s"/>
      <text x="6" y="23.5" font-size="4.2" fill="${dim}">MEM</text>
      <rect x="20" y="20.5" width="64" height="2.6" rx="1" fill="${bg}"/>
      <rect class="load-bar" x="20" y="20.5" width="${Math.round(64 * mem / 100)}" height="2.6" rx="1" fill="${p.accentAlt}" style="animation-duration:6.8s;animation-delay:-${i * 1.1}s"/>
    </g>`;
  }).join("");

  const pods = [
    ["tele-home", true], ["orange-echo", true], ["monastery", true],
    ["traefik", true], ["prometheus", true], ["argo-cd", false],
  ];
  const podGrid = pods.map(([name, ok], i) => {
    const x = 104 + (i % 2) * 46;
    const y = 78 + Math.floor(i / 2) * 18;
    return `<g transform="translate(${x} ${y})">
      <rect width="43" height="14" rx="2.5" fill="${card}" stroke="${border}" stroke-width=".6"/>
      <rect class="pulse" x="4" y="5.5" width="3" height="3" rx=".8" fill="${ok ? p.ledPrimary : p.ledSecondary}" style="animation-delay:-${i * .4}s"/>
      <text x="9.5" y="9" font-size="4.3" fill="${ink}">${name}</text>
    </g>`;
  }).join("");

  // Seamless looping RPS sparkline (92px wide cycle)
  const wave = "0,26 10,20 20,24 30,12 40,18 50,8 60,16 70,11 80,21 92,26";
  return `<g class="view-2" transform="translate(821 264)">
    <svg width="201" height="146" overflow="hidden">
      <rect width="201" height="146" rx="3" fill="${bg}" stroke="${border}" stroke-width=".8"/>
      <rect x="6" y="6" width="189" height="13" rx="2" fill="${card}"/>
      <circle class="pulse" cx="13" cy="12.5" r="2.2" fill="${p.ledPrimary}"/>
      <text x="19" y="14.5" font-size="5.2" font-weight="700" fill="${ink}">K8S // HOMELAB CLUSTER</text>
      <g transform="translate(184 12.5)">
        <circle class="spin" r="3.6" fill="none" stroke="${p.accent}" stroke-width="1.2" stroke-dasharray="14 8"/>
      </g>
      ${nodeCards}
      <g transform="translate(104 24)">
        <rect width="89" height="48" rx="3" fill="${card}" stroke="${border}" stroke-width=".7"/>
        <text x="5" y="9" font-size="4.5" fill="${dim}">INGRESS RPS</text>
        <text x="84" y="9" text-anchor="end" font-size="4.5" fill="${p.ledPrimary}">99.98%</text>
        <svg x="3" y="13" width="83" height="31" overflow="hidden">
          <path d="M0 10h83M0 20h83" stroke="${border}" stroke-width=".5" opacity=".7"/>
          <g class="scope-wave">
            <polygon points="0,31 ${wave} 92,31" fill="${p.ledPrimary}" opacity=".16"/>
            <polyline points="${wave}" fill="none" stroke="${p.ledPrimary}" stroke-width="1.3"/>
            <g transform="translate(92 0)">
              <polygon points="0,31 ${wave} 92,31" fill="${p.ledPrimary}" opacity=".16"/>
              <polyline points="${wave}" fill="none" stroke="${p.ledPrimary}" stroke-width="1.3"/>
            </g>
          </g>
        </svg>
      </g>
      ${podGrid}
      <text x="6" y="138" font-size="4.5" fill="${dim}">NS: homelab · 6/6 pods healthy · GitOps synced</text>
    </svg>
  </g>`;
}

function view3Context(state, dark) {
  const { palette: p, weather, station, world, temp, wind, humidity, pressure, track } = state;
  const bg = dark ? "#142029" : "#f6f3e8";
  const card = dark ? "#1c2d39" : "#ebe7d9";
  const border = dark ? "#2e4656" : "#cdd6d9";
  const ink = dark ? "#d8eaef" : "#22343e";
  const dim = dark ? "#7d9ba8" : "#5c6f78";

  const radarMode = ["rain", "thunderstorm", "snow", "fog"].includes(weather);
  if (radarMode) {
    const blips = [
      [34, 62, 5, p.ledPrimary], [62, 84, 7, p.accent],
      [44, 96, 4, p.ledSecondary], [66, 66, 4.5, p.ledPrimary],
    ];
    const stats = [
      ["STATION", clipText((station ?? world).toUpperCase(), 11)],
      ["STATE", weather.replaceAll("_", " ").toUpperCase()],
      ["TEMP", temp == null ? "—" : `${temp.toFixed(1)}°C`],
      ["WIND", wind == null ? "—" : `${Math.round(wind)} km/h`],
      ["HUMID", humidity == null ? "—" : `${Math.round(humidity)}%`],
      ["PRESS", pressure == null ? "—" : `${Math.round(pressure)} hPa`],
    ];
    return `<g class="view-3" transform="translate(821 264)">
      <svg width="201" height="146" overflow="hidden">
        <rect width="201" height="146" rx="3" fill="${bg}" stroke="${border}" stroke-width=".8"/>
        <rect x="6" y="6" width="189" height="13" rx="2" fill="${card}"/>
        <circle class="pulse" cx="13" cy="12.5" r="2.2" fill="${p.ledSecondary}"/>
        <text x="19" y="14.5" font-size="5.2" font-weight="700" fill="${ink}">DOPPLER // WEATHER RADAR</text>
        <g transform="translate(54 81)">
          <circle r="44" fill="${card}" stroke="${border}" stroke-width=".8"/>
          <circle r="30" fill="none" stroke="${border}" stroke-width=".6" stroke-dasharray="2 2"/>
          <circle r="16" fill="none" stroke="${border}" stroke-width=".6"/>
          <path d="M-44 0h88M0-44v88" stroke="${border}" stroke-width=".5"/>
          <g class="radar-sweep">
            <path d="M0 0L0-43A43 43 0 0 1 31-30Z" fill="${p.ledPrimary}" opacity=".26"/>
            <line x1="0" y1="0" x2="0" y2="-43" stroke="${p.ledPrimary}" stroke-width="1.3"/>
          </g>
          <circle r="2" fill="${p.ledPrimary}"/>
        </g>
        ${blips.map(([x, y, r, c], i) => `<circle class="pulse" cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".45" style="animation-delay:-${i * .7}s"/>`).join("")}
        <g transform="translate(108 28)">
          <rect width="87" height="106" rx="3" fill="${card}" stroke="${border}" stroke-width=".7"/>
          ${stats.map(([k, v], i) => `<g transform="translate(6 ${13 + i * 16})">
            <text font-size="4.3" fill="${dim}">${k}</text>
            <text x="75" text-anchor="end" font-size="4.8" font-weight="700" fill="${i === 1 ? p.accent : ink}">${escapeXml(v)}</text>
          </g>`).join("")}
        </g>
      </svg>
    </g>`;
  }

  // Audio Deck / Live Oscilloscope synced to current track
  const song = clipText(track?.track ?? "Midnight City", 24);
  const artist = clipText(track?.artist ?? "M83", 24);
  const rand = randomSequence((Number(track?.appleId) >>> 0) || 777);
  const specBars = repeat(18, (i) => {
    const env = Math.sin((i + 1) * Math.PI / 19);
    const h = Math.round(6 + 28 * env * (.35 + rand(65) / 100));
    return `<rect class="sample" x="${10 + i * 10}" y="${116 - h}" width="6.5" height="${h}" rx="1.5"
      fill="${i % 3 === 0 ? p.accent : p.ledPrimary}" style="animation-duration:${1.4 + (i % 5) * .35}s;animation-delay:-${i * .16}s"/>`;
  });
  const osc1 = "M0 18 Q5.75 4 11.5 18 T23 18 Q28.75 2 34.5 18 T46 18 Q51.75 7 57.5 18 T69 18 Q74.75 3 80.5 18 T92 18";
  const osc2 = "M0 18 Q5.75 28 11.5 18 T23 18 Q28.75 31 34.5 18 T46 18 Q51.75 26 57.5 18 T69 18 Q74.75 29 80.5 18 T92 18";

  return `<g class="view-3" transform="translate(821 264)">
    <svg width="201" height="146" overflow="hidden">
      <rect width="201" height="146" rx="3" fill="${bg}" stroke="${border}" stroke-width=".8"/>
      <rect x="6" y="6" width="189" height="13" rx="2" fill="${card}"/>
      <circle class="pulse" cx="13" cy="12.5" r="2.2" fill="${p.accent}"/>
      <text x="19" y="14.5" font-size="5.2" font-weight="700" fill="${ink}">AUDIO // NOW PLAYING</text>
      <text x="190" y="14.5" text-anchor="end" font-size="4.4" fill="${p.ledPrimary}">STEREO</text>
      <text x="10" y="31" font-size="6.4" font-weight="700" fill="${ink}">${escapeXml(song)}</text>
      <text x="10" y="40" font-size="5" fill="${dim}">${escapeXml(artist)}</text>
      <g transform="translate(8 46)">
        <rect width="185" height="36" rx="2.5" fill="${card}" stroke="${border}" stroke-width=".6"/>
        <svg x="2" y="0" width="181" height="36" overflow="hidden">
          <path d="M0 18h181" stroke="${border}" stroke-width=".6"/>
          <g class="scope-wave" fill="none">
            <path d="${osc2}" stroke="${p.accent}" stroke-width="1" opacity=".55"/>
            <path d="${osc1}" stroke="${p.ledPrimary}" stroke-width="1.4"/>
            <g transform="translate(92 0)"><path d="${osc2}" stroke="${p.accent}" stroke-width="1" opacity=".55"/><path d="${osc1}" stroke="${p.ledPrimary}" stroke-width="1.4"/></g>
            <g transform="translate(184 0)"><path d="${osc2}" stroke="${p.accent}" stroke-width="1" opacity=".55"/><path d="${osc1}" stroke="${p.ledPrimary}" stroke-width="1.4"/></g>
          </g>
        </svg>
      </g>
      ${specBars}
      <rect x="10" y="126" width="181" height="3" rx="1.5" fill="${card}"/>
      <rect class="load-bar" x="10" y="126" width="140" height="3" rx="1.5" fill="${p.accent}" style="animation-duration:18s"/>
      <text x="10" y="139" font-size="4.4" fill="${dim}">SYNCED WITH ON ROTATION RACK</text>
    </svg>
  </g>`;
}

export function monitors(state) {
  const { palette: p, lighting, clock, forecast = [], station, github } = state;
  const dark = lighting.mode === "dark";
  const radarMode = ["rain", "thunderstorm", "snow", "fog"].includes(state.weather);
  const tabLabels = ["OBS", "K8S", radarMode ? "RADAR" : "AUDIO"];
  const tabBar = `<g id="monitor-tabs" font-size="4.4" font-weight="700">
    ${tabLabels.map((label, i) => `<g class="tab-${i + 1}" transform="translate(${823 + i * 32} 256.5)">
      <rect width="29" height="6.8" rx="1.5" fill="${dark ? "#1f323f" : "#e3e8ea"}" stroke="${p.accent}" stroke-width=".5"/>
      <text x="14.5" y="5" text-anchor="middle" fill="${dark ? "#d8eaef" : "#22343e"}">${label}</text>
    </g>`).join("")}
  </g>`;

  return `<g id="screens">
    ${portraitAnimations(p, dark, forecast, clock.zone, station)}
    ${ideLeftHalf(p, dark, station, github?.commits)}
    ${tabBar}
    ${view1Observability(state, dark)}
    ${view2HomelabK8s(state, dark)}
    ${view3Context(state, dark)}
  </g>`;
}

export function ambientLight({ weather, lighting, phase, palette: p }) {
  const { desk } = masks;
  const dark = lighting.mode === "dark";
  const sunny = weather === "clear" && !dark;
  const warmHour = ["sunrise", "dusk", "dawn", "twilight"].includes(phase);
  const shade = {
    clear: lighting.lightX ? lighting.sky[1] : sunny ? "#ffc35c" : p.accentAlt,
    partly_cloudy: p.glow, fog: "#bdd6ce",
    snow: "#91dcff", rain: p.ledPrimary, thunderstorm: "#98b9fc",
  }[weather];
  const polygon = points => `<polygon points="${points.join(" ")}"/>`;
  // Bookshelf lantern (left shelf x:92, y:332) glows warmly in dark/dusk/twilight/evening
  const lamp = dark || phase === "dusk" ? `<g class="lamp-glow">
    <circle cx="92" cy="332" r="56" fill="url(#lamp-halo)"/>
    <circle cx="92" cy="328" r="14" fill="#ffe7a6" opacity=".28"/>
  </g>` : "";
  // Soft monitor screen glow cast onto the desk mat & split keyboard in dark scenes
  const monitorCast = dark ? `<ellipse cx="820" cy="566" rx="220" ry="34" fill="${p.ledPrimary}" opacity=".07" filter="url(#diffuse)"/>` : "";
  // Subtle golden-hour / twilight warmth along the room edges
  const roomWash = warmHour ? `<rect width="1640" height="700" fill="url(#cast)" opacity=".12"/>` : "";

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
    <radialGradient id="lamp-halo">
      <stop stop-color="#ffd27d" stop-opacity=".55"/>
      <stop offset=".45" stop-color="#ff9f43" stop-opacity=".2"/>
      <stop offset="1" stop-color="#ff9f43" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g id="room-light">
    <rect width="1640" height="700" fill="url(#cast)" opacity="${weather === "snow" ? .24 : .11}"/>
    ${roomWash}
    ${lamp}
    ${monitorCast}
    <g mask="url(#table)">
      <g fill="url(#reflection)" filter="url(#diffuse)" opacity="${sunny ? .46 : .33}">${desk.spill.map(polygon).join("")}</g>
    </g>
    ${weather === "thunderstorm" ? `<g class="flash">
      <rect width="1640" height="700" fill="#c5e6ff" opacity=".58"/>
      <g mask="url(#table)" fill="#d3f6ff" filter="url(#diffuse)">${desk.spill.map(polygon).join("")}</g>
    </g>` : ""}
  </g>`;
}
