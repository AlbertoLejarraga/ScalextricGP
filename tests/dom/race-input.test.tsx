import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { submitRaceResult } from '@/actions/race'
import { RaceInput } from '@/components/RaceInput'
import type { RaceWithParticipants, Team } from '@/types/database'

const { submitResult } = vi.hoisted(() => ({
    submitResult: vi.fn<typeof submitRaceResult>(),
}))

vi.mock('@/actions/race', () => ({ submitRaceResult: submitResult }))

const createdAt = '2026-01-01T00:00:00.000Z'
const raceId = 'race-1'
const team: Team = {
    id: 'team-red',
    competition_id: 'competition-1',
    name: 'Red',
    color: '#ff0000',
    slug: 'red',
    created_at: createdAt,
}

function participantsFor(id: string, names: string[]): RaceWithParticipants['participants'] {
    return names.map((name, index) => {
        const playerId = `driver-${index + 1}`
        const driverTeam = index % 2 === 0
            ? team
            : { ...team, id: 'team-blue', name: 'Blue', slug: 'blue', color: '#0000ff' }
        return {
            id: `${id}-${playerId}`,
            race_id: id,
            player_id: playerId,
            team_id: driverTeam.id,
            player: {
                id: playerId,
                team_id: driverTeam.id,
                name,
                number: String(index + 1),
                created_at: createdAt,
            },
            team: driverTeam,
        }
    })
}

const driverNames = ['Ada', 'Bea']

function driverControls(name: string) {
    const card = screen.getByText(name.toUpperCase()).closest('div:has([role="combobox"])')
    if (!(card instanceof HTMLElement)) throw new Error(`Missing controls for ${name}`)
    return within(card)
}

function extraPointButton(name: string) {
    return driverControls(name).getByRole('button', { name: 'Punto extra (+1)' })
}

async function selectRank(user: ReturnType<typeof userEvent.setup>, name: string, rank: number) {
    await user.click(driverControls(name).getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: `${rank}º LUGAR` }))
}

function confirmResults() {
    return screen.getByRole('button', { name: 'CONFIRMAR RESULTADOS' })
}

beforeEach(() => {
    submitResult.mockReset().mockResolvedValue({ success: true })
    vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
    vi.unstubAllGlobals()
})

test.each([false, true])('shows the driver name, car and result controls in order in wide mode %s', (isWideMode) => {
    const [ada, bea] = participantsFor(raceId, driverNames)
    render(
        <RaceInput
            raceId={raceId}
            raceIndex={1}
            participants={[
                { ...ada, player: { ...ada.player, avatar_url: '/ada.png', global_player_id: 'global-ada' } },
                bea,
            ]}
            playerStats={[{
                player_id: ada.player_id, player_name: ada.player.name, player_number: ada.player.number,
                team_id: ada.team_id, races_played: 10, total_points: 32, average_points: 3.2, best_rank: 1,
                wins: 7, current_streak: 3,
            }]}
            isWideMode={isWideMode}
        />,
    )

    const adaCard = driverControls('Ada')
    const photo = adaCard.getByRole('img', { name: 'Ada' })
    const media = photo.parentElement
    const car = media?.nextElementSibling
    const profile = adaCard.getByRole('link', { name: 'ADA' })
    const teamName = adaCard.getByText('Red')
    const bib = adaCard.getByText('1')
    const rank = adaCard.getByRole('combobox')
    const heading = screen.getByRole('heading', { name: 'CARRERA 1' })

    expect(screen.getByText('EN VIVO').compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.queryByText(/Introduce el orden de llegada|Asigna posición de llegada/)).not.toBeInTheDocument()
    expect(photo).toHaveAttribute('src', '/ada.png')
    expect(profile).toHaveAttribute('href', '/stats/global-ada')
    expect(profile).toHaveAttribute('target', '_blank')
    expect(teamName.parentElement).toBe(bib.parentElement)
    expect(media).toContainElement(teamName)
    expect(media).toContainElement(profile)
    expect(profile.parentElement).toHaveClass('text-center')
    expect(car).toHaveClass('lucide-car-front', isWideMode ? 'size-7' : 'size-9')
    expect(car).toHaveAttribute('aria-hidden', 'true')
    expect(media).not.toContainElement(rank)
    expect(car?.compareDocumentPosition(rank)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(rank.compareDocumentPosition(extraPointButton('Ada'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(extraPointButton('Ada').compareDocumentPosition(adaCard.getByText('Rápida'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(adaCard.getByTitle('¡3+ victorias seguidas!')).toBeVisible()
    expect(adaCard.queryByText('7')).not.toBeInTheDocument()
    expect(screen.queryByText(/pts/)).not.toBeInTheDocument()

    const beaCard = driverControls('Bea')
    const beaName = beaCard.getByText('BEA')
    const beaMedia = beaName.parentElement?.parentElement
    expect(beaCard.queryByRole('img')).not.toBeInTheDocument()
    expect(beaCard.queryByRole('link')).not.toBeInTheDocument()
    expect(beaMedia?.querySelector('svg.lucide-user-round')).toHaveAttribute('aria-hidden', 'true')
    expect(beaMedia?.nextElementSibling).toHaveClass('lucide-car-front')
    expect(beaCard.getAllByText('2')).toHaveLength(1)
})

test.each([6, 8])('keeps all %s drivers and their rank selectors in race order', (count) => {
    const names = Array.from({ length: count }, (_, index) => `Driver${index + 1}WithALongUnbrokenName`)
    const longTeam = 'TeamWithALongUnbrokenName'
    const participants = participantsFor(raceId, names).map((participant) => ({
        ...participant,
        team: { ...participant.team, name: longTeam },
    }))
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participants} />)

    expect(screen.getAllByRole('combobox')).toEqual(names.map(name => driverControls(name).getByRole('combobox')))
    expect(screen.getAllByText(longTeam)).toHaveLength(count)
})

test('submits unique ranks for all drivers with a toggled extra point and only the last fastest lap', async () => {
    const user = userEvent.setup()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, [...driverNames, 'Cora', 'Dani'])} />)

    await selectRank(user, 'Ada', 3)
    await selectRank(user, 'Bea', 1)
    await selectRank(user, 'Cora', 4)
    await selectRank(user, 'Dani', 2)

    expect(extraPointButton('Ada')).toHaveTextContent(/^\+1$/)
    await user.click(extraPointButton('Ada'))
    expect(extraPointButton('Ada')).toHaveAttribute('aria-pressed', 'true')
    await user.click(extraPointButton('Bea'))
    await user.click(extraPointButton('Bea'))
    expect(extraPointButton('Bea')).toHaveAttribute('aria-pressed', 'false')
    await user.click(driverControls('Ada').getByText('Rápida'))
    await user.click(driverControls('Bea').getByText('Rápida'))
    await user.click(confirmResults())

    expect(submitResult).toHaveBeenCalledExactlyOnceWith(raceId, [
        { playerId: 'driver-1', rank: 3, extraPoint: true, fastestLap: false },
        { playerId: 'driver-2', rank: 1, extraPoint: false, fastestLap: true },
        { playerId: 'driver-3', rank: 4, extraPoint: false, fastestLap: false },
        { playerId: 'driver-4', rank: 2, extraPoint: false, fastestLap: false },
    ])
    expect(alert).not.toHaveBeenCalled()
})

test.each([
    { entry: 'incomplete', secondRank: null, message: 'Por favor asigna una posición a todos los pilotos' },
    { entry: 'duplicate', secondRank: 1, message: 'Posiciones duplicadas' },
])('blocks $entry results and alerts the operator', async ({ secondRank, message }) => {
    const user = userEvent.setup()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await selectRank(user, 'Ada', 1)
    if (secondRank !== null) await selectRank(user, 'Bea', secondRank)
    await user.click(confirmResults())

    expect(alert).toHaveBeenCalledExactlyOnceWith(message)
    expect(submitResult).not.toHaveBeenCalled()
    expect(confirmResults()).toBeEnabled()
})

test('prevents a second submit while saving, alerts on rejection and lets the operator retry', async () => {
    const user = userEvent.setup()
    const firstSave = Promise.withResolvers<Awaited<ReturnType<typeof submitRaceResult>>>()
    submitResult.mockReturnValueOnce(firstSave.promise)
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await selectRank(user, 'Ada', 1)
    await selectRank(user, 'Bea', 2)
    await user.click(confirmResults())

    const saving = screen.getByRole('button', { name: 'GUARDANDO...' })
    expect(saving).toBeDisabled()
    await user.click(saving)
    expect(submitResult).toHaveBeenCalledTimes(1)

    await act(async () => firstSave.reject(new Error('Could not save result')))
    expect(alert).toHaveBeenCalledExactlyOnceWith('Could not save result')
    expect(confirmResults()).toBeEnabled()
    await user.click(confirmResults())

    expect(submitResult).toHaveBeenCalledTimes(2)
    expect(submitResult).toHaveBeenNthCalledWith(2, raceId, [
        { playerId: 'driver-1', rank: 1, extraPoint: false, fastestLap: false },
        { playerId: 'driver-2', rank: 2, extraPoint: false, fastestLap: false },
    ])
})

test('resets ranks, bonuses and saving when the same drivers move to a new race', async () => {
    const user = userEvent.setup()
    const firstSave = Promise.withResolvers<Awaited<ReturnType<typeof submitRaceResult>>>()
    submitResult.mockReturnValueOnce(firstSave.promise)
    const { rerender } = render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await selectRank(user, 'Ada', 1)
    await selectRank(user, 'Bea', 2)
    await user.click(extraPointButton('Ada'))
    await user.click(driverControls('Bea').getByText('Rápida'))
    await user.click(confirmResults())
    expect(screen.getByRole('button', { name: 'GUARDANDO...' })).toBeDisabled()
    expect(submitResult).toHaveBeenCalledExactlyOnceWith(raceId, [
        { playerId: 'driver-1', rank: 1, extraPoint: true, fastestLap: false },
        { playerId: 'driver-2', rank: 2, extraPoint: false, fastestLap: true },
    ])

    rerender(<RaceInput raceId="race-2" raceIndex={2} participants={participantsFor('race-2', driverNames)} />)

    expect(confirmResults()).toBeEnabled()
    for (const name of driverNames) {
        expect(driverControls(name).getByRole('combobox')).toHaveTextContent('POSICIÓN')
        expect(extraPointButton(name)).toHaveAttribute('aria-pressed', 'false')
    }

    await act(async () => firstSave.resolve({ success: true }))
    await selectRank(user, 'Ada', 2)
    await selectRank(user, 'Bea', 1)
    await user.click(confirmResults())
    expect(submitResult).toHaveBeenCalledTimes(2)
    expect(submitResult).toHaveBeenNthCalledWith(2, 'race-2', [
        { playerId: 'driver-1', rank: 2, extraPoint: false, fastestLap: false },
        { playerId: 'driver-2', rank: 1, extraPoint: false, fastestLap: false },
    ])
})
