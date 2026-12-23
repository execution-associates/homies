import type { EngineInterface } from 'claude-code'
import type { Preferences } from '../types'
import { defaults, roster } from './buddies'

function parse(text: string): Preferences {
  const data = JSON.parse(text)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid preferences')
  const { buddy = defaults.buddy, hidden = false, muted = false, still = false } = data
  if (!roster.includes(buddy) || [hidden, muted, still].some((v) => typeof v !== 'boolean'))
    throw Error('Invalid preferences')
  return { buddy, hidden, muted, still }
}

export async function readPreferences(
  $: EngineInterface,
  path?: string,
): Promise<Preferences | undefined> {
  if (!path) return
  return $.fs
    .read(path)
    .then(parse)
    .catch(() => undefined)
}

export async function savedVersion($: EngineInterface, path?: string) {
  if (!path) return
  return $.fs.stat(path).then(
    (stat) => stat.version,
    () => undefined,
  )
}

export function samePreferences(a: Preferences, b: Preferences) {
  return (
    a.buddy === b.buddy && a.hidden === b.hidden && a.muted === b.muted && !a.still === !b.still
  )
}

// Another terminal may have just saved a different flag. Only save what this command chose.
export async function savePreferences(
  $: EngineInterface,
  path: string | undefined,
  command: string,
  choice: Preferences,
): Promise<boolean> {
  if (!path) return true
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = { ...defaults, still: false }
      let version = 0
      if (await $.fs.exists(path)) {
        const stat = await $.fs.stat(path)
        if (!stat.version || stat.isLink || stat.kind !== 'file') return false
        version = stat.version
        Object.assign(current, parse(await $.fs.read(path)))
      }
      if (command === 'mute' || command === 'unmute') current.muted = choice.muted
      else if (command === 'still' || command === 'auto') current.still = !!choice.still
      else if (command === 'off' || command === 'on') current.hidden = choice.hidden
      else {
        current.buddy = choice.buddy
        current.hidden = choice.hidden
      }
      const result = await $.fs.write(path, JSON.stringify(current, null, 2) + '\n', {
        ifVersion: version,
      })
      if (result.isSet) return true
    }
  } catch {
    // Leave unreadable or malformed user files alone. The in-session choice still works.
  }
  return false
}
