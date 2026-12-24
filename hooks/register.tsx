import type { EngineInterface, Register, Timer } from 'claude-code'
import { homies, choose, defaults, help, menu } from './homies'
import { makePicker, promptTopic, toolTopic } from './lines'
import type { Topic } from './profile'
import { currentFrame, idleMotion, play, reset, stop, type Player } from './playback'
import { configure, generate, subjectOf, voiceCommand, type Voice } from './dialogue'
import { readPreferences, samePreferences, savePreferences, savedVersion } from './preferences'
import type { Preferences } from '../types'

const prefs = { plugin: 'homies', key: 'preferences' } as const
const speech = { plugin: 'homies', key: 'speech' } as const
const caption = { plugin: 'homies', key: 'caption' } as const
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

// The on-screen label is a first name. These two only make sense whole.
function screenName(buddy: Preferences['buddy']) {
  const { name } = homies[buddy]
  return buddy === 'pc' || buddy === 'sahur' ? name : name.split(' ')[0]!
}

// Outside the terminal an Image is only its alt text, but every app draws an Svg.
// This carries the same PNG inside one, so claude.ai and the apps show the portrait.
function framed(png: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${png}"/></svg>`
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
  revision: number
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
  const subject = chat.subject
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
    const count = homies[value.buddy].idle.length
    const offset = 1 + Math.floor(Math.random() * (count - 1))
    await $.state.set(caption, (last + offset) % count)
  })
  chat.followUp = false
  if (!value.still && chat.visible && chat.player.current === undefined) {
    if (value.buddy === 'pc') {
      const move =
        topic === 'recovered' || (topic === 'done' && Math.random() < 0.1)
          ? 'pc-dance'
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
    chat.quietTicks = 2 + Math.floor(Math.random() * 4)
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
    await play($, chat.player, value.buddy, idleMotion(value.buddy, Math.random()))
  })
}

type Selection = {
  portraits: Map<string, Promise<string | undefined>>
  preferencesPath?: string
  starting?: Promise<{ initial: Preferences; override?: Preferences }>
  // A shell launched with its own character ignores the shared file until it picks another.
  pinned: boolean
  commands: number
  seenVersion?: Awaited<ReturnType<typeof savedVersion>>
  follower?: Timer
}

// The first draw comes before session.start, so whichever runs first does the reading.
function startup($: EngineInterface, selection: Selection) {
  selection.starting ??= (async () => {
    const [home, ...names] = await Promise.all([
      $.env.get('HOME'),
      $.env.get('HOMIES_CHARACTER'),
      $.env.get('PORTAL_BUDDY'),
      $.env.get('SOUTH_PARK_BUDDY'),
    ])
    selection.preferencesPath = home?.startsWith('/')
      ? `${home}/config/homies/preferences.json`
      : undefined
    const saved = (await readPreferences($, selection.preferencesPath)) ?? defaults
    const name = names.find(Boolean)
    const override = name ? choose(saved, name) : undefined
    return { initial: override ?? saved, override }
  })().catch((error) => {
    selection.starting = undefined
    throw error
  })
  return selection.starting
}

async function preferences($: EngineInterface, selection: Selection): Promise<Preferences> {
  const { value } = await $.state.get(prefs)
  return value ?? (await startup($, selection)).initial
}

function portrait($: EngineInterface, selection: Selection, fileName: string) {
  let png = selection.portraits.get(fileName)
  if (!png) {
    png = $.fs.read(`${$.plugin.root}/assets/${fileName}`, { as: 'bytes' }).then(
      (file) => file.base64,
      () => {
        selection.portraits.delete(fileName)
        return undefined
      },
    )
    selection.portraits.set(fileName, png)
  }
  return png
}

async function apply($: EngineInterface, chat: Chatter, from: Preferences, to: Preferences) {
  chat.revision++
  chat.followUp = false
  chat.timer?.cancel()
  await $.state.set(speech, null)
  await reset($, chat.player)
  if (to.buddy !== from.buddy) await $.state.set(caption, 0)
  await $.state.set(prefs, to)
}

async function check($: EngineInterface, chat: Chatter, selection: Selection) {
  const before = selection.commands
  const version = await savedVersion($, selection.preferencesPath)
  if (!version || version === selection.seenVersion) return
  // Another session may be mid-write. Unreadable content is tried again next time.
  const saved = await readPreferences($, selection.preferencesPath)
  if (!saved) return
  const { value = defaults } = await $.state.get(prefs)
  // A command typed here meanwhile is newer than what was just read.
  if (selection.pinned || selection.commands !== before) return
  selection.seenVersion = version
  if (!samePreferences(value, saved)) await apply($, chat, value, saved)
}

// Plugins cannot watch files. A stat each second picks up choices from other sessions.
function follow($: EngineInterface, chat: Chatter, selection: Selection) {
  selection.follower?.cancel()
  if (!chat.interactive || !selection.preferencesPath) return
  let checking = false
  selection.follower = $.clock.every(1000, async () => {
    if (checking || selection.pinned) return
    checking = true
    await check($, chat, selection)
      .catch(() => undefined)
      .finally(() => {
        checking = false
      })
  })
}

async function begin($: EngineInterface, chat: Chatter, selection: Selection) {
  const { initial, override } = await startup($, selection)
  await $.state.set(prefs, initial, { ifVersion: 0 })
  const { value } = await $.state.get(prefs)
  selection.pinned = override !== undefined && value?.buddy === override.buddy
  follow($, chat, selection)
}

function enlist($: EngineInterface) {
  return $.command.register({
    name: 'homies',
    aliases: ['park', 'portal'],
    description: 'Switch homies or use /homies list to see all eleven.',
    argumentHint: '[list | character | random | react | pc-dance | say | off | help]',
    // Without this, a command typed while Claude works waits for the whole turn to end.
    immediate: true,
  })
}

export const register: Register = (on, options) => {
  const selection: Selection = { portraits: new Map(), pinned: false, commands: 0 }
  const player: Player = { serial: 0, faces: new Map() }
  const chat: Chatter = {
    interactive: false,
    nextAt: 0,
    topic: 'hello',
    pick: makePicker(),
    player,
    quietTicks: 2 + Math.floor(Math.random() * 2),
    followUp: false,
    visible: false,
    voice: { local: options.voice === 'local', recent: [], messages: [] },
    subject: '',
    revision: 0,
  }
  let tests = 0
  let failed = false
  let activeTurn: string | undefined
  let enlisted = false
  let configured: Promise<void> | undefined

  function rememberMessage(role: 'user' | 'assistant', text: string) {
    if (chat.voice.local || !text) return
    const messages = chat.voice.messages
    if (messages.length === 2) messages.shift()
    messages.push({ role, content: text.slice(0, 4000) })
  }

  function forgetMessages() {
    activeTurn = undefined
    chat.voice.messages.length = 0
  }

  on('session.start', async ($, e, next) => {
    chat.interactive = e.isInteractive
    forgetMessages()
    // A hot reload drops the old clock. Clear the bubble it would have dismissed.
    chat.timer?.cancel()
    enlisted = true
    configured ??= configure($, chat.voice, options)
    // Each call waits on a busy main thread during launch, so make them together.
    await Promise.all([
      begin($, chat, selection),
      enlist($),
      configured,
      $.state.set(speech, null),
      reset($, player),
    ])
    watchIdle($, chat)
    return next(e)
  })

  on('command.run', { command: 'homies' }, async ($, e) => {
    // Typed before session.start, this is the first to need the saved choice and provider.
    configured ??= configure($, chat.voice, options)
    await Promise.all([startup($, selection), configured])
    const value = await preferences($, selection)
    const raw = e.args.trim()
    const args = raw.toLowerCase()
    if (args === 'list') return display(menu(value))
    if (/^(provider|models|model|haiku|local)(?:\s|$)/.test(args)) {
      if (args === 'local' || args === 'haiku') chat.revision++
      if (args === 'local') forgetMessages()
      return display(
        await voiceCommand(
          $,
          chat.voice,
          raw.replace(/^\S+/, (word) => word.toLowerCase()),
        ),
      )
    }
    if (args === 'say') {
      if (value.hidden) return display('Homie hidden. Use /homies on first.')
      const joke = await say($, chat, chat.topic, 1, true)
      return display(
        joke
          ? `${homies[value.buddy].name}  ·  ${joke}`
          : (chat.voice.last ?? 'No new line this time.'),
      )
    }
    if (args === 'react') {
      if (value.hidden) return display('Homie hidden. Use /homies on first.')
      const played = await play($, player, value.buddy, value.buddy === 'pc' ? 'look' : 'react')
      return display(played ? `${homies[value.buddy].name}  ·  Reaction` : 'Reaction unavailable.')
    }
    const show = args === 'pc-dance' || args === 'pose' || args === 'look' || args === 'yell'
    const choice = choose(value, show ? 'pc' : args)
    if (!choice) return display(help)
    selection.commands++
    if (choice.buddy !== value.buddy) selection.pinned = false
    await apply($, chat, value, choice)
    const saved = await savePreferences($, selection.preferencesPath, args, choice)
    selection.commands++
    if (!saved) $.ui.toast('Choice applies here only. Check ~/config/homies/preferences.json.')
    if (choice.hidden) return display('Homie hidden. Use /homies on to bring it back.')
    if (show) {
      if (!(await play($, player, 'pc', args)))
        return display('Could not load the frames. Showing the portrait.')
      const titles = {
        'pc-dance': 'Clear the gym floor, bro.',
        pose: 'Mic pose. /homies pc restores the portrait.',
        look: 'You serious, bro?',
        yell: 'BRO!',
      }
      return display(`PC Principal  ·  ${titles[args]}`)
    }
    const movement = choice.still ? 'Still' : 'Auto'
    return display(
      `${homies[choice.buddy].name}  ·  ${choice.muted ? 'Muted' : 'Chatter on'}  ·  ${movement}`,
    )
  })

  // /clear replaces $.state without running session.start. Carry the selection over.
  on('session.load', async ($, e, next) => {
    const clearing = e.id === undefined && e.messages?.length === 0
    const value = clearing ? (await $.state.get(prefs)).value : undefined
    const result = await next(e)
    if (result.id) {
      forgetMessages()
      if (value) await $.state.set(prefs, value, { ifVersion: 0 })
    }
    return result
  })

  on('session.end', async ($, e, next) => {
    chat.timer?.cancel()
    chat.revision++
    forgetMessages()
    if (e.reason === 'clear') {
      chat.subject = ''
      chat.voice.recent = []
      chat.topic = 'hello'
      chat.followUp = false
      failed = false
      tests = 0
      await $.state.set(speech, null)
      await reset($, player)
    } else {
      chat.ambient?.cancel()
      selection.follower?.cancel()
      stop(player)
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId && e.text && !e.text.trimStart().startsWith('/')) {
      activeTurn = e.turnId
      rememberMessage('user', e.text)
      tests = 0
      chat.followUp = false
      chat.revision++
      chat.subject = subjectOf(e.text)
      await say($, chat, promptTopic(e.text), 0.28)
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
      await say($, chat, outcome, failed || recovered ? 1 : 0.65)
    } else if (result.isError) {
      await say($, chat, 'error', 0.8)
    } else if (topic) {
      await say($, chat, topic, topic === 'read' ? 0.1 : 0.35)
    }
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId && e.reason === 'answer' && activeTurn === e.turnId) {
      activeTurn = undefined
      rememberMessage('assistant', e.answer)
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
    if (!plugins.includes('cc-plugin-buddy') || (await preferences($, selection)).hidden)
      return next(e)
    return next({ ...e, props: { plugins: plugins.filter((name) => name !== 'cc-plugin-buddy') } })
  })
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    if (
      !e.props.rows.some((row) => row.plugin === 'cc-plugin-buddy') ||
      (await preferences($, selection)).hidden
    )
      return next(e)
    return next({
      ...e,
      props: { ...e.props, rows: e.props.rows.filter((row) => row.plugin !== 'cc-plugin-buddy') },
    })
  })

  on('ui.render', { component: ['BesidePrompt', 'AbovePrompt'] }, async ($, e, next) => {
    // A plugin above can hold session.start for many seconds. The first draw comes
    // sooner, so list the command here. Drawing never waits for it.
    if (!enlisted) {
      enlisted = true
      void enlist($).catch(() => {
        enlisted = false
      })
    }
    const band = e.component === 'AbovePrompt'
    if (e.surface !== 'terminal') {
      // Only the band reaches every app, so the buddy stands there and nowhere else.
      if (!band || e.props.hasSurvey || e.props.isCollapsed) return next(e)
      const value = await preferences($, selection)
      if (value.hidden) return next(e)
      const { Box, Svg, Text } = $.ui.resolve(e)
      const buddy = homies[value.buddy]
      const label = screenName(value.buddy)
      const [{ value: index = 0 }, { value: comment }, png] = await Promise.all([
        $.state.get(caption),
        $.state.get(speech),
        portrait($, selection, value.buddy === 'pc' ? 'pc-principal.png' : `${value.buddy}.png`),
      ])
      const pool = e.props.isWorking ? buddy.working : buddy.idle
      const quip = comment?.buddy === value.buddy ? comment.text : undefined
      return (
        <Box gap={1} justifyContent="flex-end" alignItems="center">
          <Box flexDirection="column" alignItems="flex-end">
            <Text color={buddy.color} weight="semibold">
              {label}
            </Text>
            {quip ? (
              <Text italic>{quip}</Text>
            ) : (
              !value.muted && <Text dimColor>{pool[index % pool.length]!}</Text>
            )}
          </Box>
          {png && <Svg source={framed(png)} alt={label} width={64} height={64} />}
        </Box>
      )
    }
    const terminalWidth = e.viewport?.columns ?? (band ? e.props.bodyColumns + 5 : 80)
    if (
      band &&
      (terminalWidth >= 68 ||
        e.props.hasSurvey ||
        e.props.isCollapsed ||
        e.props.maxRows < 3)
    )
      return next(e)
    if (!band && terminalWidth < 68) return next(e)
    const { isWorking } = e.props
    const maxColumns = band ? e.props.bodyColumns : e.props.maxColumns
    // Reading the unset key also subscribes this slot to later changes.
    const value = await preferences($, selection)
    chat.visible = !value.hidden && maxColumns >= 6
    if (value.hidden || maxColumns < 6) return next(e)

    const { Box, Image, Text } = $.ui.resolve(e)
    const buddy = homies[value.buddy]
    const label = screenName(value.buddy)
    const fileName = value.buddy === 'pc' ? 'pc-principal.png' : value.buddy + '.png'
    const [{ value: index = 0 }, { value: comment }, png] = await Promise.all([
      $.state.get(caption),
      $.state.get(speech),
      portrait($, selection, fileName),
    ])
    const pool = isWorking ? buddy.working : buddy.idle
    const line = pool[index % pool.length]!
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

    const key = `${value.buddy}-${e.viewport?.columns ?? maxColumns}`
    const frame = await currentFrame($, player, value.buddy, e.requestId, `clip-${key}`)
    // PC Principal is a full-body character in every pose, his resting frame included.
    const fullBody = frame?.fullBody || value.buddy === 'pc'
    if (band) {
      const rows = Math.min(e.props.maxRows, fullBody ? 6 : 3)
      const width = fullBody ? Math.min(8, maxColumns) : 6
      const textWidth = maxColumns - width - 1
      return (
        <Box gap={1} width={maxColumns} justifyContent="flex-end" alignItems="center">
          {textWidth >= 13 && (
            <Box flexDirection="column" width={textWidth} alignItems="flex-end">
              {words.length + wrap(label, textWidth).length <= rows &&
                wrap(label, textWidth).map((part) => (
                  <Text color={buddy.color} weight="semibold">
                    {part}
                  </Text>
                ))}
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
              alt={label}
            />
          )}
        </Box>
      )
    }
    const rows = maxColumns >= 8 ? 4 : 3
    const width = rows * 2
    const labeled = maxColumns >= (png ? width + 14 : 13)
    const labelWidth = Math.min(16, maxColumns - (png ? width + 1 : 0))
    return (
      <Box alignItems="center" gap={1}>
        {labeled && (
          <Box flexDirection="column" alignItems="flex-end" width={labelWidth}>
            {wrap(label, labelWidth).map((part) => (
              <Text color={buddy.color} weight="semibold">
                {part}
              </Text>
            ))}
            {!value.muted && wrap(line, labelWidth).map((part) => <Text dimColor>{part}</Text>)}
          </Box>
        )}
        {fullBody && (frame || png) ? (
          <Box width={width} height={rows}>
            <Box position="absolute" bottom={0} right={0}>
              <Image
                key={frame ? `clip-${key}` : key}
                source={{ png: (frame?.png ?? png)! }}
                columns={width}
                rows={rows === 4 ? 6 : 4}
                alt={label}
              />
            </Box>
          </Box>
        ) : png ? (
          <Image
            key={frame ? `clip-${key}` : key}
            source={{ png: frame?.png ?? png }}
            columns={width}
            rows={rows}
            alt={label}
          />
        ) : (
          !labeled && <Text color={buddy.color}>{label}</Text>
        )}
        {bubble}
      </Box>
    )
  })
}
