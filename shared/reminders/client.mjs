import { validInstant } from './time.mjs'
// Caller supplies authenticated transport. Reuse the same command on network retry.
export function prepareReminder({
  id,
  source,
  rev = 1,
  title,
  at,
  ambiguous = false,
  final = true,
}) {
  if (final !== true) return { state: 'draft' }
  if (ambiguous !== false || !validInstant(at))
    return { state: 'clarify', field: 'at' }
  if (!id || typeof title !== 'string' || !title.trim() || !source)
    return { state: 'clarify', field: 'details' }
  return {
    state: 'ready',
    command: { action: 'set', id, source, rev, title, at },
  }
}
export function reminderClient(post) {
  return async (command) => {
    const response = await post(command)
    if (!response.ok)
      throw Object.assign(new Error('Reminder request failed'), {
        status: response.status,
      })
    const result = await response.json()
    if (
      ['set', 'cancel'].includes(command.action) &&
      (result.id !== command.id ||
        result.rev !== command.rev ||
        result.source !== command.source ||
        (command.action === 'set'
          ? result.due !== Date.parse(command.at) ||
            result.title !== command.title ||
            !result.state ||
            result.state === 'cancelled'
          : result.state !== 'cancelled'))
    )
      throw Error('Unverified reminder')
    return result
  }
}
