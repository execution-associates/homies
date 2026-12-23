import type { EngineInterface, Timer } from 'claude-code'
import type { Buddy, Motion } from '../types'

const motion = { plugin: 'park-buddies', key: 'motion' } as const

type Frame = { png: string; ms: number }
export type Player = {
  dance?: Frame[]
  faces?: string[]
  props?: Record<'lighter' | 'beer', string[]>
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
  if (mode === 'lighter' || mode === 'beer') {
    if (!player.props) {
      const data = JSON.parse(await $.fs.read(`${$.plugin.root}/assets/props.json`))
      for (const name of ['lighter', 'beer']) {
        const frames = data[name]
        if (!Array.isArray(frames) || frames.length !== 4 || !frames.every(validPng)) {
          throw Error('Invalid prop frames')
        }
      }
      player.props = data
    }
    const frames = player.props![mode]
    const beats = mode === 'lighter'
      ? [[0, 180], [1, 80], [0, 160], [1, 70], [2, 150], [3, 350], [2, 140], [3, 400], [0, 190]]
      : [[0, 240], [1, 270], [2, 310], [3, 530], [2, 260], [3, 450], [1, 230]]
    return beats.map(([index, ms]) => ({ png: frames[index!]!, ms: ms! }))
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
  const owner = value === 'lighter' ? 'towelie' : value === 'beer' ? 'randy' : 'pc'
  if (buddy !== owner) return
  player.target = { requestId, key }
  return {
    png: player.sequence[player.current]!.png,
    fullBody: value === 'dance' || value === 'pose',
  }
}
