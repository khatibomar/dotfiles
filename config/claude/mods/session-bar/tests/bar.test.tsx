import { expect, test } from 'claude-code/testing'

import { parse } from '../hooks/register'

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

const LABEL = { sessionId: 'one', goal: 'Fix the login page', step: 'add a test' }
const USAGE = {
  input_tokens: 1,
  output_tokens: 1,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
}

for (const [name, sessionId, shown] of [
  ['the bar shows the summary of this session', 'one', 'Fix the login page · now: add a test'],
  ['the bar hides the summary of another session', 'two', 'engine'],
] as const) {
  test(name, async ($, on) => {
    on('session.id', () => ({ value: sessionId }))
    on('state.get', () => ({ value: { value: { shape: 'goal-step', value: LABEL }, version: 1 } }))
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })

    const ui = await $.ui.mount(BAND)
    expect((await ui.find({ type: 'Text' }))?.text).toBe(shown)
    await ui.unmount()
  })
}

test('a typed prompt asks for a summary of the session so far', async ($, on) => {
  const asked: string[] = []
  let save = (_: unknown) => {}
  const saved = new Promise<unknown>(resolve => (save = resolve))
  on('session.id', () => ({ value: 'one' }))
  on('session.messages', () => ({ value: [{ role: 'user', text: 'The login page is broken', toolUses: [] }] }))
  on('state.get', () => ({ value: { value: null, version: 0 } }))
  on('state.set', (_, e) => {
    save(e.value)

    return { value: { isSet: true, version: 1 } }
  })
  on('model.complete', (_, e) => {
    asked.push(String(e.prompt))

    return { value: { isAnswered: true, text: '{"goal": "Fix the login page", "step": ""}', usage: USAGE, model: 'haiku' } }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  await $.prompt.submit({ text: 'Also check the phone layout', wait: false, origin: { kind: 'composer' } })
  expect(JSON.stringify(await saved)).toContain('"goal":"Fix the login page"')
  expect(asked[0]).toContain('The login page is broken')
  expect(asked[0]).toContain('Also check the phone layout')
})

test('an answer that is not a label is ignored', () => {
  expect(parse('```json\n{"goal": " Fix it ", "step": "test"}\n```')).toEqual({ goal: 'Fix it', step: 'test' })
  for (const text of ['', 'Sorry', '{"goal": ""}', '{"goal"']) expect(parse(text)).toBe(undefined)
})
