// Where the garden is. City-level only: nothing here identifies a home.
// Used by the schedule engine, the weather module and the email scripts.

export const LOCATION = {
  place: 'Terre Haute, Indiana',
  zip: '47803',
  // City-centre coordinates, used only to ask the National Weather Service for the local forecast.
  lat: 39.47,
  lon: -87.41,
  timeZone: 'America/Indiana/Indianapolis',

  // Hardiness zone. Sources disagree between 6a (older map) and 6b (2023 map),
  // so plant advice assumes the colder 6a to stay on the safe side.
  zone: '6a',
  zoneNumber: 6,
  zoneNote: 'On the line between 6a and 6b. Advice here assumes the colder 6a.',

  // Average frost dates as 'MM-DD'. On the average date there is still about a 50% chance of frost,
  // so tender plants go out one to three weeks later (plant timings already allow for this).
  lastFrost: '04-18',
  firstFrost: '10-15',
};

/** Date of the average last spring frost in a year, honouring an override from Settings. */
export function lastFrostDate(year, settings) {
  return fromMonthDay(year, (settings && settings.lastFrost) || LOCATION.lastFrost);
}

/** Date of the average first fall frost in a year, honouring an override from Settings. */
export function firstFrostDate(year, settings) {
  return fromMonthDay(year, (settings && settings.firstFrost) || LOCATION.firstFrost);
}

function fromMonthDay(year, mmdd) {
  const [m, d] = mmdd.split('-').map(Number);
  return new Date(year, m - 1, d);
}
