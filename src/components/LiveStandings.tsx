'use client'

import { ArrowLeftRight, Pause, Play } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const DWELL_MS = 5000
const FADE_MS = 200
const RESIZE_FALLBACK_MS = 325
const OPEN_DIALOG = '[aria-haspopup="dialog"][aria-expanded="true"]'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

type View = 'pilots' | 'teams'
type Phase = 'idle' | 'fade-out' | 'resize' | 'fade-in'

function otherView(view: View): View {
    return view === 'pilots' ? 'teams' : 'pilots'
}

export function LiveStandings({ pilots, teams }: { pilots: ReactNode; teams: ReactNode }) {
    const [view, setView] = useState<View>('pilots')
    const [phase, setPhase] = useState<Phase>('idle')
    const [paused, setPaused] = useState(false)
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)
    const [dialogOpen, setDialogOpen] = useState(false)
    const panelRef = useRef<HTMLDivElement>(null)
    const viewportRef = useRef<HTMLDivElement>(null)
    const contentRef = useRef<HTMLDivElement>(null)
    const waiting = phase === 'idle' && (paused || hovered || focused || dialogOpen)

    useEffect(() => {
        const panel = panelRef.current
        if (!panel) return

        const motionPreference = window.matchMedia(REDUCED_MOTION)
        const handleMotionChange = (event: MediaQueryListEvent) => {
            if (event.matches) setPhase('idle')
        }
        const observer = new MutationObserver(() => {
            const open = !!panel.querySelector(OPEN_DIALOG)
            setDialogOpen(open)
            if (open) setPhase(current => current === 'fade-out' ? 'idle' : current)
        })
        observer.observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded'] })
        motionPreference.addEventListener('change', handleMotionChange)
        return () => {
            observer.disconnect()
            motionPreference.removeEventListener('change', handleMotionChange)
        }
    }, [])

    useEffect(() => {
        if (waiting || phase === 'resize') return

        const timer = window.setTimeout(() => {
            if (phase === 'fade-in') {
                setPhase('idle')
                return
            }

            const panel = panelRef.current
            const viewport = viewportRef.current
            if (!panel || !viewport) return
            const hasFocus = panel.contains(document.activeElement)
            const hasDialog = !!panel.querySelector(OPEN_DIALOG)
            const hasPointer = window.matchMedia('(hover: hover) and (not (any-pointer: coarse))').matches &&
                panel.matches(':hover')
            if (hasFocus || hasDialog || hasPointer) {
                if (hasFocus) setFocused(true)
                if (hasDialog) setDialogOpen(true)
                if (hasPointer) setHovered(true)
                setPhase('idle')
                return
            }

            if (window.matchMedia(REDUCED_MOTION).matches) {
                setView(otherView)
                setPhase('idle')
            } else if (phase === 'idle') {
                setPhase('fade-out')
            } else {
                viewport.style.height = `${viewport.getBoundingClientRect().height}px`
                setView(otherView)
                setPhase('resize')
            }
        }, phase === 'idle' ? DWELL_MS : FADE_MS)

        return () => window.clearTimeout(timer)
    }, [phase, view, waiting])

    useLayoutEffect(() => {
        if (phase !== 'resize') return
        const viewport = viewportRef.current
        const content = contentRef.current
        if (!viewport || !content) return

        let targetHeight: number | undefined
        let fallback: number | undefined
        const finish = () => setPhase('fade-in')
        const resize = () => {
            const height = content.getBoundingClientRect().height
            if (targetHeight === height) return
            const heightChanged = viewport.getBoundingClientRect().height !== height
            window.clearTimeout(fallback)
            targetHeight = height
            viewport.style.height = `${height}px`
            fallback = window.setTimeout(finish, heightChanged ? RESIZE_FALLBACK_MS : 0)
        }
        const handleTransitionEnd = (event: TransitionEvent) => {
            if (event.target === viewport && event.propertyName === 'height') finish()
        }

        resize()
        viewport.addEventListener('transitionend', handleTransitionEnd)
        const observer = new ResizeObserver(resize)
        observer.observe(content)
        return () => {
            observer.disconnect()
            viewport.removeEventListener('transitionend', handleTransitionEnd)
            window.clearTimeout(fallback)
            viewport.style.removeProperty('height')
        }
    }, [phase])

    const interruptFadeOut = () => setPhase(current => current === 'fade-out' ? 'idle' : current)
    const resizing = phase === 'resize'
    const inactive = resizing || phase === 'fade-in'
    const pauseLabel = paused ? 'Reanudar rotación de clasificaciones' : 'Pausar rotación de clasificaciones'
    const switchLabel = view === 'pilots' ? 'Ver clasificación de escuderías' : 'Ver clasificación de pilotos'
    const controlClass = 'size-7 text-neutral-300 hover:bg-white/10 hover:text-white focus-visible:ring-purple-400'

    return (
        <Card
            ref={panelRef}
            role="region"
            aria-label="Clasificaciones de la carrera"
            className="min-w-0 bg-neutral-900 border-neutral-800"
            onPointerEnter={event => {
                if (event.pointerType === 'touch' || !event.currentTarget.contains(event.target as Node)) return
                setHovered(true)
                interruptFadeOut()
            }}
            onPointerLeave={() => setHovered(false)}
            onPointerCancel={() => setHovered(false)}
            onFocus={() => {
                setFocused(true)
                interruptFadeOut()
            }}
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
            }}
        >
            <div className="flex justify-end gap-1 px-3 pt-2">
                <Button type="button" variant="ghost" size="icon" className={controlClass}
                    aria-label={pauseLabel} title={pauseLabel}
                    onClick={() => {
                        setPaused(current => !current)
                        interruptFadeOut()
                    }}>
                    {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                </Button>
                <Button type="button" variant="ghost" size="icon" className={controlClass}
                    aria-label={switchLabel} title={switchLabel}
                    onClick={() => {
                        setView(otherView)
                        setPhase('idle')
                    }}>
                    <ArrowLeftRight aria-hidden="true" />
                </Button>
            </div>
            <div
                ref={viewportRef}
                className={resizing ? 'overflow-clip motion-safe:transition-[height] motion-safe:duration-[275ms] motion-safe:ease-in-out' : undefined}
            >
                <div
                    ref={contentRef}
                    inert={inactive}
                    aria-hidden={inactive || undefined}
                    className={`motion-safe:transition-opacity motion-safe:duration-200 ${phase === 'fade-out' || resizing ? 'opacity-0' : 'opacity-100'}`}
                >
                    {view === 'pilots' ? pilots : teams}
                </div>
            </div>
        </Card>
    )
}
