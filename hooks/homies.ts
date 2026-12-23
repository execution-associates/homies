import type { Buddy, Preferences } from '../types'
import { towelie } from './characters/towelie'
import { pc } from './characters/pc'
import { randy } from './characters/randy'
import { rick } from './characters/rick'
import { morty } from './characters/morty'
import { sahur } from './characters/sahur'
import { spongebob } from './characters/spongebob'
import { squidward } from './characters/squidward'
import { plankton } from './characters/plankton'
import { patrick } from './characters/patrick'
import { gary } from './characters/gary'

export const homies = {
  towelie,
  pc,
  randy,
  rick,
  morty,
  sahur,
  spongebob,
  squidward,
  plankton,
  patrick,
  gary,
}
export const roster = Object.keys(homies) as Buddy[]

const names = new Map<string, Buddy>()
const aliases: Record<Buddy, string[]> = {
  towelie: ['towlie', 'towel'],
  pc: ['principal'],
  randy: ['marsh'],
  rick: ['sanchez'],
  morty: ['smith'],
  sahur: ['tum', 'tung', 'tung sahur', 'tum tum tum sahur', 'tung tung sahur', 'tum tum sahur'],
  spongebob: ['sponge', 'sponge bob', 'spongebob squarepants', 'sponge bob square pants'],
  squidward: ['squid', 'squidward tentacles'],
  plankton: ['sheldon', 'sheldon j plankton'],
  patrick: ['pat'],
  gary: ['snail', 'gary the snail', "spongebob's snail"],
}
for (const id of roster) {
  for (const name of [id, homies[id].name, ...aliases[id]]) names.set(name.toLowerCase(), id)
}

export function menu(current: Preferences) {
  return [
    'Pick a homie by name or number, e.g. /homies gary or /homies 11.',
    ...roster.map((id, i) => {
      const mark = !current.hidden && current.buddy === id ? '✓' : ' '
      return `${mark} ${String(i + 1).padStart(2)}  ${homies[id].name.padEnd(21)}  ${id}`
    }),
    'Try /homies random, /homies react, or /homies help.',
  ].join('\n')
}

export const defaults: Preferences = { buddy: 'towelie', hidden: false, muted: false }
export const help = [
  '/homies list shows the roster. /homies cycles, /homies random picks a different one.',
  '/homies react previews the current reaction. /homies say requests a quip.',
  '/homies pc-dance, pose, look or yell selects PC Principal. /homies pc restores the portrait.',
  '/homies still or auto controls motion. /homies mute or unmute controls chatter.',
  '/homies off restores the native buddy. /homies on brings your selection back.',
  '/homies provider shows the last reply source. /homies models lists fallback options.',
  '/homies model <ID or number> picks a fallback. /homies local or haiku switches dialogue mode.',
].join('\n')

export function choose(current: Preferences, raw: string): Preferences | undefined {
  const args = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .replace(/’/g, "'")
  if (args === 'still' || args === 'auto') return { ...current, still: args === 'still' }
  if (args === 'mute' || args === 'unmute') return { ...current, muted: args === 'mute' }
  if (args === 'off' || args === 'on') return { ...current, hidden: args === 'off' }
  if (!args && current.hidden) return { ...current, hidden: false }
  if (!args || args === 'next' || args === 'random') {
    const step = args === 'random' ? 1 + Math.floor(Math.random() * (roster.length - 1)) : 1
    const buddy = roster[(roster.indexOf(current.buddy) + step) % roster.length]!
    return { ...current, hidden: false, buddy }
  }
  const picked = /^\d+$/.test(args) ? roster[Number(args) - 1] : names.get(args)
  return picked ? { ...current, hidden: false, buddy: picked } : undefined
}
