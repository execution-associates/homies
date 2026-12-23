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
export type Prop =
  | 'lighter'
  | 'beer'
  | 'portal'
  | 'backpack'
  | 'drum'
  | 'spatula'
  | 'clarinet'
  | 'flask'
  | 'rock'
  | 'bowl'
export type Motion = 'dance' | 'pose' | 'look' | 'yell' | Prop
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
