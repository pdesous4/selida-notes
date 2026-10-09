import { Extension } from '@tiptap/core'

// Lists already bind Tab to indent the list item (sinkListItem, wired up by
// the bundled list extensions) - but TipTap builds one combined keymap
// across all extensions in *reverse* registration order (see
// ExtensionManager's `plugins` getter), so if this extension's own Tab
// binding ran unconditionally, it would shadow the list extensions' and
// break list indenting, regardless of where in the array it's registered.
// Trying the list commands here first, rather than relying on registration
// order to leave them a turn, sidesteps that: if a list item sinks
// successfully, this is a no-op past that point; otherwise (not in a list),
// insert an indent instead of falling through to the browser's default Tab
// behavior, which just moves focus out of the editor, unlike every other
// text editor.
//
// Inserts non-breaking spaces rather than a literal tab character or plain
// spaces: a real tab (or 4+ plain spaces) at the start of a line is
// indented-code-block syntax in Markdown, so it would come back as a code
// block, not indented text, the next time the file is parsed. Non-breaking
// spaces round-trip as ordinary text.
const INDENT = '    '

export const TabIndent = Extension.create({
  name: 'tabIndent',
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (editor.commands.sinkListItem('listItem')) return true
        if (editor.commands.sinkListItem('taskItem')) return true
        return editor.commands.insertContent(INDENT)
      }
    }
  }
})
