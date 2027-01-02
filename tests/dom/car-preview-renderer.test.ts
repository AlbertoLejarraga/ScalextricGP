import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, type OrthographicCamera, type Quaternion, type Scene } from 'three'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    parse: vi.fn(),
    render: vi.fn(),
    create: vi.fn(),
    dispose: vi.fn(),
    loseContext: vi.fn(),
    context: { isContextLost: vi.fn() },
    fetch: vi.fn(),
    drawImage: vi.fn(),
    clearRect: vi.fn(),
}))

vi.mock('three', async importOriginal => ({
    ...await importOriginal<typeof import('three')>(),
    WebGLRenderer: class {
        domElement: HTMLCanvasElement
        setSize = vi.fn()
        setClearColor = vi.fn()
        getContext = () => mocks.context
        render = mocks.render
        dispose = mocks.dispose
        forceContextLoss = mocks.loseContext
        constructor({ canvas }: { canvas: HTMLCanvasElement }) {
            this.domElement = canvas
            mocks.create(canvas)
        }
    },
}))

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
    GLTFLoader: class { parseAsync = mocks.parse },
}))

let callbacks: Map<number, FrameRequestCallback>
let draws: Quaternion[]
const matchMedia = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }

beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
    callbacks = new Map()
    draws = []
    let frameId = 0
    matchMedia.matches = false
    vi.stubGlobal('matchMedia', () => matchMedia)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { callbacks.set(++frameId, cb); return frameId })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    vi.stubGlobal('fetch', mocks.fetch)
    mocks.fetch.mockImplementation(async () => new Response(new ArrayBuffer(8)))
    mocks.parse.mockImplementation(async () => ({ scene: new Group().add(new Mesh(new BoxGeometry(4, 1, 2))) }))
    mocks.context.isContextLost.mockReturnValue(false)
    vi.spyOn(performance, 'now').mockReturnValue(0)
    mocks.render.mockImplementation((scene: Scene) => {
        draws.push(scene.children.find(object => object.type === 'Group')!.quaternion.clone())
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, type: string) {
        return type === '2d' ? { canvas: this, drawImage: mocks.drawImage, clearRect: mocks.clearRect } as unknown as CanvasRenderingContext2D
            : type === 'webgl2' ? mocks.context as unknown as WebGL2RenderingContext : null
    })
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

function tick(time: number) {
    const active = [...callbacks.values()]
    callbacks.clear()
    active.forEach(cb => cb(time))
}

function previewElements() {
    const sector = document.createElement('button')
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 100, 100))
    return { sector, canvas }
}

test('draws one level Z-axis profile per model, copies it to the drag overlay, and repaints on restore', async () => {
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const { canvas } = previewElements()
    const source = mountCarPreview(canvas, '/car.glb', 'row', vi.fn())!
    await vi.waitFor(() => expect(callbacks.size).toBe(1))
    tick(0)
    const camera: OrthographicCamera = mocks.render.mock.calls[0][1]
    expect(camera.position.toArray()).toEqual([0, 0, 3.2])
    expect(camera.quaternion.toArray()).toEqual([0, 0, 0, 1])
    expect(draws[0].toArray()).toEqual([0, 0, 0, 1])
    expect(callbacks.size).toBe(0)

    matchMedia.matches = true
    const motionChange = matchMedia.addEventListener.mock.calls[0][1]
    motionChange()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(callbacks.size).toBe(0)
    const shadow = mountCarPreview(previewElements().canvas, '/car.glb', 'row', vi.fn())!
    tick(60)
    expect(mocks.drawImage).toHaveBeenLastCalledWith(canvas, 0, 0)
    expect(draws).toHaveLength(1)
    expect(callbacks.size).toBe(0)

    const scratch = mocks.create.mock.calls[0][0] as HTMLCanvasElement
    scratch.dispatchEvent(new Event('webglcontextlost'))
    scratch.dispatchEvent(new Event('webglcontextrestored'))
    tick(120)
    expect(draws.map(draw => draw.toArray())).toEqual([[0, 0, 0, 1], [0, 0, 0, 1]])
    expect(callbacks.size).toBe(0)
    shadow.dispose()
    source.dispose()
})

test('shares the renderer and same in-flight GLB across row and wheel, releasing resources at the last detach', async () => {
    const bitmap = { close: vi.fn() }
    vi.stubGlobal('ImageBitmap', class {
        static [Symbol.hasInstance](instance: unknown) { return instance === bitmap }
    })
    const texture = new Texture(bitmap)
    const material = new MeshStandardMaterial({ map: texture })
    const geometry = new BoxGeometry(4, 1, 2)
    const model = new Group().add(new Mesh(geometry, material))
    const resources = [texture, material, geometry].map(resource => vi.spyOn(resource, 'dispose'))
    mocks.parse.mockResolvedValueOnce({ scene: model })
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const row = mountCarPreview(previewElements().canvas, '/car.glb', 'row', vi.fn())!
    const wheel = mountCarPreview(previewElements().canvas, '/car.glb', 'wheel', vi.fn())!
    await vi.waitFor(() => expect(callbacks.size).toBe(1))

    tick(0)
    tick(60)
    expect(mocks.fetch).toHaveBeenCalledOnce()
    expect(mocks.parse).toHaveBeenCalledOnce()
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(draws).toHaveLength(3)
    expect(mocks.drawImage).toHaveBeenCalledTimes(3)
    wheel.dispose()
    expect(callbacks.size).toBe(0)
    resources.forEach(spy => expect(spy).not.toHaveBeenCalled())

    row.dispose()
    resources.forEach(spy => expect(spy).toHaveBeenCalledOnce())
    expect(bitmap.close).toHaveBeenCalledOnce()
    expect(mocks.dispose).toHaveBeenCalledOnce()
    expect(mocks.loseContext).toHaveBeenCalledOnce()
    expect(matchMedia.removeEventListener).toHaveBeenCalledOnce()
})

test('uses one static copy per target in reduced motion and budgets the eight draws across frames', async () => {
    matchMedia.matches = true
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const targets = Array.from({ length: 8 }, () => {
        const status = vi.fn()
        const { sector, canvas } = previewElements()
        return { status, sector, handle: mountCarPreview(canvas, '/car.glb', 'wheel', status, sector)! }
    })
    await vi.waitFor(() => expect(callbacks.size).toBe(1))

    tick(0)
    expect(draws.length).toBeGreaterThan(0)
    expect(draws.length).toBeLessThanOrEqual(2)
    for (let i = 1; i <= 8; i++) tick(16 * i)
    expect(draws).toHaveLength(8)
    expect(draws.every(draw => draw.equals(draws[0]))).toBe(true)
    expect(callbacks.size).toBe(0)
    for (const { status, sector, handle } of targets) {
        expect(status).toHaveBeenCalledExactlyOnceWith(true)
        sector.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 }))
        handle.dispose()
    }
    expect(callbacks.size).toBe(0)
})

test('uses the unclipped preview center to steer only the pointed sector, with continued idle rotation', async () => {
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const first = previewElements()
    const second = previewElements()
    const preview = mountCarPreview(first.canvas, '/car.glb', 'wheel', vi.fn(), first.sector)!
    const other = mountCarPreview(second.canvas, '/car.glb', 'wheel', vi.fn(), second.sector)!
    await vi.waitFor(() => expect(callbacks.size).toBe(1))
    tick(0)

    const point = (type: string, clientX: number, clientY: number) =>
        first.sector.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerType: 'mouse' }))
    const difference = () => draws.at(-2)!.clone().multiply(draws.at(-1)!.clone().invert())
    point('pointerenter', 220, 150)
    tick(60)
    expect(difference().w).toBeCloseTo(1)
    expect(draws[1].angleTo(draws.at(-1)!)).toBeCloseTo(2 * Math.PI * 0.06 / 24)

    point('pointermove', 150, 100)
    tick(120)
    expect(difference().z).toBeGreaterThan(0.25)
    expect(draws[1].angleTo(draws.at(-1)!)).toBeCloseTo(2 * Math.PI * 0.12 / 24)

    const steered = draws.at(-2)!
    point('pointerleave', 150, 100)
    tick(180)
    expect(steered.angleTo(draws.at(-2)!)).toBeLessThan(0.5)
    expect(steered.angleTo(draws.at(-2)!)).toBeGreaterThan(0)
    preview.dispose()
    other.dispose()
})

test('does not request car files without WebGL', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce({} as CanvasRenderingContext2D).mockReturnValue(null)
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    expect(mountCarPreview(previewElements().canvas, '/car.glb', 'row', vi.fn())).toBeUndefined()
    expect(mocks.fetch).not.toHaveBeenCalled()
})

test('shows the fallback during WebGL context loss and repaints without fetching the car again after restoration', async () => {
    const geometry = new BoxGeometry()
    const disposed = vi.spyOn(geometry, 'dispose')
    mocks.parse.mockResolvedValueOnce({ scene: new Group().add(new Mesh(geometry)) })
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const status = vi.fn()
    const preview = mountCarPreview(previewElements().canvas, '/car.glb', 'wheel', status)!
    await vi.waitFor(() => expect(callbacks.size).toBe(1))
    tick(0)
    expect(status).toHaveBeenLastCalledWith(true)

    mocks.context.isContextLost.mockReturnValue(true)
    tick(60)
    expect(status).toHaveBeenLastCalledWith(false)
    expect(callbacks.size).toBe(0)
    expect(draws).toHaveLength(1)

    mocks.context.isContextLost.mockReturnValue(false)
    const scratch = mocks.create.mock.calls[0][0] as HTMLCanvasElement
    scratch.dispatchEvent(new Event('webglcontextrestored'))
    tick(120)
    expect(status).toHaveBeenLastCalledWith(true)
    expect(draws).toHaveLength(2)
    expect(mocks.fetch).toHaveBeenCalledOnce()

    preview.dispose()
    expect(disposed).toHaveBeenCalledOnce()
    expect(mocks.dispose).toHaveBeenCalledOnce()
})

test('aborts pending network work and discards a late decoded model on unmount', async () => {
    let decoded!: (result: { scene: Group }) => void
    mocks.parse.mockImplementationOnce(() => new Promise(resolve => { decoded = resolve }))
    mocks.fetch.mockImplementationOnce(() => new Promise(() => {}))
    const geometry = new BoxGeometry()
    const disposed = vi.spyOn(geometry, 'dispose')
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const status = vi.fn()
    const pending = mountCarPreview(previewElements().canvas, '/pending.glb', 'row', vi.fn())!
    const parsing = mountCarPreview(previewElements().canvas, '/decoding.glb', 'row', status)!
    await vi.waitFor(() => expect(decoded).toBeTypeOf('function'))
    pending.dispose()
    parsing.dispose()
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(true)
    decoded({ scene: new Group().add(new Mesh(geometry)) })

    await vi.waitFor(() => expect(disposed).toHaveBeenCalledOnce())
    expect(callbacks.size).toBe(0)
    expect(mocks.render).not.toHaveBeenCalled()
    expect(status).not.toHaveBeenCalled()
})

test('leaves the fallback on a failed model and updates all mounted previews on a successful retry', async () => {
    mocks.parse.mockRejectedValueOnce(new Error('Load failed'))
    const { mountCarPreview } = await import('@/components/race-cars/car-preview-renderer')
    const status = vi.fn()
    const preview = mountCarPreview(previewElements().canvas, '/broken.glb', 'row', status)!
    await vi.waitFor(() => expect(mocks.parse).toHaveBeenCalledOnce())
    expect(callbacks.size).toBe(0)
    expect(status).not.toHaveBeenCalled()

    const retryStatus = vi.fn()
    const retry = mountCarPreview(previewElements().canvas, '/broken.glb', 'row', retryStatus)!
    await vi.waitFor(() => expect(callbacks.size).toBe(1))
    tick(0)
    expect(status).toHaveBeenCalledExactlyOnceWith(true)
    expect(retryStatus).toHaveBeenCalledExactlyOnceWith(true)
    preview.dispose()
    expect(callbacks.size).toBe(0)
    retry.dispose()
})
