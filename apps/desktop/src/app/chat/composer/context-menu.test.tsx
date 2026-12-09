import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { RootTooltipProvider } from '@/components/ui/tooltip'

import { ContextMenu } from './context-menu'
import type { ChatBarState } from './types'

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

afterEach(() => {
  cleanup()
  delete window.document.documentElement.dataset.hermesDesktopHost

  for (const host of window.document.querySelectorAll('body > [data-browser-portal-host]')) {
    host.remove()
  }
})

const state = { tools: { enabled: true, label: 'Add context' } } as unknown as ChatBarState

async function openMenu(pointerType: 'mouse' | 'touch') {
  const onPickFiles = vi.fn()

  render(
    <RootTooltipProvider>
      <ContextMenu onInsertText={vi.fn()} onOpenUrlDialog={vi.fn()} onPickFiles={onPickFiles} state={state} />
    </RootTooltipProvider>
  )

  // Radix opens the menu on the trigger's pointerdown, touch included.
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Add context' }), { button: 0, pointerType })

  const row = await screen.findByRole('menuitem', { name: /files/i })

  // DismissableLayer registers its document pointerdown listener in a setTimeout(0).
  await new Promise(resolve => setTimeout(resolve, 10))

  return { onPickFiles, row }
}

// Native desktop portals into <body>; the Webapp portals into a fixed `[data-browser-portal-host]`.
describe.each([
  ['native Desktop', undefined],
  ['browser Webapp', 'browser']
])('composer + menu on %s', (_name, host) => {
  const setup = (pointerType: 'mouse' | 'touch') => {
    if (host) {
      window.document.documentElement.dataset.hermesDesktopHost = host
    }

    return openMenu(pointerType)
  }

  // iOS WebKit delivers the tap's pointerdown/pointerup on the row but never synthesizes the
  // `click` Radix selects on (pointerdown:click = 1:0, #150369). Nothing may be left unselectable.
  it('selects a row whose tap delivers pointerdown and pointerup but no click', async () => {
    const { onPickFiles, row } = await setup('touch')

    fireEvent.pointerDown(row, { button: 0, pointerType: 'touch' })
    fireEvent.pointerUp(row, { button: 0, pointerType: 'touch' })

    await waitFor(() => expect(onPickFiles).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it('selects a touch tap exactly once when the browser does synthesize the click', async () => {
    const { onPickFiles, row } = await setup('touch')

    fireEvent.pointerDown(row, { button: 0, pointerType: 'touch' })
    fireEvent.pointerUp(row, { button: 0, pointerType: 'touch' })
    fireEvent.click(row, { button: 0 })

    expect(onPickFiles).toHaveBeenCalledTimes(1)

    // The fallback timer must not fire a second select after the click already did.
    await new Promise(resolve => setTimeout(resolve, 700))
    expect(onPickFiles).toHaveBeenCalledTimes(1)
  })

  it('keeps the mouse path on the click alone', async () => {
    const { onPickFiles, row } = await setup('mouse')

    fireEvent.pointerDown(row, { button: 0, pointerType: 'mouse' })
    fireEvent.pointerUp(row, { button: 0, pointerType: 'mouse' })

    // A mouse press without a click is a drag-off, not a pick.
    await new Promise(resolve => setTimeout(resolve, 700))
    expect(onPickFiles).not.toHaveBeenCalled()

    fireEvent.click(row, { button: 0 })
    expect(onPickFiles).toHaveBeenCalledTimes(1)
  })

  it('drops the fallback when the touch is cancelled (a scroll, not a tap)', async () => {
    const { onPickFiles, row } = await setup('touch')

    fireEvent.pointerDown(row, { button: 0, pointerType: 'touch' })
    fireEvent.pointerCancel(row, { pointerType: 'touch' })

    await new Promise(resolve => setTimeout(resolve, 700))
    expect(onPickFiles).not.toHaveBeenCalled()
  })
})
