import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { OcRun } from '../types'

const runs = atom({ plugin: 'oc-runs', key: 'runs' } as const, [], { shape: 'runs-2' })
const updated = atom({ plugin: 'oc-runs', key: 'updated' } as const, 0)
const isHidden = atom({ plugin: 'oc-runs', key: 'isHidden' } as const, false)

const RECENT_SECONDS = 600

const TOOL_NAMES: Record<string, string> = {
  shell: 'Bash',
  bash: 'Bash',
  read: 'Read',
  edit: 'Update',
  write: 'Write',
  grep: 'Search',
  glob: 'Search',
  list: 'List',
  webfetch: 'Fetch',
  task: 'Task',
  todowrite: 'Update Todos',
}

const DOT_COLORS: Record<string, string> = {
  running: 'yellow',
  done: 'green',
  slow: 'cyan',
  blocked: 'magenta',
  lost: 'gray',
}

function span(s: number): string {
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

function tokens(n: number): string {
  return n < 1000 ? `${n} tokens` : `${(n / 1000).toFixed(1)}k tokens`
}

function activity(raw: string): string {
  const m = /^([^(]+)\((.*)\)$/.exec(raw)
  const [, name = '', arg = ''] = m ?? []
  if (!m) return raw
  const tool = TOOL_NAMES[name.toLowerCase()] ?? name

  return arg ? `${tool}(${arg})` : tool
}

function summary(r: OcRun): string {
  const uses = `${r.tools} tool ${r.tools === 1 ? 'use' : 'uses'}`
  if (r.state === 'running') return `${uses} · ${tokens(r.tokens)} · ${span(r.seconds)}`
  const word = r.state === 'done' ? 'Done' : r.state.charAt(0).toUpperCase() + r.state.slice(1)

  return `${word} (${uses} · ${tokens(r.tokens)} · ${span(r.seconds)})`
}

async function refresh($: EngineInterface) {
  const ran = await $.process.run(['sh', `${$.plugin.root}/hooks/list.sh`, '25'])
  if (ran.exitCode !== 0) return
  const list: OcRun[] = ran.stdout
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => JSON.parse(line) as OcRun)
  await update($, runs, () => list)
  await update($, updated, () => Math.floor(Date.now() / 1000))
}

function visible(list: OcRun[], now: number): OcRun[] {
  const shown = list.filter(r => r.state === 'running' || (r.ended > 0 && now - r.ended < RECENT_SECONDS))
  const byParent = new Map<string, OcRun[]>()
  for (const r of shown) byParent.set(r.parent, [...(byParent.get(r.parent) ?? []), r])
  const ids = new Set(shown.map(r => r.run))
  const out: OcRun[] = []
  const walk = (r: OcRun) => {
    out.push(r)
    for (const c of (byParent.get(r.run) ?? []).sort((a, b) => a.started - b.started)) walk(c)
  }
  shown
    .filter(r => r.parent === '' || !ids.has(r.parent))
    .sort((a, b) => a.started - b.started)
    .forEach(walk)

  return out
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'oc-runs', description: 'Show or hide oc runs above the prompt' })
    await refresh($)
    $.clock.every(3000, () => void refresh($))

    return next(e)
  })

  on('command.run', { command: 'oc-runs' }, async $ => {
    await refresh($)
    const hidden = await update($, isHidden, v => !v)

    return { text: hidden ? 'oc runs hidden.' : 'oc runs shown above the prompt.' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, isHidden))) return next(e)
    const now = await read($, updated)
    const list = visible(await read($, runs), now)
    if (list.length === 0) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const active = list.filter(r => r.state === 'running').length
    const room = Math.max(1, e.props.maxRows - 1)

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Text color={active > 0 ? 'yellow' : 'green'}>● </Text>
          <Text bold>oc</Text>
          <Text dimColor>{active > 0 ? ` · ${active} running` : ' · all done'}</Text>
        </Box>
        {list.slice(0, room).map((r, i) => {
          const isRunning = r.state === 'running'
          const tags = `${r.readonly ? ' (read-only)' : ''}${r.worktree ? ' (worktree)' : ''}`

          return (
            <Box key={r.run} flexDirection="row">
              <Text dimColor>{i === 0 ? '  ⎿  ' : '     '}{'   '.repeat(r.depth)}</Text>
              <Text color={DOT_COLORS[r.state] ?? 'red'}>{isRunning ? '● ' : r.state === 'done' ? '✓ ' : '✗ '}</Text>
              <Text bold={isRunning} dimColor={!isRunning}>{r.name}</Text>
              <Text dimColor>{tags}  </Text>
              {isRunning && r.activity !== '' && <Text wrap="truncate-end">{activity(r.activity)} </Text>}
              <Text dimColor wrap="truncate-end">
                {isRunning ? '· ' : ''}
                {summary(r)}
                {isRunning && r.idle >= 30 ? ` · idle ${span(r.idle)}` : ''}
              </Text>
            </Box>
          )
        })}
        {list.length > room && <Text dimColor>     … {list.length - room} more</Text>}
      </Box>
    )
  })
}
