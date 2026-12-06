import { readFileSync } from 'fs'
import { resolve } from 'path'
import { PLAYER_SETUP_MARKER } from '../utils/playerSetup'
import { PUSH_ASK_ID } from '../utils/pushAsk'

// Dec 6 2026: the first-open notifications sheet (#565) opened over every signed-in e2e spec
// and broke unrelated chat and tournament tests. Anything the app opens by itself for a new
// account must be marked seen in e2e's sign-in (E2E_SEEN_FIRST_OPEN in e2e/auth.ts).
// A new self-opening screen: add its id here and there.
const SELF_OPENING = [PLAYER_SETUP_MARKER, PUSH_ASK_ID]

it('e2e sign-in marks every self-opening screen as seen', () => {
  const auth = readFileSync(resolve(__dirname, '../e2e/auth.ts'), 'utf8')
  const list = auth.match(/E2E_SEEN_FIRST_OPEN = \[([^\]]*)\]/)?.[1] ?? ''
  for (const id of SELF_OPENING) expect(list).toContain(`'${id}'`)
})

