import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

test('React Testing Library renders an accessible button and dispatches a click', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(<button onClick={onClick}>Test button</button>)

    const button = screen.getByRole('button', { name: 'Test button' })
    expect(button).toBeInTheDocument()
    await user.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
})
