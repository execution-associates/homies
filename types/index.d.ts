export type Buddy =
  | 'towelie'
  | 'pc'
  | 'randy'
  | 'rick'
  | 'morty'
  | 'sahur'
  | 'spongebob'
  | 'squidward'
  | 'plankton'
  | 'patrick'
  | 'gary'
export type Prop = 'drum' | 'flask'
export type Motion = 'dance' | 'pose' | 'look' | 'yell' | 'blink' | 'talk' | 'react'
export type Preferences = {
  buddy: Buddy
  muted: boolean
  hidden: boolean
  still?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    buddies: {
      preferences: Preferences
      motion: Motion | null
      caption: number
      speech: { buddy: Buddy; text: string } | null
    }
  }
}
