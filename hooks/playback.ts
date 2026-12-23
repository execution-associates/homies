import type { EngineInterface, Timer } from 'claude-code'
import type { Buddy, Motion } from '../types'

const motion = { plugin: 'homies', key: 'motion' } as const

type Frame = { png: string; ms: number }
export type Player = {
  pcDance?: Frame[]
  wheelbarrow?: string[]
  faces: Map<Buddy, string[]>
  buddy?: Buddy
  sequence?: Frame[]
  current?: number
  target?: { requestId: string; key: string }
  timer?: Timer
  serial: number
}

export function stop(player: Player) {
  player.serial++
  player.timer?.cancel()
  player.timer = undefined
  player.target = undefined
  player.buddy = undefined
  player.sequence = undefined
  player.current = undefined
}

export async function reset($: EngineInterface, player: Player) {
  stop(player)
  await $.state.set(motion, null)
}

function validPng(png: unknown): png is string {
  return typeof png === 'string' && png.startsWith('iVBORw0KGgo') && png.length < 65536
}

type Beat = [frame: number, ms: number]

// Each sheet has a neutral pose, two speaking poses, a blink and two glances.
// SpongeBob closes into a grin on 2. Gary raises and relaxes the eyestalks.
const speech: Record<Exclude<Buddy, 'pc'>, Beat[]> = {
  towelie: [[1, 245], [0, 195], [1, 130], [2, 405], [1, 155]],
  randy: [[1, 140], [2, 330], [0, 125], [1, 110], [2, 460], [1, 110]],
  rick: [[1, 110], [0, 90], [1, 135], [2, 230], [1, 100], [0, 195], [1, 170]],
  morty: [[1, 100], [0, 120], [1, 115], [0, 90], [1, 150], [2, 350], [1, 175]],
  sahur: [[1, 150], [0, 135], [1, 150], [0, 135], [2, 370], [1, 140]],
  spongebob: [[2, 160], [0, 110], [1, 195], [0, 125], [1, 225], [2, 350]],
  squidward: [[1, 245], [0, 310], [1, 120], [2, 290], [1, 100]],
  plankton: [[1, 180], [2, 270], [1, 100], [0, 140], [1, 105], [2, 360], [1, 120]],
  patrick: [[1, 200], [2, 245], [1, 120], [2, 405], [1, 175]],
  gary: [[1, 420], [0, 180], [2, 550], [3, 130]],
}

export function idleMotion(buddy: Buddy, roll: number): Motion {
  if (roll < 0.03) {
    if (buddy === 'pc') return 'pc-dance'
    if (buddy === 'randy') return 'randy-wheelbarrow'
  }
  if (buddy === 'pc') return roll < 0.23 ? 'yell' : roll < 0.45 ? 'blink' : 'look'
  return roll < 0.4 ? 'blink' : 'look'
}

function expression(buddy: Buddy, mode: Exclude<Motion, 'pc-dance' | 'randy-wheelbarrow' | 'pose'>): Beat[] {
  switch (mode) {
    case 'blink':
      return [[0, 150], [3, buddy === 'towelie' ? 245 : 130], [0, 160]]
    case 'look':
      return [[0, 110], [3, 105], [4, 510], [5, 450], [4, 260], [3, 120], [0, 100]]
    case 'yell':
      return [[0, 100], [1, 90], [2, 205], [1, 120], [0, 100], [1, 105], [2, 300], [1, 110], [0, 120]]
    case 'talk':
    case 'react': {
      if (buddy === 'pc') throw Error('Missing expression timing')
      const line = speech[buddy]
      const intro: Beat[] = mode === 'react' ? [[3, 120], [4, 340], [5, 315], [0, 120]] : []
      return [[0, 130], ...intro, ...line, [0, 160]]
    }
  }
}

async function pictures($: EngineInterface, name: string, count: number): Promise<string[]> {
  const data = JSON.parse(await $.fs.read(`${$.plugin.root}/assets/${name}.json`))
  if (!Array.isArray(data) || data.length !== count || !data.every(validPng))
    throw Error('Invalid portrait set')
  return data
}

async function load($: EngineInterface, player: Player, buddy: Buddy, mode: Motion): Promise<Frame[]> {
  if (mode === 'randy-wheelbarrow') {
    const stills = (player.wheelbarrow ??= await pictures($, mode, 4))
    return [{ png: stills[Math.floor(Math.random() * stills.length)]!, ms: 2600 }]
  }
  if (mode !== 'pc-dance' && mode !== 'pose') {
    let faces = player.faces.get(buddy)
    if (!faces) {
      faces = await pictures($, `${buddy}-reactions`, 6)
      player.faces.set(buddy, faces)
    }
    return expression(buddy, mode).map(([index, ms]) => ({ png: faces[index]!, ms }))
  }
  if (!player.pcDance) {
    const data = await $.fs.read(`${$.plugin.root}/assets/pc-dance.json`)
    const frames: Frame[] = JSON.parse(data)
    if (
      !Array.isArray(frames) ||
      frames.length < 97 ||
      frames.length > 240 ||
      !frames.every((f) => Number.isInteger(f.ms) && f.ms >= 30 && f.ms <= 1000 && validPng(f.png))
    ) {
      throw Error('Invalid frame sequence')
    }
    player.pcDance = frames
  }
  // Index 96 matches the uploaded microphone pose at frame 239 in the source.
  return mode === 'pose' ? [player.pcDance[96]!] : player.pcDance
}

function schedule(
  $: EngineInterface,
  player: Player,
  serial: number,
  deadline: number,
  now: number,
  retries = 0,
) {
  if (player.serial !== serial) return
  player.timer = $.clock.after(Math.max(1, deadline - now), () => {
    void advance($, player, serial, deadline, retries).catch(() => {
      if (player.serial === serial) void reset($, player)
    })
  })
}

async function advance(
  $: EngineInterface,
  player: Player,
  serial: number,
  deadline: number,
  retries: number,
) {
  const now = await $.clock.now()
  if (player.serial !== serial || !player.sequence || player.current === undefined) return
  // Only the dance tracks video time. Each short expression needs its own time on screen.
  const dancing = player.sequence === player.pcDance
  let index = player.current + 1
  if (dancing) {
    for (; index < player.sequence.length; index++) {
      deadline += player.sequence[index]!.ms
      if (deadline > now) break
    }
  }
  const frame = player.sequence[index]
  if (!frame) return reset($, player)
  const target = player.target
  const status = target && (await $.ui.blit({ ...target, source: { png: frame.png } }))
  if (player.serial !== serial) return
  if (!status || status.deny) {
    // A slash command can finish before the terminal mounts the keyed image.
    // Retry the same expression briefly, allowing a redraw to replace the target.
    if (!dancing) {
      if (retries >= 5) return reset($, player)
      if (!retries) $.ui.invalidate('ui.render')
      return schedule($, player, serial, now + 50 * (retries + 1), now, retries + 1)
    }
    // Ask for a redraw, or the dance plays on unseen with the image frozen.
    if (target && target === player.target) {
      player.target = undefined
      $.ui.invalidate('ui.render')
    }
  }
  player.current = index
  schedule($, player, serial, dancing ? deadline : now + frame.ms, now)
}

export async function play($: EngineInterface, player: Player, buddy: Buddy, mode: Motion) {
  stop(player)
  const serial = player.serial
  player.buddy = buddy
  const frames = await load($, player, buddy, mode).catch(() => undefined)
  if (serial !== player.serial) return false
  if (!frames) {
    await reset($, player)
    return false
  }
  player.sequence = frames
  player.current = 0
  await $.state.set(motion, mode)
  if (mode !== 'pose' && player.serial === serial) {
    const now = await $.clock.now()
    schedule($, player, serial, now + Math.max(frames[0]!.ms, 120), now)
  }
  return true
}

export async function currentFrame(
  $: EngineInterface,
  player: Player,
  buddy: Buddy,
  requestId: string,
  key: string,
) {
  const { value } = await $.state.get(motion)
  if (!value || player.buddy !== buddy || player.current === undefined || !player.sequence) return
  player.target = { requestId, key }
  return {
    png: player.sequence[player.current]!.png,
    fullBody: buddy === 'pc' || value === 'randy-wheelbarrow',
  }
}
