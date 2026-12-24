import { test, expect, mock } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { idleMotion } from '../hooks/playback'

const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const command = (args: string) =>
  ({
    command: 'homies',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 115 },
  }) as const
const beside = {
  plugin: 'homies',
  surface: 'terminal',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 30, floatColumns: 40, floatRows: 7, isWorking: false, view: {} },
} as const
const compact = {
  plugin: 'homies',
  surface: 'terminal',
  component: 'AbovePrompt',
  requestId: 'band',
  viewport: { columns: 59, rows: 27, isFullscreen: true },
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 8,
    bodyColumns: 54,
    scroll: { offset: 0, bodyRows: 7 },
    view: {},
  },
} as const
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
function setup(on: Parameters<TestBody>[1], buddy = 'pc', denied = 0) {
  const clock = mock.clock(on)
  const swapped: string[] = []
  const loaded: string[] = []
  mock.env(on, { HOMIES_CHARACTER: buddy })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('fs.read', (_, e) => {
    loaded.push(e.path)
    if (e.path.endsWith('randy-wheelbarrow.json'))
      return { value: JSON.stringify(Array(4).fill(png)) }
    if (e.path.endsWith('pc-dance.json'))
      return { value: JSON.stringify(Array.from({ length: 100 }, () => ({ png, ms: 50 }))) }
    if (e.path.endsWith('-reactions.json')) return { value: JSON.stringify(Array(6).fill(png)) }
    return { value: { base64: png } }
  })
  on('ui.blit', (_, e) => {
    if (denied > 0) {
      denied--
      return { value: { deny: 'Image not mounted yet' } }
    }
    swapped.push(e.key)
    return { value: {} }
  })
  const motions: unknown[] = []
  on('state.set', { plugin: 'homies', key: 'motion' }, (_, e, next) => {
    motions.push(e.value)
    return next(e)
  })
  return { clock, swapped, loaded, motions }
}

for (const slot of [beside, compact]) {
  test(`${slot.component} draws only the launch choice, even before session.start`, async ($, on) => {
    const { loaded } = setup(on)
    const ui = await $.ui.mount(slot)
    const drawsChoice = async () => {
      expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
      expect(await ui.find({ type: 'Image' })).toBeDefined()
      expect(loaded).toHaveLength(1)
      expect(loaded[0]).toMatch(/\/assets\/pc-principal\.png$/)
    }
    await drawsChoice()
    await $.session.start(start)
    await drawsChoice()
    await ui.unmount()
  })
}

test('rare idle rolls select only the matching character’s cameo', () => {
  expect(idleMotion('randy', 0.029)).toBe('randy-wheelbarrow')
  expect(idleMotion('randy', 0.03)).toBe('blink')
  expect(idleMotion('pc', 0.029)).toBe('pc-dance')
  expect(idleMotion('pc', 0.03)).toBe('yell')
  expect(idleMotion('morty', 0)).toBe('blink')
})

test('a dance swaps the image, a held pose stays put, and switching cancels playback', async ($, on) => {
  const { clock, swapped, loaded } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('pc-dance'))
  expect(await ui.find({ type: 'Image' })).toMatchObject({ key: 'clip-pc-30', props: { rows: 6 } })
  await clock.advance(500)
  expect(swapped.length).toBeGreaterThan(2)
  await clock.advance(5000)
  // A full-body buddy goes back to his resting frame, the same size as the dance.
  expect(await ui.find({ type: 'Image' })).toMatchObject({ key: 'pc-30', props: { rows: 6 } })
  await $.command.run(command('pose'))
  await clock.advance(40000)
  expect(await ui.find({ type: 'Image' })).toMatchObject({ key: 'clip-pc-30', props: { rows: 6 } })
  expect(loaded.filter((f) => f.endsWith('pc-dance.json'))).toHaveLength(1)
  await $.command.run(command('look'))
  await clock.advance(200)
  await $.command.run(command('randy'))
  const count = swapped.length
  await clock.advance(20000)
  // Randy may start an independent reaction. Only the previous player's frames must stop.
  expect(swapped.slice(count).every((key) => key.startsWith('clip-randy-'))).toBe(true)
  expect(await ui.find({ text: 'Randy' })).toBeDefined()
  await ui.unmount()
})

test('a 59-column split uses the band and suspends motion in still mode', async ($, on) => {
  const { clock, swapped } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(compact)
  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(6)
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  await $.command.run(command('still'))
  await clock.advance(45000)
  expect(swapped).toHaveLength(0)
  await $.command.run(command('auto'))
  await clock.advance(42000)
  expect(swapped.length).toBeGreaterThan(0)
  await $.command.run(command('off'))
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  const count = swapped.length
  await clock.advance(44000)
  expect(swapped.length).toBe(count)
  await ui.unmount()
})

const expressive = [
  'towelie', 'randy', 'rick', 'morty', 'sahur',
  'spongebob', 'squidward', 'plankton', 'patrick', 'gary',
]

test('react loads each buddy’s own expressions once and restores the static portrait', async ($, on) => {
  const { clock, swapped, loaded, motions } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('still'))
  for (const name of [...expressive, 'towelie']) {
    await $.command.run(command(name))
    const portrait = await ui.find({ type: 'Image' })
    const before = swapped.length
    await $.command.run(command('react'))
    expect((await ui.find({ type: 'Image' }))?.key).toBe(`clip-${name}-30`)
    expect(loaded.filter((f) => f.endsWith(`/${name}-reactions.json`))).toHaveLength(1)
    await clock.advance(3100)
    expect(swapped.length - before).toBeGreaterThan(6)
    expect(swapped.slice(before).every((key) => key === `clip-${name}-30`)).toBe(true)
    expect(await ui.find({ type: 'Image' })).toEqual(portrait)
    expect(motions.slice(-2)).toEqual(['react', null])
  }
  await ui.unmount()
})

test('quips animate each face in a compact prompt and respect still mode', async ($, on) => {
  const { swapped, loaded, clock, motions } = setup(on, 'morty')
  await $.session.start(start)
  const ui = await $.ui.mount(compact)
  await $.command.run(command('local'))
  await $.command.run(command('still'))
  await $.command.run(command('say'))
  await clock.advance(45000)
  expect(swapped).toHaveLength(0)
  expect(loaded.some((f) => f.endsWith('-reactions.json'))).toBe(false)
  await $.command.run(command('auto'))
  for (const name of expressive) {
    await $.command.run(command(name))
    await $.command.run(command('say'))
    expect(motions.at(-1)).toBe('talk')
    expect((await ui.find({ type: 'Image' }))?.key).toBe(`clip-${name}-59`)
    const before = swapped.length
    await clock.advance(550)
    expect(swapped.length).toBeGreaterThan(before)
    expect(swapped.slice(before).every((key) => key === `clip-${name}-59`)).toBe(true)
  }
  await $.command.run(command('off'))
  const count = swapped.length
  await clock.advance(44000)
  expect(swapped).toHaveLength(count)
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  await ui.unmount()
})

for (const name of ['gary', 'sahur', 'plankton']) {
  test(`muted ${name} looks around or blinks without a prompt or a quip`, async ($, on) => {
    const { clock, swapped, loaded, motions } = setup(on, name)
    await $.session.start(start)
    const ui = await $.ui.mount(beside)
    await $.command.run(command('mute'))
    await clock.advance(26000)
    expect(swapped.length).toBeGreaterThan(0)
    expect(loaded.filter((path) => path.endsWith(`/${name}-reactions.json`))).toHaveLength(1)
    expect(['blink', 'look']).toContain(motions.at(-2))
    // Sahur's whole name takes two rows.
    expect(await ui.findAll({ type: 'Text' })).toHaveLength(name === 'sahur' ? 2 : 1)
    await ui.unmount()
  })
}

test('a late image mount retries the first expression and keeps the entire sequence', async ($, on) => {
  const { clock, swapped } = setup(on, 'morty', 2)
  await $.session.start(start)
  const ui = await $.ui.mount(compact)
  await $.command.run(command('react'))
  await clock.advance(3100)
  expect(swapped).toHaveLength(12)
  expect((await ui.find({ type: 'Image' }))?.key).toBe('morty-59')
  await ui.unmount()
})

test('a permanently unavailable image stops retrying and leaves the portrait', async ($, on) => {
  const { clock, swapped, motions } = setup(on, 'randy', 10)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('react'))
  await clock.advance(1500)
  expect(swapped).toHaveLength(0)
  expect(motions.slice(-2)).toEqual(['react', null])
  expect((await ui.find({ type: 'Image' }))?.key).toBe('randy-30')
  await ui.unmount()
})

test('a wide terminal never adds a second sprite in the band', async ($, on) => {
  setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount({ ...compact, viewport: { ...compact.viewport, columns: 100 } })
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  await ui.unmount()
})

test('a dance keeps drawing after one refused frame swap', async ($, on) => {
  const { clock, swapped } = setup(on, 'pc', 1)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('pc-dance'))
  await clock.advance(1000)
  expect(swapped.length).toBeGreaterThan(10)
  await ui.unmount()
})
