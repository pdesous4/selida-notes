import { Extension, type Editor, type Range } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import { ReactRenderer } from '@tiptap/react'
import { SlashCommandMenu, type SlashCommandMenuRef } from '../components/SlashCommandMenu'
import { requestBlockMath, requestInlineMath, type MathEditRequest } from './math-editing'

export interface SlashCommandItem {
  title: string
  description: string
  run: (editor: Editor, range: Range) => void
}

export interface SlashCommandOptions {
  // Math needs a LaTeX input, so it can't just run a command like the other
  // items - it hands off to the math editor popover the host component
  // wires up here (see MathEditorPopover.tsx) instead of inserting
  // anything itself.
  onOpenMathEditor: (request: MathEditRequest) => void
}

function buildItems(options: SlashCommandOptions): SlashCommandItem[] {
  return [
    {
      title: 'Heading',
      description: 'Section heading',
      run: (editor, range) =>
        editor.chain().focus().deleteRange(range).toggleHeading({ level: 3 }).run()
    },
    {
      title: 'Bullet list',
      description: 'Simple bulleted list',
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run()
    },
    {
      title: 'Numbered list',
      description: 'List with numbering',
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run()
    },
    {
      title: 'Task list',
      description: 'Checkboxes for to-dos',
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run()
    },
    {
      title: 'Blockquote',
      description: 'Quoted text',
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run()
    },
    {
      title: 'Code block',
      description: 'Fenced code block',
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run()
    },
    {
      title: 'Table',
      description: '3x3 table with a header row',
      run: (editor, range) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run()
    },
    {
      title: 'Math',
      description: 'Block equation, rendered with KaTeX',
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run()
        options.onOpenMathEditor(requestBlockMath(editor))
      }
    },
    {
      title: 'Inline math',
      description: 'Equation within a line of text (Ctrl+Shift+E)',
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run()
        options.onOpenMathEditor(requestInlineMath(editor))
      }
    }
  ]
}

// Notion-style "/" menu for block-level inserts that have no natural typing
// shortcut (tables, math) alongside ones that do but benefit from being
// discoverable here too (lists, headings, ...). Built on @tiptap/suggestion,
// the same utility TipTap's own Mention extension uses.
export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: 'slashCommand',

  addOptions() {
    return {
      onOpenMathEditor: () => {}
    }
  },

  addProseMirrorPlugins() {
    const options = this.options

    return [
      Suggestion<SlashCommandItem, SlashCommandItem>({
        editor: this.editor,
        char: '/',
        items: ({ query }) =>
          buildItems(options).filter((item) =>
            item.title.toLowerCase().includes(query.toLowerCase())
          ),
        command: ({ editor, range, props }) => {
          props.run(editor, range)
        },
        render: () => {
          // @tiptap/suggestion calls onStart once per "/" trigger, then
          // onUpdate/onKeyDown/onExit as the user keeps typing or dismisses
          // it - component/unmount are declared here, outside all of them,
          // so onStart can create them and the later callbacks can still
          // reach the same instance.
          let component: ReactRenderer<SlashCommandMenuRef> | null = null
          let unmount: (() => void) | null = null

          return {
            onStart: (props) => {
              component = new ReactRenderer(SlashCommandMenu, {
                props,
                editor: props.editor
              })
              unmount = props.mount(component.element)
            },
            onUpdate: (props) => {
              component?.updateProps(props)
            },
            onKeyDown: (props) => {
              if (props.event.key === 'Escape') {
                unmount?.()
                unmount = null
                return true
              }
              return component?.ref?.onKeyDown(props) ?? false
            },
            onExit: () => {
              unmount?.()
              unmount = null
              component?.destroy()
              component = null
            }
          }
        }
      })
    ]
  }
})
