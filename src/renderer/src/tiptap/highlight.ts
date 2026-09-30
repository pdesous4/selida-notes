import { Mark, mergeAttributes } from '@tiptap/core'
import type { JSONContent, MarkdownLexerConfiguration, MarkdownToken } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    highlight: {
      toggleHighlight: () => ReturnType
    }
  }
}

// No built-in Markdown support exists for highlighting (unlike Table/
// TaskList), so without markdownTokenizer/parseMarkdown/renderMarkdown
// below, highlighted text is silently dropped entirely when saving - not
// just unhighlighted, gone. ==text== matches Obsidian's own highlight
// syntax, keeping the file readable there too. Built from Mark.create
// directly (rather than extending @tiptap/extension-highlight) since
// .extend() did not reliably pick up the markdown hooks in testing.
export const Highlight = Mark.create({
  name: 'highlight',

  parseHTML() {
    return [{ tag: 'mark' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes), 0]
  },

  // TipTap commands are curried: the outer function takes the call's own
  // arguments (none here), and returns a function that receives the
  // editor's command context ({ commands }) to actually run it.
  addCommands() {
    return {
      toggleHighlight:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name)
    }
  },

  markdownTokenizer: {
    name: 'highlight',
    level: 'inline',
    start: (src: string) => src.indexOf('=='),
    tokenize: (src: string, _tokens: MarkdownToken[], lexer: MarkdownLexerConfiguration) => {
      const match = /^==([^=]+)==/.exec(src)
      if (!match) return undefined
      return {
        type: 'highlight',
        raw: match[0],
        text: match[1],
        tokens: lexer.inlineTokens(match[1])
      }
    }
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens ?? [])
    return helpers.applyMark('highlight', content)
  },

  renderMarkdown(node: JSONContent, helpers) {
    const content = helpers.renderChildren(node.content ?? [])
    return `==${content}==`
  }
})
