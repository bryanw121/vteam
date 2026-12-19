import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { dirname, join, relative } from 'path'

// #556: offline, nothing a player taps may look sendable. Every screen and component that calls
// something that writes to the server asks useNeedsConnection (or passes `needsConnection` to Button).
// Which functions write is read from the code, so a new write button fails here until it does too.

const ROOT = join(__dirname, '..')

/** The write is called here, but its button is drawn (and disabled) in the file named. */
const GATED_IN: Record<string, string> = {
  'app/(app)/host.tsx': 'components/host/HostSubmitButton.tsx',
  'components/tournament/create/TournamentWizard.tsx': 'components/tournament/create/PreviewStep.tsx',
  // Offline the queue is shown without its buttons: PeopleTab passes canRun false.
  'components/event/people/CourtQueueCard.tsx': 'components/event/PeopleTab.tsx',
}

/** Not done yet. This list only shrinks: do a screen, take it out. */
const NOT_YET: string[] = [
  'app/(app)/(tabs)/(main)/chat.tsx',
  'app/(app)/(tabs)/(main)/index.tsx',
  'app/(app)/(tabs)/(main)/profile/index.tsx',
  'app/(app)/(tabs)/settings/account.tsx',
  'app/(app)/(tabs)/settings/ad-free.tsx',
  'app/(app)/(tabs)/settings/badges.tsx',
  'app/(app)/(tabs)/settings/delete-account.tsx',
  'app/(app)/(tabs)/settings/feedback.tsx',
  'app/(app)/(tabs)/settings/hidden.tsx',
  'app/(app)/(tabs)/settings/notifications.tsx',
  'app/(app)/(tabs)/settings/silenced.tsx',
  'app/(app)/chat/[id].tsx',
  'app/(app)/find-a-team/[programId].tsx',
  'app/(app)/welcome.tsx',
  'app/(auth)/register.tsx',
  'components/metrics/ReportsPanel.tsx',
  'components/profile/EditProfileForm.tsx',
  'components/profile/GameAlertsCard.tsx',
]

/** Reads through a hook that can also write, or only notes that a hint was seen: no button sends anything. */
const SENDS_NOTHING: string[] = [
  'app/(app)/_layout.tsx',
  'app/_layout.tsx',
  'components/PushAskSheet.tsx',
  'components/event/WebPushNudge.tsx',
  'components/ui/OneTimeBanner.tsx',
]

/** Writes that aren't a button a player waits on: the choice lives on the device and the server copy follows. */
const FOLLOWS_BY_ITSELF = ['useFeedCity']

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const p = join(dir, name)
    if (statSync(join(ROOT, p)).isDirectory()) return sources(p)
    return /\.tsx?$/.test(name) ? [p] : []
  })
}
const text = new Map<string, string>()
const read = (f: string) => {
  if (!text.has(f)) text.set(f, readFileSync(join(ROOT, f), 'utf8'))
  return text.get(f)!
}

function resolveFrom(file: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const base = relative(ROOT, join(ROOT, dirname(file), spec))
  return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(p => existsSync(join(ROOT, p))) ?? null
}

/** `file#name` for each value imported (or re-exported), following barrels. */
function imports(file: string, kind: 'import' | 'export' = 'import'): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of read(file).matchAll(new RegExp(`^${kind} \\{([^}]*)\\} from '([^']+)'`, 'gm'))) {
    const target = resolveFrom(file, m[2])
    if (!target) continue
    for (const part of m[1].split(',')) {
      const [name, alias] = part.trim().split(/\s+as\s+/)
      if (name && !name.startsWith('type ')) out.set(alias ?? name, imports(target, 'export').get(name) ?? `${target}#${name}`)
    }
  }
  return out
}

const WRITES = /\.from\(\s*'\w+'\s*\)\s*\.(insert|update|upsert|delete)\(|\buseMutation[<(]/

/** Every exported function in hooks/ that writes, itself or through another one. */
function writers(): Set<string> {
  const bodies = sources('hooks').flatMap(file =>
    read(file).split(/^(?=export )/m).flatMap(part => {
      const name = part.match(/^export (?:default )?(?:async )?(?:function|const) (\w+)/)?.[1]
      return name && !FOLLOWS_BY_ITSELF.includes(name) ? [{ file, name, part }] : []
    }))
  const found = new Set(bodies.filter(b => WRITES.test(b.part)).map(b => `${b.file}#${b.name}`))
  for (let grew = true; grew;) {
    grew = false
    for (const b of bodies) {
      const id = `${b.file}#${b.name}`
      if (found.has(id)) continue
      const known = [...imports(b.file)].filter(([, t]) => found.has(t)).map(([n]) => n)
        .concat(bodies.filter(o => o.file === b.file && found.has(`${o.file}#${o.name}`)).map(o => o.name))
      if (known.some(n => new RegExp(`\\b${n}\\b`).test(b.part))) { found.add(id); grew = true }
    }
  }
  return found
}

const asks = (f: string) => /useNeedsConnection\(\)|needsConnection=/.test(read(f))
const found = writers()
const using = [...sources('app'), ...sources('components')]
  .filter(f => f.endsWith('.tsx') && [...imports(f).values()].some(t => found.has(t)))

it('finds the writes (the scan itself works)', () => {
  for (const w of ['hooks/useFriends.ts#useFriendActions', 'hooks/useClubPollActions.ts#useClubPollActions', 'hooks/club/api.ts#createClub', 'hooks/club/useClubEdit.ts#useClubEdit']) expect(found).toContain(w)
  expect(found).not.toContain('hooks/useSearch.ts#useSearch')
})

it('every screen that sends something is disabled offline', () => {
  const open = using.filter(f => !asks(GATED_IN[f] ?? f) && !NOT_YET.includes(f) && !SENDS_NOTHING.includes(f))
  expect(open).toEqual([])
})

it('the lists hold nothing that is done or gone', () => {
  expect(NOT_YET.filter(f => !using.includes(f) || asks(f))).toEqual([])
  expect([...Object.keys(GATED_IN), ...SENDS_NOTHING].filter(f => !using.includes(f) || asks(f))).toEqual([])
})
