import { test, expect, mock } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const start = { cwd: '/', isInteractive: true, surface: 'terminal' } as const
const command = (args: string) =>
  ({
    command: 'buddies',
    args,
    origin: { kind: 'composer' },
    presentation: { columns: 100, isFullscreen: true },
  }) as const
const usage = {
  input_tokens: 1,
  output_tokens: 1,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
}
const custom = {
  options: { baseUrl: 'https://example.test/v1/', apiKey: 'dummy-test-value', model: 'flash' },
}
const quip = JSON.stringify({
  action: 'shakes the keyboard',
  line: 'Stan, I think I just lowered the property value of this sidebar.',
  declined: false,
})
const cell = {
  plugin: 'buddies',
  surface: 'terminal',
  component: 'BesidePrompt',
  props: { maxColumns: 10, floatRows: 7, floatColumns: 75, isWorking: false, view: {} },
} as const
function setup(on: Parameters<TestBody>[1], answer: string | null = quip) {
  mock.env(on, { BUDDIES_CHARACTER: 'randy' })
  const clock = mock.clock(on)
  const requested: string[] = []
  const urls: string[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('tool.call', () => ({ result: 'Not to be forwarded', isError: true }))
  on('fs.read', () => ({
    value: {
      base64:
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    },
  }))
  on('model.complete', (_, e) => {
    expect(e.model).toBe('haiku')
    requested.push(e.prompt)
    return {
      value:
        answer === null
          ? { isAnswered: false, reason: 'aborted', usage }
          : { isAnswered: true, model: 'haiku', text: answer, usage },
    }
  })
  on('http.fetch', (_, e) => {
    urls.push(e.url)
    expect(e.init?.redirect).toBe('manual')
    const catalog = e.url.endsWith('/models')
    if (!catalog) {
      expect(String(e.init?.body)).toMatch(/"model":"flash"/)
      expect(String(e.init?.body)).not.toMatch(/dummy-test-value|private-name|Not to be forwarded/)
    }
    return {
      value: {
        ok: true,
        status: 200,
        headers: {},
        text: JSON.stringify(
          catalog
            ? { data: [{ id: 'other' }, { id: 'flash' }, { id: 'flash' }] }
            : {
                choices: [
                  { message: { content: '*shakes the laptop* Stan, it sounds expensive.' } },
                ],
              },
        ),
      },
    }
  })
  return { requested, urls, clock }
}

test(
  'fresh Haiku dialogue sees only labels and counts, without a provider request',
  custom,
  async ($, on) => {
    const { requested, urls } = setup(on)
    await $.session.start(start)
    await $.command.run(command('mute'))
    await $.turn.start({
      turnId: '1',
      text: 'Review the collapsed sidebar keyboard shortcut in private-name',
    })
    for (let n = 0; n < 4; n++)
      await $.tool.call({ tool: 'Bash', command: 'bun test private-name' })
    const result = await $.command.run(command('say'))
    expect(result.text).toMatch(/\*shakes the keyboard\* Stan/)
    expect(result.isTextDisplayOnly).toBe(true)
    expect(requested).toHaveLength(1)
    expect(requested[0]).toMatch(/sidebar and keyboard shortcuts/)
    expect(requested[0]).toMatch(/4 times/)
    expect(requested[0]).not.toMatch(/private-name|Not to be forwarded|dummy-test-value/)
    expect(urls).toHaveLength(0)
  },
)

test(
  'a refusal alone permits a discovered fallback and selection persists for the session',
  custom,
  async ($, on) => {
    const { requested, urls } = setup(on, JSON.stringify({ declined: true, line: '', action: '' }))
    await $.session.start(start)
    const models = await $.command.run(command('models'))
    expect(models.text).toMatch(/1. flash  ✓/)
    expect((await $.command.run(command('model 2'))).text).toMatch(/other/)
    expect((await $.command.run(command('model fake'))).text).toMatch(/Unknown/)
    expect((await $.command.run(command('model flash'))).text).toMatch(/flash/)
    const result = await $.command.run(command('say'))
    expect(result.text).toMatch(/sounds expensive/)
    expect(requested).toHaveLength(1)
    expect(urls).toEqual([
      'https://example.test/v1/models',
      'https://example.test/v1/chat/completions',
    ])
    expect((await $.command.run(command('provider'))).text).not.toMatch(/dummy-test-value/)
  },
)

for (const answer of [null, '', 'malformed text', '*waves* Hey, bro!']) {
  test(`quiet on ${answer ?? 'timeout'} without sending to the fallback`, custom, async ($, on) => {
    const { urls } = setup(on, answer)
    await $.session.start(start)
    expect((await $.command.run(command('say'))).text).toMatch(/Quiet/)
    expect(urls).toHaveLength(0)
  })
}

test(
  'automatic Haiku delivery stays off the tool path and a switch cancels the queued line',
  custom,
  async ($, on) => {
    const { requested, clock, urls } = setup(on)
    await $.session.start(start)
    const ui = await $.ui.mount(cell)
    const failed = await $.tool.call({ tool: 'Bash', command: 'pytest' })
    expect(failed.isError).toBe(true)
    expect(requested).toHaveLength(0)
    await clock.advance(3)
    expect(requested[0]).toMatch(/test command just failed/)
    expect(await ui.find({ text: /keyboard/ })).toBeDefined()
    await clock.advance(47000)
    await $.tool.call({ tool: 'Bash', command: 'pytest' })
    await $.command.run(command('off'))
    await clock.advance(5)
    expect(requested).toHaveLength(1)
    expect(await ui.find({ type: 'Text' })).toBeUndefined()
    expect(urls).toHaveLength(0)
    await ui.unmount()
  },
)

test(
  'an incomplete or insecure provider cannot receive a key or message',
  { options: { ...custom.options, baseUrl: 'http://example.test/v1' } },
  async ($, on) => {
    const { urls } = setup(on, 'DECLINE')
    await $.session.start(start)
    expect((await $.command.run(command('models'))).text).toMatch(/Check/)
    expect((await $.command.run(command('say'))).text).toMatch(/Quiet/)
    expect(urls).toHaveLength(0)
  },
)
