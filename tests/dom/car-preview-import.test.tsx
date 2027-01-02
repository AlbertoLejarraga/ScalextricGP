import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { CarPreview } from '@/components/race-cars/CarPreview'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'

vi.mock('@/components/race-cars/car-preview-renderer', () => {
    throw new Error('Renderer chunk unavailable')
})

test('displays the inline fallback when the lazy renderer module cannot load', async () => {
    const car = CAR_CATALOG[0]
    const { container } = render(<CarPreview car={car} />)

    expect(await screen.findByAltText(`${car.nickname}, ${car.model}`)).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml,/))
    expect(container.querySelector('canvas')).not.toBeVisible()
})
