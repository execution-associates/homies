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
export type Motion = 'pc-dance' | 'randy-wheelbarrow' | 'pose' | 'look' | 'yell' | 'blink' | 'talk' | 'react'
export type Preferences = {
  buddy: Buddy
  muted: boolean
  hidden: boolean
  still?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    homies: {
      preferences: Preferences
      motion: Motion | null
      caption: number
      speech: { buddy: Buddy; text: string } | null
    }
  }
}
