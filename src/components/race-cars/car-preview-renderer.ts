import {
    Box3, DirectionalLight, Group, HemisphereLight, Mesh, OrthographicCamera,
    Scene, Texture, Vector3, WebGLRenderer, type BufferGeometry, type Material,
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
export type CarPreviewMode = keyof typeof frames

function frameCar(model: Group) {
    const bounds = new Box3().setFromObject(model)
    const size = bounds.getSize(new Vector3())
    const length = Math.max(size.x, size.y, size.z)
    if (!(length > 0) || !Number.isFinite(length)) return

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
        if (!(object instanceof Mesh)) return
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
    status: (ready: boolean) => void
    motion?: ReturnType<typeof createWheelMotion>
    visible: boolean
    ready: boolean
    lastFrame?: number
    asset?: Asset
    unbindPointer?: () => void
}

type Load = {
    url: string
    targets: Set<Target>
    controller?: AbortController
    parsing?: boolean
    failed?: boolean
    asset?: Asset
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
    const loader = new GLTFLoader()
    let pending = 0
    let raf: number | undefined
    let cursor = 0
    let stopped = false
    let contextLost = false
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
        for (const entry of entries) {
            const target = targets.get(entry.target as HTMLCanvasElement)
            if (!target || target.visible === entry.isIntersecting) continue
            target.visible = entry.isIntersecting
            target.lastFrame = undefined
        }
        schedule()
    })

    function animates(target: Target) {
        return !!target.motion && !media?.matches
    }

    function needsFrame(target: Target) {
        return !!target.asset && target.visible && (!target.ready || animates(target))
    }

    function schedule() {
        if (!stopped && !contextLost && !document.hidden && Array.from(targets.values()).some(needsFrame)) {
            raf ??= requestAnimationFrame(draw)
        } else if (raf !== undefined) {
            cancelAnimationFrame(raf)
            raf = undefined
        }
    }

    function draw(time: number) {
        raf = undefined
        if (stopped || document.hidden) return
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

            try {
                const frame = frames[mode]
                const staticCopy = mode === 'row' && active.find(other =>
                    other !== target && other.mode === 'row' && other.ready && other.asset === asset,
                )
                ctx.clearRect(0, 0, frame.width, frame.height)
                if (staticCopy) {
                    ctx.drawImage(staticCopy.ctx.canvas, 0, 0)
                } else {
                    if (motion) asset.pivot.quaternion.copy(motion.advance(media?.matches ? 0 : Math.min(elapsed, 150) / 1000))
                    else asset.pivot.quaternion.identity()
                    scene.add(asset.pivot)
                    renderer.render(scene, asset.cameras[mode])
                    if (context.isContextLost()) {
                        contextUnavailable()
                        return
                    }
                    ctx.drawImage(renderer.domElement,
                        (width - frame.width) / 2, (height - frame.height) / 2, frame.width, frame.height,
                        0, 0, frame.width, frame.height)
                }
                target.lastFrame = time
                if (!target.ready) target.status(target.ready = true)
            } catch {
                if (context.isContextLost()) {
                    contextUnavailable()
                    return
                }
                target.asset = undefined
                target.status(target.ready = false)
            } finally {
                scene.remove(asset.pivot)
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
            if (target.ready) target.status(target.ready = false)
        })
        schedule()
    }

    function contextRestored() {
        contextLost = false
        schedule()
    }

    function stop() {
        if (stopped) return
        stopped = true
        schedule()
        media?.removeEventListener('change', motionChanged)
        document.removeEventListener('visibilitychange', visibilityChanged)
        renderer.domElement.removeEventListener('webglcontextlost', contextUnavailable)
        renderer.domElement.removeEventListener('webglcontextrestored', contextRestored)
        observer?.disconnect()
        loads.forEach(load => {
            load.controller?.abort()
            if (load.asset) disposeModel(load.asset.model)
            load.asset = undefined
            load.targets.clear()
        })
        loads.clear()
        targets.forEach(target => {
            target.unbindPointer?.()
            target.asset = undefined
            target.status(false)
        })
        targets.clear()
        renderer.dispose()
        renderer.forceContextLoss()
        if (host === api) host = undefined
    }

    async function fetchAsset(load: Load, controller: AbortController) {
        try {
            const url = new URL(load.url, document.baseURI)
            const response = await fetch(url, { signal: controller.signal })
            if (!response.ok) return
            const data = await response.arrayBuffer()
            if (controller.signal.aborted) return

            load.parsing = true
            const { scene: model } = await loader.parseAsync(data, new URL('.', url).href)
            try {
                if (stopped || !load.targets.size) return
                load.asset = frameCar(model)
            } finally {
                if (!load.asset) disposeModel(model)
            }
            load.targets.forEach(target => { target.asset = load.asset })
            schedule()
        } catch {
            // The icon remains visible when an asset cannot be fetched or decoded.
        } finally {
            load.controller = undefined
            load.parsing = false
            load.failed = !load.asset
            if (!load.targets.size && loads.get(load.url) === load) loads.delete(load.url)
            pending--
            pump()
        }
    }

    function pump() {
        if (stopped) return
        for (const load of loads.values()) {
            if (pending >= maxConcurrentLoads) break
            if (load.controller || load.asset || load.failed) continue
            const controller = new AbortController()
            load.controller = controller
            pending++
            void fetchAsset(load, controller)
        }
    }

    const api = {
        attach(url: string, ctx: CanvasRenderingContext2D, mode: CarPreviewMode, status: Target['status'], sector?: HTMLButtonElement) {
            const canvas = ctx.canvas
            const motion = mode === 'wheel' ? createWheelMotion() : undefined
            const target: Target = { ctx, mode, status, ready: false, visible: true, motion }
            targets.set(canvas, target)
            observer?.observe(canvas)

            const load: Load = loads.get(url) ?? { url, targets: new Set() }
            loads.set(url, load)
            load.targets.add(target)
            load.failed = false
            target.asset = load.asset
            pump()
            schedule()

            if (sector && motion) {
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
                const enter = (event: PointerEvent) => point(event, true)
                const move = (event: PointerEvent) => point(event, false)
                const leave = () => motion.leave()
                sector.addEventListener('pointerenter', enter)
                sector.addEventListener('pointermove', move)
                sector.addEventListener('pointerleave', leave)
                sector.addEventListener('pointercancel', leave)
                target.unbindPointer = () => {
                    sector.removeEventListener('pointerenter', enter)
                    sector.removeEventListener('pointermove', move)
                    sector.removeEventListener('pointerleave', leave)
                    sector.removeEventListener('pointercancel', leave)
                    target.unbindPointer = undefined
                }
            }

            return {
                dispose() {
                    if (targets.get(canvas) !== target) return
                    target.unbindPointer?.()
                    observer?.unobserve(canvas)
                    targets.delete(canvas)
                    load.targets.delete(target)
                    target.asset = undefined
                    if (!load.targets.size && loads.get(url) === load && (!load.parsing || load.asset)) {
                        load.controller?.abort()
                        if (load.asset) disposeModel(load.asset.model)
                        load.asset = undefined
                        loads.delete(url)
                    }
                    if (!targets.size) stop()
                    else schedule()
                },
            }
        },
    }

    media?.addEventListener('change', motionChanged)
    document.addEventListener('visibilitychange', visibilityChanged)
    renderer.domElement.addEventListener('webglcontextlost', contextUnavailable)
    renderer.domElement.addEventListener('webglcontextrestored', contextRestored)
    return api
}

let host: ReturnType<typeof createPreviewHost> | undefined
let unavailable = false

export function mountCarPreview(canvas: HTMLCanvasElement, modelUrl: string, mode: CarPreviewMode, status: Target['status'], sector?: HTMLButtonElement) {
    if (unavailable) return
    try {
        canvas.width = frames[mode].width
        canvas.height = frames[mode].height
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        if (!host) {
            const scratch = document.createElement('canvas')
            const context = scratch.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
            if (!context) {
                unavailable = true
                return
            }
            const renderer = new WebGLRenderer({ canvas: scratch, context, alpha: true })
            renderer.setSize(width, height, false)
            renderer.setClearColor(0x000000, 0)
            host = createPreviewHost(renderer)
        }
        return host.attach(modelUrl, ctx, mode, status, sector)
    } catch {
        unavailable = !host
    }
}
