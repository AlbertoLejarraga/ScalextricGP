import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type * as competitionActions from '@/actions/competition'
import type { uploadAvatar } from '@/actions/storage'
import SetupPage from '@/app/competition/[id]/setup/page'
import type { Player, Team } from '@/types/database'

const { actions, push, upload } = vi.hoisted(() => ({
    actions: {
        addTeam: vi.fn<typeof competitionActions.addTeam>(),
        addPlayer: vi.fn<typeof competitionActions.addPlayer>(),
        startCompetition: vi.fn<typeof competitionActions.startCompetition>(),
        getExistingPlayers: vi.fn<typeof competitionActions.getExistingPlayers>(),
        updateTeamColor: vi.fn<typeof competitionActions.updateTeamColor>(),
        getCompetitionTeams: vi.fn<typeof competitionActions.getCompetitionTeams>(),
        deleteTeam: vi.fn<typeof competitionActions.deleteTeam>(),
        removePlayer: vi.fn<typeof competitionActions.removePlayer>(),
    },
    push: vi.fn<(href: string) => void>(),
    upload: vi.fn<typeof uploadAvatar>(),
}))

vi.mock('@/actions/competition', () => actions)
vi.mock('@/actions/storage', () => ({ uploadAvatar: upload }))
vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'competition-setup' }),
    useRouter: () => ({ push }),
}))

type SetupPlayer = Pick<Player, 'id' | 'name' | 'number'> & { avatar_url: Player['avatar_url'] | null }
type SetupTeam = Pick<Team, 'id' | 'name' | 'color'> & { players: SetupPlayer[] }

const red: SetupTeam = {
    id: 'red',
    name: 'Red Rockets',
    color: '#ff0000',
    players: [
        { id: 'ada', name: 'Ada', number: '7', avatar_url: null },
        { id: 'bea', name: 'Bea', number: '12', avatar_url: '/avatars/bea.png' },
    ],
}
const blue: SetupTeam = {
    id: 'blue',
    name: 'Blue Comets',
    color: '#0000ff',
    players: [
        { id: 'cora', name: 'Cora', number: '3', avatar_url: null },
        { id: 'dani', name: 'Dani', number: '19', avatar_url: null },
    ],
}

function teamCard(name: string) {
    const card = screen.getByText(name).closest('div:has(input[placeholder="Nombre"])')
    if (!(card instanceof HTMLElement)) throw new Error(`Missing team card for ${name}`)
    return within(card)
}

function startButton() {
    return screen.getByRole('button', { name: 'Iniciar Torneo' })
}

function raceCount(count: number) {
    return `${count} carreras iniciales + opción de rondas extras`
}

beforeEach(() => {
    vi.resetAllMocks()
    actions.getCompetitionTeams.mockResolvedValue([red, blue])
    actions.getExistingPlayers.mockResolvedValue([])
    actions.startCompetition.mockResolvedValue({ success: true, warning: null })
})

afterEach(() => {
    vi.unstubAllGlobals()
})

test('loads the competition roster and enables starting with two balanced teams', async () => {
    render(<SetupPage />)

    await screen.findByText('Red Rockets')
    expect(actions.getCompetitionTeams).toHaveBeenCalledExactlyOnceWith('competition-setup')
    expect(actions.getExistingPlayers).toHaveBeenCalledExactlyOnceWith()
    expect(teamCard('Red Rockets').getByText('Ada')).toBeInTheDocument()
    expect(teamCard('Red Rockets').getByText('#7')).toBeInTheDocument()
    expect(teamCard('Red Rockets').getByRole('img', { name: 'Bea' })).toHaveAttribute('src', '/avatars/bea.png')
    expect(teamCard('Blue Comets').getByText('Cora')).toBeInTheDocument()
    expect(teamCard('Blue Comets').getByText('Dani')).toBeInTheDocument()
    expect(teamCard('Blue Comets').getByText('2 Pilotos')).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
})

test.each([
    { reason: 'fewer than two teams', teams: [red], status: 'actualmente: 2' },
    { reason: 'an empty roster', teams: [red, { ...blue, players: [] }], status: 'actualmente: 2, 0' },
    { reason: 'unequal rosters', teams: [red, { ...blue, players: blue.players.slice(0, 1) }], status: 'actualmente: 2, 1' },
    {
        reason: 'more starters than drivers per roster',
        teams: [{ ...red, players: red.players.slice(0, 1) }, { ...blue, players: blue.players.slice(0, 1) }],
        status: 'Parrilla de 4 pilotos por carrera.',
    },
])('blocks starting with $reason after loading the roster', async ({ teams, status }) => {
    const user = userEvent.setup()
    actions.getCompetitionTeams.mockResolvedValue(teams)
    render(<SetupPage />)

    await screen.findByText(status, { exact: false })
    expect(startButton()).toBeDisabled()
    await user.click(startButton())
    expect(actions.startCompetition).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
})

test('previews the classic race count, resets it in two-driver mode and starts with the selected count', async () => {
    const user = userEvent.setup()
    render(<SetupPage />)
    await screen.findByText('Red Rockets')

    await user.click(screen.getByRole('button', { name: /1 Piloto \/ Equipo/ }))
    expect(screen.getByText(raceCount(4))).toBeInTheDocument()
    expect(screen.getByText('Parrilla de 2 pilotos por carrera.', { exact: false })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /2 Pilotos \/ Equipo/ }))
    expect(screen.getByText(raceCount(9))).toBeInTheDocument()
    expect(screen.getByText('Parrilla de 4 pilotos por carrera.', { exact: false })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /12 carreras/ }))
    expect(screen.getByText(raceCount(12))).toBeInTheDocument()
    await user.click(startButton())

    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith('/competition/competition-setup/live'))
    expect(actions.startCompetition).toHaveBeenCalledExactlyOnceWith('competition-setup', {
        driversPerTeam: 2,
        totalRaces: 12,
    })
    expect(actions.startCompetition).toHaveBeenCalledBefore(push)
})

test('shows a rejected start and clears the loading state without navigating', async () => {
    const user = userEvent.setup()
    const start = Promise.withResolvers<Awaited<ReturnType<typeof competitionActions.startCompetition>>>()
    actions.startCompetition.mockReturnValueOnce(start.promise)
    render(<SetupPage />)
    await screen.findByText('Red Rockets')

    await user.click(startButton())
    expect(screen.getByRole('button', { name: 'Iniciando...' })).toBeDisabled()
    expect(push).not.toHaveBeenCalled()

    await act(async () => start.reject(new Error('Could not start the competition')))
    expect(screen.getByText('Could not start the competition')).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
    expect(push).not.toHaveBeenCalled()
})

test('inserts the returned team and removes it after confirmation', async () => {
    const user = userEvent.setup()
    const confirmDeletion = vi.fn<() => boolean>().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmDeletion)
    const addedTeam: Omit<SetupTeam, 'players'> = {
        id: 'yellow', name: 'Yellow Meteors', color: '#3b82f6',
    }
    actions.addTeam.mockResolvedValueOnce(addedTeam)
    actions.deleteTeam.mockResolvedValueOnce({ success: true })
    render(<SetupPage />)
    await screen.findByText('Red Rockets')

    const name = screen.getByPlaceholderText('Nombre Escudería')
    await user.type(name, addedTeam.name)
    await user.click(screen.getByRole('button', { name: 'Añadir Escudería' }))

    await screen.findByText(addedTeam.name)
    expect(actions.addTeam).toHaveBeenCalledExactlyOnceWith('competition-setup', addedTeam.name, '#3b82f6')
    expect(teamCard(addedTeam.name).getByText('Sin pilotos asignados')).toBeInTheDocument()
    expect(name).toHaveValue('')
    expect(startButton()).toBeDisabled()

    await user.click(teamCard(addedTeam.name).getByTitle('Eliminar escudería'))
    await waitFor(() => expect(screen.queryByText(addedTeam.name)).not.toBeInTheDocument())
    expect(confirmDeletion).toHaveBeenCalledTimes(1)
    expect(actions.deleteTeam).toHaveBeenCalledExactlyOnceWith(addedTeam.id)
    expect(startButton()).toBeEnabled()
})

test('adds the returned player only to the chosen team and updates eligibility after removal', async () => {
    const user = userEvent.setup()
    const addedPlayer: SetupPlayer = { id: 'eli', name: 'Eli', number: '24', avatar_url: null }
    actions.addPlayer.mockResolvedValueOnce(addedPlayer)
    actions.removePlayer.mockResolvedValueOnce({ success: true })
    render(<SetupPage />)
    await screen.findByText('Red Rockets')

    const redCard = teamCard(red.name)
    await user.type(redCard.getByPlaceholderText('Nombre'), addedPlayer.name)
    await user.type(redCard.getByPlaceholderText('#'), addedPlayer.number)
    await user.click(redCard.getByRole('button', { name: 'Añadir' }))

    await redCard.findByText(addedPlayer.name)
    expect(actions.addPlayer).toHaveBeenCalledExactlyOnceWith(red.id, addedPlayer.name, addedPlayer.number, undefined)
    expect(redCard.getByText('#24')).toBeInTheDocument()
    expect(redCard.getByText('3 Pilotos')).toBeInTheDocument()
    expect(teamCard(blue.name).queryByText(addedPlayer.name)).not.toBeInTheDocument()
    expect(startButton()).toBeDisabled()

    const playerRow = redCard.getByText(addedPlayer.name).closest('div:has(button[title="Eliminar piloto"])')
    if (!(playerRow instanceof HTMLElement)) throw new Error('Missing added player row')
    await user.click(within(playerRow).getByTitle('Eliminar piloto'))

    await waitFor(() => expect(redCard.queryByText(addedPlayer.name)).not.toBeInTheDocument())
    expect(actions.removePlayer).toHaveBeenCalledExactlyOnceWith(addedPlayer.id)
    expect(startButton()).toBeEnabled()
})

test('keeps the name, number and selected avatar when adding a pilot fails, then allows a retry', async () => {
    const user = userEvent.setup()
    const added = { id: 'eli', name: 'Eli', number: '24', avatar_url: '/avatars/eli.png' }
    upload.mockResolvedValue(added.avatar_url)
    actions.addPlayer.mockRejectedValueOnce(new Error('Could not add the pilot')).mockResolvedValueOnce(added)
    render(<SetupPage />)
    await screen.findByText('Red Rockets')
    const redTeam = teamCard('Red Rockets')
    const name = redTeam.getByPlaceholderText('Nombre')
    const number = redTeam.getByPlaceholderText('#')
    const file = new File(['avatar'], 'eli.png', { type: 'image/png' })
    const input = redTeam.getByLabelText('Avatar del nuevo piloto')
    await user.type(name, added.name)
    await user.type(number, added.number)
    await user.upload(input, file)
    await user.click(redTeam.getByRole('button', { name: 'Añadir' }))

    expect(await screen.findByText('Could not add the pilot')).toBeInTheDocument()
    expect(name).toHaveValue(added.name)
    expect(number).toHaveValue(added.number)
    expect(redTeam.getByText(file.name)).toBeInTheDocument()
    expect(redTeam.queryByText(added.name)).not.toBeInTheDocument()

    await user.click(redTeam.getByRole('button', { name: 'Añadir' }))
    expect(await redTeam.findByText(added.name)).toBeInTheDocument()
    expect(actions.addPlayer.mock.calls).toEqual([
        [red.id, added.name, added.number, added.avatar_url],
        [red.id, added.name, added.number, added.avatar_url],
    ])
    expect(name).toHaveValue('')
    expect(number).toHaveValue('')
    expect(screen.queryByText('Could not add the pilot')).not.toBeInTheDocument()
})
