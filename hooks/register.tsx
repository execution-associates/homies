import type { EngineInterface, Register, Timer } from 'claude-code'
import { buddies, choose, defaults, help, menu, propFor } from './buddies'
import { makePicker, promptTopic, toolTopic } from './lines'
import type { Topic } from './profile'
import { currentFrame, play, reset, stop, type Player } from './playback'
import { configure, generate, scene, subjectOf, voiceCommand, type Voice } from './dialogue'
import { readPreferences, savePreferences } from './preferences'

const prefs = { plugin: 'buddies', key: 'preferences' } as const
const speech = { plugin: 'buddies', key: 'speech' } as const
const caption = { plugin: 'buddies', key: 'caption' } as const
const display = (text: string) => ({ text, isTextDisplayOnly: true as const })

// Fit a whole remark above the prompt. Never leave half a punchline on screen.
function wrap(text: string, columns: number) {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (!last || last.length + 1 + word.length > columns) lines.push(word)
    else lines[lines.length - 1] = `${last} ${word}`
  }
  return lines
}

type Chatter = {
  interactive: boolean
  nextAt: number
  topic: Topic
  pick: ReturnType<typeof makePicker>
  player: Player
  timer?: Timer
  ambient?: Timer
  quietTicks: number
  followUp: boolean
  visible: boolean
  voice: Voice
  subject: string
  history: { topic: Topic; count: number }[]
  revision: number
}

function remember(chat: Chatter, topic: Topic) {
  const last = chat.history.at(-1)
  if (last?.topic === topic) last.count++
  else chat.history.push({ topic, count: 1 })
  if (chat.history.length > 6) chat.history.shift()
}

async function say(
  $: EngineInterface,
  chat: Chatter,
  topic: Topic,
  chance: number,
  manual = false,
) {
  if (topic !== 'read' || chat.topic === 'hello' || chat.topic === 'request') chat.topic = topic
  if (!manual && (!chat.interactive || Math.random() >= chance)) return
  const now = await $.clock.now()
  if (!manual && now < chat.nextAt) return
  const { value = defaults } = await $.state.get(prefs)
  if (value.hidden || (!manual && value.muted)) return
  // Concurrent tool completions share one cooldown.
  if (!manual && now < chat.nextAt) return
  chat.nextAt = now + 22000 + Math.floor(Math.random() * 23000)
  const revision = ++chat.revision
  const subject = scene(chat.subject, chat.history)
  // Tool results and the main turn never wait for the dialogue model.
  if (!manual && !chat.voice.local) {
    $.clock.after(1, () => {
      void deliver($, chat, revision, value, topic, subject).catch(() => undefined)
    })
    return
  }
  return deliver($, chat, revision, value, topic, subject)
}

async function deliver(
  $: EngineInterface,
  chat: Chatter,
  revision: number,
  value: typeof defaults,
  topic: Topic,
  subject: string,
) {
  if (revision !== chat.revision) return
  const generated = await generate($, chat.voice, value.buddy, topic, subject)
  if (revision !== chat.revision) return
  if (!generated && !chat.voice.local) return
  if (chat.voice.local) chat.voice.last = 'Bundled line'
  const text = generated ?? chat.pick(value.buddy, topic)
  const { version } = await $.state.set(speech, { buddy: value.buddy, text })
  chat.timer?.cancel()
  chat.timer = $.clock.after(8500, async () => {
    const cleared = await $.state.set(speech, null, { ifVersion: version })
    if (!cleared.isSet) return
    // Pick once per finished quip. Resizing or repainting must keep the same line.
    const { value: last = 0 } = await $.state.get(caption)
    const count = buddies[value.buddy].idle.length
    const offset = 1 + Math.floor(Math.random() * (count - 1))
    await $.state.set(caption, (last + offset) % count)
  })
  chat.followUp = false
  if (!value.still && chat.visible && chat.player.current === undefined && !propFor[value.buddy]) {
    if (value.buddy === 'pc') {
      const move =
        topic === 'recovered' || topic === 'done'
          ? 'dance'
          : topic === 'failedTest' || topic === 'error' || text.includes('PA*')
            ? 'yell'
            : 'look'
      await play($, chat.player, 'pc', move)
    } else {
      await play($, chat.player, value.buddy, 'talk')
    }
  }
  return text
}

function watchIdle($: EngineInterface, chat: Chatter) {
  chat.ambient?.cancel()
  if (!chat.interactive) return
  chat.ambient = $.clock.every(4000, async () => {
    if (!chat.visible || --chat.quietTicks > 0 || chat.player.current !== undefined) return
    chat.quietTicks = 4 + Math.floor(Math.random() * 6)
    const { value = defaults } = await $.state.get(prefs)
    if (value.hidden) return
    // At most one delayed aside per turn. Silent gestures can happen between turns.
    if (chat.followUp && !value.muted && (await $.clock.now()) >= chat.nextAt) {
      chat.followUp = false
      if (Math.random() < 0.5) {
        await say($, chat, chat.topic, 1)
        return
      }
    }
    if (value.still) return
    const roll = Math.random()
    if (value.buddy === 'pc') {
      await play($, chat.player, 'pc', roll < 0.17 ? 'dance' : roll < 0.38 ? 'yell' : 'look')
    } else if (propFor[value.buddy]) {
      if (roll < 0.55) await play($, chat.player, value.buddy, 'react')
    } else {
      await play($, chat.player, value.buddy, roll < 0.4 ? 'blink' : 'look')
    }
  })
}

export const register: Register = (on, options) => {
  const portraits = new Map<string, string>()
  const player: Player = { serial: 0, faces: new Map() }
  const chat: Chatter = {
    interactive: false,
    nextAt: 0,
    topic: 'hello',
    pick: makePicker(),
    player,
    quietTicks: 3 + Math.floor(Math.random() * 4),
    followUp: false,
    visible: false,
    voice: { local: options.voice === 'local', recent: [] },
    subject: '',
    history: [],
    revision: 0,
  }
  let tests = 0
  let failed = false
  let preferencesPath: string | undefined

  on('session.start', async ($, e, next) => {
    chat.interactive = e.isInteractive
    await configure($, chat.voice, options)
    const home = await $.env.get('HOME')
    preferencesPath = home?.startsWith('/') ? `${home}/config/buddies/preferences.json` : undefined
    const saved = await readPreferences($, preferencesPath)
    const override =
      (await $.env.get('BUDDIES_CHARACTER')) ||
      (await $.env.get('PORTAL_BUDDY')) ||
      (await $.env.get('SOUTH_PARK_BUDDY'))
    const initial = override ? (choose(saved, override) ?? saved) : saved
    await $.state.set(prefs, initial, { ifVersion: 0 })
    // A hot reload drops the old clock. Clear the bubble it would have dismissed.
    chat.timer?.cancel()
    await $.state.set(speech, null)
    await reset($, player)
    watchIdle($, chat)
    await $.command.register({
      name: 'buddies',
      aliases: ['park', 'portal'],
      description: 'Switch buddies or use /buddies list to see all eleven.',
      argumentHint: '[list | character | random | react | say | off | help]',
    })
    return next(e)
  })

  on('command.run', { command: 'buddies' }, async ($, e) => {
    const { value = defaults } = await $.state.get(prefs)
    const raw = e.args.trim()
    const args = raw.toLowerCase()
    if (args === 'list') return display(menu(value))
    if (/^(provider|models|model|haiku|local)(?:\s|$)/.test(args)) {
      if (args === 'local' || args === 'haiku') chat.revision++
      return display(
        await voiceCommand(
          $,
          chat.voice,
          raw.replace(/^\S+/, (word) => word.toLowerCase()),
        ),
      )
    }
    if (args === 'say') {
      if (value.hidden) return display('Buddy hidden. Use /buddies on first.')
      const joke = await say($, chat, chat.topic, 1, true)
      return display(
        joke
          ? `${buddies[value.buddy].name}  ·  ${joke}`
          : (chat.voice.last ?? 'No new line this time.'),
      )
    }
    if (args === 'react') {
      if (value.hidden) return display('Buddy hidden. Use /buddies on first.')
      const played = await play($, player, value.buddy, value.buddy === 'pc' ? 'look' : 'react')
      return display(played ? `${buddies[value.buddy].name}  ·  Reaction` : 'Reaction unavailable.')
    }
    const show = args === 'dance' || args === 'pose' || args === 'look' || args === 'yell'
    const choice = choose(value, show ? 'pc' : args)
    if (!choice) return display(help)
    chat.revision++
    chat.followUp = false
    chat.timer?.cancel()
    await $.state.set(speech, null)
    await reset($, player)
    if (choice.buddy !== value.buddy) await $.state.set(caption, 0)
    await $.state.set(prefs, choice)
    const saved = await savePreferences($, preferencesPath, args, choice)
    if (!saved) $.ui.toast('Choice applies here only. Check ~/config/buddies/preferences.json.')
    if (choice.hidden) return display('Buddy hidden. Use /buddies on to bring it back.')
    if (show) {
      if (!(await play($, player, 'pc', args)))
        return display('Could not load the frames. Showing the portrait.')
      const titles = {
        dance: 'Clear the gym floor, bro.',
        pose: 'Mic pose. /buddies pc restores the portrait.',
        look: 'You serious, bro?',
        yell: 'BRO!',
      }
      return display(`PC Principal  ·  ${titles[args]}`)
    }
    const movement = choice.still ? 'Still' : 'Auto'
    return display(
      `${buddies[choice.buddy].name}  ·  ${choice.muted ? 'Muted' : 'Chatter on'}  ·  ${movement}`,
    )
  })

  // /clear replaces $.state without running session.start. Keep this terminal's
  // selection even if a different terminal has changed the defaults on disk.
  on('session.load', async ($, e, next) => {
    if (e.id !== undefined || e.messages?.length !== 0) return next(e)
    const { value } = await $.state.get(prefs)
    const result = await next(e)
    if (result.id && value) await $.state.set(prefs, value, { ifVersion: 0 })
    return result
  })

  on('session.end', async ($, e, next) => {
    chat.timer?.cancel()
    chat.revision++
    if (e.reason === 'clear') {
      chat.subject = ''
      chat.history = []
      chat.voice.recent = []
      chat.topic = 'hello'
      chat.followUp = false
      failed = false
      tests = 0
      await $.state.set(speech, null)
      await reset($, player)
    } else {
      chat.ambient?.cancel()
      stop(player)
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId && e.text && !e.text.startsWith('/')) {
      tests = 0
      chat.followUp = false
      chat.revision++
      chat.subject = subjectOf(e.text)
      chat.history = []
      const topic = promptTopic(e.text)
      remember(chat, topic)
      await say($, chat, topic, 0.28)
    }
    return result
  })

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId || result.deny !== undefined || !chat.interactive) return result
    const topic = toolTopic(e)
    if (topic === 'test' && !(e.tool === 'Bash' && e.run_in_background)) {
      const retry = tests++ > 0
      const recovered = failed && !result.isError
      failed = result.isError === true
      const outcome = failed ? 'failedTest' : recovered ? 'recovered' : retry ? 'retry' : 'test'
      remember(chat, outcome)
      await say($, chat, outcome, failed || recovered ? 1 : 0.65)
    } else if (result.isError) {
      remember(chat, 'error')
      await say($, chat, 'error', 0.8)
    } else if (topic) {
      if (!chat.subject && e.tool === 'Bash') chat.subject = subjectOf(e.command)
      remember(chat, topic)
      await say($, chat, topic, topic === 'read' ? 0.1 : 0.35)
    }
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId && e.reason === 'answer') {
      chat.followUp = true
      if (!chat.subject) chat.subject = subjectOf(e.answer)
      const topic = promptTopic(e.answer)
      if (topic !== 'request' && (chat.topic === 'read' || chat.topic === 'request'))
        chat.topic = topic
      if (e.durationMs > 120000) await say($, chat, 'long', 0.6)
      else await say($, chat, chat.topic === 'request' ? 'done' : chat.topic, 0.28)
    }
    return result
  })

  // Claude moves its own buddy into the prompt band in a narrow terminal.
  // Filter just that plugin, and only while our own sprite is shown.
  on('ui.render', { component: 'BesidePromptList' }, async ($, e, next) => {
    const { plugins } = e.props
    if (!plugins.includes('cc-plugin-buddy') || (await $.state.get(prefs)).value?.hidden)
      return next(e)
    return next({ ...e, props: { plugins: plugins.filter((name) => name !== 'cc-plugin-buddy') } })
  })
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    if (
      !e.props.rows.some((row) => row.plugin === 'cc-plugin-buddy') ||
      (await $.state.get(prefs)).value?.hidden
    )
      return next(e)
    return next({
      ...e,
      props: { ...e.props, rows: e.props.rows.filter((row) => row.plugin !== 'cc-plugin-buddy') },
    })
  })

  on('ui.render', { component: ['BesidePrompt', 'AbovePrompt'] }, async ($, e, next) => {
    const band = e.component === 'AbovePrompt'
    const terminalWidth = e.viewport?.columns ?? (band ? e.props.bodyColumns + 5 : 80)
    if (
      band &&
      (e.surface !== 'terminal' ||
        terminalWidth >= 68 ||
        e.props.hasSurvey ||
        e.props.isCollapsed ||
        e.props.maxRows < 3)
    )
      return next(e)
    if (!band && e.surface === 'terminal' && terminalWidth < 68) return next(e)
    const { isWorking } = e.props
    const maxColumns = band ? e.props.bodyColumns : e.props.maxColumns
    // The first draw can precede session.start. Reading the unset key subscribes
    // this slot to the resolved choice without flashing the default portrait.
    const { value } = await $.state.get(prefs)
    const visible = !!value && !value.hidden && maxColumns >= 6
    if (e.surface === 'terminal') chat.visible = visible
    if (!visible) return next(e)

    const { Box, Image, Text } = $.ui.resolve(e)
    const buddy = buddies[value.buddy]
    const fileName = value.buddy === 'pc' ? 'pc-principal.png' : value.buddy + '.png'
    const { value: index = 0 } = await $.state.get(caption)
    const pool = isWorking ? buddy.working : buddy.idle
    const line = pool[index % pool.length]!
    const { value: comment } = await $.state.get(speech)
    const room = band ? maxColumns - 9 : Math.min(36, e.props.floatColumns - 4)
    const words = comment?.buddy === value.buddy && room >= 18 ? wrap(comment.text, room) : []
    const bubble =
      !band && words.length > 0 && words.length + 2 <= e.props.floatRows ? (
        <Box
          position="absolute"
          anchor="above"
          right={0}
          flexDirection="column"
          borderStyle="round"
          borderColor={buddy.color}
          paddingX={1}
          width={Math.max(...words.map((line) => line.length)) + 4}
        >
          {words.map((line) => (
            <Text italic>{line}</Text>
          ))}
        </Box>
      ) : null

    // Only the terminal accepts images here. Read the chosen file once per load.
    let png: string | undefined
    if (e.surface === 'terminal') {
      png = portraits.get(fileName)
      if (!png) {
        const path = `${$.plugin.root}/assets/${fileName}`
        const file = await $.fs.read(path, { as: 'bytes' }).catch(() => undefined)
        if (file) {
          png = file.base64
          portraits.set(fileName, png)
        }
      }
    }
    const key = `${value.buddy}-${e.viewport?.columns ?? maxColumns}`
    const frame =
      e.surface === 'terminal'
        ? await currentFrame($, player, value.buddy, e.requestId, `clip-${key}`)
        : undefined
    if (band) {
      const rows = Math.min(e.props.maxRows, frame?.fullBody ? 6 : 3)
      const width = frame?.fullBody ? Math.min(8, maxColumns) : 6
      const textWidth = maxColumns - width - 1
      return (
        <Box gap={1} width={maxColumns} justifyContent="flex-end" alignItems="center">
          {textWidth >= 13 && (
            <Box flexDirection="column" width={textWidth} alignItems="flex-end">
              {words.length < rows && (
                <Text color={buddy.color} weight="semibold">
                  {buddy.name}
                </Text>
              )}
              {words.length > 0
                ? words.map((line) => <Text italic>{line}</Text>)
                : !value.muted && <Text dimColor>{line}</Text>}
            </Box>
          )}
          {(frame || png) && (
            <Image
              key={frame ? `clip-${key}` : key}
              source={{ png: (frame?.png ?? png)! }}
              columns={width}
              rows={rows}
              alt={buddy.name}
            />
          )}
        </Box>
      )
    }
    const rows = maxColumns >= 8 ? 4 : 3
    const width = rows * 2
    const labeled = maxColumns >= (png ? width + 14 : 13)
    const labelWidth = Math.min(16, maxColumns - (png ? width + 1 : 0))
    const shortName =
      value.buddy === 'pc' ? 'PC' : value.buddy === 'sahur' ? 'Sahur' : buddy.name.split(' ')[0]!
    const alt = buddy.name.length <= width ? buddy.name : shortName.slice(0, width)
    return (
      <Box alignItems="center" gap={1}>
        {labeled && (
          <Box flexDirection="column" alignItems="flex-end" width={labelWidth}>
            <Text color={buddy.color} weight="semibold">
              {buddy.name.length <= labelWidth ? buddy.name : shortName}
            </Text>
            {!value.muted && wrap(line, labelWidth).map((part) => <Text dimColor>{part}</Text>)}
          </Box>
        )}
        {frame?.fullBody ? (
          <Box width={width} height={rows}>
            <Box position="absolute" bottom={0} right={0}>
              <Image
                key={`clip-${key}`}
                source={{ png: frame.png }}
                columns={width}
                rows={rows === 4 ? 6 : 4}
                alt={alt}
              />
            </Box>
          </Box>
        ) : png ? (
          <Image
            key={frame ? `clip-${key}` : key}
            source={{ png: frame?.png ?? png }}
            columns={width}
            rows={rows}
            alt={alt}
          />
        ) : (
          !labeled && <Text color={buddy.color}>{alt}</Text>
        )}
        {bubble}
      </Box>
    )
  })
}
