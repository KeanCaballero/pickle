/** Source scanners for design-rule tests (M9): grep src/ like a lint rule would. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p.replace(/\\/g, '/'))
  }
  return out
}

export const srcFiles = () => walk('src')

/** `file:line  text` for every line in src/ matching `re`, minus excluded files/lines. */
export function grepSrc(re: RegExp, opts: { exclude?: RegExp[] } = {}): string[] {
  const hits: string[] = []
  for (const f of srcFiles()) {
    if (opts.exclude?.some((x) => x.test(f))) continue
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (re.test(line) && !opts.exclude?.some((x) => x.test(line))) hits.push(`${f}:${i + 1}  ${line.trim()}`)
    })
  }
  return hits
}

/** String-literal segments ('…', "…", `…` pieces between ${}) with their file:line. */
export function segments(): { at: string; text: string }[] {
  const out: { at: string; text: string }[] = []
  for (const f of srcFiles()) {
    const src = readFileSync(f, 'utf8')
    const re = /'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g
    for (let m; (m = re.exec(src)); ) {
      const text = m[1] ?? m[2] ?? m[3] ?? ''
      const line = src.slice(0, m.index).split('\n').length
      for (const part of text.split(/\$\{[^}]*\}/)) out.push({ at: `${f}:${line}`, text: part })
      // Literals nested inside ${…} are segments of their own.
      for (const inner of text.matchAll(/\$\{([^}]*)\}/g))
        for (const n of (inner[1] ?? '').matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)) out.push({ at: `${f}:${line}`, text: n[1] ?? n[2] ?? '' })
    }
  }
  return out
}

/** Segments that match `has` and also `bad`. */
export const offenders = (has: RegExp, bad: RegExp) =>
  segments().filter((s) => has.test(s.text) && bad.test(s.text)).map((s) => `${s.at}  ${s.text.trim()}`)

/** The body of the first CSS rule whose selector is exactly `sel`. */
export function cssRule(css: string, sel: string): string {
  const i = css.indexOf(`${sel} {`)
  if (i < 0) return ''
  return css.slice(i, css.indexOf('}', i) + 1)
}
