import type { EngineInterface, Register } from 'claude-code'

import { escapeLabel, hrefOf, join, linkPaths, pathOf, pathsIn, splitFences, withoutPosition } from './paths'
import type { Part } from './paths'

const MAX_LOOKUPS = 200
const MAX_BUTTONS = 4
const FILE_TOOLS: Record<string, string> = { Read: 'Read', Write: 'Write', Edit: 'Update', NotebookEdit: 'Edit Notebook' }

// Starts the app and reports an exit code only if it fails in the first 2 seconds.
const OPEN = `setsid xdg-open "$1" >/dev/null 2>&1 &
pid=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do
  kill -0 $pid 2>/dev/null || { wait $pid; exit $?; }
  sleep 0.2
done`

const located = new Map<string, string>()

async function locate($: EngineInterface, shown: Iterable<string>): Promise<Map<string, string>> {
  const [cwd, root, home] = await Promise.all([$.session.cwd(), $.session.root(), $.env.get('HOME')])
  const found = new Map<string, string>()
  await Promise.all(
    [...shown].slice(0, MAX_LOOKUPS).map(async text => {
      const known = located.get(`${cwd}\n${text}`)
      if (known !== undefined) {
        found.set(text, known)

        return
      }
      const path = withoutPosition(text)
      const places = path.startsWith('/')
        ? [join('/', path)]
        : path.startsWith('~/')
          ? [join(home ?? '/', path.slice(2))]
          : [join(cwd, path), join(root, path)]
      for (const place of places) {
        if (await $.fs.exists(place).catch(() => false)) {
          found.set(text, place)
          located.set(`${cwd}\n${text}`, place)

          return
        }
      }
    }),
  )

  return found
}

function nameOf(path: string): string {
  return path.split('/').at(-1) || path
}

async function open($: EngineInterface, href: string) {
  const path = pathOf(href)
  if (path === undefined) return
  const name = nameOf(path)
  $.ui.toast(`Opening ${name}`)
  const ran = await $.process.run(['sh', '-c', OPEN, 'sh', path]).catch(() => undefined)
  if (ran?.exitCode !== 0) $.ui.toast(`Could not open ${name}`)
}

export const register: Register = on => {
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const asked = new Set<string>()
    linkPaths(e.props.text, shown => void asked.add(shown))
    if (asked.size === 0) return next(e)
    const found = await locate($, asked)
    if (found.size === 0) return next(e)

    const { Box, Markdown, Text } = $.ui.resolve(e)
    const links = [...new Set(found.values())].slice(0, 256).map(hrefOf)
    const [first, ...others] = splitFences(e.props.text)
    const draw = async (part: Part, i: number) =>
      part.isFence ? (
        await next({ ...e, props: { ...e.props, text: part.text, isFirstOfReply: i === 0 && e.props.isFirstOfReply } })
      ) : (
        <Box marginTop={i === 0 ? 0 : 1}>
          <Markdown
            key={`text-${i}`}
            text={linkPaths(part.text, shown => found.get(shown))}
            pressableLinks={links}
            onLinkPress={link => open($, link.href)}
          />
        </Box>
      )
    if (first === undefined) return next(e)
    const opening = await draw(first, 0)
    const rest = await Promise.all(others.map((part, i) => draw(part, i + 1)))

    return (
      <Box flexDirection="column">
        {first.isFence ? (
          opening
        ) : (
          <Box flexDirection="row" marginTop={1}>
            <Box width={2} flexShrink={0}>
              <Text>{e.props.isFirstOfReply ? '●' : ' '}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>
              {opening}
            </Box>
          </Box>
        )}
        <Box flexDirection="column" paddingLeft={2}>
          {rest}
          {e.props.isSummary && <Text dimColor>· summary</Text>}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'CodeBlock' }, async ($, e, next) => {
    const block = await next(e)
    if (!e.props.isClosed) return block
    const found = await locate($, pathsIn(e.props.source))
    const paths = [...new Set(found.values())].slice(0, MAX_BUTTONS)
    if (paths.length === 0) return block

    const { Box, Button } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {block}
        <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
          {paths.map(path => (
            <Button key={`open ${path}`} label={`Open ${nameOf(path)}`} onPress={() => open($, hrefOf(path))} />
          ))}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const name = FILE_TOOLS[e.props.tool]
    const { input, isErrored, isExpanded, isInterrupted, isRunning } = e.props
    if (name === undefined || isErrored || isExpanded || isInterrupted || isRunning) return next(e)
    const { file_path, notebook_path } = input as { file_path?: unknown; notebook_path?: unknown }
    const path = file_path ?? notebook_path
    if (typeof path !== 'string' || !(await $.fs.exists(path).catch(() => false))) return next(e)

    const { Box, Markdown, Text } = $.ui.resolve(e)
    const cwd = await $.session.cwd()
    const shown = path.startsWith(`${cwd}/`) ? path.slice(cwd.length + 1) : path

    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={2} flexShrink={0}>
          <Text color="success">●</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          <Markdown
            key="path"
            text={`**${name}**([${escapeLabel(shown)}](${hrefOf(path)}))`}
            onLinkPress={link => open($, link.href)}
          />
        </Box>
      </Box>
    )
  })
}
