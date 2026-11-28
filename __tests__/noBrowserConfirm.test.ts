import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// #425: every "are you sure?" is the app's ConfirmDialog (components/ui/useConfirmDialog), on
// native and web. The browser's window.confirm box (its own font, "OK" instead of the action,
// nothing red) and the old utils/confirm helper must not come back.
const ROOT = resolve(__dirname, '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

/** A browser dialog or the removed helper, however it is called. */
export function usesBrowserConfirm(src: string): boolean {
  return /\bwindow\.confirm\s*\(/.test(src)
    // A bare `confirm(` call (not `x.confirm(`, not a declaration like `function confirm(`).
    || /(^|[^.\w$])(?<!function\s)confirm\(/m.test(src)
    || /\bconfirmDestructive\b|utils\/confirm['"]/.test(src)
}

const offenders = ['app', 'components', 'hooks', 'utils', 'lib', 'contexts']
  .flatMap(dir => sources(join(ROOT, dir)))
  .filter(file => usesBrowserConfirm(readFileSync(file, 'utf8')))
  .map(file => file.slice(ROOT.length + 1))

describe('no browser confirm (#425)', () => {
  it('spots the browser dialog and the old helper', () => {
    expect(usesBrowserConfirm('if (window.confirm("Leave?")) leave()')).toBe(true)
    expect(usesBrowserConfirm('if (confirm("Leave?")) leave()')).toBe(true)
    expect(usesBrowserConfirm("import { confirmDestructive } from '../utils'")).toBe(true)
    expect(usesBrowserConfirm('void deletion.confirm()')).toBe(false)
    expect(usesBrowserConfirm('const confirm = useConfirmDialog(); confirm.ask({})')).toBe(false)
  })

  it('every confirm uses ConfirmDialog (useConfirmDialog for a one-off yes/no)', () => {
    expect(offenders).toEqual([])
  })
})
