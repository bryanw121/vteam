import { clearScrollMemory, createRestoreSession, isShown, recallScroll, rememberScroll, restoreWhenReady } from '../utils/scrollMemory'

/** Runs queued "frames" one at a time, like requestAnimationFrame. */
function frames() {
  const queue: Array<() => void> = []
  return {
    nextFrame: (cb: () => void) => { queue.push(cb) },
    run(n = Infinity) {
      let ran = 0
      while (queue.length && ran < n) { queue.shift()!(); ran++ }
      return ran
    },
  }
}

describe('scroll memory', () => {
  beforeEach(() => clearScrollMemory())

  it('remembers an offset per key and forgets them all on clear', () => {
    rememberScroll('tab:profile:menu', 838)
    rememberScroll('tab:events', 2348)
    expect(recallScroll('tab:profile:menu')).toBe(838)
    expect(recallScroll('tab:events')).toBe(2348)
    expect(recallScroll('tab:clubs')).toBe(0)
    clearScrollMemory()
    expect(recallScroll('tab:events')).toBe(0)
  })

  it('never stores a negative offset (iOS rubber-band overscroll)', () => {
    rememberScroll('tab:clubs', -40)
    expect(recallScroll('tab:clubs')).toBe(0)
  })

  it('treats a node with no height (display:none ancestor) as hidden', () => {
    expect(isShown(null)).toBe(false)
    expect(isShown({ offsetHeight: 0 })).toBe(false)
    expect(isShown({ offsetHeight: 844 })).toBe(true)
  })
})

describe('restoreWhenReady', () => {
  it('waits until the target is ready, then applies the offset', () => {
    const f = frames()
    let ready = false
    let y = 0
    restoreWhenReady({ y: 838, ready: () => ready, apply: to => { y = to }, current: () => y, nextFrame: f.nextFrame })
    f.run(3)
    expect(y).toBe(0)
    ready = true
    f.run()
    expect(y).toBe(838)
  })

  it('retries while the content is too short and the browser clamps the offset', () => {
    const f = frames()
    let height = 300
    let y = 0
    const apply = jest.fn((to: number) => { y = Math.min(to, height) })
    restoreWhenReady({ y: 838, ready: () => true, apply, current: () => y, nextFrame: f.nextFrame })
    f.run(2)
    expect(y).toBe(300)
    height = 2000 // the rest of the screen laid out
    f.run()
    expect(y).toBe(838)
    expect(apply.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(f.run()).toBe(0) // stopped once it took
  })

  it('calls onDone once, when the offset took or the frames ran out', () => {
    const f = frames()
    let y = 0
    const done = jest.fn()
    restoreWhenReady({ y: 500, ready: () => true, apply: to => { y = to }, current: () => y, nextFrame: f.nextFrame, onDone: done })
    f.run()
    expect(done).toHaveBeenCalledTimes(1)

    const g = frames()
    const gaveUp = jest.fn()
    restoreWhenReady({ y: 500, ready: () => false, apply: () => {}, current: () => 0, frames: 3, nextFrame: g.nextFrame, onDone: gaveUp })
    g.run()
    expect(gaveUp).toHaveBeenCalledTimes(1)
  })

  it('gives up after the frame budget', () => {
    const f = frames()
    const apply = jest.fn()
    restoreWhenReady({ y: 500, ready: () => false, apply, current: () => 0, frames: 5, nextFrame: f.nextFrame })
    // Five tries: one right away, four on later frames.
    expect(f.run()).toBe(4)
    expect(apply).not.toHaveBeenCalled()
  })

  it('stops retrying and skips onDone when cancelled', () => {
    const f = frames()
    const apply = jest.fn()
    const done = jest.fn()
    const cancel = restoreWhenReady({ y: 500, ready: () => false, apply, current: () => 0, frames: 5, nextFrame: f.nextFrame, onDone: done })
    cancel()
    f.run()
    expect(apply).not.toHaveBeenCalled()
    expect(done).not.toHaveBeenCalled()
  })
})

describe('createRestoreSession (#413)', () => {
  beforeEach(() => clearScrollMemory())

  it('cancels an overlapping pass and keeps isRestoring true so clamped scroll events never overwrite the saved offset', () => {
    const key = 'event:1:details'
    rememberScroll(key, 128)
    const f = frames()
    const session = createRestoreSession(true)
    let maxScroll = 67 // 61 px short before fact chips render
    let scrollTop = 0
    const onScroll = (y: number) => {
      if (!session.isRestoring()) rememberScroll(key, y)
    }
    const apply = (to: number) => {
      scrollTop = Math.min(to, maxScroll)
      onScroll(scrollTop)
    }
    const done1 = jest.fn()
    const done2 = jest.fn()

    // Pass 1 starts while page is 61 px short and clamps to 67.
    session.start({ y: recallScroll(key), ready: () => true, apply, current: () => scrollTop, frames: 10, nextFrame: f.nextFrame, onDone: done1 })
    expect(scrollTop).toBe(67)
    expect(session.isRestoring()).toBe(true)
    expect(recallScroll(key)).toBe(128) // clamped 67 did not overwrite 128

    // Second "came back" layout starts Pass 2 while Pass 1 is still retrying.
    session.start({ y: recallScroll(key), ready: () => true, apply, current: () => scrollTop, frames: 10, nextFrame: f.nextFrame, onDone: done2 })
    expect(session.isRestoring()).toBe(true)

    // Page grows to full height; only Pass 2 finishes and restores 128.
    maxScroll = 144
    f.run()
    expect(scrollTop).toBe(128)
    expect(recallScroll(key)).toBe(128)
    expect(done1).not.toHaveBeenCalled()
    expect(done2).toHaveBeenCalledTimes(1)
    expect(session.isRestoring()).toBe(false)

    // User scrolling afterward is saved normally.
    onScroll(90)
    expect(recallScroll(key)).toBe(90)
  })
})
