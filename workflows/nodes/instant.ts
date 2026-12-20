// The synthetic pack requires an explicit offset. Reject Date.parse rollover.
export function instant(value: string): number | null {
  if (
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    )
  )
    return null;
  const day = value.slice(0, 10);
  const time = Date.parse(value);
  return Number.isFinite(time) &&
    new Date(day).toISOString().slice(0, 10) === day
    ? time
    : null;
}
