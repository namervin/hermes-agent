import { describe, expect, it } from 'vitest'

import { isTransientRouteMismatch } from './route-session-state'

describe('isTransientRouteMismatch', () => {
  const sessions = [
    { id: 'session-a', _lineage_root_id: null },
    { id: 'session-b', _lineage_root_id: null }
  ]

  const activeTranscript = {
    activeRuntimeId: 'runtime-a',
    contextSwitching: false,
    messagesEmpty: false,
    transcriptStoredSessionId: 'session-a'
  }

  const settledRoute = { routeId: 'session-a', transcriptStoredSessionId: 'session-a' }

  it('treats a mismatch on the settled route as transient', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript,
        routeSessionMismatch: true,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(true)
  })

  it('keeps a mismatch on a different route', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript,
        routeSessionMismatch: true,
        routedSessionId: 'session-b',
        settledRoute
      })
    ).toBe(false)
  })

  it('keeps a mismatch when the live transcript is another conversation', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript: { ...activeTranscript, transcriptStoredSessionId: 'session-b' },
        routeSessionMismatch: true,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('keeps a mismatch during a context switch', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript: { ...activeTranscript, contextSwitching: true },
        routeSessionMismatch: true,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('keeps a mismatch with no live runtime', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript: { ...activeTranscript, activeRuntimeId: null },
        routeSessionMismatch: true,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('keeps a mismatch when the route never settled', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript,
        routeSessionMismatch: true,
        routedSessionId: 'session-a',
        settledRoute: null
      })
    ).toBe(false)
  })

  it('is not transient when there is no mismatch at all', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript,
        routeSessionMismatch: false,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })
})
