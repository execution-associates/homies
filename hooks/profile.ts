export type Topic =
  | 'hello'
  | 'request'
  | 'read'
  | 'edit'
  | 'docs'
  | 'test'
  | 'retry'
  | 'failedTest'
  | 'recovered'
  | 'error'
  | 'git'
  | 'merge'
  | 'build'
  | 'ship'
  | 'long'
  | 'done'

export type Character = {
  name: string
  color: string
  idle: string[]
  working: string[]
  personality: string
  example: string
  gestures: string[]
  topical?: Partial<Record<Topic, string>>
  lines: Record<Topic, string[]>
  credit: string
}
