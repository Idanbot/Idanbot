import stations from "../../config/stations.json" with { type: "json" };
import { hourlyForecast, metForecast, requestJson, withRetries } from "./forecast.mjs";

export const worlds = {
  clear: "coastal",
  partly_cloudy: "coastal",
  fog: "city",
  rain: "city",
  thunderstorm: "city",
  snow: "alpine",
};

export function weatherFromCode(code) {
  if (!Number.isInteger(code)) return null;
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "partly_cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ([95, 96, 99].includes(code)) return "thunderstorm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return null;
}

function measurement(value, limit, name) {
  if (String(value).trim() === "" || !Number.isFinite(Number(value)) || Math.abs(Number(value)) > limit) {
    throw new Error(`Invalid ${name}: expected a number between -${limit} and ${limit}`);
  }
  return Number(value);
}

function stationList(env, selected) {
  if (selected) return [selected];
  if (!env.WEATHER_LAT && !env.WEATHER_LON) return stations;
  const latitude = measurement(env.WEATHER_LAT, 90, "WEATHER_LAT");
  const longitude = measurement(env.WEATHER_LON, 180, "WEATHER_LON");
  const match = stations.find(s => s.latitude === latitude && s.longitude === longitude);
  return [match ?? { name: "Custom", latitude, longitude }];
}

// Weather controls the effects. Only a position outside the catalog needs a generic view.
function scenery(station, weather) {
  const location = stations.find(s => s.name === station);
  return location
    ? { station: location.name, scene: location.scene, world: location.world }
    : { world: worlds[weather] };
}

function recentStations(previous) {
  return Array.isArray(previous.recent) ? previous.recent : [previous.lastGood?.station].filter(Boolean);
}

export function nextWeatherState(previous, weather, reading) {
  const recent = recentStations(previous);
  if (reading) {
    const others = recent.filter(name => name !== reading.station && stations.some(s => s.name === name));
    return { lastWeather: weather, lastGood: reading, recent: [...others, reading.station] };
  }
  return { lastWeather: weather, lastGood: previous.lastGood, recent };
}

function selectReading(locations, data, previous, now) {
  const records = Array.isArray(data) ? data : [data];
  const readings = [];
  for (const [i, record] of records.entries()) {
    const station = locations[record?.location_id ?? i]?.name;
    const current = record?.current;
    const weather = weatherFromCode(current?.weather_code);
    if (!station || !weather) continue;
    const temp = Number.isFinite(current.temperature_2m) ? current.temperature_2m : null;
    const wind = Number.isFinite(current.wind_speed_10m) ? current.wind_speed_10m : null;
    const humidity = Number.isFinite(current.relative_humidity_2m) ? current.relative_humidity_2m : null;
    const forecast = hourlyForecast(record.hourly, now);
    readings.push({
      station, weather, temp, weatherCode: current.weather_code,
      wind: wind ?? forecast[0]?.wind ?? null,
      humidity: humidity ?? forecast[0]?.humidity ?? null,
      pressure: forecast[0]?.pressure ?? null,
      daily: record.daily, timeZone: record.timezone, forecast,
    });
  }
  if (!readings.length) throw new Error("missing or unknown WMO codes");
  // Unused stations sort first. Skipping a duplicate effect never costs a station its turn.
  const recent = recentStations(previous);
  readings.sort((a, b) => recent.indexOf(a.station) - recent.indexOf(b.station));
  return readings.find(r => r.weather !== previous.lastWeather) ?? readings[0];
}

function validReading(reading, locations) {
  return locations.some(s => s.name === reading?.station)
    && Object.hasOwn(worlds, reading.weather)
    && (reading.temp === null || Number.isFinite(reading.temp));
}

async function fetchReading(locations, previous, fetchImpl, now) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: locations.map(s => s.latitude).join(","),
    longitude: locations.map(s => s.longitude).join(","),
    current: "weather_code,temperature_2m,wind_speed_10m,relative_humidity_2m",
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m,relative_humidity_2m,surface_pressure",
    daily: "sunrise,sunset",
    timeformat: "unixtime",
    past_days: 1,
    forecast_days: 2,
    timezone: "auto",
  });
  return selectReading(locations, await requestJson(url, fetchImpl), previous, now);
}

export async function resolveWeather({
  weather = "auto",
  station,
  temp,
  previous = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = new Date(),
  sleep,
  warn = console.warn,
} = {}) {
  const selected = stations.find(s => s.scene === station);
  if (station !== undefined && !selected) throw new Error(`Unknown --station: ${station}`);
  const override = temp === undefined ? null : measurement(temp, 100, "--temp");
  if (weather !== "auto") {
    if (!Object.hasOwn(worlds, weather)) throw new Error(`Unknown --weather: ${weather}`);
    return { weather, ...scenery(selected?.name, weather), temp: override };
  }

  const locations = stationList(env, selected);
  try {
    const { daily, timeZone, forecast, wind, humidity, pressure, weatherCode, ...reading } = await withRetries(
      () => fetchReading(locations, previous, fetchImpl, now), sleep
    );
    return {
      weather: reading.weather, ...scenery(reading.station, reading.weather),
      temp: override ?? reading.temp, wind, humidity, pressure, weatherCode, reading, daily, timeZone, forecast,
    };
  } catch (error) {
    const recent = recentStations(previous);
    const backup = locations.toSorted((a, b) => recent.indexOf(a.name) - recent.indexOf(b.name))[0];
    let failure = `Open-Meteo unavailable (${error.message})`;
    try {
      const { forecast, wind, humidity, pressure, ...reading } = await metForecast(backup, now, fetchImpl);
      warn(`${failure}; using MET Norway for ${backup.name}.`);
      return {
        weather: reading.weather, ...scenery(backup.name, reading.weather),
        temp: override ?? reading.temp, wind, humidity, pressure, reading, forecast, provider: reading.provider,
      };
    } catch (cause) {
      failure += `, MET Norway unavailable (${cause.message})`;
    }
    const last = previous.lastGood;
    if (validReading(last, locations)) {
      warn(`${failure}; reusing the last reading from ${last.station}.`);
      return {
        weather: last.weather, ...scenery(last.station, last.weather),
        temp: override ?? last.temp, cached: true,
      };
    }
    warn(`${failure}; using clear weather.`);
    const pinned = locations.length === 1 ? locations[0].name : undefined;
    return { weather: "clear", ...scenery(pinned, "clear"), temp: override };
  }
}
