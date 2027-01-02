'use client'

import Image from 'next/image'
import { Component, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { RaceCar } from '@/lib/race-cars/catalog'
import type { CarPreviewMode, CarPreviewStatus } from './car-preview-renderer'
import styles from './CarPreview.module.css'

const carOutline = 'M5 17h14a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2l-1.6-4a2 2 0 0 0-1.9-1H8.5a2 2 0 0 0-1.9 1L5 10a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2Zm0 0v2m14-2v2M5 10h14M7 14h.01M17 14h.01'
const fallbackIcon = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${carOutline}" stroke="#0f172a" stroke-width="4"/><path d="${carOutline}" stroke="#f8fafc" stroke-width="2"/></svg>`,
)}`

type Props = {
    car: RaceCar
    className?: string
    mode?: CarPreviewMode
    pointerTarget?: RefObject<HTMLButtonElement | null>
    renderLabels?: (ready: boolean) => ReactNode
}

export function CarPreview(props: Props) {
    return <Preview key={`${props.car.modelUrl}:${props.mode}`} {...props} />
}

class CanvasBoundary extends Component<{ children: ReactNode; onError: () => void }> {
    state = { failed: false }

    static getDerivedStateFromError() { return { failed: true } }

    componentDidCatch() { this.props.onError() }

    render() { return this.state.failed ? null : this.props.children }
}

function Preview({ car, className, mode = 'row', pointerTarget, renderLabels }: Props) {
    const [status, setStatus] = useState<CarPreviewStatus>('loading')
    const ready = status === 'ready'
    return (
        <>
            <span data-preview-status={status} className={`${styles.frame} ${className ?? ''}`}>
                <CanvasBoundary onError={() => setStatus('error')}>
                    <PreviewCanvas modelUrl={car.modelUrl} mode={mode} pointerTarget={pointerTarget} status={status} onStatus={setStatus} />
                </CanvasBoundary>
                {!ready && (
                    <Image
                        unoptimized
                        loading="eager"
                        src={fallbackIcon}
                        alt={`${car.nickname}, ${car.model}`}
                        width={34}
                        height={34}
                        className={styles.fallback}
                    />
                )}
            </span>
            {renderLabels?.(ready)}
        </>
    )
}

function PreviewCanvas({ modelUrl, mode, pointerTarget, status, onStatus }: {
    modelUrl: string
    mode: CarPreviewMode
    pointerTarget: Props['pointerTarget']
    status: CarPreviewStatus
    onStatus: (status: CarPreviewStatus) => void
}) {
    const canvas = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const element = canvas.current
        if (!element) return
        let cancelled = false
        let dispose: (() => void) | undefined
        void import('./car-preview-renderer')
            .then(({ mountCarPreview }) => {
                if (cancelled) return
                dispose = mountCarPreview(element, modelUrl, mode, next => {
                    if (!cancelled) onStatus(next)
                }, pointerTarget?.current ?? undefined)?.dispose
            })
            .catch(() => {
                if (!cancelled) onStatus('error')
            })
        return () => {
            cancelled = true
            dispose?.()
        }
    }, [modelUrl, mode, pointerTarget, onStatus])

    return <canvas aria-hidden="true" ref={canvas} className={styles.canvas} style={{ visibility: status === 'ready' ? undefined : 'hidden' }} />
}
