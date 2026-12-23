import { sessionMatchesStoredId } from '@/store/session'
import type { SessionInfo } from '@/types/hermes'

import { routeSessionId, sessionRouteOwner } from '../routes'

export interface SessionRouteOwner {
  connectionId: string
  profile: string
}

interface ActiveTranscriptState {
  activeRuntimeId: null | string
  contextSwitching: boolean
  messagesEmpty: boolean
  transcriptStoredSessionId: null | string
}

/**
 * The owner the URL names for the primary session it is showing, when the
 * route names that exact stored session. This is the one display-owner source
 * that exists before any list row or resume hint: opening another profile's
 * chat navigates to `/<stored>?profile=<owner>` while the ambient gateway
 * profile stays put, so the composer must read the owner from the route.
 */
export function routeOwnerForPrimarySession(
  isPrimary: boolean,
  storedSessionId: null | string,
  location: { pathname: string; search: string }
): SessionRouteOwner | undefined {
  if (!isPrimary || !storedSessionId || routeSessionId(location.pathname) !== storedSessionId) {
    return undefined
  }

  return sessionRouteOwner(location.search) ?? undefined
}

/**
 * Whether the route points at a different conversation than the selected view.
 *
 * Auto-compression rotates a conversation from its root id to a continuation
 * tip while the durable URL intentionally stays on the root. Those ids are
 * different strings but still the same conversation, so a loaded lineage row
 * must win over the raw comparison. An unknown route remains a mismatch: that
 * is the real navigation case where the old transcript/composer must hide
 * until resume finishes.
 */
/** Durable-patch marker.
 *
 *  The desktop updater greps the built renderer bundle for this string to tell
 *  a patched build from a stale one, so it must survive minification and stay
 *  referenced. Do not remove it without updating
 *  scripts/hermes-desktop-patches.py. */
export const ROUTE_MISMATCH_PATCH_MARKER = 'hermes.local.patch.route-mismatch.v1'

/** The route (and its transcript) that last rendered WITHOUT a loader. */
export interface SettledRoute {
  routeId: null | string
  transcriptStoredSessionId: null | string
}

/**
 * Whether the routed conversation's transcript is still settled and live.
 *
 * The loader can flip on for the session the user is ALREADY looking at: a
 * periodic sidebar / live-status refresh briefly drops the routed row from
 * the session list, or a hydrate swaps the transcript through an empty frame.
 * Both read as `loadingSession` for one render, and the centered session
 * loader then covers the conversation that is on screen.
 *
 * A transcript is settled when the route last rendered WITHOUT a loader, and
 * it is still live when the runtime is bound to the SAME transcript it
 * settled with. A navigation rebinds the runtime to another conversation, so
 * the identity check fails and the loader stays up: the old transcript must
 * hide until resume finishes.
 */
export function isSettledRouteTranscript({
  activeTranscript,
  routedSessionId,
  settledRoute
}: {
  activeTranscript?: ActiveTranscriptState
  routedSessionId: null | string
  settledRoute: SettledRoute | null
}): boolean {
  if (!settledRoute || !routedSessionId) {
    return false
  }

  // A profile / connection switch must drop the prior context.
  if (activeTranscript?.contextSwitching) {
    return false
  }

  // No live runtime means nothing is painted to retain.
  if (!activeTranscript?.activeRuntimeId) {
    return false
  }

  // The route itself must not have moved.
  if (settledRoute.routeId !== routedSessionId) {
    return false
  }

  // The live transcript must still be the transcript this route settled with.
  if (!settledRoute.transcriptStoredSessionId) {
    return false
  }

  return activeTranscript.transcriptStoredSessionId === settledRoute.transcriptStoredSessionId
}

/**
 * Whether the route currently reads as mismatched but the conversation on
 * screen is the routed one anyway, so the mismatch is transient.
 *
 * Same identity test as isSettledRouteTranscript: the route has not moved and
 * the live transcript is still the one this route settled with. A real
 * navigation rebinds the runtime, fails the identity test, and keeps the
 * transcript hidden until resume finishes.
 */
export function isTransientRouteMismatch({
  activeTranscript,
  routeSessionMismatch,
  routedSessionId,
  settledRoute
}: {
  activeTranscript?: ActiveTranscriptState
  routeSessionMismatch: boolean
  routedSessionId: null | string
  settledRoute: SettledRoute | null
}): boolean {
  if (!routeSessionMismatch) {
    return false
  }

  return isSettledRouteTranscript({ activeTranscript, routedSessionId, settledRoute })
}

export function isRouteSessionMismatch(
  routedSessionId: null | string,
  selectedSessionId: null | string,
  sessions: readonly Pick<SessionInfo, '_lineage_root_id' | 'id'>[],
  activeTranscript?: ActiveTranscriptState
): boolean {
  if (!routedSessionId) {
    return false
  }

  const matchesRoute = (storedSessionId: null | string) =>
    storedSessionId === routedSessionId ||
    Boolean(
      storedSessionId &&
      sessions.some(
        session => sessionMatchesStoredId(session, routedSessionId) && sessionMatchesStoredId(session, storedSessionId)
      )
    )

  // The selected view already owns the routed conversation: a profile or
  // connection switch must not blank it to the splash.
  if (matchesRoute(selectedSessionId)) {
    return false
  }

  // Only the transcript-retention fallback below must be denied while a
  // context switch is in flight; the prior context must not be retained.
  if (activeTranscript?.contextSwitching) {
    return true
  }

  return !(
    activeTranscript?.activeRuntimeId &&
    !activeTranscript.messagesEmpty &&
    matchesRoute(activeTranscript.transcriptStoredSessionId)
  )
}
