import { randomSequence, repeat } from "./svg.mjs";

export const weatherCss = `
  @keyframes drift { from { transform:translateX(-8%) } to { transform:translateX(8%) } }
  @keyframes shower { to { transform:translate(-48px, 180px) } }
  @keyframes showerGust { to { transform:translate(-72px, 180px) } }
  @keyframes snowfall {
    0% { transform:translate(0, 0) }
    50% { transform:translate(17px, 90px) }
    100% { transform:translate(0, 180px) }
  }
  @keyframes lightning { 0%,72%,81%,100% { opacity:0 } 74% { opacity:.29 } 77% { opacity:.08 } }
  .flash { opacity:0; animation:lightning 8s linear infinite }
  .drift { animation:drift 27s ease-in-out infinite alternate }
  .glint { animation:pulse 5s ease-in-out infinite }`;

function stars(width, height, random) {
  return repeat(Math.round(width / 22), (i) => {
    const x = random(width);
    const y = random(Math.floor(height * .42));
    const d = i % 6 ? "M0 0h2v2h-2Z" : "M-1 -4h2v3h3v2h-3v3h-2V1h-3v-2h3Z";
    return `<path class="pulse" style="animation-delay:-${random(36) / 10}s" transform="translate(${x} ${y})" d="${d}" fill="#fffde3"/>`;
  });
}

function clouds(height, random, thin) {
  const shapes = [
    "M0 13h24v-2h14V5h13V1h18v3h17v6h15V8h19v5h25v2h21v1H0Z",
    "M0 14h24v-4h29V8h28V4h10V0h21v5h15v6h29v3h36v2H0Z",
    "M0 11h34V8h16V3h30v2h14v3h37v2h16v3H0Z",
  ];
  return repeat(2, (i) => {
    const y = height * (.07 + i * .16);
    const layer = repeat(7, (n) => {
      const scale = (.65 + random(65) / 100).toFixed(2);
      return `<path transform="translate(${n * 242 + random(80)} ${random(18)}) scale(${scale})" d="${shapes[random(3)]}"/>`;
    });
    return `<g transform="translate(${-165 - i * 108} ${y}) scale(1 ${height / (thin ? 680 : 270)})">
      <g class="drift" style="animation-duration:${20 + i * 13}s;animation-delay:-${14 * i}s" fill="#f5fbff" opacity="${i ? .27 : .19}">${layer}</g>
    </g>`;
  });
}

function fog(width, height) {
  return `<defs><radialGradient id="mist">
    <stop stop-color="#e4f2f2" stop-opacity=".42"/>
    <stop offset="1" stop-color="#e4f2f2" stop-opacity="0"/>
  </radialGradient></defs>${repeat(4, i =>
    `<g class="drift" style="animation-delay:-${i * 11}s;animation-duration:${16 + i * 5}s">
       <ellipse cx="${width * (.29 + (i % 2) * .45)}" cy="${height * (.21 + .21 * i)}" rx="${width * .64}" ry="${height * .15}" fill="url(#mist)"/>
     </g>`
  )}`;
}

function precipitation(width, height, random, snow, storm, wind) {
  const gusty = !snow && wind != null && wind >= 25;
  const skew = snow ? 0 : gusty ? -21.8 : -14.93;
  const anim = snow ? "snowfall" : gusty ? "showerGust" : "shower";
  // Repeat each particle tile by exactly the distance it travels in one cycle.
  return repeat(2, (i) => {
    const count = snow ? 22 : storm ? 47 : 27;
    const speed = snow ? [7.6, 4.6] : gusty ? [.72, .46] : [.88, .56];
    const mark = snow
      ? (i ? "h4v4h-4Z" : "h2v2h-2Z")
      : (i ? "h2v15h-2Z" : "h2v8h-2Z");
    const tile = repeat(count, () => `M${random(234)} ${random(162)}${mark}`);
    return `<defs><pattern id="fall${i}" width="240" height="180" patternUnits="userSpaceOnUse" patternTransform="skewX(${skew})">
      <path fill="#ffffff" shape-rendering="crispEdges" d="${tile}"/>
    </pattern></defs>
    <rect x="-24" y="-180" width="${width + 112}" height="${height + 180}" fill="url(#fall${i})"
      opacity="${snow ? .67 + i * .26 : .35 + i * .3}" style="animation:${anim} ${speed[i]}s linear infinite"/>`;
  });
}

export function weatherLayer({ weather, lighting, palette, wind }, width, height) {
  const random = randomSequence(896);
  const glint = `<path class="glint" d="M${width * .67} 0h${width * .05}l${-height * .55} ${height}h${-width * .05}Z" fill="#ffffff" fill-opacity=".11"/>`;
  switch (weather) {
    case "clear":
      return lighting.mode === "dark" ? stars(width, height, random) : clouds(height, random, true) + glint;
    case "partly_cloudy":
      return clouds(height, random, false);
    case "fog":
      return `<rect width="${width}" height="${height}" fill="${palette.textSecondary}" opacity=".23"/>` + fog(width, height);
    case "snow":
      return precipitation(width, height, random, true, false, wind);
    case "rain":
    case "thunderstorm": {
      const storm = weather === "thunderstorm";
      const flash = `<rect class="flash" width="${width}" height="${height}" fill="#d7f8ff"/>`;
      return precipitation(width, height, random, false, storm, wind) + glint + (storm ? flash : "");
    }
  }
}
