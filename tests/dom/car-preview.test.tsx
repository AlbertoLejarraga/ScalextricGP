import { act, render, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { CarPreview } from '@/components/race-cars/CarPreview'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'

const { mountCarPreview } = vi.hoisted(() => ({ mountCarPreview: vi.fn() }))
vi.mock('@/components/race-cars/car-preview-renderer', () => ({ mountCarPreview }))

test('shows a painted row canvas without reattaching on rerender, and restores the icon if its replacement fails', async () => {
    const handle = { dispose: vi.fn() }
    let update!: (ready: boolean) => void
    mountCarPreview.mockImplementationOnce((_canvas, _url, _mode, status) => {
        update = status
        return handle
    }).mockReturnValueOnce(undefined)
    const [first, second] = CAR_CATALOG
    const { container, rerender } = render(<CarPreview car={first} className="preview" />)

    expect(container.querySelector('.lucide-car-front')).toBeInTheDocument()
    const canvas = container.querySelector('canvas')
    await waitFor(() => expect(mountCarPreview).toHaveBeenLastCalledWith(canvas, first.modelUrl, 'row', expect.any(Function), undefined))
    act(() => update(true))
    expect(canvas).toBeVisible()
    expect(container.querySelector('.lucide-car-front')).not.toBeInTheDocument()
    rerender(<CarPreview car={first} className="updated-preview" />)
    expect(mountCarPreview).toHaveBeenCalledOnce()

    rerender(<CarPreview car={second} className="preview" />)
    await waitFor(() => expect(mountCarPreview).toHaveBeenCalledTimes(2))
    expect(handle.dispose).toHaveBeenCalledOnce()
    expect(container.querySelector('.preview .lucide-car-front')).toBeInTheDocument()
    expect(container.querySelector('canvas')).not.toBeVisible()
})
