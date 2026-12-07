import { sessionMatchesStoredId } from '@/store/session'
import type { SessionInfo } from '@/types/hermes'

interface ActiveTranscriptState {
  activeRuntimeId: null | string
  contextSwitching: boolean
  messagesEmpty: boolean
  transcriptStoredSessionId: null | string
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
 * Whether a route mismatch is a transient refresh of the route already on
 * screen rather than a real navigation to another conversation.
 *
 * A loader can flip on for the session the user is ALREADY looking at: a
 * periodic sidebar / live-status refresh briefly drops the routed row from
 * the session list, so the lineage lookup that ties the routed id to the
 * selected one fails for one render (#117375 fixed the composer for exactly
 * this). The strict retention fallback in isRouteSessionMismatch is denied
 * with it, the route reads as a mismatch, and the centered session loader
 * covers the transcript the user is reading.
 *
 * It is transient only when NOTHING about the route changed: the route id is
 * the one that last settled, the live transcript is still that route's own
 * transcript, and no context switch is in flight. A navigation rebinds the
 * runtime to another conversation, so the transcript identity check fails and
 * the mismatch stands — the old transcript must still hide until resume
 * finishes.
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
  if (!routeSessionMismatch || !settledRoute) {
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
  if (!routedSessionId || settledRoute.routeId !== routedSessionId) {
    return false
  }

  // The live transcript must still be the transcript this route settled with.
  // A navigation rebinds the runtime to another conversation, so this fails
  // and the mismatch stands.
  if (!settledRoute.transcriptStoredSessionId) {
    return false
  }

  return activeTranscript.transcriptStoredSessionId === settledRoute.transcriptStoredSessionId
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
