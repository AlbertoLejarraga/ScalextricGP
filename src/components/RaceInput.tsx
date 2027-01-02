'use client'

import {
    closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor,
    defaultDropAnimation, useSensor, useSensors,
    type CollisionDetection, type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CarFront, UserRound } from 'lucide-react'
import { useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { RaceParticipant, Player, Team, PlayerStats } from '@/types/database'
import { submitRaceResult } from '@/actions/race'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { CarPreview } from '@/components/race-cars/CarPreview'
import { CarWheel } from '@/components/race-cars/CarWheel'
import type { RaceCarInput } from '@/lib/race-cars/assignments'
import { getRaceCar, type RaceCar } from '@/lib/race-cars/catalog'
import { useRaceCars } from '@/lib/race-cars/use-race-cars'
import styles from './RaceInput.module.css'

type Participant = RaceParticipant & { player: Player; team: Team }

type RaceInputProps = {
    raceId: string
    competitionId?: string
    participants: Participant[]
    raceIndex: number
    playerStats?: PlayerStats[]
    previousRace?: RaceCarInput['previousRace']
}

const orderingHelp = 'Arrastra una fila para ordenar la llegada. Con el teclado, enfoca la posición, pulsa Espacio o Intro para levantar y soltar, usa las flechas arriba y abajo para mover y Escape para cancelar.'
const motionQuery = '(prefers-reduced-motion: reduce)'
const dropAnimation = { ...defaultDropAnimation, duration: 140, easing: 'ease-out' }
const collisionDetection: CollisionDetection = (args) => {
    const pointer = args.pointerCoordinates
    if (!pointer) return closestCenter(args)

    const hits = pointerWithin(args)
    if (hits.length) return hits

    const rows = [...args.droppableRects.values()]
        .filter(row => row.left <= pointer.x && pointer.x <= row.right)
    const top = Math.min(...rows.map(row => row.top))
    const bottom = Math.max(...rows.map(row => row.bottom))
    if (pointer.y < top || pointer.y > bottom) return []

    return closestCenter({
        ...args,
        collisionRect: {
            left: pointer.x, right: pointer.x, top: pointer.y, bottom: pointer.y, width: 0, height: 0,
        },
    })
}

function subscribeToMotion(onChange: () => void) {
    const preference = window.matchMedia(motionQuery)
    preference.addEventListener('change', onChange)
    return () => preference.removeEventListener('change', onChange)
}

function prefersReducedMotion() {
    return window.matchMedia(motionQuery).matches
}

function initialOrder(participants: Participant[]) {
    const ordered = participants.every(({ lane }) => Number.isFinite(lane))
        ? [...participants].sort((a, b) => a.lane! - b.lane!)
        : participants
    return ordered.map(({ player_id }) => player_id)
}

function moveDriver(order: string[], driverId: string, targetId: string) {
    const from = order.indexOf(driverId)
    const to = order.indexOf(targetId)
    return from < 0 || to < 0 || from === to ? order : arrayMove(order, from, to)
}

function linearChannel(channel: number) {
    const srgb = channel / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

function luminance([red, green, blue]: number[]) {
    return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue)
}

function contrastingNeutral(light: number) {
    return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? '#000' : '#fff'
}

function teamTint({ team }: Participant) {
    const candidate = team.color?.trim()
    const color = candidate && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(candidate) ? candidate : '#e2e8f0'
    const hex = color.length === 4 ? [...color.slice(1)].map(channel => channel.repeat(2)).join('') : color.slice(1)
    const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16))

    return {
        '--team-color': color,
        '--team-icon-color': contrastingNeutral(luminance(channels)),
    } as CSSProperties
}

function isRaceControl(target: EventTarget) {
    return target instanceof Element && target.closest('[data-race-control]') !== null
}

function DriverDetails({ participant, streak, car, openCar, carPickerOpen, disabled }: {
    participant: Participant
    streak: number
    car?: RaceCar
    openCar?: (trigger: HTMLButtonElement) => void
    carPickerOpen?: boolean
    disabled?: boolean
}) {
    const { player } = participant
    const preview = car
        ? <CarPreview car={car} className={styles.carPreview} />
        : <CarFront className={styles.car} />
    return (
        <>
            {openCar ? (
                <button
                    type="button"
                    className={`${styles.carBay} ${styles.carButton}`}
                    data-race-control
                    aria-label={`Coche de ${player.name}: ${car?.nickname ?? 'sin asignar'}`}
                    aria-haspopup="dialog"
                    aria-expanded={carPickerOpen}
                    title={car ? undefined : 'Elegir coche'}
                    disabled={disabled}
                    onClick={event => openCar(event.currentTarget)}
                >
                    {preview}
                </button>
            ) : <span className={styles.carBay} aria-hidden="true">{preview}</span>}
            <span className={styles.avatar}>
                {player.avatar_url
                    ? <img src={player.avatar_url} alt="" draggable={false} />
                    : <UserRound aria-hidden="true" />}
            </span>
            <span className={styles.name} title={player.name}>{player.name}</span>
            {streak >= 3 && (
                <span role="img" aria-label={`${streak} victorias seguidas`} title={`${streak} victorias seguidas`} className={styles.streak}>🔥</span>
            )}
        </>
    )
}

function BonusLabel({ fastest }: { fastest?: boolean }) {
    return fastest ? <><span>Vuelta</span> <span>rápida</span></> : <span>+1</span>
}

function SortableDriver({
    participant, place, streak, extraPoint, fastestLap, disabled, reducedMotion, onExtraPoint, onFastestLap,
    car, openCar, carPickerOpen,
}: {
    participant: Participant
    place: number
    streak: number
    extraPoint: boolean
    fastestLap: boolean
    disabled: boolean
    reducedMotion: boolean
    onExtraPoint: () => void
    onFastestLap: () => void
    car?: RaceCar
    openCar?: (trigger: HTMLButtonElement) => void
    carPickerOpen?: boolean
}) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: participant.player_id,
        disabled,
        transition: reducedMotion ? null : { duration: 140, easing: 'ease-out' },
        attributes: { roleDescription: 'posición para ordenar' },
    })
    const { name } = participant.player

    return (
        <li
            ref={setNodeRef}
            className={`${styles.row} ${isDragging ? styles.dragSource : ''}`}
            data-disabled={disabled || undefined}
            style={{ ...teamTint(participant), transform: CSS.Translate.toString(transform), transition }}
            onMouseDown={(event) => {
                if (event.button === 0 && !isRaceControl(event.target)) {
                    listeners?.onMouseDown?.(event)
                }
            }}
            onTouchStart={(event) => {
                if (!isRaceControl(event.target)) {
                    listeners?.onTouchStart?.(event)
                }
            }}
        >
            <button
                {...attributes}
                ref={setActivatorNodeRef}
                type="button"
                className={styles.position}
                aria-label={`Mover a ${name}, posición ${place}`}
                disabled={disabled}
                onKeyDown={(event) => listeners?.onKeyDown?.(event)}
            >
                <span>{place}º</span>
            </button>
            <DriverDetails participant={participant} streak={streak} car={car} openCar={openCar}
                carPickerOpen={carPickerOpen} disabled={disabled} />
            <button
                type="button"
                className={`${styles.bonus} ${styles.extra}`}
                data-race-control
                aria-label={`Punto extra (+1) para ${name}`}
                aria-pressed={extraPoint}
                disabled={disabled}
                onClick={onExtraPoint}
            >
                <BonusLabel />
            </button>
            <button
                type="button"
                className={`${styles.bonus} ${styles.fastest}`}
                data-race-control
                aria-label={`Vuelta rápida para ${name}`}
                aria-pressed={fastestLap}
                disabled={disabled}
                onClick={onFastestLap}
            >
                <BonusLabel fastest />
            </button>
        </li>
    )
}

function DraggedDriver({ participant, place, streak, extraPoint, fastestLap, car }: {
    participant: Participant
    place: number
    streak: number
    extraPoint: boolean
    fastestLap: boolean
    car?: RaceCar
}) {
    return (
        <div aria-hidden="true" className={`${styles.row} ${styles.dragPreview}`} style={teamTint(participant)}>
            <span className={styles.position}><span>{place}º</span></span>
            <DriverDetails participant={participant} streak={streak} car={car} />
            <span className={`${styles.bonus} ${styles.extra}`} data-selected={extraPoint}><BonusLabel /></span>
            <span className={`${styles.bonus} ${styles.fastest}`} data-selected={fastestLap}><BonusLabel fastest /></span>
        </div>
    )
}

function RaceResultForm({ raceId, competitionId, participants, raceIndex, playerStats = [], previousRace }: RaceInputProps) {
    const startingDrivers = useMemo(() => initialOrder(participants), [participants])
    const [order, setOrder] = useState(startingDrivers)
    const [extraPoints, setExtraPoints] = useState<Record<string, boolean>>({})
    const [fastestLapPlayer, setFastestLapPlayer] = useState<string | null>(null)
    const [drag, setDrag] = useState<{ driverId: string; targetId: string | null } | null>(null)
    const [carPickerId, setCarPickerId] = useState<string | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const submissionLocked = useRef(false)
    const carPickerTrigger = useRef<HTMLButtonElement>(null)
    const dndId = useId()
    const helpId = useId()
    const { assignments, selectCar } = useRaceCars({ competitionId, raceId, driverIds: startingDrivers, previousRace })
    const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, () => false)
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: reducedMotion ? 'auto' : 'smooth' }),
    )
    const roster = new Map(participants.map(participant => [participant.player_id, participant]))
    const orderedIds = [...new Set([...order, ...startingDrivers])].filter(id => roster.has(id))
    const projectedIds = drag?.targetId ? moveDriver(orderedIds, drag.driverId, drag.targetId) : orderedIds
    const activeDriver = drag ? roster.get(drag.driverId) : undefined
    const streaks = new Map(playerStats.map(stats => [stats.player_id, stats.current_streak ?? 0]))
    const carPickerDriver = carPickerId ? roster.get(carPickerId)?.player : undefined
    const assignedCar = (id: string) => getRaceCar(assignments[id] ?? '')
    const carOwners = new Map<string, string>()
    if (carPickerDriver) {
        for (const [id, carId] of Object.entries(assignments)) {
            const driver = roster.get(id)
            if (carId && driver) carOwners.set(carId, driver.player.name)
        }
    }

    const finishDrag = ({ active, over }: DragEndEvent) => {
        setDrag(null)
        if (over) setOrder(moveDriver(orderedIds, String(active.id), String(over.id)))
    }

    const handleSubmit = async () => {
        if (submissionLocked.current || drag || !orderedIds.length) return
        submissionLocked.current = true
        setSubmitting(true)
        setError(null)
        try {
            await submitRaceResult(raceId, orderedIds.map((playerId, index) => ({
                playerId,
                rank: index + 1,
                extraPoint: !!extraPoints[playerId],
                fastestLap: fastestLapPlayer === playerId,
            })))
        } catch (error) {
            submissionLocked.current = false
            setSubmitting(false)
            setError(error instanceof Error ? error.message : 'No se pudieron guardar los resultados.')
        }
    }

    const driverName = (id: string | number) => roster.get(String(id))?.player.name
    const position = (id: string | number) => orderedIds.indexOf(String(id)) + 1

    return (
        <Card className="min-w-0 border-blue-900/50 bg-neutral-900">
            <CardHeader className={`${styles.raceHeader} space-y-0`}>
                <div className={styles.liveBadge}>
                    <span aria-hidden="true" className={styles.liveLight} /> EN VIVO
                </div>
                <h2 className={styles.raceTitle}>CARRERA {raceIndex}</h2>
            </CardHeader>
            <CardContent className={styles.raceContent}>
                <p id={helpId} className="sr-only">{orderingHelp}</p>
                <DndContext
                    id={dndId}
                    sensors={sensors}
                    collisionDetection={collisionDetection}
                    accessibility={{
                        screenReaderInstructions: { draggable: orderingHelp },
                        announcements: {
                            onDragStart: ({ active }) => `${driverName(active.id)}, posición ${position(active.id)}. En movimiento.`,
                            onDragOver: ({ over }) => over ? `Posición ${position(over.id)}.` : 'Fuera de la lista.',
                            onDragEnd: ({ active, over }) => over
                                ? `${driverName(active.id)}, posición ${position(over.id)} confirmada.`
                                : 'Sin cambios en el orden.',
                            onDragCancel: () => 'Movimiento cancelado. Sin cambios en el orden.',
                        },
                    }}
                    onDragStart={({ active }) => setDrag({ driverId: String(active.id), targetId: String(active.id) })}
                    onDragOver={({ over }) => setDrag(current => current && { ...current, targetId: over ? String(over.id) : null })}
                    onDragEnd={finishDrag}
                    onDragCancel={() => setDrag(null)}
                >
                    <SortableContext items={orderedIds} strategy={verticalListSortingStrategy}>
                        <ol className={styles.rows} role="list" aria-label="Orden de llegada" aria-describedby={helpId}>
                            {orderedIds.map(id => (
                                <SortableDriver
                                    key={id}
                                    participant={roster.get(id)!}
                                    place={projectedIds.indexOf(id) + 1}
                                    streak={streaks.get(id) ?? 0}
                                    extraPoint={!!extraPoints[id]}
                                    fastestLap={fastestLapPlayer === id}
                                    disabled={submitting}
                                    reducedMotion={reducedMotion}
                                    car={assignedCar(id)}
                                    carPickerOpen={carPickerId === id}
                                    openCar={Object.hasOwn(assignments, id) ? trigger => {
                                        carPickerTrigger.current = trigger
                                        setCarPickerId(id)
                                    } : undefined}
                                    onExtraPoint={() => setExtraPoints(prev => ({ ...prev, [id]: !prev[id] }))}
                                    onFastestLap={() => setFastestLapPlayer(prev => prev === id ? null : id)}
                                />
                            ))}
                        </ol>
                    </SortableContext>
                    <DragOverlay className={styles.overlay} dropAnimation={reducedMotion ? null : dropAnimation}>
                        {activeDriver && (
                            <DraggedDriver
                                participant={activeDriver}
                                place={projectedIds.indexOf(activeDriver.player_id) + 1}
                                streak={streaks.get(activeDriver.player_id) ?? 0}
                                extraPoint={!!extraPoints[activeDriver.player_id]}
                                fastestLap={fastestLapPlayer === activeDriver.player_id}
                                car={assignedCar(activeDriver.player_id)}
                            />
                        )}
                    </DragOverlay>
                </DndContext>
                {carPickerDriver && carPickerId && (
                    <CarWheel
                        driver={{ name: carPickerDriver.name, avatar: carPickerDriver.avatar_url }}
                        currentCarId={assignments[carPickerId]}
                        owners={carOwners}
                        returnFocus={() => carPickerTrigger.current?.focus()}
                        onSelect={carId => {
                            selectCar(carPickerId, carId)
                            setCarPickerId(null)
                        }}
                        onDismiss={() => setCarPickerId(null)}
                    />
                )}
                {!orderedIds.length && <p className={styles.help}>No hay pilotos en esta carrera.</p>}
                {error && <p role="alert" className={styles.error}>{error}</p>}
                <Button
                    type="button"
                    className={styles.confirm}
                    onClick={handleSubmit}
                    disabled={submitting || !!drag || !orderedIds.length}
                >
                    {submitting ? 'GUARDANDO...' : 'CONFIRMAR RESULTADOS'}
                </Button>
            </CardContent>
        </Card>
    )
}

export function RaceInput(props: RaceInputProps) {
    return <RaceResultForm key={props.raceId} {...props} />
}
