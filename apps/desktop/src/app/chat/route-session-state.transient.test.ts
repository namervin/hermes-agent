import { describe, expect, it } from 'vitest'

import { isSettledRouteTranscript, isTransientRouteMismatch } from './route-session-state'

describe('isSettledRouteTranscript', () => {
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

  it('is settled when the route has not moved and the live transcript is the settled one', () => {
    expect(isSettledRouteTranscript({ activeTranscript, routedSessionId: 'session-a', settledRoute })).toBe(true)
  })

  it('is not settled for a different route', () => {
    expect(isSettledRouteTranscript({ activeTranscript, routedSessionId: 'session-b', settledRoute })).toBe(false)
  })

  it('is not settled when the live transcript belongs to another conversation', () => {
    expect(
      isSettledRouteTranscript({
        activeTranscript: { ...activeTranscript, transcriptStoredSessionId: 'session-b' },
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('is not settled during a context switch', () => {
    expect(
      isSettledRouteTranscript({
        activeTranscript: { ...activeTranscript, contextSwitching: true },
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('is not settled with no live runtime', () => {
    expect(
      isSettledRouteTranscript({
        activeTranscript: { ...activeTranscript, activeRuntimeId: null },
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
  })

  it('is not settled when the route never settled', () => {
    expect(isSettledRouteTranscript({ activeTranscript, routedSessionId: 'session-a', settledRoute: null })).toBe(false)
  })
})

describe('isTransientRouteMismatch', () => {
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

  it('keeps a mismatch when there is none', () => {
    expect(
      isTransientRouteMismatch({
        activeTranscript,
        routeSessionMismatch: false,
        routedSessionId: 'session-a',
        settledRoute
      })
    ).toBe(false)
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
})
