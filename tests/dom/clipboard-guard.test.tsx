import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ClipboardGuard } from '@/components/ClipboardGuard'

test('prevents copy and cut but lets users paste into editable fields', () => {
    render(
        <>
            <ClipboardGuard />
            <p>Race standings</p>
            <input aria-label="Driver name" />
        </>,
    )

    const text = screen.getByText('Race standings')
    const field = screen.getByRole('textbox', { name: 'Driver name' })
    expect(fireEvent.copy(text)).toBe(false)
    expect(fireEvent.copy(field)).toBe(false)
    expect(fireEvent.cut(field)).toBe(false)
    expect(fireEvent.paste(field)).toBe(true)
})

test('removes its clipboard listeners on unmount', () => {
    const { unmount } = render(<ClipboardGuard />)
    unmount()

    expect(fireEvent.copy(document.body)).toBe(true)
    expect(fireEvent.cut(document.body)).toBe(true)
})
