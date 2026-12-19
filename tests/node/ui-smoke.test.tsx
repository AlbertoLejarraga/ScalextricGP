import { Slot } from '@radix-ui/react-slot'
import { Trophy } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import QRCode from 'react-qr-code'
import { expect, test } from 'vitest'
import { cn } from '@/lib/utils'

test('React QR Code renders an SVG grid for a competition URL', () => {
    const markup = renderToStaticMarkup(
        <QRCode value="https://example.test/competition/example/live" size={96} />,
    )

    expect(markup).toMatch(/^<svg\b/)
    expect(markup).toMatch(/\bwidth="96"/)
    expect(markup).toMatch(/\bviewBox="0 0 \d+ \d+"/)
    expect(markup).toMatch(/<path\b[^>]*\bd="M[^"]+"/)
})

test('Lucide renders a Trophy SVG with the given accessibility label', () => {
    const markup = renderToStaticMarkup(<Trophy aria-label="Winner" />)

    expect(markup).toMatch(/^<svg\b[^>]*\baria-label="Winner"/)
    expect(markup).toMatch(/<path\b[^>]*\bd="[^"]+"/)
})

test('Radix Slot forwards props and merged Tailwind classes to its child', () => {
    const className = cn('inline-flex px-2', { 'px-4': true, hidden: false })
    expect(className).toBe('inline-flex px-4')

    const markup = renderToStaticMarkup(
        <Slot className={className} aria-label="Open">
            <button type="button">Open</button>
        </Slot>,
    )

    expect(markup).toMatch(/^<button\b[^>]*\baria-label="Open"/)
    expect(markup).toMatch(/\bclass="inline-flex px-4"/)
    expect(markup).toMatch(/>Open<\/button>$/)
})
