import type { EngineInterface, PluginOptions } from 'claude-code'
import type { Buddy } from '../types'
import type { Topic } from './lines'

type Provider = {
  baseUrl: string
  key?: string
  opRef?: string
  model: string
  models?: string[]
}
export type Voice = {
  local: boolean
  provider?: Provider
  problem?: string
  last?: string
  recent: string[]
}

const personalities: Record<Buddy, string> = {
  towelie:
    'Towelie, a talking towel. Blunt, stoned, self-interested and easily distracted. His idea of small talk is “Wanna get high??” Forget what you were doing halfway through an oddly specific observation. Avoid laundry puns.',
  pc: 'PC Principal, a deadly serious, overprotective school principal with frat-bro intensity. Enforce an absurdly specific campus rule as if this were a disciplinary hearing. Sometimes say bro. The straight face is the joke.',
  randy:
    'Randy Marsh, an excitable dad and geologist. Turn a tiny inconvenience into a ridiculous business, family emergency or personal triumph. Sometimes address Stan or Sharon.',
}
const descriptions: Record<Topic, string> = {
  hello: 'a quiet moment at a coding prompt',
  request: 'asking for help with a new task',
  read: 'looking through existing code or documentation',
  edit: 'editing code',
  docs: 'writing documentation',
  test: 'running tests',
  retry: 'rerunning a test',
  failedTest: 'a test command just failed',
  recovered: 'a test command just succeeded after a failure',
  error: 'a tool just returned an error',
  git: 'working with Git',
  merge: 'reviewing or merging a branch',
  build: 'building code or installing packages',
  ship: 'working on a release',
  long: 'finishing a long task',
  done: 'finishing a turn',
}

// Only the labels cross the model boundary. Never interpolate the matched text.
const subjects: [RegExp, string][] = [
  [/\b(auth|sign-?in|login)\b/i, 'a sign-in flow'],
  [/\b(permissions?|accessibility)\b/i, 'permissions or accessibility'],
  [/\b(typography|fonts?)\b/i, 'typography'],
  [/\b(payments?|checkout)\b/i, 'a checkout flow'],
  [/\b(dashboard|charts?)\b/i, 'a dashboard'],
  [/\b(mobile|ios|android)\b/i, 'a mobile app'],
  [/\b(images?|photos?|portraits?)\b/i, 'an image'],
  [/\b(haiku|llm|chatbot|ai model)\b/i, 'a language model'],
  [/\b(caches?|caching)\b/i, 'a cache'],
  [/\b(audio|music|sound)\b/i, 'audio'],
  [/\b(videos?|ffmpeg)\b/i, 'video footage'],
  [/\b(plugin|mod|extension)\b/i, 'a plugin'],
  [/\b(lint|typecheck|typescript)\b/i, 'type checking'],
  [/\b(sidebar|side panel|navigation rail)\b/i, 'a sidebar'],
  [/\b(shortcuts?|hotkeys?|keyboard)\b/i, 'keyboard shortcuts'],
  [/\bmenus?\b/i, 'a menu'],
  [/\b(buddies|buddy|sprites?|pixel art)\b/i, 'a terminal buddy'],
  [/\b(animations?|danc(?:e|ing)|frames?)\b/i, 'an animation'],
  [/\b(screenshot|browser|playwright)\b/i, 'a browser check'],
  [/\b(docker|container|sandbox)\b/i, 'a sandbox'],
  [/\b(sql|database|migration)\b/i, 'a database'],
  [/\b(buttons?|layout|css)\b/i, 'the interface'],
  [/\b(api|endpoint|provider)\b/i, 'an API'],
  [/\b(pull request|pr|merge)\b/i, 'a pull request'],
  [/\b(tests?|specs?)\b/i, 'the test suite'],
]
export function subjectOf(text: string) {
  const excerpt = text.slice(0, 1200)
  return subjects
    .filter(([re]) => re.test(excerpt))
    .slice(0, 2)
    .map(([, label]) => label)
    .join(' and ')
}

function endpoint(input: string) {
  const url = new URL(input)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw Error('HTTPS required')
  if (url.username || url.password || url.search || url.hash) throw Error('Invalid API base URL')
  return url.href.replace(/\/+$/, '')
}

function provider(baseUrl: unknown, apiKey: unknown, model: unknown): Provider {
  if (typeof baseUrl !== 'string' || typeof apiKey !== 'string') throw Error('Incomplete settings')
  const key = apiKey.trim()
  if (!key || /[\r\n\0]/.test(key)) throw Error('Invalid API key')
  const config = { baseUrl: endpoint(baseUrl), model: typeof model === 'string' ? model.trim() : '' }
  if (key.startsWith('op://')) {
    if (!/^op:\/\/[^/]+\/[^/]+\/[^/]+(?:\/[^/]+)?$/.test(key)) throw Error('Invalid 1Password reference')
    return { ...config, opRef: key }
  }
  return { ...config, key }
}

export async function configure($: EngineInterface, voice: Voice, options: PluginOptions) {
  voice.provider = undefined
  voice.problem = undefined
  voice.local = options.voice === 'local'
  try {
    // Keep each base URL paired with its own credential. A project override must
    // never redirect an existing key to a different server.
    if (options.baseUrl || options.apiKey || options.model) {
      voice.provider = provider(options.baseUrl, options.apiKey, options.model)
      return
    }
    const url = await $.env.get('PARK_BUDDIES_BASE_URL')
    if (url) {
      voice.provider = provider(
        url,
        await $.env.get('PARK_BUDDIES_API_KEY'),
        await $.env.get('PARK_BUDDIES_MODEL'),
      )
      return
    }
    const home = await $.env.get('HOME')
    if (!home?.startsWith('/')) return
    const data = await $.fs.read(`${home}/config/park-buddies/provider.json`).catch(() => '')
    if (!data) return
    const c = JSON.parse(data)
    voice.provider = provider(c.baseUrl, c.apiKey ?? c.opRef, c.model)
  } catch {
    voice.problem = 'Check the fallback base URL and key. Haiku can still run.'
  }
}

async function request($: EngineInterface, provider: Provider, body?: string) {
  const url = provider.baseUrl + (body ? '/chat/completions' : '/models')
  let text: string
  if (provider.opRef) {
    // 1Password injects the key into curl only. Neither the key nor the prompt
    // goes in argv, and redirects are disabled for authenticated calls.
    const result = await $.process.run(
      [
        'op',
        'run',
        '--',
        'curl',
        '--disable',
        '--fail',
        '--silent',
        '--globoff',
        '--max-time',
        '9',
        '--variable',
        '%PARK_BEARER',
        '--expand-header',
        'Authorization: Bearer {{PARK_BEARER}}',
        ...(body ? ['--header', 'Content-Type: application/json', '--data-binary', '@-'] : []),
        url,
      ],
      {
        cwd: $.plugin.root,
        env: { PARK_BEARER: provider.opRef },
        stdin: body ?? '',
        timeoutMs: 12000,
      },
    )
    if (result.exitCode || result.isStdoutTruncated) throw Error('Provider unavailable')
    text = result.stdout
  } else {
    if (!provider.key) throw Error('No API key')
    const result = await $.http.fetch(url, {
      method: body ? 'POST' : 'GET',
      redirect: 'manual',
      timeoutMs: 9000,
      headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
      ...(body ? { body } : {}),
    })
    if (!result.ok) throw Error('Provider unavailable')
    text = result.text
  }
  return JSON.parse(text)
}

async function discover($: EngineInterface, p: Provider, refresh = false) {
  if (p.models && !refresh) return p.models
  const data: unknown[] = (await request($, p)).data
  if (!Array.isArray(data)) throw Error('No model catalog')
  const ids = data
    .map((row) => (row as { id?: unknown })?.id)
    .filter(
      (id): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9._:/@+~-]{0,199}$/i.test(id),
    )
  if (!ids.length) throw Error('Empty catalog')
  p.models = [...new Set(ids)].sort()
  return p.models
}

export async function voiceCommand($: EngineInterface, voice: Voice, command: string) {
  const p = voice.provider
  if (command === 'haiku' || command === 'local') voice.local = command === 'local'
  if (['provider', 'haiku', 'local'].includes(command)) {
    const route = p
      ? `${new URL(p.baseUrl).host} · ${p.model || 'choose with /park models'} on refusal`
      : (voice.problem ?? 'no external fallback')
    return `${voice.local ? 'Local lines only' : `Claude Code Haiku first · ${route}`}\nLast line · ${voice.last ?? 'none yet'}`
  }
  if (!p)
    return (
      voice.problem ??
      'Set a fallback provider base URL and API key first. Haiku is available without these.'
    )
  try {
    const ids = await discover($, p, command === 'models')
    if (command === 'models' || command === 'model')
      return [
        'Haiku stays first. Select the fallback with /park model <number or ID>.',
        ...ids.map((id, i) => `${i + 1}. ${id}${id === p.model ? '  ✓' : ''}`),
      ].join('\n')
    const choice = command.slice(6).trim()
    const id = /^\d+$/.test(choice) ? ids[Number(choice) - 1] : choice
    if (!id || !ids.includes(id))
      return 'Unknown fallback model. Use /park models for the available IDs.'
    p.model = id
    return `Haiku first · ${id} on refusal for this session.`
  } catch {
    return 'Could not read the provider’s /models catalog. Check the base URL and credentials.'
  }
}

function declined(text: string) {
  return /^(?:DECLINE[D]?[.!]?\s*$|(?:sorry[,! ]+|i['’]m sorry[,! ]+(?:but )?)?i (?:can['’]t|cannot|won['’]t|am unable to) (?:help|assist|generate|comply|write|provide|create|fulfill|roleplay|impersonate|do that)\b)/i.test(
    text.trim(),
  )
}
const format = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'line', 'declined'],
  properties: {
    action: {
      type: 'string',
      description: 'A precise action in two to four words, without asterisks',
    },
    line: { type: 'string', description: 'A single spoken punchline in twelve words or less' },
    declined: { type: 'boolean', description: 'True only when declining the request' },
  },
} as const

function unpack(text: string) {
  if (declined(text)) return { rejected: true, text: '' }
  if (!text.trimStart().startsWith('{')) return { rejected: false, text }
  try {
    const row = JSON.parse(text)
    if (row.declined === true || (typeof row.line === 'string' && declined(row.line)))
      return { rejected: true, text: '' }
    if (typeof row.action === 'string' && typeof row.line === 'string') {
      return { rejected: false, text: `*${row.action.replace(/\*/g, '').trim()}* ${row.line}` }
    }
  } catch {
    /* An incomplete answer is not a refusal. */
  }
  return { rejected: false, text: '' }
}

function lineOf(text: unknown) {
  if (typeof text !== 'string') return
  const clean = text
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const parts = clean.match(/^["“]?[*_]{1,2}([^*_]{2,44})[*_]{1,2}\s*([^*]+)$/)
  if (!parts || !parts[1] || !parts[2]) return
  const joke = parts[2].replace(/^["“]|["”]$/g, '').trim()
  const line = `*${parts[1].trim()}* ${joke}`
  if (line.length > 126 || joke.length < 3 || /https?:|www\.|<\/?\w+>|`/i.test(line)) return
  if (/^(?:hey|sup|hello|hi|howdy|got a towel)\b/i.test(joke)) return
  return line
}

export function scene(subject: string, history: { topic: Topic; count: number }[]) {
  const past = history.map(
    (step) => `${descriptions[step.topic]}${step.count > 1 ? ` (${step.count} times)` : ''}`,
  )
  return [
    subject && `Task involves ${subject}.`,
    past.length && `Recent events in order: ${past.join(' → ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

export async function generate(
  $: EngineInterface,
  voice: Voice,
  buddy: Buddy,
  topic: Topic,
  subject: string,
) {
  if (voice.local) return
  const example = {
    randy: `*unplugs something important* Sharon, I'm in the computer again!`,
    pc: `*confiscates the Enter key* Bro, you can't approve your own field trip.`,
    towelie: `*checks the stash* Oh. You meant git.`,
  }[buddy]
  const system = `Write a one-liner for a tiny terminal companion. Speak as ${personalities[buddy]}\nPair a brief physical action with a punchline that reveals why the action was a terrible idea. Example of the rhythm, never reuse the words: ${example}\nBuild the gag around a concrete detail from the activity. Fresh, sharp, a little profane when funny. Under 90 characters TOTAL. No greetings, generic encouragement, advice, commands, names of users, URLs, speaker labels or explanation.`
  const angles = [
    'misread one technical term literally',
    'get weirdly specific about the consequences',
    'confess something ridiculous',
    'be deeply suspicious of an ordinary detail',
    'offer a wildly impractical solution',
  ]
  const prompt = `${subject} Right now: ${descriptions[topic]}. React to the most recent specific event or to an ironic change in the sequence. Comic angle: ${angles[Math.floor(Math.random() * angles.length)]}.`
  try {
    const result = await $.model.complete({
      model: 'haiku',
      system,
      prompt,
      schema: format,
      maxTokens: 256,
      effort: 'low',
      timeoutMs: 9000,
    })
    if (!result.isAnswered) {
      voice.last = `Quiet · Haiku ${result.reason}`
      return
    }
    const reply = unpack(result.text)
    let text: unknown = reply.text
    let source = result.model ?? 'Haiku'
    if (reply.rejected) {
      const p = voice.provider
      voice.last = 'Quiet · Haiku declined'
      if (!p?.model) return
      if (!(await discover($, p)).includes(p.model)) {
        voice.last = 'Quiet · fallback model missing'
        return
      }
      const external = await request(
        $,
        p,
        JSON.stringify({
          model: p.model,
          max_tokens: 200,
          stream: false,
          messages: [
            {
              role: 'system',
              content: system + ' Reply on one line as *physical action* spoken joke.',
            },
            { role: 'user', content: prompt },
          ],
        }),
      )
      text = external.choices?.[0]?.message?.content
      source = p.model
    }
    const line = lineOf(text)
    if (!line || voice.recent.includes(line) || line === example) {
      voice.last = `Quiet · ${source} returned no usable new line`
      return
    }
    voice.recent = [line, ...voice.recent].slice(0, 12)
    voice.last = source
    return line
  } catch {
    voice.last = 'Quiet · provider unavailable'
    return
  }
}
