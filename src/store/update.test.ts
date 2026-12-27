import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { currentUpdate, watchUpdates } from './update'

class Worker extends EventTarget {
  state = 'installing'
  become(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}
const setUp = (active: boolean) => {
  const registration = Object.assign(new EventTarget(), { installing: null as Worker | null, active: active ? new Worker() : null })
  const messages = new EventTarget()
  watchUpdates(registration as unknown as ServiceWorkerRegistration, messages as unknown as ServiceWorkerContainer)
  return {
    say: (data: unknown) => messages.dispatchEvent(new MessageEvent('message', { data })),
    find: () => {
      const worker = (registration.installing = new Worker())
      registration.dispatchEvent(new Event('updatefound'))
      return worker
    },
  }
}

describe('the notice about a new version', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('shows how far a slow update is, until it takes over', () => {
    const { find, say } = setUp(true)
    const worker = find()
    say({ type: 'update', done: 3, total: 200 })
    expect(currentUpdate()).toBeNull()
    vi.advanceTimersByTime(1500)
    expect(currentUpdate()).toEqual({ done: 3, total: 200 })
    say({ type: 'update', done: 80, total: 200 })
    say({ type: 'other' })
    expect(currentUpdate()).toEqual({ done: 80, total: 200 })
    worker.become('installed')
    expect(currentUpdate()).not.toBeNull()
    worker.become('activated')
    expect(currentUpdate()).toBeNull()
  })

  it('keeps quiet about quick updates, the first installation and one that failed', () => {
    const quick = setUp(true).find()
    quick.become('activated')
    vi.advanceTimersByTime(5000)
    expect(currentUpdate()).toBeNull()
    setUp(false).find()
    vi.advanceTimersByTime(5000)
    expect(currentUpdate()).toBeNull()
    const failed = setUp(true).find()
    vi.advanceTimersByTime(5000)
    expect(currentUpdate()).not.toBeNull()
    failed.become('redundant')
    expect(currentUpdate()).toBeNull()
  })
})
