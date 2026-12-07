export function toTehranJalaliDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  if (!fields.year || !fields.month || !fields.day) {
    throw new Error('Unable to calculate the Jalali date in Asia/Tehran.');
  }
  return `${fields.year}/${fields.month}/${fields.day}`;
}
