import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { Leaderboard } from '@/components/Leaderboard'
import { PlayerLeaderboard } from '@/components/PlayerLeaderboard'

test.each([
    {
        panel: <Leaderboard stats={[]} />,
        title: 'Escuderías',
        label: 'Generar story de escuderías',
        storyTitle: 'TOP 3 ESCUDERÍAS',
    },
    {
        panel: <PlayerLeaderboard stats={[]} teams={[]} compact />,
        title: 'Pilotos',
        label: 'Generar story de pilotos',
        storyTitle: 'TOP 3 PILOTOS',
    },
])('opens the story from the $title header icon', async ({ panel, title, label, storyTitle }) => {
    const user = userEvent.setup()
    render(panel)

    const heading = screen.getByRole('heading', { level: 2, name: title })
    const subtitle = screen.getByText('Clasificación')
    const trigger = screen.getByRole('button', { name: label })
    expect(heading.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(heading.nextElementSibling).toBe(subtitle.parentElement)
    expect(trigger.previousElementSibling).toBe(subtitle)
    expect(trigger).toHaveTextContent(/^$/)
    expect(trigger.querySelector('svg')).toBeInTheDocument()
    await user.tab()
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')

    const dialog = screen.getByRole('dialog', { name: 'Story del Leaderboard' })
    expect(within(dialog).getByRole('heading', { name: storyTitle })).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'DESCARGAR STORY' })).toBeEnabled()
})
