import { expect, test } from 'claude-code/testing'

import { hrefOf, linkPaths, pathOf, pathsIn, splitFences } from '../hooks/paths'

const FILES = ['/w/a.txt', '/w/src', '/w/src/b_c.ts', '/w/My File.txt', '/w/page (1).md']

function find(shown: string): string | undefined {
  const path = shown.replace(/:\d+(:\d+)?$/, '').replace(/\/$/, '')

  return FILES.find(f => f === path || f === `/w/${path}`)
}

const CASES: [name: string, markdown: string, linked: string][] = [
  ['a plain file', 'See a.txt.', 'See [a.txt](file:///w/a.txt).'],
  ['a folder', 'in src/ now', 'in [src/](file:///w/src) now'],
  ['an absolute path', '(/w/a.txt)', '([/w/a.txt](file:///w/a.txt))'],
  ['an underscore', 'src/b_c.ts', '[src/b\\_c.ts](file:///w/src/b_c.ts)'],
  ['a line number', '`src/b_c.ts:12`', '[`src/b_c.ts:12`](file:///w/src/b_c.ts)'],
  ['a space in code', '`My File.txt`', '[`My File.txt`](file:///w/My%20File.txt)'],
  ['a command in code', '`cat a.txt | wc`', '`cat `[`a.txt`](file:///w/a.txt)` | wc`'],
  ['bold text', '**a.txt**', '**[a.txt](file:///w/a.txt)**'],
  ['a relative link', '[notes](a.txt)', '[notes](file:///w/a.txt)'],
  ['a web link', '[a.txt](https://x.y/a.txt)', '[a.txt](https://x.y/a.txt)'],
  ['a bare URL', 'https://x.y/w/a.txt', 'https://x.y/w/a.txt'],
  ['a missing file', 'and/or b.txt 5h/7d', 'and/or b.txt 5h/7d'],
  ['a fenced block', '```\na.txt\n```\na.txt', '```\na.txt\n```\n[a.txt](file:///w/a.txt)'],
  ['a fence in a list', '- x\n    ```\n    a.txt\n    ```', '- x\n    ```\n    a.txt\n    ```'],
  ['an open fence', '```sh\ncat a.txt', '```sh\ncat a.txt'],
]

for (const [name, markdown, linked] of CASES) {
  test(`links: ${name}`, () => {
    expect(linkPaths(markdown, find)).toBe(linked)
  })
}

test('a file address keeps special characters', () => {
  for (const path of FILES) expect(pathOf(hrefOf(path))).toBe(path)
  expect(hrefOf('/w/page (1).md')).toBe('file:///w/page%20%281%29.md')
})

test('paths in code are found once', () => {
  expect(pathsIn('cat a.txt "src/b_c.ts" --out=/w/a.txt\ncat a.txt')).toEqual(['a.txt', 'src/b_c.ts', '/w/a.txt'])
})

test('fences are split from the text around them', () => {
  expect(splitFences('one\n\n```sh\nls\n```\n\ntwo\n')).toEqual([
    { isFence: false, text: 'one' },
    { isFence: true, text: '```sh\nls\n```' },
    { isFence: false, text: 'two' },
  ])
})
