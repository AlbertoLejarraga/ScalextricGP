'use client'

import { Content } from '@radix-ui/react-dialog'
import { UserRound } from 'lucide-react'
import { useId, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'
import { CarPreview } from './CarPreview'
import styles from './CarWheel.module.css'

const count = CAR_CATALOG.length
const step = (2 * Math.PI) / count
const outer = 0.488
const inner = 0.222

function point(angle: number, radius: number) {
    return [0.5 + Math.cos(angle) * radius, 0.5 + Math.sin(angle) * radius] as const
}

const sectors = CAR_CATALOG.map((car, index) => {
    const angle = -Math.PI / 2 + index * step
    const start = angle - step / 2 + 0.017
    const end = angle + step / 2 - 0.017
    const at = (bearing: number, radius: number) => point(bearing, radius).map(n => n.toFixed(5)).join(' ')
    const path = `M ${at(start, outer)} A ${outer} ${outer} 0 0 1 ${at(end, outer)} L ${at(end, inner)} A ${inner} ${inner} 0 0 0 ${at(start, inner)} Z`
    const [x, y] = point(angle, 0.355)
    return { car, path, labelPosition: { '--option-x': `${x * 100}%`, '--option-y': `${y * 100}%` } as CSSProperties }
})

function WheelChoice({ sector: { car, labelPosition }, clipId, selected, owner, register, onKeyDown, onClick }: {
    sector: typeof sectors[number]
    clipId: string
    selected: boolean
    owner?: string
    register: (element: HTMLButtonElement | null) => void
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
    onClick: () => void
}) {
    const pointerTarget = useRef<HTMLButtonElement>(null)
    return (
        <div className={styles.choice}>
            <button
                ref={element => { pointerTarget.current = element; register(element) }}
                type="button"
                aria-pressed={selected}
                aria-label={`${car.nickname}, ${car.model}${owner ? `. Intercambiar con ${owner}` : ''}`}
                title={owner ? `Intercambiar con ${owner}` : undefined}
                className={styles.sector}
                style={{ '--sector-clip': `url("#${clipId}")` } as CSSProperties}
                onKeyDown={onKeyDown}
                onClick={onClick}
            />
            <span className={styles.option} style={labelPosition}>
                <CarPreview
                    car={car}
                    className={styles.preview}
                    mode="wheel"
                    pointerTarget={pointerTarget}
                    renderLabels={ready => (
                        <>
                            <span aria-hidden="true" className={styles.nickname} style={{ visibility: ready ? undefined : 'hidden' }}>{car.nickname}</span>
                            <span aria-hidden="true" className={styles.model} style={{ visibility: ready ? undefined : 'hidden' }}>{car.model}</span>
                        </>
                    )}
                />
            </span>
        </div>
    )
}

type Props = {
    driver: { name: string; avatar?: string }
    currentCarId?: string | null
    owners: ReadonlyMap<string, string>
    returnFocus: () => void
    onSelect: (carId: string) => void
    onDismiss: () => void
}

export function CarWheel({ driver, currentCarId, owners, returnFocus, onSelect, onDismiss }: Props) {
    const wheelId = useId()
    const buttons = useRef<(HTMLButtonElement | null)[]>([])
    const currentIndex = sectors.findIndex(({ car }) => car.id === currentCarId)

    function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const offset = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
            : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1
                : 0
        if (!offset) return

        event.preventDefault()
        buttons.current[(index + offset + count) % count]?.focus()
    }

    return (
        <Dialog open onOpenChange={open => { if (!open) onDismiss() }}>
            <DialogPortal>
                <DialogOverlay className={styles.overlay} />
                <Content
                    className={styles.modal}
                    onOpenAutoFocus={event => {
                        event.preventDefault()
                        buttons.current[Math.max(currentIndex, 0)]?.focus()
                    }}
                    onCloseAutoFocus={event => {
                        event.preventDefault()
                        returnFocus()
                    }}
                >
                    <DialogTitle className="sr-only">Elegir coche para {driver.name}</DialogTitle>
                    <DialogDescription className="sr-only">
                        Elige un coche. Si está ocupado, intercambiarás los coches de los dos pilotos.
                    </DialogDescription>
                    <div className={styles.wheel}>
                        <svg aria-hidden="true" width="0" height="0" className={styles.definitions}>
                            <defs>
                                {sectors.map(({ car, path }, index) => (
                                    <clipPath key={car.id} id={`${wheelId}-${index}`} clipPathUnits="objectBoundingBox">
                                        <path d={path} />
                                    </clipPath>
                                ))}
                            </defs>
                        </svg>
                        <div className={styles.hub} aria-hidden="true">
                            <div className={styles.avatar}>
                                {driver.avatar
                                    ? <div className={styles.photo} style={{ backgroundImage: `url(${JSON.stringify(driver.avatar)})` }} />
                                    : <UserRound />}
                            </div>
                            <span className={styles.driver}>{driver.name}</span>
                        </div>
                        <div className={styles.choices}>
                            {sectors.map((sector, index) => (
                                <WheelChoice
                                    key={sector.car.id}
                                    sector={sector}
                                    clipId={`${wheelId}-${index}`}
                                    selected={index === currentIndex}
                                    owner={index !== currentIndex ? owners.get(sector.car.id) : undefined}
                                    register={element => { buttons.current[index] = element }}
                                    onKeyDown={event => moveFocus(event, index)}
                                    onClick={() => onSelect(sector.car.id)}
                                />
                            ))}
                        </div>
                    </div>
                </Content>
            </DialogPortal>
        </Dialog>
    )
}
