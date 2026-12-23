import type { ToolCallInput } from 'claude-code'
import type { Buddy } from '../types'
import { buddies } from './buddies'
import type { Topic } from './profile'

// Only classify the task. The original text, paths and command never leave this module.
export function promptTopic(text: string): Topic {
  const words = text.slice(0, 700)
  if (/\b(merge|merging|pull request)\b/i.test(words)) return 'merge'
  if (/\b(deploy|release|ship|rollout)\b/i.test(words)) return 'ship'
  if (/\b(tests?|testing|specs?|coverage)\b/i.test(words)) return 'test'
  if (/\b(git|commit|rebase|diff)\b/i.test(words)) return 'git'
  if (/\b(docs?|documentation|readme)\b/i.test(words)) return 'docs'
  if (/\b(build|compile|bundle)\b/i.test(words)) return 'build'
  if (/\b(edit|refactor|rewrite|patch)\b/i.test(words)) return 'edit'
  return 'request'
}

export function toolTopic(e: ToolCallInput): Topic | undefined {
  switch (e.tool) {
    case 'Edit':
    case 'Write':
      return /\.(mdx?|rst|txt)$/i.test(e.file_path) ? 'docs' : 'edit'
    case 'Read':
    case 'WebFetch':
    case 'WebSearch':
      return 'read'
    case 'Bash': {
      const cmd = e.command.slice(0, 2048)
      if (/\b(?:git\s+merge|gh\s+pr\s+(?:merge|review))\b/.test(cmd)) return 'merge'
      if (/\b(deploy|publish|rollout)\b|git\s+push\b/.test(cmd)) return 'ship'
      if (/\b(git|gh)\s/.test(cmd)) return 'git'
      if (
        /\b(pytest|vitest|jest|rspec|mocha|playwright|unittest)\b|\b(bun|npm|pnpm|yarn|cargo|go|plugin)\s+(run\s+)?(test|tests|check)\b/.test(
          cmd,
        )
      )
        return 'test'
      if (/\b(build|compile|make|tsc|install|bundle)\b/.test(cmd)) return 'build'
      if (/\b(rg|grep|find|ls|cat|less|head|tail)\s/.test(cmd)) return 'read'
    }
  }
}

export function makePicker() {
  const last = new Map<string, string>()
  return (buddy: Buddy, topic: Topic) => {
    const key = buddy + '.' + topic
    const profile = buddies[buddy]
    const choices = profile.lines[topic].filter((line) => line !== last.get(key))
    const line = choices[Math.floor(Math.random() * choices.length)]!
    last.set(key, line)
    const special = profile.topical?.[topic]
    const options = profile.gestures
    const action =
      special && Math.random() < 0.7
        ? special
        : options[Math.floor(Math.random() * options.length)]!
    return '*' + action + '* ' + line
  }
}
