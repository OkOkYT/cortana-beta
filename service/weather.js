
const ASSIST_TIMEOUT_MS = 20000;

async function getWeather(location = '') {
  const place = location ? encodeURIComponent(location) : '';
  const response = await fetch(`https://wttr.in/${place}?format=j1`, {
    headers: { 'User-Agent': 'curl/8.5.0' },
    signal: AbortSignal.timeout(ASSIST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
  const data = await response.json();
  const current = data && data.current_condition && data.current_condition[0];
  if (!current) throw new Error('Weather data unavailable');
  const area = (data.nearest_area && data.nearest_area[0]) || {};
  const today = (data.weather && data.weather[0]) || {};
  const city = (area.areaName && area.areaName[0] && area.areaName[0].value) || '';
  const region = (area.region && area.region[0] && area.region[0].value) || '';
  const desc = (current.weatherDesc && current.weatherDesc[0] && current.weatherDesc[0].value) || '';
  return {
    location: [city, region].filter(Boolean).join(', '),
    time: current.localObsDateTime || '',
    tempF: Number(current.temp_F),
    highF: Number(today.maxtempF),
    lowF: Number(today.mintempF),
    condition: desc,
    code: Number(current.weatherCode),
  };
}


module.exports = { getWeather };
