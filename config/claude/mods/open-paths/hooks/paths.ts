export type Part = { isFence: boolean; text: string }
type Find = (shown: string) => string | undefined

const TOKENS = new RegExp(
  [
    String.raw`(?<fence>^[ \t>]*(?:[-*+]|\d+[.)])?[ \t]*(?<mark>${'`'}{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^[ \t>]*\k<mark>[${'`'}~]*[ \t]*$|(?![\s\S]))|(?![\s\S])))`,
    String.raw`(?<link>!?\[(?<label>(?:[^\[\]\\\n]|\\.)*)\]\((?<target><[^>\n]*>|(?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"\n]*")?\))`,
    String.raw`(?<url>\b[a-z][a-z0-9+.-]*:\/\/[^\s>)]+)`,
    String.raw`(?<code>(?<ticks>${'`'}+)(?!${'`'})(?<inner>[^\n]*?[^${'`'}\n])\k<ticks>(?!${'`'}))`,
    String.raw`(?<bare>(?<![\w@:/.~$+=\\-])(?:~\/|\.{1,2}\/|\/)?[\w@.+-]+(?:\/[\w@.+=%,-]+)*\/?(?::\d+(?:[:-]\d+)?)?)`,
  ].join('|'),
  'gm',
)
const TOP_FENCE = /^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))|(?![\s\S]))/gm
const INNER = /(?<![^\s"'=(,])(?:~\/|\.{1,2}\/|\/)?[\w@.+-]+(?:\/[\w@.+=%,-]+)*\/?(?::\d+(?:[:-]\d+)?)?(?![^\s"'),;:])/g
const POSITION = /(?::\d+(?:[:-]\d+)?|#L\d+(?:-L?\d+)?)$/
const FILE_NAME = /^[\w@.+ -]*\.[A-Za-z][A-Za-z0-9]{0,11}$/

export function withoutPosition(text: string): string {
  return text.replace(POSITION, '')
}

function mayBePath(text: string): boolean {
  const path = withoutPosition(text)
  if (path.length < 3 || path.length > 1024 || /[\n*?"<>|]/.test(path)) return false

  return path.includes('/') ? /[^/.~]/.test(path) : FILE_NAME.test(path)
}

export function hrefOf(path: string): string {
  return `file://${encodeURI(path).replace(/[()#?]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`
}

export function pathOf(href: string): string | undefined {
  return href.startsWith('file:///') ? decodeURIComponent(href.slice(7)) : undefined
}

export function escapeLabel(text: string): string {
  return text.replace(/[\\_*\[\]`~]/g, '\\$&')
}

function codeSpan(text: string, ticks: string): string {
  if (text.trim() === '') return text
  const needsPad = text.startsWith('`') || text.endsWith('`') || (text.startsWith(' ') && text.endsWith(' '))

  return needsPad ? `${ticks} ${text} ${ticks}` : `${ticks}${text}${ticks}`
}

function linkCode(whole: string, ticks: string, inner: string, find: Find): string {
  const text = inner.trim()
  const all = mayBePath(text) ? find(text) : undefined
  if (all !== undefined) return `[${whole}](${hrefOf(all)})`

  let out = ''
  let at = 0
  for (const m of inner.matchAll(INNER)) {
    const path = mayBePath(m[0]) ? find(m[0]) : undefined
    if (path === undefined) continue
    out += `${codeSpan(inner.slice(at, m.index), ticks)}[${codeSpan(m[0], ticks)}](${hrefOf(path)})`
    at = m.index + m[0].length
  }

  return at === 0 ? whole : out + codeSpan(inner.slice(at), ticks)
}

/** Returns the markdown with each path that `find` knows turned into a file link. */
export function linkPaths(markdown: string, find: Find): string {
  return markdown.replace(TOKENS, (whole: string, ...rest: unknown[]) => {
    const g = rest.at(-1) as Record<string, string | undefined>
    if (g.code !== undefined) return linkCode(whole, g.ticks ?? '`', g.inner ?? '', find)
    if (g.link !== undefined) {
      const target = (g.target ?? '').replace(/^<|>$/g, '')
      if (whole.startsWith('!') || target === '' || /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) return whole
      const path = find(decode(target))

      return path === undefined ? whole : `[${g.label}](${hrefOf(path)})`
    }
    if (g.bare === undefined) return whole
    const shown = whole.replace(/[.,]+$/, '')
    const path = mayBePath(shown) ? find(shown) : undefined
    if (path === undefined) return whole

    return `[${escapeLabel(shown)}](${hrefOf(path)})${whole.slice(shown.length)}`
  })
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** Returns each path that code or plain output names, in order. */
export function pathsIn(code: string): string[] {
  return [...new Set([...code.matchAll(INNER)].map(m => m[0]).filter(mayBePath))]
}

export function join(base: string, path: string): string {
  const parts: string[] = []
  for (const part of `${base}/${path}`.split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '' && part !== '.') parts.push(part)
  }

  return `/${parts.join('/')}`
}

/** Splits markdown into its top-level fenced blocks and the text between them. */
export function splitFences(markdown: string): Part[] {
  const out: Part[] = []
  let at = 0
  const add = (isFence: boolean, text: string) => {
    if (text.trim() !== '') out.push({ isFence, text: text.replace(/^\n+|\s+$/g, '') })
  }
  for (const m of markdown.matchAll(TOP_FENCE)) {
    add(false, markdown.slice(at, m.index))
    add(true, m[0])
    at = m.index + m[0].length
  }
  add(false, markdown.slice(at))

  return out
}
