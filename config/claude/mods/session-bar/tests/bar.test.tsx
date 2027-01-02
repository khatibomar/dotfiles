import { expect, test } from 'claude-code/testing'

import { titlesIn } from '../hooks/register'

const BAND = {
  plugin: 'session-bar',
  component: 'AbovePrompt',
  requestId: 'above-prompt',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

for (const [name, sessionId, shown] of [
  ['the bar shows the title of this session', 'one', 'Login page fix'],
  ['the bar hides the title of another session', 'two', 'engine'],
] as const) {
  test(name, async ($, on) => {
    on('session.id', () => ({ value: sessionId }))
    on('state.get', () => ({ value: { value: { sessionId: 'one', text: 'Login page fix' }, version: 1 } }))
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })

    const ui = await $.ui.mount(BAND)
    expect((await ui.find({ type: 'Text' }))?.text).toBe(shown)
    await ui.unmount()
  })
}

test('the last title of each kind is read from the session log', () => {
  const log = [
    '{"type":"ai-title","aiTitle":"Old","sessionId":"one"}',
    '{"type":"user","message":{"content":"{\\"type\\":\\"ai-title\\",\\"aiTitle\\":\\"Fake\\"}"}}',
    '{"type":"ai-title","aiTitle":"Login page fix","sessionId":"one"}',
    '{"type":"ai-title","aiTitle":"cut',
  ].join('\n')
  expect(titlesIn(log)).toEqual({ made: 'Login page fix' })
  expect(titlesIn(`${log}"}\n{"type":"custom-title","customTitle":"Mine","sessionId":"one"}`)).toEqual({
    made: 'cut',
    given: 'Mine',
  })
  expect(titlesIn('')).toEqual({})
})
