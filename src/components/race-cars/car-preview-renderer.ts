import {
    Box3, DirectionalLight, Group, HemisphereLight, Line, LoadingManager, Mesh, OrthographicCamera,
    Points, Scene, Texture, Vector3, WebGLRenderer, type BufferGeometry, type Material,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createWheelMotion } from './car-preview-motion'

const width = 300
const height = 160
const frames = {
    row: { width, height: 108 },
    wheel: { width: height, height },
}
const motionQuery = '(prefers-reduced-motion: reduce)'
const frameInterval = 1000 / 24
const maxDrawsPerTick = 2
const drawBudgetMs = 7
const maxConcurrentLoads = 2
const loadTimeoutMs = 20_000
export type CarPreviewMode = keyof typeof frames
export type CarPreviewStatus = 'loading' | 'ready' | 'error'

function frameCar(model: Group) {
    let hasMesh = false
    model.traverseVisible(object => {
        if (!(object instanceof Mesh)) return
        const { geometry } = object
        const vertices = geometry.getAttribute('position')?.count ?? 0
        if (vertices >= 3 && Math.min(geometry.index?.count ?? vertices, geometry.drawRange.count) >= 3) hasMesh = true
    })
    if (!hasMesh) return

    const bounds = new Box3().setFromObject(model)
    const size = bounds.getSize(new Vector3())
    const length = Math.max(size.x, size.y, size.z)
    if (!(Math.max(size.x, size.y) > 0) || !Number.isFinite(length)) return

    const centered = new Group()
    centered.add(model)
    centered.scale.setScalar(1 / length)
    centered.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-1 / length)
    const pivot = new Group().add(centered)
    const half = size.multiplyScalar(0.5 / length)

    function cameraFor(mode: CarPreviewMode, horizontal: number, vertical: number) {
        const frame = frames[mode]
        const halfHeight = Math.max(vertical, horizontal * frame.height / frame.width) * 1.08
        const fullHeight = halfHeight * height / frame.height
        const fullWidth = fullHeight * width / height
        const camera = new OrthographicCamera(-fullWidth, fullWidth, fullHeight, -fullHeight, 0.1, 10)
        camera.position.z = 3.2
        return camera
    }

    const radius = half.length()
    const cameras = { row: cameraFor('row', half.x, half.y), wheel: cameraFor('wheel', radius, radius) }
    return { pivot, cameras, model }
}

function disposeModel(model: Group) {
    const geometries = new Set<BufferGeometry>()
    const materials = new Set<Material>()
    const textures = new Set<Texture>()
    const bitmaps = new Set<ImageBitmap>()
    model.traverse(object => {
        if (!(object instanceof Mesh || object instanceof Line || object instanceof Points)) return
        geometries.add(object.geometry)
        for (const material of [object.material].flat()) materials.add(material)
    })
    for (const material of materials) {
        for (const value of Object.values(material)) {
            if (value instanceof Texture) textures.add(value)
        }
        material.dispose()
    }
    for (const texture of textures) {
        if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) bitmaps.add(texture.image)
        texture.dispose()
    }
    bitmaps.forEach(bitmap => bitmap.close())
    geometries.forEach(geometry => geometry.dispose())
}

type Asset = NonNullable<ReturnType<typeof frameCar>>
type Target = {
    mode: CarPreviewMode
    ctx: CanvasRenderingContext2D
    status: (status: CarPreviewStatus) => void
    reported: CarPreviewStatus
    motion?: ReturnType<typeof createWheelMotion>
    visible: boolean
    ready: boolean
    failed?: boolean
    canvasLost?: boolean
    lastFrame?: number
    asset?: Asset
    unbindPointer?: () => void
    unbindCanvas?: () => void
}

type Load = {
    url: string
    targets: Set<Target>
    cancel?: () => void
    failed?: boolean
    asset?: Asset
}

function bestEffort(cleanup: () => void) {
    try { cleanup() } catch {}
}

function releaseRenderer(renderer: WebGLRenderer) {
    bestEffort(() => renderer.dispose())
    bestEffort(() => renderer.forceContextLoss())
}

function hasVisiblePixels(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const { data } = ctx.getImageData(0, 0, width, height)
    for (let alpha = 3; alpha < data.length; alpha += 4) {
        if (data[alpha] !== 0) return true
    }
    return false
}

function createPreviewHost(renderer: WebGLRenderer) {
    const scene = new Scene()
    const key = new DirectionalLight(0xfff1de, 2.5)
    key.position.set(2, 4, 3)
    const rim = new DirectionalLight(0xc0daff, 1.7)
    rim.position.set(-2, 2, -3)
    scene.add(new HemisphereLight(0xffffff, 0x7d8ca5, 2), key, rim)

    const context = renderer.getContext()
    const media = window.matchMedia?.(motionQuery)
    const targets = new Map<HTMLCanvasElement, Target>()
    const loads = new Map<string, Load>()
    let pending = 0
    let raf: number | undefined
    let cursor = 0
    let stopped = false
    let contextLost = context.isContextLost()
    let shaderFailed = false
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(guardHost((entries: IntersectionObserverEntry[]) => {
        for (const entry of entries) {
            const target = targets.get(entry.target as HTMLCanvasElement)
            if (!target || target.visible === entry.isIntersecting) continue
            target.visible = entry.isIntersecting
            target.lastFrame = undefined
        }
        schedule()
    }))

    function guardHost<Args extends unknown[]>(callback: (...args: Args) => void) {
        return (...args: Args) => {
            if (stopped) return
            try { callback(...args) } catch { stop(true) }
        }
    }

    function report(target: Target, status: CarPreviewStatus) {
        if (target.reported === status) return
        target.reported = status
        target.status(status)
    }

    function failTarget(target: Target) {
        target.failed = true
        target.ready = false
        report(target, 'error')
    }

    function discardAsset(asset: Asset) {
        const load = Array.from(loads.values()).find(candidate => candidate.asset === asset)
        if (!load) return
        load.asset = undefined
        load.failed = true
        load.targets.forEach(target => {
            target.asset = undefined
            target.ready = false
            target.lastFrame = undefined
            report(target, 'error')
        })
        bestEffort(() => disposeModel(asset.model))
    }

    function animates(target: Target) {
        return !!target.motion && !media?.matches
    }

    function needsFrame(target: Target) {
        return !!target.asset && !target.failed && !target.canvasLost && target.visible && (!target.ready || animates(target))
    }

    function schedule() {
        if (!stopped && !contextLost && !document.hidden && Array.from(targets.values()).some(needsFrame)) {
            raf ??= requestAnimationFrame(drawFrame)
        } else if (raf !== undefined) {
            cancelAnimationFrame(raf)
            raf = undefined
        }
    }

    function draw(time: number) {
        raf = undefined
        if (contextLost || document.hidden) return
        if (context.isContextLost()) {
            contextUnavailable()
            return
        }

        const active = Array.from(targets.values())
        const start = performance.now()
        let painted = 0
        for (let scanned = 0; scanned < active.length; scanned++) {
            const target = active[cursor++ % active.length]
            const { asset, ctx, lastFrame, mode, motion } = target
            if (!asset || !needsFrame(target)) continue
            const elapsed = lastFrame === undefined ? 0 : time - lastFrame
            if (target.ready && lastFrame !== undefined && elapsed < frameInterval) continue

            const frame = frames[mode]
            if (ctx.isContextLost?.()) {
                canvasUnavailable(target)
                continue
            }
            const staticCopy = mode === 'row' && active.find(other =>
                other !== target && other.mode === 'row' && other.ready && other.asset === asset && !other.ctx.isContextLost?.(),
            )
            let copied = false
            if (staticCopy) {
                bestEffort(() => {
                    ctx.clearRect(0, 0, frame.width, frame.height)
                    ctx.drawImage(staticCopy.ctx.canvas, 0, 0)
                    copied = hasVisiblePixels(ctx, frame.width, frame.height)
                })
            }
            if (!copied) {
                try {
                    if (motion) asset.pivot.quaternion.copy(motion.advance(media?.matches ? 0 : Math.min(elapsed, 150) / 1000))
                    else asset.pivot.quaternion.identity()
                } catch {
                    failTarget(target)
                    continue
                }
                shaderFailed = false
                try {
                    scene.add(asset.pivot)
                    renderer.render(scene, asset.cameras[mode])
                } catch (error) {
                    if (context.isContextLost()) {
                        contextUnavailable()
                        return
                    }
                    if (!shaderFailed) throw error
                } finally {
                    scene.remove(asset.pivot)
                }
                if (context.isContextLost()) {
                    contextUnavailable()
                    return
                }
                if (shaderFailed) {
                    discardAsset(asset)
                    if (++painted >= maxDrawsPerTick || performance.now() - start >= drawBudgetMs) break
                    continue
                }
            }
            if (contextLost || stopped) return

            try {
                if (!copied) {
                    ctx.clearRect(0, 0, frame.width, frame.height)
                    ctx.drawImage(renderer.domElement,
                        (width - frame.width) / 2, (height - frame.height) / 2, frame.width, frame.height,
                        0, 0, frame.width, frame.height)
                    if (!target.ready && !hasVisiblePixels(ctx, frame.width, frame.height)) {
                        throw new Error('Empty car preview')
                    }
                }
                target.lastFrame = time
                target.ready = true
                report(target, 'ready')
            } catch {
                if (context.isContextLost()) {
                    contextUnavailable()
                    return
                }
                if (ctx.isContextLost?.()) canvasUnavailable(target)
                else failTarget(target)
            }
            if (++painted >= maxDrawsPerTick || performance.now() - start >= drawBudgetMs) break
        }
        schedule()
    }

    function visibilityChanged() {
        targets.forEach(target => { target.lastFrame = undefined })
        schedule()
    }

    function motionChanged() {
        targets.forEach(target => {
            if (!target.motion) return
            target.lastFrame = undefined
            if (media?.matches) {
                target.ready = false
                target.motion.reset()
            }
        })
        schedule()
    }

    function contextUnavailable() {
        if (stopped || contextLost) return
        contextLost = true
        targets.forEach(target => {
            target.lastFrame = undefined
            target.ready = false
            report(target, 'error')
        })
        schedule()
    }

    function contextRestored() {
        if (context.isContextLost()) return
        contextLost = false
        shaderFailed = false
        schedule()
    }

    function canvasUnavailable(target: Target) {
        target.canvasLost = true
        target.ready = false
        target.lastFrame = undefined
        report(target, 'error')
    }

    function stop(failed = false, release = true) {
        if (stopped) return
        stopped = true
        if (host === api) host = undefined
        bestEffort(schedule)
        bestEffort(() => media?.removeEventListener('change', onMotionChange))
        bestEffort(() => document.removeEventListener('visibilitychange', onVisibilityChange))
        bestEffort(() => renderer.domElement.removeEventListener('webglcontextlost', onContextLoss))
        bestEffort(() => renderer.domElement.removeEventListener('webglcontextrestored', onContextRestore))
        bestEffort(() => observer?.disconnect())
        loads.forEach(load => {
            bestEffort(() => load.cancel?.())
            const asset = load.asset
            if (asset) bestEffort(() => disposeModel(asset.model))
            load.asset = undefined
            load.targets.clear()
        })
        loads.clear()
        targets.forEach(target => {
            bestEffort(() => target.unbindPointer?.())
            bestEffort(() => target.unbindCanvas?.())
            target.asset = undefined
            if (failed) bestEffort(() => report(target, 'error'))
        })
        targets.clear()
        if (release) releaseRenderer(renderer)
    }

    async function fetchAsset(load: Load) {
        const controller = new AbortController()
        let manager: LoadingManager | undefined
        let finished = false
        const timeout = window.setTimeout(cancel, loadTimeoutMs)
        load.cancel = cancel

        function finish() {
            if (finished) return
            finished = true
            window.clearTimeout(timeout)
            load.cancel = undefined
            load.failed = !load.asset
            if (load.failed) load.targets.forEach(target => bestEffort(() => report(target, 'error')))
            if (!load.targets.size && loads.get(load.url) === load) loads.delete(load.url)
            pending--
            pumpLoads()
        }

        function cancel() {
            bestEffort(() => controller.abort())
            bestEffort(() => manager?.abort())
            finish()
        }

        try {
            const url = new URL(load.url, document.baseURI)
            const response = await fetch(url, { signal: controller.signal })
            if (!response.ok) return
            const data = await response.arrayBuffer()
            if (controller.signal.aborted) return

            let subresourceFailed = false
            manager = new LoadingManager()
            manager.onError = () => { subresourceFailed = true }
            const { scene: model } = await new GLTFLoader(manager).parseAsync(data, new URL('.', url).href)
            let accepted = false
            try {
                if (subresourceFailed || controller.signal.aborted || stopped || !load.targets.size) return
                load.asset = frameCar(model)
                accepted = !!load.asset
            } finally {
                if (!accepted) disposeModel(model)
            }
            load.targets.forEach(target => { target.asset = load.asset })
            scheduleFrames()
        } catch {
            return
        } finally {
            finish()
        }
    }

    function pump() {
        if (stopped) return
        for (const load of loads.values()) {
            if (pending >= maxConcurrentLoads) break
            if (load.cancel || load.asset || load.failed) continue
            pending++
            void fetchAsset(load)
        }
    }

    const drawFrame = guardHost(draw)
    const scheduleFrames = guardHost(schedule)
    const pumpLoads = guardHost(pump)
    const onVisibilityChange = guardHost(visibilityChanged)
    const onMotionChange = guardHost(motionChanged)
    const onContextLoss = guardHost((event: Event) => {
        event.preventDefault()
        contextUnavailable()
    })
    const onContextRestore = guardHost(contextRestored)

    function bindCanvas(canvas: HTMLCanvasElement, target: Target) {
        const lost = guardHost(() => {
            canvasUnavailable(target)
            schedule()
        })
        const restored = guardHost(() => {
            target.canvasLost = false
            schedule()
        })
        target.unbindCanvas = () => {
            canvas.removeEventListener('contextlost', lost)
            canvas.removeEventListener('contextrestored', restored)
        }
        canvas.addEventListener('contextlost', lost)
        canvas.addEventListener('contextrestored', restored)
    }

    function bindPointer(sector: HTMLButtonElement, canvas: HTMLCanvasElement, target: Target, motion: NonNullable<Target['motion']>) {
        const point = (event: PointerEvent, start: boolean) => {
            if (event.pointerType === 'touch' || media?.matches) return
            const { left, top, width, height } = canvas.getBoundingClientRect()
            const radius = Math.min(width, height) * 0.45
            if (radius > 0) motion.point(
                (event.clientX - left - width / 2) / radius,
                (top + height / 2 - event.clientY) / radius,
                start,
            )
        }
        const pointer = <Args extends unknown[]>(callback: (...args: Args) => void) => guardHost((...args: Args) => {
            if (contextLost || target.failed || target.canvasLost) return
            try { callback(...args) } catch {
                failTarget(target)
                schedule()
            }
        })
        const enter = pointer((event: PointerEvent) => point(event, true))
        const move = pointer((event: PointerEvent) => point(event, false))
        const leave = pointer(() => motion.leave())
        target.unbindPointer = () => {
            sector.removeEventListener('pointerenter', enter)
            sector.removeEventListener('pointermove', move)
            sector.removeEventListener('pointerleave', leave)
            sector.removeEventListener('pointercancel', leave)
        }
        sector.addEventListener('pointerenter', enter)
        sector.addEventListener('pointermove', move)
        sector.addEventListener('pointerleave', leave)
        sector.addEventListener('pointercancel', leave)
    }

    const api = {
        attach(url: string, ctx: CanvasRenderingContext2D, mode: CarPreviewMode, status: Target['status'], sector?: HTMLButtonElement) {
            const canvas = ctx.canvas
            const motion = mode === 'wheel' ? createWheelMotion() : undefined
            const target: Target = { ctx, mode, status, reported: 'loading', ready: false, visible: true, motion }
            targets.set(canvas, target)
            const load: Load = loads.get(url) ?? { url, targets: new Set() }
            loads.set(url, load)
            load.targets.add(target)
            function dispose() {
                if (targets.get(canvas) !== target) return
                targets.delete(canvas)
                load.targets.delete(target)
                target.asset = undefined
                bestEffort(() => target.unbindPointer?.())
                bestEffort(() => target.unbindCanvas?.())
                bestEffort(() => observer?.unobserve(canvas))
                if (!load.targets.size && loads.get(url) === load) {
                    loads.delete(url)
                    load.cancel?.()
                    const asset = load.asset
                    if (asset) bestEffort(() => disposeModel(asset.model))
                    load.asset = undefined
                }
                if (!targets.size) stop()
                else scheduleFrames()
            }

            try {
                observer?.observe(canvas)
                bindCanvas(canvas, target)
                if (sector && motion) bindPointer(sector, canvas, target, motion)
                if (contextLost || load.failed) report(target, 'error')
                load.failed = false
                target.asset = load.asset
                pumpLoads()
                scheduleFrames()
                return { dispose }
            } catch (error) {
                dispose()
                throw error
            }
        },
    }

    try {
        renderer.debug.onShaderError = () => { shaderFailed = true }
        media?.addEventListener('change', onMotionChange)
        document.addEventListener('visibilitychange', onVisibilityChange)
        renderer.domElement.addEventListener('webglcontextlost', onContextLoss)
        renderer.domElement.addEventListener('webglcontextrestored', onContextRestore)
    } catch (error) {
        stop(true, false)
        throw error
    }
    return api
}

let host: ReturnType<typeof createPreviewHost> | undefined

export function mountCarPreview(canvas: HTMLCanvasElement, modelUrl: string, mode: CarPreviewMode, status: Target['status'], sector?: HTMLButtonElement) {
    try {
        canvas.width = frames[mode].width
        canvas.height = frames[mode].height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
            status('error')
            return
        }
        if (!host) {
            const scratch = document.createElement('canvas')
            const context = scratch.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
            if (!context) {
                status('error')
                return
            }
            let renderer: WebGLRenderer | undefined
            try {
                renderer = new WebGLRenderer({ canvas: scratch, context, alpha: true })
                renderer.setSize(width, height, false)
                renderer.setClearColor(0x000000, 0)
                host = createPreviewHost(renderer)
            } catch (error) {
                if (renderer) releaseRenderer(renderer)
                else bestEffort(() => context.getExtension('WEBGL_lose_context')?.loseContext())
                throw error
            }
        }
        return host.attach(modelUrl, ctx, mode, status, sector)
    } catch {
        status('error')
    }
}
