import type { EngineInterface, Timer } from 'claude-code'
import type { Buddy, Motion, Prop } from '../types'
import { reactions } from './buddies'

const motion = { plugin: 'buddies', key: 'motion' } as const

type Frame = { png: string; ms: number }
export type Player = {
  dance?: Frame[]
  faces?: string[]
  props?: Partial<Record<Prop, string[]>>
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

const beats: Record<Prop, [number, number][]> = {
  lighter: [
    [0, 180],
    [1, 80],
    [0, 160],
    [1, 70],
    [2, 150],
    [3, 350],
    [2, 140],
    [3, 400],
    [0, 190],
  ],
  beer: [
    [0, 240],
    [1, 270],
    [2, 310],
    [3, 530],
    [2, 260],
    [3, 450],
    [1, 230],
  ],
  portal: [
    [0, 140],
    [1, 120],
    [2, 150],
    [3, 380],
    [2, 160],
    [3, 220],
    [2, 130],
    [1, 120],
    [0, 90],
  ],
  backpack: [
    [0, 230],
    [1, 150],
    [2, 190],
    [3, 500],
    [2, 190],
    [1, 120],
    [0, 250],
  ],
  drum: [
    [0, 220],
    [1, 80],
    [2, 120],
    [3, 130],
    [1, 70],
    [2, 100],
    [3, 170],
    [1, 80],
    [2, 170],
    [3, 250],
  ],
  spatula: [
    [0, 240],
    [1, 120],
    [2, 180],
    [3, 130],
    [0, 280],
    [1, 130],
    [2, 190],
    [3, 140],
    [0, 330],
  ],
  clarinet: [
    [0, 200],
    [1, 220],
    [2, 220],
    [3, 300],
    [1, 150],
    [2, 150],
    [3, 380],
    [0, 180],
  ],
  flask: [
    [0, 240],
    [1, 180],
    [2, 170],
    [1, 100],
    [2, 120],
    [3, 420],
    [2, 220],
    [1, 280],
  ],
  rock: [
    [0, 420],
    [1, 220],
    [2, 670],
    [3, 140],
    [0, 100],
    [3, 80],
    [0, 320],
  ],
  bowl: [
    [0, 240],
    [1, 240],
    [2, 200],
    [1, 130],
    [2, 180],
    [3, 660],
  ],
}

const expressions = {
  look: [
    [0, 110],
    [3, 105],
    [4, 510],
    [5, 450],
    [4, 260],
    [3, 120],
    [0, 100],
  ],
  yell: [
    [0, 100],
    [1, 90],
    [2, 205],
    [1, 120],
    [0, 100],
    [1, 105],
    [2, 300],
    [1, 110],
    [0, 120],
  ],
} as const

async function load($: EngineInterface, player: Player, mode: Motion): Promise<Frame[]> {
  if (mode !== 'dance' && mode !== 'pose' && mode !== 'look' && mode !== 'yell') {
    if (!player.props)
      player.props = JSON.parse(await $.fs.read(`${$.plugin.root}/assets/props.json`))
    const frames = player.props?.[mode]
    if (!frames || frames.length !== 4 || !frames.every(validPng))
      throw Error('Invalid reaction frames')
    return beats[mode].map(([index, ms]) => ({ png: frames[index]!, ms }))
  }
  if (mode === 'look' || mode === 'yell') {
    if (!player.faces) {
      const faces = JSON.parse(await $.fs.read(`${$.plugin.root}/assets/pc-reactions.json`))
      if (!Array.isArray(faces) || faces.length !== 6 || !faces.every(validPng))
        throw Error('Invalid expressions')
      player.faces = faces
    }
    const faces = player.faces
    return expressions[mode].map(([index, ms]) => ({ png: faces[index]!, ms }))
  }
  if (!player.dance) {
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
    player.dance = frames
  }
  // Index 96 matches the uploaded microphone pose at frame 239 in the source.
  return mode === 'pose' ? [player.dance[96]!] : player.dance
}

function schedule(
  $: EngineInterface,
  player: Player,
  serial: number,
  deadline: number,
  now: number,
) {
  if (player.serial !== serial) return
  player.timer = $.clock.after(Math.max(1, deadline - now), () => {
    void advance($, player, serial, deadline).catch(() => {
      if (player.serial === serial) void reset($, player)
    })
  })
}

// Keep time against the source so a slow terminal skips frames without slowing the dance.
async function advance($: EngineInterface, player: Player, serial: number, deadline: number) {
  const now = await $.clock.now()
  if (player.serial !== serial || !player.sequence || player.current === undefined) return
  let index = player.current + 1
  for (; index < player.sequence.length; index++) {
    deadline += player.sequence[index]!.ms
    if (deadline > now) break
  }
  const frame = player.sequence[index]
  if (!frame) return reset($, player)
  player.current = index
  if (player.target) {
    const status = await $.ui.blit({ ...player.target, source: { png: frame.png } })
    if (player.serial !== serial) return
    // A hidden cell will mount again with the current frame.
    if (status.deny) player.target = undefined
  }
  schedule($, player, serial, deadline, now)
}

export async function play($: EngineInterface, player: Player, mode: Motion) {
  stop(player)
  const serial = player.serial
  const frames = await load($, player, mode).catch(() => undefined)
  if (!frames || serial !== player.serial) return false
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
  if (!value || player.current === undefined || !player.sequence) return
  if (buddy !== 'pc' && value !== reactions[buddy]) return
  if (buddy === 'pc' && value in beats) return
  player.target = { requestId, key }
  return {
    png: player.sequence[player.current]!.png,
    fullBody: value === 'dance' || value === 'pose',
  }
}
