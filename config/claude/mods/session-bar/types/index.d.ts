export type Summary = { sessionId: string; goal: string; step: string }

declare module 'claude-code' {
  interface PluginState {
    'session-bar': { summary: Shaped<Summary | null> }
  }
}
