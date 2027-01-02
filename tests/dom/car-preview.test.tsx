import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { CarPreview } from '@/components/race-cars/CarPreview'
import type { CarPreviewStatus } from '@/components/race-cars/car-preview-renderer'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'

const { mountCarPreview } = vi.hoisted(() => ({ mountCarPreview: vi.fn() }))
vi.mock('@/components/race-cars/car-preview-renderer', () => ({ mountCarPreview }))

beforeEach(() => mountCarPreview.mockReset())

test('shows a painted row canvas without reattaching on rerender, and restores the icon if its replacement fails', async () => {
    const handle = { dispose: vi.fn() }
    let update!: (status: CarPreviewStatus) => void
    mountCarPreview.mockImplementationOnce((_canvas, _url, _mode, status) => {
        update = status
        return handle
    }).mockImplementationOnce((_canvas, _url, _mode, status) => status('error'))
    const [first, second] = CAR_CATALOG
    const { container, rerender } = render(<CarPreview car={first} className="preview" />)

    expect(screen.getByAltText(`${first.nickname}, ${first.model}`)).toBeVisible()
    expect(container.querySelector('.preview')).toHaveAttribute('data-preview-status', 'loading')
    const canvas = container.querySelector('canvas')
    await waitFor(() => expect(mountCarPreview).toHaveBeenLastCalledWith(canvas, first.modelUrl, 'row', expect.any(Function), undefined))
    act(() => update('ready'))
    expect(canvas).toBeVisible()
    expect(screen.queryByAltText(`${first.nickname}, ${first.model}`)).not.toBeInTheDocument()
    rerender(<CarPreview car={first} className="updated-preview" />)
    expect(mountCarPreview).toHaveBeenCalledOnce()

    rerender(<CarPreview car={second} className="preview" />)
    await waitFor(() => expect(mountCarPreview).toHaveBeenCalledTimes(2))
    expect(handle.dispose).toHaveBeenCalledOnce()
    const icon = await screen.findByRole('img', { name: `${second.nickname}, ${second.model}` })
    expect(icon).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml,/))
    expect(icon.parentElement).toHaveAttribute('data-preview-status', 'error')
    expect(container.querySelector('canvas')).not.toBeVisible()
})
