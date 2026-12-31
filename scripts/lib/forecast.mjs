import { setTimeout as wait } from "node:timers/promises";

const hour = 3600;

// Keep the request budget bounded, including Retry-After on shared CI runners.
export async function withRetries(request, sleep = wait) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt === 2 || error.permanent) throw error;
      const delay = Math.max(500 * 2 ** attempt, error.retryAfter ?? 0);
      if (delay > 4000) throw error;
      await sleep(delay);
    }
  }
}

export async function requestJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": "IdanbotProfile/1.0 (+https://github.com/Idanbot/Idanbot)" },
  });
  if (!response.ok) {
    const { status } = response;
    const error = new Error(`HTTP ${status}`);
    error.permanent = status < 500 && ![408, 425, 429].includes(status);
    const retry = response.headers?.get("retry-after");
    if (retry) {
      error.retryAfter = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now() || 0;
    }
    throw error;
  }
  return response.json();
}

// Both providers return hourly buckets. Use only the current and following 11 hours.
export function hourlyForecast(hourly, now) {
  if (!Array.isArray(hourly?.time)) return [];
  const start = Math.floor(+now / 1000 / hour) * hour;
  return hourly.time.flatMap((time, i) => {
    const temp = hourly.temperature_2m?.[i];
    const rain = hourly.precipitation_probability?.[i];
    const wind = hourly.wind_speed_10m?.[i];
    const humidity = hourly.relative_humidity_2m?.[i];
    const pressure = hourly.surface_pressure?.[i];
    if (!Number.isInteger(time) || time < start || time >= start + 12 * hour || !Number.isFinite(temp)) return [];
    return [{
      time, temp,
      rain: Number.isFinite(rain) && rain >= 0 && rain <= 100 ? rain : null,
      wind: Number.isFinite(wind) && wind >= 0 ? wind : null,
      humidity: Number.isFinite(humidity) && humidity >= 0 && humidity <= 100 ? humidity : null,
      pressure: Number.isFinite(pressure) && pressure > 800 && pressure < 1100 ? pressure : null,
    }];
  }).slice(0, 12);
}

function symbolWeather(code) {
  const symbol = typeof code === "string" ? code.split("_")[0] : "";
  if (symbol.includes("thunder")) return "thunderstorm";
  if (/snow|sleet/.test(symbol)) return "snow";
  if (symbol.includes("rain")) return "rain";
  if (symbol === "fog") return "fog";
  if (["cloudy", "partlycloudy"].includes(symbol)) return "partly_cloudy";
  if (["clearsky", "fair"].includes(symbol)) return "clear";
}

function metRainChance(data) {
  const details = data?.next_1_hours?.details ?? data?.next_6_hours?.details;
  if (Number.isFinite(details?.probability_of_precipitation)) {
    return Math.max(0, Math.min(100, Math.round(details.probability_of_precipitation)));
  }
  const mm = details?.precipitation_amount;
  if (Number.isFinite(mm) && mm >= 0) {
    return mm === 0 ? 0 : Math.min(100, Math.round(20 + Math.min(80, mm * 25)));
  }
  const symbol = data?.next_1_hours?.summary?.symbol_code ?? data?.next_6_hours?.summary?.symbol_code;
  const kind = symbolWeather(symbol);
  if (kind === "thunderstorm") return 90;
  if (kind === "rain" || kind === "snow") return 70;
  if (kind === "partly_cloudy" || kind === "fog") return 15;
  return kind === "clear" ? 0 : null;
}

// One backup location only, rather than sending a burst of individual requests.
export async function metForecast(station, now, fetchImpl) {
  const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
  url.searchParams.set("lat", station.latitude.toFixed(4));
  url.searchParams.set("lon", station.longitude.toFixed(4));
  const data = await requestJson(url, fetchImpl);
  const series = data?.properties?.timeseries;
  if (!Array.isArray(series)) throw new Error("missing MET Norway forecast");
  const hourly = {
    time: series.map(point => Date.parse(point.time) / 1000),
    temperature_2m: series.map(point => point.data?.instant?.details?.air_temperature),
    precipitation_probability: series.map(point => metRainChance(point.data)),
    wind_speed_10m: series.map(point => {
      const ms = point.data?.instant?.details?.wind_speed;
      return Number.isFinite(ms) ? Math.round(ms * 36) / 10 : null;
    }),
    relative_humidity_2m: series.map(point => point.data?.instant?.details?.relative_humidity),
    surface_pressure: series.map(point => point.data?.instant?.details?.air_pressure_at_sea_level),
  };
  const forecast = hourlyForecast(hourly, now);
  const current = forecast[0];
  if (!current || +now / 1000 - current.time < -hour) throw new Error("no recent MET Norway forecast");
  const point = series[hourly.time.indexOf(current.time)].data;
  const weather = symbolWeather(point.next_1_hours?.summary?.symbol_code ?? point.next_6_hours?.summary?.symbol_code);
  if (!weather) throw new Error("unknown MET Norway symbol");
  return {
    station: station.name, weather, temp: current.temp,
    wind: current.wind, humidity: current.humidity, pressure: current.pressure,
    forecast, provider: "MET Norway",
  };
}
