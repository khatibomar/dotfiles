export type Title = { sessionId: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    'session-bar': { title: Title | null }
  }
}
