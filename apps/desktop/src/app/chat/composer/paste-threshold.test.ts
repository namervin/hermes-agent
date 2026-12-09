import { describe, expect, it } from 'vitest'

import {
  $pasteAttachmentThreshold,
  resolvePasteAttachmentThreshold,
  setPasteAttachmentThresholdFromConfig
} from './paste-threshold'

describe('large paste threshold from config', () => {
  it('falls back to the 3k default when config gives nothing usable', () => {
    expect(resolvePasteAttachmentThreshold(undefined)).toBe(3_000)
    expect(resolvePasteAttachmentThreshold(null)).toBe(3_000)
    expect(resolvePasteAttachmentThreshold('not a number')).toBe(3_000)
    expect(resolvePasteAttachmentThreshold(-1)).toBe(3_000)
    expect(resolvePasteAttachmentThreshold(Number.NaN)).toBe(3_000)
  })

  it('accepts a numeric threshold, including 0 to disable the attachment policy', () => {
    expect(resolvePasteAttachmentThreshold(0)).toBe(0)
    expect(resolvePasteAttachmentThreshold(10)).toBe(10)
    expect(resolvePasteAttachmentThreshold('2500')).toBe(2_500)
  })

  it('publishes the resolved value into the store', () => {
    setPasteAttachmentThresholdFromConfig(0)
    expect($pasteAttachmentThreshold.get()).toBe(0)

    setPasteAttachmentThresholdFromConfig(undefined)
    expect($pasteAttachmentThreshold.get()).toBe(3_000)
  })
})