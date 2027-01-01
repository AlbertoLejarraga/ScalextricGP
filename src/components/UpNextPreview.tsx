'use client'

import { RaceParticipant, Team, Player } from "@/types/database"
import { Card, CardHeader, CardContent } from "@/components/ui/card"
import { Clock, ChevronUp, ChevronDown } from 'lucide-react'
import { moveRaceOrder } from "@/actions/competition"
import { useEffect, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react"
import styles from "./UpNextPreview.module.css"

// Define enhanced type manually since generated types might be slightly off
type RaceDetails = {
    id: string
    order_index: number
    race_participants: (RaceParticipant & { player: Player, team: Team })[]
}

const visibleDrivers = 4
const tileTravelMs = 2600
const endDwellMs = 1400
const manualPauseMs = 1400

function autoScrollLineup(viewport: HTMLDivElement, race: HTMLElement) {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let visible = typeof IntersectionObserver === 'undefined'
    let hovered = !!window.matchMedia?.('(hover: hover)').matches && race.matches(':hover')
    let focused = race.contains(document.activeElement) && !!document.activeElement?.matches(':focus-visible')
    let activePointer: number | undefined
    let manualUntil = 0
    let dwellUntil: number | undefined
    let frame: number | undefined
    let timer: number | undefined
    let previousTime: number | undefined
    let direction = 1
    let applied = viewport.scrollLeft
    let position = applied
    let width = viewport.clientWidth
    let limit = viewport.scrollWidth - width

    function schedule() {
        if (frame !== undefined || timer !== undefined || !visible || document.hidden
            || reducedMotion?.matches || hovered || focused || activePointer !== undefined || limit <= 0) return
        const now = performance.now()
        dwellUntil ??= now + endDwellMs
        const delay = Math.max(dwellUntil, manualUntil) - now
        if (delay > 0) {
            timer = window.setTimeout(() => {
                timer = undefined
                schedule()
            }, Math.ceil(delay))
        } else {
            frame = requestAnimationFrame(advance)
        }
    }

    function stop() {
        if (frame !== undefined) cancelAnimationFrame(frame)
        if (timer !== undefined) window.clearTimeout(timer)
        frame = timer = previousTime = undefined
    }

    function refresh() {
        stop()
        schedule()
    }

    function pauseForInput() {
        manualUntil = performance.now() + manualPauseMs
        refresh()
    }

    function onScroll() {
        const current = viewport.scrollLeft
        if (current === applied) return
        applied = current
        position = Math.max(0, Math.min(limit, current))
        if (position === 0) direction = 1
        if (position === limit) direction = -1
        pauseForInput()
    }

    function advance(now: number) {
        frame = undefined
        if (viewport.scrollLeft !== applied) {
            onScroll()
            return
        }
        const elapsed = Math.min(now - (previousTime ?? now), 50)
        previousTime = now
        const distance = elapsed * width / (visibleDrivers * tileTravelMs)
        position = Math.max(0, Math.min(limit, position + direction * distance))
        viewport.scrollLeft = position
        applied = viewport.scrollLeft
        if (position === (direction === 1 ? limit : 0)) {
            direction *= -1
            dwellUntil = now + endDwellMs
            previousTime = undefined
        }
        schedule()
    }

    function onPointerEnter(event: PointerEvent) {
        if (event.pointerType === 'touch') return
        hovered = true
        refresh()
    }

    function onPointerLeave(event: PointerEvent) {
        if (event.pointerType === 'touch') return
        hovered = false
        refresh()
    }

    function onPointerEnd(event: PointerEvent) {
        if (event.pointerId !== activePointer) return
        activePointer = undefined
        window.removeEventListener('pointerup', onPointerEnd)
        window.removeEventListener('pointercancel', onPointerEnd)
        pauseForInput()
    }

    function onPointerDown(event: PointerEvent) {
        if (!event.isPrimary) return
        focused = false
        activePointer = event.pointerId
        window.addEventListener('pointerup', onPointerEnd)
        window.addEventListener('pointercancel', onPointerEnd)
        pauseForInput()
    }

    function onWheel(event: WheelEvent) {
        if (event.deltaX || event.shiftKey) pauseForInput()
    }

    function onFocusIn(event: FocusEvent) {
        focused = event.target instanceof Element && event.target.matches(':focus-visible')
        refresh()
    }

    function onFocusOut(event: FocusEvent) {
        if (event.relatedTarget instanceof Node && race.contains(event.relatedTarget)) return
        focused = false
        refresh()
    }

    function onKeyDown() {
        if (focused) return
        focused = true
        refresh()
    }

    function onResize() {
        width = viewport.clientWidth
        limit = viewport.scrollWidth - width
        onScroll()
        refresh()
    }

    const intersection = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio > 0
        refresh()
    }, { threshold: 0.01 })
    intersection?.observe(viewport)
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(onResize)
    resize?.observe(viewport)
    if (viewport.firstElementChild) resize?.observe(viewport.firstElementChild)

    viewport.addEventListener('scroll', onScroll, { passive: true })
    viewport.addEventListener('wheel', onWheel, { passive: true })
    race.addEventListener('pointerenter', onPointerEnter)
    race.addEventListener('pointerleave', onPointerLeave)
    race.addEventListener('pointerdown', onPointerDown, { passive: true })
    race.addEventListener('focusin', onFocusIn)
    race.addEventListener('focusout', onFocusOut)
    race.addEventListener('keydown', onKeyDown)
    document.addEventListener('visibilitychange', refresh)
    reducedMotion?.addEventListener('change', refresh)
    schedule()

    return () => {
        stop()
        intersection?.disconnect()
        resize?.disconnect()
        viewport.removeEventListener('scroll', onScroll)
        viewport.removeEventListener('wheel', onWheel)
        race.removeEventListener('pointerenter', onPointerEnter)
        race.removeEventListener('pointerleave', onPointerLeave)
        race.removeEventListener('pointerdown', onPointerDown)
        race.removeEventListener('focusin', onFocusIn)
        race.removeEventListener('focusout', onFocusOut)
        race.removeEventListener('keydown', onKeyDown)
        window.removeEventListener('pointerup', onPointerEnd)
        window.removeEventListener('pointercancel', onPointerEnd)
        document.removeEventListener('visibilitychange', refresh)
        reducedMotion?.removeEventListener('change', refresh)
    }
}

function RaceLineup({ participants, featured = false }: {
    participants: RaceDetails['race_participants']
    featured?: boolean
}) {
    const viewport = useRef<HTMLDivElement>(null)
    const overflows = participants.length > visibleDrivers

    useEffect(() => {
        const element = viewport.current
        if (overflows && element?.parentElement) return autoScrollLineup(element, element.parentElement)
    }, [overflows])

    return (
        <div
            ref={viewport}
            className={`${styles.lineup}${featured ? ` ${styles.featuredLineup}` : ''}${overflows ? ` ${styles.scrollingLineup}` : ''}`}
            tabIndex={overflows ? 0 : undefined}
            role={overflows ? 'region' : undefined}
            aria-label={overflows ? 'Pilotos de la carrera' : undefined}
        >
            <ul
                role="list"
                className={styles.lineupBand}
                style={overflows ? { '--driver-count': participants.length } as CSSProperties : undefined}
            >
                {participants.map(({ id, player: { avatar_url: avatar, name }, team }) => (
                    <li key={id} className={styles.driverTile} style={{ '--team-color': team.color } as CSSProperties}>
                        <div className={styles.driverSurface}>
                            {avatar && (
                                <img src={avatar} alt={name} loading="lazy" decoding="async" className={styles.driverAvatar} />
                            )}
                        </div>
                        <span
                            aria-hidden={avatar ? true : undefined}
                            className={avatar ? styles.driverName : `${styles.driverName} ${styles.fallbackName}`}
                        >
                            <span className={styles.driverLabel}>{name}</span>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

export function UpNextPreview({ 
    competitionId, 
    races,
    compact = false,
    roundAction,
}: { 
    competitionId: string, 
    races: RaceDetails[],
    compact?: boolean,
    roundAction?: ReactNode,
}) {
    const [isPending, startTransition] = useTransition()
    const [moveError, setMoveError] = useState<string | null>(null)

    const handleMove = (raceId: string, direction: 'up' | 'down') => {
        setMoveError(null)
        const fallback = 'No se pudo mover la carrera. Vuelve a intentarlo.'
        startTransition(async () => {
            try {
                const result = await moveRaceOrder(competitionId, raceId, direction)
                if (!result.success) setMoveError(result.error || fallback)
            } catch {
                setMoveError(fallback)
            }
        })
    }

    const nextOne = races[0]
    const later = races.slice(1)

    const queue = (
        <div className={compact ? `${styles.compact} space-y-2` : "space-y-4"}>
            {
                nextOne ? (
                    <section className="min-w-0">
                        <h3 className={`bg-blue-500/15 px-3 text-lg font-semibold leading-tight tracking-wide text-blue-400 ${compact ? "py-1" : "py-2"}`}>
                            A CONTINUACIÓN
                        </h3>
                        <RaceLineup key={nextOne.id} participants={nextOne.race_participants} featured />
                    </section>
                ) : (
                    <p className="py-2 text-xs italic text-neutral-400">No hay más carreras en cola</p>
                )
            }

            {
                later.length > 0 && (
                    <div className="space-y-1.5">
                        <h3 className="text-xs font-semibold text-neutral-100 uppercase tracking-wide flex items-center gap-1.5">
                            Partidas En Cola ({later.length})
                        </h3>
                        {moveError && <p role="alert" className="text-xs text-red-400">{moveError}</p>}
                        <ul role="list" aria-label="Partidas En Cola" className={`${compact ? "max-h-[140px]" : "max-h-[400px]"} overflow-x-hidden overflow-y-auto space-y-1.5 custom-scrollbar`}>
                            {later.map((race, idx) => (
                                <li key={race.id} className={styles.queuedRace}>
                                    <RaceLineup participants={race.race_participants} />
                                    <div className={styles.reorderControls}>
                                        <button
                                            type="button"
                                            aria-label={`Subir carrera ${race.order_index}`}
                                            onClick={() => handleMove(race.id, 'up')}
                                            disabled={isPending}
                                            className={styles.reorderButton}
                                        >
                                            <ChevronUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`Bajar carrera ${race.order_index}`}
                                            onClick={() => handleMove(race.id, 'down')}
                                            disabled={isPending || idx === later.length - 1}
                                            className={styles.reorderButton}
                                        >
                                            <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                )
            }
        </div>
    )

    return (
        <Card role="region" aria-label="Próximas carreras" className="min-w-0 border-neutral-800 bg-neutral-900">
            <CardHeader className="px-4 pb-2.5 pt-4">
                <h2 className="flex items-center gap-2 text-2xl font-semibold leading-tight uppercase tracking-wide text-blue-400">
                    <Clock aria-hidden="true" className="size-5 shrink-0" /> Próximas carreras
                </h2>
            </CardHeader>
            <CardContent className="px-3 pb-3">
                {queue}
                {roundAction}
            </CardContent>
        </Card>
    )
}
