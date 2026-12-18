const DIRECTIVE = /^\s*(eslint-|oxlint-|@ts-|\/\s*<reference\b)/

const noComments = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Disallow comments. Disable it on the line before a comment that must stay.' },
    messages: { comment: 'Remove this comment, or disable local/no-comments on the line before it.' },
    schema: [],
  },
  create(context) {
    const report = () => {
      const { sourceCode } = context
      const comments = sourceCode.getAllComments ? sourceCode.getAllComments() : (sourceCode.comments ?? [])
      for (const comment of comments) {
        if (DIRECTIVE.test(comment.value)) continue
        context.report({ loc: comment.loc, messageId: 'comment' })
      }
    }
    return { Program: report, StyleSheet: report }
  },
}

export default {
  meta: { name: 'local' },
  rules: { 'no-comments': noComments },
}
