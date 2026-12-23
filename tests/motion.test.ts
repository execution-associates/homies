import { test, expect, mock } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const command = (args: string) =>
  ({
    command: 'buddies',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 115 },
  }) as const
const beside = {
  plugin: 'buddies',
  surface: 'terminal',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 30, floatColumns: 40, floatRows: 7, isWorking: false, view: {} },
} as const
const compact = {
  plugin: 'buddies',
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
function setup(on: Parameters<TestBody>[1]) {
  const clock = mock.clock(on)
  const swapped: string[] = []
  const loaded: string[] = []
  mock.env(on, { BUDDIES_CHARACTER: 'pc' })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('fs.read', (_, e) => {
    loaded.push(e.path)
    if (e.path.endsWith('pc-dance.json'))
      return { value: JSON.stringify(Array.from({ length: 100 }, () => ({ png, ms: 50 }))) }
    if (e.path.endsWith('pc-reactions.json')) return { value: JSON.stringify(Array(6).fill(png)) }
    if (e.path.endsWith('props.json')) {
      return {
        value: JSON.stringify({
          lighter: Array(4).fill(png),
          beer: Array(4).fill(png),
          portal: Array(4).fill(png),
          backpack: Array(4).fill(png),
          drum: Array(4).fill(png),
          spatula: Array(4).fill(png),
          clarinet: Array(4).fill(png),
          flask: Array(4).fill(png),
          rock: Array(4).fill(png),
          bowl: Array(4).fill(png),
        }),
      }
    }
    return { value: { base64: png } }
  })
  on('ui.blit', (_, e) => {
    swapped.push(e.key)
    return { value: {} }
  })
  return { clock, swapped, loaded }
}

test('a dance swaps the image, a held pose stays put, and switching cancels playback', async ($, on) => {
  const { clock, swapped, loaded } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('dance'))
  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(6)
  await clock.advance(500)
  expect(swapped.length).toBeGreaterThan(2)
  await clock.advance(5000)
  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(4)
  await $.command.run(command('pose'))
  await clock.advance(40000)
  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(6)
  expect(loaded.filter((f) => f.endsWith('pc-dance.json'))).toHaveLength(1)
  await $.command.run(command('look'))
  await clock.advance(200)
  await $.command.run(command('randy'))
  const count = swapped.length
  await clock.advance(20000)
  // Randy may start an independent reaction. Only the previous player's frames must stop.
  expect(swapped.slice(count).every((key) => key.startsWith('clip-randy-'))).toBe(true)
  expect(await ui.find({ text: 'Randy Marsh' })).toBeDefined()
  await ui.unmount()
})

test('a 59-column split uses the band and suspends motion in still mode', async ($, on) => {
  const { clock, swapped } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(compact)
  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(3)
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

test('each prop swaps frames, returns to its portrait, and leaves the selected buddy intact', async ($, on) => {
  const { clock, swapped, loaded } = setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount(beside)
  await $.command.run(command('still'))
  for (const name of [
    'towelie',
    'randy',
    'rick',
    'morty',
    'sahur',
    'spongebob',
    'squidward',
    'plankton',
    'patrick',
    'gary',
  ]) {
    await $.command.run(command(name))
    const old = (await ui.find({ type: 'Image' }))?.key
    const before = swapped.length
    await $.command.run(command('react'))
    expect((await ui.find({ type: 'Image' }))?.key).toBe(`clip-${name}-30`)
    await clock.advance(3100)
    expect(swapped.length - before).toBeGreaterThan(3)
    expect((await ui.find({ type: 'Image' }))?.key).toBe(old)
  }
  expect(loaded.filter((f) => f.endsWith('/props.json'))).toHaveLength(1)
  await ui.unmount()
})

test('a wide terminal never adds a second sprite in the band', async ($, on) => {
  setup(on)
  await $.session.start(start)
  const ui = await $.ui.mount({ ...compact, viewport: { ...compact.viewport, columns: 100 } })
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  await ui.unmount()
})
