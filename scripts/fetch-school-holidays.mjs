/* global process, console, fetch, URL */
// Build-time script: fetch Belgian school holidays from OpenHolidays API (ODbL)
// and write them to src/sources/data/school-holidays-be.json.
// On any failure it exits non-zero and leaves the existing JSON untouched.
import { writeFile } from 'node:fs/promises';

const COMMUNITIES = new Set(['BE-NL', 'BE-FR', 'BE-DE']);
const OUT = new URL('../src/sources/data/school-holidays-be.json', import.meta.url);
const year = new Date().getFullYear();
const API = 'https://openholidaysapi.org/SchoolHolidays?countryIsoCode=BE&languageIsoCode=EN';

// The API refuses long spans, so fetch one year at a time.
async function fetchYear(y) {
  const url = `${API}&validFrom=${y}-01-01&validTo=${y}-12-31`;
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`OpenHolidays API responded ${response.status} for ${y}`);
  const items = await response.json();
  if (!Array.isArray(items)) throw new Error(`Unexpected API response for ${y} (not an array)`);
  return items;
}

function englishName(item) {
  const names = Array.isArray(item.name) ? item.name : [];
  return (names.find((n) => n.language === 'EN') ?? names[0])?.text;
}

async function main() {
  const items = [];
  for (let y = year - 1; y <= year + 2; y++) items.push(...(await fetchYear(y)));

  // Items spanning a year boundary appear in two responses; dedupe by key.
  const seen = new Set();
  const holidays = [];
  for (const item of items) {
    const name = englishName(item);
    if (!name || !item.startDate || !item.endDate) continue;
    // One-day "Start of ..." items are data noise.
    if (item.startDate === item.endDate && name.startsWith('Start of')) continue;
    for (const group of item.groups ?? []) {
      if (!COMMUNITIES.has(group.code)) continue;
      const key = `${group.code}|${item.startDate}|${item.endDate}|${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      holidays.push({ community: group.code, start: item.startDate, end: item.endDate, name });
    }
  }
  holidays.sort(
    (a, b) => a.community.localeCompare(b.community) || a.start.localeCompare(b.start),
  );
  if (holidays.length === 0) throw new Error('No school holidays in response; not writing');

  const data = { source: 'OpenHolidays API (ODbL)', fetchedAt: new Date().toISOString(), holidays };
  await writeFile(OUT, `${JSON.stringify(data, null, 2)}\n`);

  const counts = {};
  for (const h of holidays) counts[h.community] = (counts[h.community] ?? 0) + 1;
  console.log(`Wrote ${holidays.length} school holidays (${year - 1}-${year + 2}):`, counts);
}

main().catch((error) => {
  console.error(`fetch-school-holidays failed: ${error.message}`);
  process.exit(1);
});
