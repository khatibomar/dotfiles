import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const title = atom({ plugin: 'session-bar', key: 'title' } as const, null)

const CHUNK = 1024 * 1024
const OVERLAP = 4096
const MAX_CHUNKS = 16
const ROW = /^\{"type":"(?:ai-title|custom-title)".*\}$/gm

export type Titles = { given?: string; made?: string }

/** Returns the last title the user gave and the last one Claude Code made in a part of the session log. */
export function titlesIn(log: string): Titles {
  const found: Titles = {}
  for (const [row] of log.matchAll(ROW)) {
    try {
      const { aiTitle, customTitle } = JSON.parse(row) as { aiTitle?: unknown; customTitle?: unknown }
      if (typeof aiTitle === 'string' && aiTitle.trim() !== '') found.made = aiTitle.trim()
      if (typeof customTitle === 'string' && customTitle.trim() !== '') found.given = customTitle.trim()
    } catch {
      continue
    }
  }

  return found
}

let seen = { path: '', size: 0 }
let known: Titles = {}

async function refresh($: EngineInterface) {
  const { transcriptPath } = await $.session.info()
  if (!(await $.fs.exists(transcriptPath))) return
  const { size } = await $.fs.stat(transcriptPath)
  if (seen.path !== transcriptPath || size < seen.size) {
    seen = { path: transcriptPath, size: 0 }
    known = {}
  }
  if (size === seen.size) return

  const from = Math.max(0, seen.size - OVERLAP)
  let end = size
  let fresh: Titles = {}
  for (let i = 0; i < MAX_CHUNKS && end > from && fresh.given === undefined && fresh.made === undefined; i++) {
    const offset = Math.max(from, end - CHUNK)
    fresh = titlesIn(await $.fs.read(transcriptPath, { offset, length: end - offset }))
    end = offset === from ? from : offset + OVERLAP
  }
  seen.size = size
  known = { ...known, ...fresh }

  const text = known.given ?? known.made
  const sessionId = await $.session.id()
  const shown = await read($, title)
  if (text === undefined || (shown?.sessionId === sessionId && shown.text === text)) return
  await update($, title, () => ({ sessionId, text }))
}

function poll($: EngineInterface) {
  refresh($).catch(error => $.ui.log(`no title: ${String(error)}`, { to: 'debug' }))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (e.isInteractive) {
      poll($)
      $.clock.every(3000, () => poll($))
    }

    return started
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const shown = await read($, title)
    if (e.props.hasSurvey || shown === null || shown.sessionId !== (await $.session.id())) return next(e)
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box width={e.props.bodyColumns} paddingX={1} backgroundColor="userMessageBackground">
        <Text bold wrap="truncate-end">
          {shown.text}
        </Text>
      </Box>
    )
  })
}
