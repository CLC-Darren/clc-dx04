const schedule =
  /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]((0\d|1[0-3]):[0-5]\d|14:00))$/
export function validInstant(at) {
  return (
    typeof at === 'string' &&
    schedule.test(at) &&
    !at.endsWith('-00:00') &&
    Number.isFinite(Date.parse(at)) &&
    new Date(at.slice(0, 10) + 'T00:00:00Z').toJSON()?.slice(0, 10) ===
      at.slice(0, 10)
  )
}
