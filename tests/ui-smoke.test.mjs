import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Slot } from '@radix-ui/react-slot'
import { Trophy } from 'lucide-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import QRCode from 'react-qr-code'
import { cn } from '../src/lib/utils.ts'

test('React QR Code renders an SVG grid for a competition URL', () => {
    const markup = renderToStaticMarkup(createElement(QRCode, {
        value: 'https://example.test/competition/example/live',
        size: 96,
    }))

    assert.match(markup, /^<svg\b/)
    assert.match(markup, /\bwidth="96"/)
    assert.match(markup, /\bviewBox="0 0 \d+ \d+"/)
    assert.match(markup, /<path\b[^>]*\bd="M[^"]+"/)
})

test('Lucide renders a Trophy SVG with the given accessibility label', () => {
    const markup = renderToStaticMarkup(createElement(Trophy, { 'aria-label': 'Winner' }))

    assert.match(markup, /^<svg\b[^>]*\baria-label="Winner"/)
    assert.match(markup, /<path\b[^>]*\bd="[^"]+"/)
})

test('Radix Slot forwards props and merged Tailwind classes to its child', () => {
    const className = cn('inline-flex px-2', { 'px-4': true, hidden: false })
    assert.equal(className, 'inline-flex px-4')

    const markup = renderToStaticMarkup(createElement(Slot, { className, 'aria-label': 'Open' },
        createElement('button', { type: 'button' }, 'Open'),
    ))

    assert.match(markup, /^<button\b[^>]*\baria-label="Open"/)
    assert.match(markup, /\bclass="inline-flex px-4"/)
    assert.match(markup, />Open<\/button>$/)
})
