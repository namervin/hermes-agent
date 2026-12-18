import type { SessionInfo } from '@/hermes'
import { isMessagingSource } from '@/lib/session-source'
import type { AgentChatOrder } from '@/store/agent-sidebar-preferences'
import type { SidebarOrdering } from '@/store/layout'
import { normalizeProfileKey } from '@/store/profile'
import { type SessionDotState, sessionStatusBucket, type SessionStatusBucket, sessionStatusRank } from '@/store/session-dot-state'
import { sessionCostUsd } from '@/store/sidebar-archive'

import { orderAgentChats, type TurnActivity } from './agent-chat-order'

const activityOf = (row: SessionInfo): number => row.last_active ?? row.started_at ?? 0
/** Classic's `manual` ordering tracks Classic's flat-list drag ids; Redesign treats it as `updated`. */
export function effectivePortalOrdering(ordering: SidebarOrdering): SidebarOrdering {
  return ordering === 'manual' ? 'updated' : ordering
}

const STATUS_BUCKETS: Record<SessionStatusBucket, true> = {
  draft: true,
  idle: true,
  'needs-input': true,
  unread: true,
  working: true
}

/** Every bucket ticked narrows nothing, so it reads as no status filter at all (HADESK-792). */
export function narrowingStatusFilter(statusFilter: readonly SessionStatusBucket[]): readonly SessionStatusBucket[] {
  const ticked = new Set(statusFilter)

  return Object.keys(STATUS_BUCKETS).every(bucket => ticked.has(bucket as SessionStatusBucket)) ? [] : statusFilter
}

export function hasPortalSessionFilter(
  statusFilter: readonly SessionStatusBucket[],
  showArchived: boolean,
  hideMessaging = false,
  profileFilter: readonly string[] = []
): boolean {
  return narrowingStatusFilter(statusFilter).length > 0 || showArchived || hideMessaging || profileFilter.length > 0
}

export function isPortalFilterViewCustomized(
  statusFilter: readonly SessionStatusBucket[],
  showArchived: boolean,
  ordering: SidebarOrdering,
  hideMessaging = false,
  profileFilter: readonly string[] = []
): boolean {
  return (
    hasPortalSessionFilter(statusFilter, showArchived, hideMessaging, profileFilter) ||
    effectivePortalOrdering(ordering) !== 'updated'
  )
}
function effectiveDotState(
  row: SessionInfo,
  dotStates: Readonly<Record<string, SessionDotState>>
): SessionDotState | undefined {
  return dotStates[row.id] ?? (row.is_active ? 'working' : undefined)
}

/** Narrow sessions by selected status buckets and optional messaging-source exclusion. */
export function filterPortalSessions(
  rows: readonly SessionInfo[],
  statusFilter: readonly SessionStatusBucket[],
  dotStates: Readonly<Record<string, SessionDotState>>,
  hideMessaging = false
): SessionInfo[] {
  const buckets = narrowingStatusFilter(statusFilter)

  if (buckets.length === 0 && !hideMessaging) {
    return [...rows]
  }

  return rows.filter(row => {
    if (hideMessaging && isMessagingSource(row.source)) {
      return false
    }

    return buckets.length === 0 || buckets.includes(sessionStatusBucket(effectiveDotState(row, dotStates)))
  })
}

/** Narrow rows to the chosen agents.
 *
 * The shared `$sidebarProfileFilter` holds PROFILE NAMES (Classic's key space), so the
 * redesign narrows by the profile half of a row's agent identity: the profile its backend
 * serves, exactly what `sessionAgentKey` files the row under. A row without a profile of its
 * own belongs to `default` — the same key `sessionAgentKey` gives it — so it narrows with the
 * default agent rather than vanishing under every filter.
 *
 * Narrowing by name (not by machine) is what keeps one selection meaningful in BOTH shells:
 * Classic knows profiles by name only, and the same persisted names must select the same
 * rows here.
 */
export function filterPortalSessionsByProfile(
  rows: readonly SessionInfo[],
  profileFilter: readonly string[]
): SessionInfo[] {
  if (profileFilter.length === 0) {
    return [...rows]
  }

  return rows.filter(row => profileFilter.includes(normalizeProfileKey(row.profile)))
}

/** The agent names the filter offers: every profile a chat can be filed under — the roster's
 *  agents (by the profile they SERVE, the half of their identity a chat row carries), the
 *  gateway's own profile list, and the profiles of the chats already loaded. Without the
 *  loaded rows an agent whose profile the roster never named would have no selectable name,
 *  and its chats could never be singled out.
 */
export function portalProfileFilterNames(sources: {
  agents: readonly { profile: string; targetProfile?: string }[]
  profiles: readonly { name: string }[]
  sessions: readonly SessionInfo[]
}): string[] {
  const names = new Set<string>()

  for (const agent of sources.agents) {
    names.add(normalizeProfileKey(agent.targetProfile || agent.profile))
  }

  for (const profile of sources.profiles) {
    names.add(normalizeProfileKey(profile.name))
  }

  for (const session of sources.sessions) {
    names.add(normalizeProfileKey(session.profile))
  }

  return [...names].sort()
}

function sortKeyOf(
  ordering: SidebarOrdering,
  dotStates: Readonly<Record<string, SessionDotState>>
): null | ((row: SessionInfo) => number) {
  switch (ordering) {
    case 'cost':
      return row => -sessionCostUsd(row)

    case 'created':
      return row => -(row.started_at ?? 0)

    case 'status':
      return row => sessionStatusRank(effectiveDotState(row, dotStates))

    case 'tokens':
      return row => -((row.input_tokens ?? 0) + (row.output_tokens ?? 0))

    default:
      return null
  }
}

/** Order one agent's (or Pinned's) sessions by the active sort key; `updated`/`manual` preserve drag order.
 *  Unsent drafts (provisional "Untitled chat" rows) are not chats: they lead the list in arrival
 *  order under every sort key, so neither a drag arrangement nor a cost/status rank sinks them.
 *  Archived chats reach a list only through a search with the Archived filter off: search still
 *  finds them, but they trail every active match (HADESK-792). In the Archived view every row is
 *  archived, so the order there is the sort key's alone. */
export function sortPortalSessions(
  rows: readonly SessionInfo[],
  ordering: SidebarOrdering,
  dotStates: Readonly<Record<string, SessionDotState>>,
  manualOrder?: AgentChatOrder,
  turnActivity?: TurnActivity
): SessionInfo[] {
  const drafts = rows.filter(row => row.provisional)
  const chats = rows.filter(row => !row.provisional)
  const rank = sortKeyOf(ordering, dotStates)
  const sorted = rank
    ? chats.sort((a, b) => rank(a) - rank(b) || activityOf(b) - activityOf(a))
    : orderAgentChats(chats, manualOrder, turnActivity)

  return [...drafts, ...sorted.filter(row => !row.archived), ...sorted.filter(row => row.archived)]
}
