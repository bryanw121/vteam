import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * #708: a host fills in New game, New club, Edit club and the tournament wizard the same way:
 * every field is a FormField card (components/ui/FormField.tsx), with its uppercase label.
 * Before, Create club labelled fields above outlined boxes (shared.label, Input), the wizard used
 * icon headings and its own labels, and the host form its own card. These files may not go back to
 * the old pieces; the UI consistency check's form-label rule checks the drawn result.
 */
const ROOT = join(__dirname, '..')
const FORMS = [
  'app/(app)/host.tsx',
  'app/(app)/club/create.tsx',
  'components/club/ClubEditForm.tsx',
  'components/ClubLocationField.tsx',
  'components/host/WhereSection.tsx',
  'components/host/WhenSection.tsx',
  'components/host/SurfaceSection.tsx',
  'components/host/NameSection.tsx',
  'components/tournament/create/BasicsStep.tsx',
  'components/tournament/create/FormatStep.tsx',
  'components/tournament/create/RegistrationStep.tsx',
  'components/tournament/create/RulesStep.tsx',
  'components/tournament/create/PreviewStep.tsx',
  'components/tournament/create/CreateBits.tsx',
]
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8')

describe('forms draw their fields with FormField (#708)', () => {
  it.each(FORMS)('%s uses no field label or input outside FormField', f => {
    const s = src(f)
    expect(s).not.toMatch(/shared\.label\b/)
    expect(s).not.toMatch(/<Input\b/)
    expect(s).not.toMatch(/textTransform: 'uppercase'/)
    expect(s).toMatch(/Form(Field|Header)|from '\.\/CreateBits'/)
  })

  it('the host form card and label exist once, as shared.formField*', () => {
    const styles = src('constants/styles.ts')
    expect(styles).toMatch(/\n  formField: \{/)
    expect(styles).toMatch(/\n  formFieldLabel: \{/)
    expect(styles).not.toMatch(/hostField(Card|Label|Input)/)
  })

  it('every form screen in the shots list is checked by the form-label rule', () => {
    const screens = src('scripts/shots/screens.mjs')
    for (const name of ['host-create', 'club-create', 'club-edit', 'tournament-create', 'tournament-edit']) {
      expect(screens).toMatch(new RegExp(`'${name}': \\{ form: true,`))
    }
  })
})
