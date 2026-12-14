// One-off M9 codemod (kept for reference): class names whose meaning changes
// in the light theme. Works per string-literal segment so a ternary's two
// branches are judged separately.
//   text-court on a bright fill (ball/paddle/pickle/fault) → text-ink (fixed dark)
//   text-court with bg-chalk stays (inverse pair, flips with the theme)
//   text/border/ring/outline/stroke-ball → -accent (yellow is never text on light)
//   text/border/stroke-paddle → -live, text/stroke-pickle → -win
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (n.endsWith('.tsx') || n.endsWith('.ts')) out.push(p)
  }
  return out
}

const BRIGHT = /\bbg-(ball|paddle|pickle|fault)\b(?!\/)/
function fixSegment(seg) {
  let s = seg
  if (BRIGHT.test(s)) s = s.replace(/\btext-(court|chalk)\b/g, 'text-ink')
  s = s.replace(/\b(text|border|ring|outline|stroke)-ball\b/g, '$1-accent')
  s = s.replace(/\b(text|border|stroke)-paddle\b/g, '$1-live')
  s = s.replace(/\b(text|stroke)-pickle\b/g, '$1-win')
  return s
}

// Edit only runs of text between quote, backtick, brace and $ characters: a run is
// one class list (or plain code, which these patterns never match), so the
// structure of the code can never change.
const fixCode = (code) => code.replace(/[^'"`{}$\n]+/g, fixSegment)

let changed = 0
for (const f of walk('src')) {
  const src = readFileSync(f, 'utf8')
  const out = fixCode(src)
  if (out !== src) {
    writeFileSync(f, out)
    changed++
  }
}
console.log(`m9-tokens: ${changed} files changed`)
