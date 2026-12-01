// Autocomplete for LaTeX commands inside the math editor popover
// (MathEditorPopover.tsx). Pure string logic with no UI or editor imports,
// so it's unit-tested on its own in latex-suggestions.test.ts.

export interface LatexCommand {
  // The command name without its backslash, e.g. "frac". This is what the
  // student's typed query is matched against.
  name: string
  // What gets inserted. The caret lands inside the first "{}" if there is
  // one, otherwise right after the snippet.
  snippet: string
  // A filled-in version rendered with KaTeX as the suggestion's preview,
  // since an empty "\frac{}{}" doesn't show what the command looks like.
  example: string
}

function command(name: string, snippet = `\\${name}`, example = snippet): LatexCommand {
  return { name, snippet, example }
}

// Curated rather than exhaustive: roughly what shows up in undergrad
// lecture slides. Order matters - among equally good matches, earlier
// entries win, so the most common commands come first within each group.
export const LATEX_COMMANDS: LatexCommand[] = [
  // Structures
  command('frac', '\\frac{}{}', '\\frac{a}{b}'),
  command('sqrt', '\\sqrt{}', '\\sqrt{x}'),
  command('sum', '\\sum_{}^{}', '\\sum_{i=1}^{n}'),
  command('int', '\\int_{}^{}', '\\int_{a}^{b}'),
  command('prod', '\\prod_{}^{}', '\\prod_{i=1}^{n}'),
  command('lim', '\\lim_{}', '\\lim_{x \\to 0}'),
  command('log'),
  command('ln'),
  command('exp'),
  command('sin'),
  command('cos'),
  command('tan'),
  command('max'),
  command('min'),
  command('vec', '\\vec{}', '\\vec{v}'),
  command('hat', '\\hat{}', '\\hat{x}'),
  command('bar', '\\bar{}', '\\bar{x}'),
  command('overline', '\\overline{}', '\\overline{AB}'),
  command('dot', '\\dot{}', '\\dot{x}'),
  command('binom', '\\binom{}{}', '\\binom{n}{k}'),
  command('text', '\\text{}', '\\text{if } x'),
  command('mathbb', '\\mathbb{}', '\\mathbb{R}'),
  command('mathcal', '\\mathcal{}', '\\mathcal{O}'),
  command('mathbf', '\\mathbf{}', '\\mathbf{x}'),
  command('left(', '\\left(  \\right)', '\\left( \\frac{a}{b} \\right)'),
  command(
    'begin{pmatrix}',
    '\\begin{pmatrix}  \\end{pmatrix}',
    '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'
  ),
  command(
    'begin{cases}',
    '\\begin{cases}  \\end{cases}',
    '\\begin{cases} 1 & x > 0 \\\\ 0 & x \\le 0 \\end{cases}'
  ),
  command('partial'),
  command('nabla'),
  command('infty'),
  // Greek
  command('alpha'),
  command('beta'),
  command('gamma'),
  command('delta'),
  command('epsilon'),
  command('varepsilon'),
  command('theta'),
  command('lambda'),
  command('mu'),
  command('pi'),
  command('rho'),
  command('sigma'),
  command('tau'),
  command('phi'),
  command('varphi'),
  command('omega'),
  command('Gamma'),
  command('Delta'),
  command('Theta'),
  command('Lambda'),
  command('Sigma'),
  command('Phi'),
  command('Omega'),
  // Relations and operators
  command('le'),
  command('ge'),
  command('neq'),
  command('approx'),
  command('equiv'),
  command('sim'),
  command('propto'),
  command('cdot'),
  command('times'),
  command('div'),
  command('pm'),
  command('in'),
  command('notin'),
  command('subset'),
  command('subseteq'),
  command('cup'),
  command('cap'),
  command('emptyset'),
  command('forall'),
  command('exists'),
  command('neg'),
  command('land'),
  command('lor'),
  // Arrows
  command('to'),
  command('rightarrow'),
  command('leftarrow'),
  command('Rightarrow'),
  command('Leftrightarrow'),
  command('implies'),
  command('iff'),
  command('mapsto'),
  // Dots
  command('ldots'),
  command('cdots'),
  command('vdots'),
  command('ddots')
]

export interface CommandPrefix {
  // Index of the backslash that starts the command being typed.
  start: number
  // Letters typed after the backslash so far (possibly empty).
  query: string
}

// Returns the "\word" the caret is currently at the end of, or null if the
// caret isn't directly after a command being typed. "\\" (a LaTeX line
// break) followed by letters is deliberately not a command.
export function findCommandPrefix(text: string, caret: number): CommandPrefix | null {
  let start = caret
  while (start > 0 && /[a-zA-Z]/.test(text[start - 1])) start--
  const backslash = start - 1
  if (backslash < 0 || text[backslash] !== '\\') return null
  // Count the run of backslashes ending here: an even-length run means the
  // last one is escaped (part of "\\"), not the start of a command.
  let run = 0
  for (let i = backslash; i >= 0 && text[i] === '\\'; i--) run++
  if (run % 2 === 0) return null
  return { start: backslash, query: text.slice(start, caret) }
}

// Best matches first: exact name, then prefix (exact case before any case),
// then the query appearing anywhere in the name. Ties keep LATEX_COMMANDS'
// own order. An empty query (just "\") lists the most common commands.
export function filterLatexCommands(
  query: string,
  commands: LatexCommand[] = LATEX_COMMANDS,
  limit = 8
): LatexCommand[] {
  const lower = query.toLowerCase()
  function rank(name: string): number | null {
    if (name === query) return 0
    if (name.startsWith(query)) return 1
    if (name.toLowerCase().startsWith(lower)) return 2
    if (name.toLowerCase().includes(lower)) return 3
    return null
  }
  return commands
    .map((cmd, index) => ({ cmd, index, rank: rank(cmd.name) }))
    .filter(
      (entry): entry is { cmd: LatexCommand; index: number; rank: number } => entry.rank !== null
    )
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.cmd)
}

// Replaces the typed "\que" (from prefix.start up to the caret) with the
// command's snippet, and returns where the caret should go next.
export function applyLatexCommand(
  text: string,
  prefix: CommandPrefix,
  caret: number,
  cmd: LatexCommand
): { text: string; caret: number } {
  const before = text.slice(0, prefix.start)
  const after = text.slice(caret)
  const brace = cmd.snippet.indexOf('{}')
  // Snippets like "\left(  \right)" have no braces but a two-space gap
  // meant for the caret, same idea as the "{}" case.
  const gap = cmd.snippet.indexOf('  ')
  const offset = brace >= 0 ? brace + 1 : gap >= 0 ? gap + 1 : cmd.snippet.length
  // A bare symbol like "\alpha" needs a separator before following letters
  // or it would merge into "\alphax"; add a space if the next char is one.
  const needsSpace = brace < 0 && gap < 0 && /^[a-zA-Z]/.test(after)
  const snippet = needsSpace ? cmd.snippet + ' ' : cmd.snippet
  return {
    text: before + snippet + after,
    caret: before.length + (needsSpace ? snippet.length : offset)
  }
}

// Tab-stop target: the inside of the next empty "{}" after the caret, or
// null if there isn't one. An empty "{}" the caret is already inside
// doesn't count (its "{" is before the caret), so repeated Tabs advance.
export function nextPlaceholder(text: string, caret: number): number | null {
  const index = text.indexOf('{}', caret)
  return index < 0 ? null : index + 1
}
