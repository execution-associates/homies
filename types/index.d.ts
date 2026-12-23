export type Buddy = 'towelie' | 'pc' | 'randy'
export type Motion = 'dance' | 'pose' | 'look' | 'yell' | 'lighter' | 'beer'
export type Preferences = {
  buddy: Buddy
  muted: boolean
  hidden: boolean
  still?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'park-buddies': {
      preferences: Preferences
      motion: Motion | null
      caption: number
      speech: { buddy: Buddy; text: string } | null
    }
  }
}
