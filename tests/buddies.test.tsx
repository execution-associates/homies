import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const cell = (maxColumns = 28, isWorking = false) =>
  ({
    plugin: 'park-buddies',
    surface: 'terminal',
    component: 'BesidePrompt',
    props: { maxColumns, isWorking, floatColumns: 70, floatRows: 6, view: {} },
  }) as const
const start = { cwd: '/', isInteractive: true, surface: 'terminal' } as const
const park = (args = '') =>
  ({
    command: 'park',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 96 },
  }) as const

function setup(on: Parameters<TestBody>[1], initial = '') {
  const files: string[] = []
  mock.env(on, { SOUTH_PARK_BUDDY: initial })
  on('model.complete', () => ({
    value: {
      isAnswered: false,
      reason: 'empty-reply',
      usage: {
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('fs.read', (_, e) => {
    files.push(e.path)
    return {
      value: {
        base64:
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      },
    }
  })
  return files
}

test('Towelie is the default, with one cached portrait and a working caption', async ($, on) => {
  const files = setup(on)
  await $.session.start(start)
  const idle = await $.ui.mount(cell(22))
  expect((await idle.find({ type: 'Image' }))?.props).toMatchObject({ columns: 8, rows: 4 })
  expect(await idle.find({ text: 'Towelie' })).toBeDefined()
  expect((await idle.findAll({ type: 'Text' })).map((row) => row.text).join(' ')).toContain(
    'Wanna get high??',
  )
  await idle.unmount()
  const busy = await $.ui.mount(cell(22, true))
  expect(await busy.find({ text: /Wait, what/ })).toBeDefined()
  expect(files).toHaveLength(1)
  expect(files[0]).toMatch(/\/assets\/towelie\.png$/)
  await busy.unmount()
})

test('a PC session cycles through Randy and Towelie, keeping its choice across a reload', async ($, on) => {
  const files = setup(on, 'pc')
  await $.session.start(start)
  const ui = await $.ui.mount(cell())
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  expect(files[0]).toMatch(/\/assets\/pc-principal\.png$/)
  const reply = await $.command.run(park())
  expect(reply.isTextDisplayOnly).toBe(true)
  expect(await ui.find({ text: 'Randy Marsh' })).toBeDefined()
  expect(files[1]).toMatch(/\/assets\/randy\.png$/)
  await $.session.start(start)
  const help = await $.command.run(park('unknown'))
  expect(help.text).toMatch(/\/park pc/)
  expect(await ui.find({ text: 'Randy Marsh' })).toBeDefined()
  await $.command.run(park())
  expect(await ui.find({ text: 'Towelie' })).toBeDefined()
  await $.command.run(park('PC Principal'))
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  expect(files).toHaveLength(3)
  await ui.unmount()
})

test('small splits use only the image, off and tiny slots return control', async ($, on) => {
  setup(on, 'pc')
  await $.session.start(start)
  const tiny = await $.ui.mount(cell(5))
  expect(await tiny.find({ type: 'Image' })).toBeUndefined()
  expect(await tiny.find({ type: 'Text' })).toBeUndefined()
  await tiny.unmount()
  const split = await $.ui.mount(cell(6))
  expect((await split.find({ type: 'Image' }))?.props).toMatchObject({ columns: 6, rows: 3 })
  expect(await split.find({ type: 'Text' })).toBeUndefined()
  await $.command.run(park('off'))
  expect(await split.find({ type: 'Image' })).toBeUndefined()
  await $.command.run(park('towlie'))
  expect(await split.find({ type: 'Image' })).toBeDefined()
  await split.unmount()
})

test('desktop uses a label and reads no files', async ($, on) => {
  const files = setup(on, 'pc')
  await $.session.start({ ...start, surface: 'desktop' })
  const ui = await $.ui.mount({ ...cell(26, true), surface: 'desktop' })
  expect(await ui.find({ text: 'PC Principal' })).toBeDefined()
  expect((await ui.findAll({ type: 'Text' })).map((row) => row.text).join(' ')).toContain(
    'Did you just assume my shell?',
  )
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  expect(files).toHaveLength(0)
  await ui.unmount()
})

test('every terminal buddy draws a single PNG across the supported widths', async ($, on) => {
  const files = setup(on, 'randy')
  await $.session.start(start)
  for (const width of [6, 8, 12, 22]) {
    const ui = await $.ui.mount(cell(width))
    for (const name of ['Randy Marsh', 'towelie', 'pc']) {
      await $.command.run(park(name))
      const images = await ui.findAll({ type: 'Image' })
      expect(images).toHaveLength(1)
      expect(images[0]?.props).toMatchObject({
        columns: width === 6 ? 6 : 8,
        rows: width === 6 ? 3 : 4,
      })
      if (width < 22) expect(await ui.find({ type: 'Text' })).toBeUndefined()
    }
    await ui.unmount()
  }
  expect(files).toHaveLength(3)
})

test('hiding and restoring keeps Randy and his portrait', async ($, on) => {
  setup(on, 'randy')
  await $.session.start(start)
  const ui = await $.ui.mount(cell())
  await $.command.run(park('off'))
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  await $.command.run(park('on'))
  expect(await ui.find({ text: 'Randy Marsh' })).toBeDefined()
  expect(await ui.find({ type: 'Image' })).toBeDefined()
  await ui.unmount()
})

test('a failed test and the recovery get different quips, leaving the result intact', async ($, on) => {
  setup(on, 'pc')
  const clock = mock.clock(on)
  let fails = true
  on('tool.call', () => (fails ? { result: 'error', isError: true } : { result: 'done' }))
  await $.session.start(start)
  await $.command.run(park('local'))
  const ui = await $.ui.mount(cell(8))
  const run = () => $.tool.call({ tool: 'Bash', command: 'bun test private-filename' })
  expect((await run()).isError).toBe(true)
  await clock.advance(2)
  expect(
    await ui.find({ type: 'Text', text: /class|detention|after school|timeout/i }),
  ).toBeDefined()
  expect(await ui.find({ text: /private-filename/ })).toBeUndefined()
  await clock.advance(8501)
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await run()
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await clock.advance(46000)
  fails = false
  expect((await run()).result).toBe('done')
  await clock.advance(2)
  expect(await ui.find({ type: 'Text', text: /lifted|credit/i })).toBeDefined()
  await ui.unmount()
})

test('mute silences automatic lines, say avoids repeats, switching dismisses speech', async ($, on) => {
  setup(on)
  const clock = mock.clock(on)
  on('tool.call', () => ({ isError: true, result: null }))
  await $.session.start(start)
  const ui = await $.ui.mount(cell(8))
  await $.command.run(park('local'))
  await $.command.run(park('mute'))
  await $.tool.call({ tool: 'Bash', command: 'pytest' })
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  const one = await $.command.run(park('say'))
  expect(one.text).toMatch(/stain|different test|clean|red one/i)
  await clock.advance(5000)
  const two = await $.command.run(park('say'))
  expect(two.text).not.toBe(one.text)
  await clock.advance(4000)
  expect(await ui.find({ type: 'Text' })).toBeDefined()
  await $.command.run(park('randy'))
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await ui.unmount()
})

test('the last topic follows the user and their work, ignoring subagents', async ($, on) => {
  setup(on, 'randy')
  mock.clock(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start(start)
  await $.command.run(park('local'))
  await $.turn.start({ text: 'Please review this deploy', turnId: '1' })
  const say = async () => (await $.command.run(park('say'))).text
  expect(await say()).toMatch(/champagne|franchise/)
  await $.tool.call({ tool: 'Bash', command: 'git diff' })
  await $.tool.call({ tool: 'Bash', command: 'ls x', agentId: 'helper' })
  expect(await say()).toMatch(/commits|branched|Git/)
  await $.tool.call({ tool: 'Write', file_path: '/README.md', content: 'head' })
  expect(await say()).toMatch(/founder|Tegridy/)
  const done = await $.turn.complete({
    turnId: '1',
    answer: 'ok',
    isAborted: false,
    reason: 'answer',
    durationMs: 180000,
  })
  expect(done.text).toBe('ok')
  expect(await say()).toMatch(/graduate|geological/)
})
