export type OcRun = {
  run: string
  name: string
  state: string
  started: number
  ended: number
  seconds: number
  idle: number
  readonly: boolean
  worktree: string
  depth: number
  parent: string
  tools: number
  tokens: number
  activity: string
}

declare module 'claude-code' {
  interface PluginState {
    'oc-runs': { runs: Shaped<OcRun[]>; updated: number; isHidden: boolean }
  }
}
