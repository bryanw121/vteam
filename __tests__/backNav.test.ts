import { canStepBackInHistory, rememberPushedId } from '../utils/backNav'

describe('canStepBackInHistory', () => {
  const pushed = new Set(['a:0:1', 'a:0:2'])

  it('steps back from an entry the app pushed (the page before is vteam’s)', () => {
    expect(canStepBackInHistory('a:0:2', pushed)).toBe(true)
  })

  it('never steps back from the entry a visit landed on (a link or a reload of the first page)', () => {
    expect(canStepBackInHistory('a:0:0', pushed)).toBe(false)
  })

  it('never steps back without an id (an entry another page made)', () => {
    expect(canStepBackInHistory(undefined, pushed)).toBe(false)
    expect(canStepBackInHistory(null, pushed)).toBe(false)
    expect(canStepBackInHistory(3, pushed)).toBe(false)
  })
})

describe('rememberPushedId', () => {
  it('adds an id once, newest last', () => {
    expect(rememberPushedId(['x', 'y'], 'x')).toEqual(['y', 'x'])
  })

  it('keeps only the newest ids', () => {
    expect(rememberPushedId(['a', 'b', 'c'], 'd', 3)).toEqual(['b', 'c', 'd'])
  })
})
