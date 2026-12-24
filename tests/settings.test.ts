import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const command = (args: string) =>
  ({
    command: 'homies',
    args,
    origin: { kind: 'composer' },
    presentation: { columns: 100, isFullscreen: true },
  }) as const
const path = '/home/test/config/homies/preferences.json'
const providerPath = '/home/test/config/homies/provider.json'
const cell = {
  plugin: 'homies',
  component: 'AbovePrompt',
  surface: 'desktop',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 12,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 12 },
    view: {},
  },
} as const

function setup(on: Parameters<TestBody>[1], saved = '', override = '', apiKey = '') {
  const clock = mock.clock(on)
  mock.env(on, { HOME: '/home/test', HOMIES_CHARACTER: override })
  const disk = { saved, writes: 0, version: saved ? 1 : 0, conflict: false, listed: 0, immediate: false }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => {
    disk.listed++
    disk.immediate = e.immediate === true
    return { value: { command: e.name } }
  })
  on('fs.exists', (_, e) => ({ value: e.path === path && disk.version !== 0 }))
  on('fs.stat', () => ({
    value: {
      kind: 'file',
      version: disk.version,
      size: disk.saved.length,
      mtimeMs: 1,
      isLink: false,
    },
  }))
  on('fs.read', (_, e) => {
    if (e.path === providerPath) {
      return {
        value: apiKey
          ? JSON.stringify({ baseUrl: 'https://example.test/v1', apiKey, model: 'm' })
          : '',
      }
    }
    if (e.path.endsWith('.png')) return { value: { base64: 'iVBORw0KGgo=' } }
    expect(e.path).toBe(path)
    return { value: disk.saved }
  })
  on('fs.write', (_, e) => {
    expect(e.path).toBe(path)
    if (disk.conflict) {
      disk.conflict = false
      disk.version++
      disk.saved = JSON.stringify({ buddy: 'randy', muted: false, hidden: false, still: true })
    }
    if (e.ifVersion !== disk.version) return { value: { isSet: false, version: disk.version } }
    disk.saved = e.text
    disk.writes++
    return { value: { isSet: true, version: ++disk.version } }
  })
  return { disk, clock }
}

test('a fresh process reads its saved character and flags before drawing', async ($, on) => {
  const state = { buddy: 'pc', muted: true, hidden: false, still: true }
  const { disk } = setup(on, JSON.stringify(state))
  const ui = await $.ui.mount(cell)
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  await $.session.start(start)
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  expect(await ui.findAll({ type: 'Text' })).toHaveLength(1)
  expect(disk.writes).toBe(0)
  expect((await $.command.run(command('on'))).text).toMatch(/PC Principal.*Muted.*Still/)
  await ui.unmount()
})

test('a saved hidden buddy never appears during startup', async ($, on) => {
  setup(on, '{"buddy":"morty","hidden":true}')
  const ui = await $.ui.mount(cell)
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await $.session.start(start)
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await $.command.run(command('on'))
  expect(await ui.find({ text: 'Morty' })).toBeDefined()
  await ui.unmount()
})

test('only preference changes are saved, with no speech or activity on disk', async ($, on) => {
  const { disk } = setup(on)
  await $.session.start(start)
  await $.command.run(command('local'))
  await $.command.run(command('say'))
  expect(disk.writes).toBe(0)
  for (const option of ['randy', 'mute', 'still', 'off']) await $.command.run(command(option))
  expect(JSON.parse(disk.saved)).toEqual({ buddy: 'randy', muted: true, hidden: true, still: true })
})

test('a shell override and a stale write leave another terminal’s newer selection alone', async ($, on) => {
  const { disk } = setup(on, '{"buddy":"towelie"}', 'pc')
  await $.session.start(start)
  expect(disk.writes).toBe(0)
  disk.conflict = true
  expect((await $.command.run(command('mute'))).text).toMatch(/PC Principal.*Muted/)
  expect(JSON.parse(disk.saved)).toEqual({
    buddy: 'randy',
    muted: true,
    hidden: false,
    still: true,
  })
})

test('a cancelled conversation swap does not import or overwrite another shell’s choice', async ($, on) => {
  const { disk } = setup(on)
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('session.load', () => ({ skip: 'cancelled by host' }))
  await $.session.start(start)
  await $.command.run(command('pc'))
  await $.command.run(command('mute'))
  disk.saved = '{"buddy":"randy"}'
  const writes = disk.writes
  expect((await $.session.load({ messages: [] })).skip).toBe('cancelled by host')
  const ui = await $.ui.mount(cell)
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  expect(await ui.findAll({ type: 'Text' })).toHaveLength(1)
  expect(disk.writes).toBe(writes)
  await ui.unmount()
})

test('every buddy changes idle and working captions after a quip, never on a redraw', async ($, on) => {
  const { clock } = setup(on)
  await $.session.start(start)
  await $.command.run(command('local'))
  await $.command.run(command('still'))
  const ui = await $.ui.mount(cell)
  const caption = async (working: boolean) => {
    await ui.redraw({ ...cell.props, isWorking: working })
    return (await ui.findAll({ type: 'Text' }))
      .slice(1)
      .map((row) => row.text)
      .join(' ')
  }
  for (const buddy of [
    'towelie',
    'pc',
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
    await $.command.run(command(buddy))
    const idle = await caption(false)
    const working = await caption(true)
    expect(await caption(false)).toBe(idle)
    await $.command.run(command('say'))
    await clock.advance(8501)
    expect(await caption(false)).not.toBe(idle)
    expect(await caption(true)).not.toBe(working)
  }
  await ui.unmount()
})

test('a raw key in provider.json goes only to the configured endpoint', async ($, on) => {
  setup(on, '', '', 'dummy-value')
  let calls = 0
  on('http.fetch', (_, e) => {
    calls++
    expect(e.url).toBe('https://example.test/v1/models')
    expect(e.init?.headers?.Authorization).toBe('Bearer dummy-value')
    expect(e.init?.redirect).toBe('manual')
    return { value: { status: 200, ok: true, headers: {}, text: '{"data":[{"id":"m"}]}' } }
  })
  await $.session.start(start)
  const response = await $.command.run(command('models'))
  expect(response.text).toMatch(/m  ✓/)
  expect(response.text).not.toMatch(/dummy-value/)
  expect(calls).toBe(1)
})

test('a 1Password apiKey is resolved by op without going into arguments', async ($, on) => {
  const ref = 'op://sample/project/token'
  setup(on, '', '', ref)
  let calls = 0
  on('process.run', (_, e) => {
    calls++
    expect(e.argv.slice(0, 4)).toEqual(['op', 'run', '--', 'curl'])
    expect(e.init?.env?.HOMIES_BEARER).toBe(ref)
    expect(e.argv.join(' ')).not.toContain(ref)
    return {
      value: {
        exitCode: 0,
        stdout: '{"data":[{"id":"m"}]}',
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  })
  await $.session.start(start)
  const response = await $.command.run(command('models'))
  expect(response.text).toMatch(/m  ✓/)
  expect(response.text).not.toContain(ref)
  expect(calls).toBe(1)
})

test('a buddy or flag changed in another session shows up here within a second', async ($, on) => {
  const { disk, clock } = setup(on, '{"buddy":"morty"}')
  await $.session.start(start)
  const ui = await $.ui.mount(cell)
  expect(await ui.find({ text: 'Morty' })).toBeDefined()
  await clock.advance(1000)
  const other = async (text: string) => {
    disk.saved = text
    disk.version++
    await clock.advance(1000)
  }
  await other('{"buddy":"rick"}')
  expect(await ui.find({ text: 'Rick' })).toBeDefined()
  // Half a write is ignored, and the finished one is still noticed.
  await other('{"bud')
  expect(await ui.find({ text: 'Rick' })).toBeDefined()
  disk.saved = '{"buddy":"gary","muted":true}'
  await clock.advance(1000)
  expect(await ui.find({ text: 'Gary' })).toBeDefined()
  expect(await ui.findAll({ type: 'Text' })).toHaveLength(1)
  await other('{"buddy":"gary","hidden":true}')
  expect(await ui.find({ text: 'Gary' })).toBeUndefined()
  // A choice made here wins and is not reverted by the next check.
  await $.command.run(command('randy'))
  await clock.advance(3000)
  expect(await ui.find({ text: 'Randy' })).toBeDefined()
  expect(JSON.parse(disk.saved).buddy).toBe('randy')
  await ui.unmount()
})

test('a shell override follows other sessions only after picking a buddy itself', async ($, on) => {
  const { disk, clock } = setup(on, '{"buddy":"morty"}', 'pc')
  await $.session.start(start)
  const ui = await $.ui.mount(cell)
  disk.saved = '{"buddy":"rick"}'
  disk.version++
  await clock.advance(2000)
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  await $.command.run(command('randy'))
  disk.saved = '{"buddy":"rick"}'
  disk.version++
  await clock.advance(1000)
  expect(await ui.find({ text: 'Rick' })).toBeDefined()
  await ui.unmount()
})

test('a draw before session.start already shows the saved buddy, never the default', async ($, on) => {
  setup(on, '{"buddy":"morty"}')
  const ui = await $.ui.mount(cell)
  expect(await ui.find({ text: 'Morty' })).toBeDefined()
  expect(await ui.find({ text: 'Towelie' })).toBeUndefined()
  await $.session.start(start)
  expect(await ui.find({ text: 'Morty' })).toBeDefined()
  await ui.unmount()
})

test('the first draw lists a working command while session.start is still held up', async ($, on) => {
  const { disk } = setup(on, '{"buddy":"morty","muted":true}')
  const ui = await $.ui.mount(cell)
  await ui.find({ text: 'Morty' })
  expect(disk.listed).toBe(1)
  // Typed while Claude works, it runs at once instead of after the turn.
  expect(disk.immediate).toBe(true)
  expect((await $.command.run(command('list'))).text).toContain('✓  5  Morty Smith')
  await $.command.run(command('local'))
  expect((await $.command.run(command('gary'))).text).toMatch(/Gary.*Muted/)
  expect(JSON.parse(disk.saved)).toMatchObject({ buddy: 'gary', muted: true })
  await $.session.start(start)
  expect(await ui.find({ text: 'Gary' })).toBeDefined()
  expect((await $.command.run(command('provider'))).text).toContain('Local lines only')
  await ui.unmount()
})
