'use client'

import { CarFront } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { RaceCar } from '@/lib/race-cars/catalog'
import type { CarPreviewMode } from './car-preview-renderer'
import styles from './CarPreview.module.css'

type Props = {
    car: RaceCar
    className?: string
    mode?: CarPreviewMode
    pointerTarget?: RefObject<HTMLButtonElement | null>
}

export function CarPreview(props: Props) {
    return <Preview key={`${props.car.modelUrl}:${props.mode}`} {...props} />
}

function Preview({ car: { modelUrl }, className, mode = 'row', pointerTarget }: Props) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const [ready, setReady] = useState(false)

    useEffect(() => {
        const element = canvas.current
        if (!element) return
        let cancelled = false
        let dispose: (() => void) | undefined
        void import('./car-preview-renderer')
            .then(({ mountCarPreview }) => {
                if (!cancelled) dispose = mountCarPreview(element, modelUrl, mode, ready => {
                    if (!cancelled) setReady(ready)
                }, pointerTarget?.current ?? undefined)?.dispose
            })
            .catch(() => {})
        return () => {
            cancelled = true
            dispose?.()
        }
    }, [modelUrl, mode, pointerTarget])

    return (
        <span aria-hidden="true" className={`${styles.frame} ${className ?? ''}`}>
            <canvas ref={canvas} className={styles.canvas} style={{ visibility: ready ? undefined : 'hidden' }} />
            {!ready && <CarFront className={styles.fallback} />}
        </span>
    )
}
