import type { Buddy, Preferences } from '../types'

const roster: Buddy[] = ['towelie', 'pc', 'randy']
export const buddies = {
  towelie: {
    name: 'Towelie',
    file: 'towelie.png',
    color: '#999BFF',
    idle: [
      'Wanna get high??',
      "You're a towel!",
      'I was just here a second ago.',
      'Who paused the music?',
      'Is this the same Tuesday?',
      'Just one more hit.',
    ],
    working: [
      'Wait, what were we doing?',
      'I had it. I totally had it.',
      'Ohhh. A different stash.',
      'I can quit. Which key?',
      'Dude, the cursor moved.',
      'I forgot what I forgot.',
    ],
  },
  pc: {
    name: 'PC Principal',
    file: 'pc-principal.png',
    color: '#68C6EB',
    idle: [
      'Sudo? Check your privilege, bro.',
      'Who gave root a hall pass?',
      'Bro. Eyes on your own diff.',
      'That bell is for ME.',
      'I can hear you vaping.',
      'Office. Now. Bring your logs.',
    ],
    working: [
      'Did you just assume my shell?',
      'We talked about force, bro.',
      'I want both branches in here.',
      'That tab is out of line.',
      'Who signed off on this fork?',
      'Peer review. Find a peer.',
    ],
  },
  randy: {
    name: 'Randy Marsh',
    file: 'randy.png',
    color: '#60D7C2',
    idle: [
      'Stan!',
      'Sharon! Come look!',
      'I thought this was America!',
      'I am Lorde. Ya ya ya.',
      'Stan, where’s my pants?',
      'It’s medicinal, Sharon.',
    ],
    working: [
      "Sharon! I'm working!",
      'Stan, hold my beer.',
      'It’s geology, Sharon!',
      'I can write this off.',
      'Stan! Get the good extension cord!',
      'This is how a farm goes public.',
    ],
  },
}

export const defaults: Preferences = { buddy: 'towelie', hidden: false, muted: false }
export const help = [
  '/park cycles buddies. Pick /park towelie, /park pc or /park randy.',
  '/park react previews the current buddy’s reaction. /park dance plays PC Principal’s routine.',
  '/park pose holds the mic pose. /park pc restores the portrait.',
  '/park look and /park yell show PC Principal’s expressions. /park still stops automatic movement. /park auto resumes it.',
  '/park say for a joke, /park mute or /park unmute for chatter, /park off or /park on to hide or show.',
  '/park provider shows dialogue status. /park models lists fallback choices. /park model <ID or number> selects one.',
  '/park local uses only bundled lines. /park haiku resumes generated jokes.',
].join('\n')

export function choose(current: Preferences, raw: string): Preferences | undefined {
  const args = raw
    .trim()
    .toLowerCase()
    .replace(/^pc[ -]+principal$/, 'pc')
    .replace(/^randy[ -]+marsh$/, 'randy')
    .replace(/^towlie$/, 'towelie')
  if (args === 'still' || args === 'auto') return { ...current, still: args === 'still' }
  if (args === 'mute' || args === 'unmute') return { ...current, muted: args === 'mute' }
  if (args === 'off' || args === 'on') return { ...current, hidden: args === 'off' }
  if (!args) {
    const next = roster[(roster.indexOf(current.buddy) + 1) % roster.length]!
    return { ...current, hidden: false, buddy: current.hidden ? current.buddy : next }
  }
  if (args === 'towelie' || args === 'pc' || args === 'randy') {
    return { ...current, hidden: false, buddy: args }
  }
}
