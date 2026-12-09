/**
 * `desktop.paste_attachment_threshold` - characters beyond which a plain-text
 * paste becomes a `.txt` attachment chip instead of inline text.
 *
 * 0 disables the policy: every paste stays inline as normal text, so the
 * content remains readable when scrolling back through a chat. Anything
 * missing or unusable falls back to the built-in default.
 */

import { atom } from 'nanostores'

import { LARGE_PASTE_ATTACHMENT_THRESHOLD } from './large-paste'

export function resolvePasteAttachmentThreshold(value: unknown): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value

  if (typeof n === 'number' && Number.isFinite(n) && n >= 0) {
    return Math.floor(n)
  }

  return LARGE_PASTE_ATTACHMENT_THRESHOLD
}

export const $pasteAttachmentThreshold = atom<number>(LARGE_PASTE_ATTACHMENT_THRESHOLD)

export function setPasteAttachmentThresholdFromConfig(value: unknown): void {
  $pasteAttachmentThreshold.set(resolvePasteAttachmentThreshold(value))
}
