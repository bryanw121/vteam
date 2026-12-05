#!/usr/bin/env node
/**
 * Bank a fix (#528): copy the baselines a CI run measured into the repo. CI runs the a11y and
 * UI consistency checks with --strict, so a PR that lowers a count fails until the smaller
 * baseline is committed; the counts are CI's (fonts can move a few nodes on a laptop), so take
 * them from the run's `a11y-report` artifact rather than regenerating locally.
 *
 *   node scripts/shots/apply-baseline.mjs <unzipped artifact folder | artifact .zip>
 *
 * Copies every `*-baseline.next.json` it finds to scripts/shots/<name>-baseline.json.
 */
import { copyFileSync, existsSync, mkdtempSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

/** `a11y-baseline.next.json` → `a11y-baseline.json` (pure). */
export function targetName(file) {
  const m = /^([a-z0-9-]+-baseline)\.next\.json$/.exec(basename(file))
  return m ? `${m[1]}.json` : null
}

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

const src = process.argv[2]
if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  if (!src || !existsSync(src)) {
    console.error('node scripts/shots/apply-baseline.mjs <unzipped a11y-report artifact folder | .zip>')
    process.exit(1)
  }
  let dir = src
  if (src.endsWith('.zip')) {
    dir = mkdtempSync(join(tmpdir(), 'baseline-'))
    execFileSync('unzip', ['-q', '-o', src, '-d', dir])
  }
  const found = walk(dir).filter(f => targetName(f))
  if (!found.length) { console.error(`No *-baseline.next.json in ${src}`); process.exit(1) }
  for (const f of found) {
    const to = resolve('scripts/shots', targetName(f))
    copyFileSync(f, to)
    console.log(`${f} → ${to}`)
  }
}
