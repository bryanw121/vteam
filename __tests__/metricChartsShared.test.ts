import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * Every metrics graph is one of the two shared charts and can be read by dragging (#604): a graph
 * drawn by hand, or a shared chart without `pointLabels`, would ship without it.
 */
const ROOT = join(__dirname, '..')
const DIRS = ['components/metrics', 'app/(app)/(tabs)/settings/metrics']

function files(dir: string): string[] {
  try {
    return readdirSync(dir).flatMap(n => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []))
  } catch { return [] }
}

const sources = DIRS.flatMap(d => files(join(ROOT, d))).map(f => ({ file: relative(ROOT, f), src: readFileSync(f, 'utf8') }))

describe('metrics graphs can be read by dragging (#604)', () => {
  it('no graph is drawn outside the shared charts', () => {
    const drawn = sources.filter(s => s.file !== 'components/metrics/MetricCharts.tsx' && /from 'react-native-svg'/.test(s.src)).map(s => s.file)
    expect(drawn).toEqual([])
  })

  it('every shared chart gets point labels and a name', () => {
    const missing: string[] = []
    for (const { file, src } of sources) {
      for (const m of src.matchAll(/<Metric(Line|Bar)Chart\b([\s\S]*?)\/>/g)) {
        if (!/pointLabels=/.test(m[2]) || !/name=/.test(m[2])) missing.push(`${file}: <Metric${m[1]}Chart>`)
      }
    }
    expect(missing).toEqual([])
  })
})
