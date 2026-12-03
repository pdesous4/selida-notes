// How an image path is written inside `![alt](...)`. Image file names start
// with the deck's name, which often has a space in it ("Lecture 3-snip-2-
// ....png"), and Markdown doesn't allow a bare space (or parentheses) in a
// link destination - such a line would be read back as plain text. Wrapping
// the path in <...> is CommonMark's way of allowing them, and GitHub and
// Obsidian read it too. Paths without those characters are written as is.
// Shared by the editor (tiptap/note-image.ts) and Export.
export function markdownImageDestination(path: string): string {
  return /[\s()]/.test(path) ? `<${path}>` : path
}
