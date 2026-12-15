import type { Register } from 'claude-code'

export const register: Register = on => {
  on('ui.render', { component: 'CodeBlock' }, async ($, e, next) => {
    if (!e.props.isClosed || e.props.source.trim() === '') return next(e)

    const { Box, Button } = $.ui.resolve(e)
    const source = e.props.source.replace(/\n$/, '')
    const block = await next(e)

    return (
      <Box flexDirection="column">
        {block}
        <Button
          key="copy"
          label="Copy"
          onPress={async press => {
            const done = await $.ui.copy({ text: source, surface: press.surface })
            $.ui.toast(done.isCopied ? 'Copied' : 'Copy failed')
          }}
        />
      </Box>
    )
  })
}
