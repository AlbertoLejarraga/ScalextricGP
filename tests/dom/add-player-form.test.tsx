import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { uploadAvatar } from '@/actions/storage'
import { AddPlayerForm } from '@/components/AddPlayerForm'

const { upload } = vi.hoisted(() => ({ upload: vi.fn<typeof uploadAvatar>() }))
vi.mock('@/actions/storage', () => ({ uploadAvatar: upload }))

type FormProps = ComponentProps<typeof AddPlayerForm>
const onAdd = vi.fn<FormProps['onAdd']>()

function addButton() {
    return screen.getByRole('button', { name: 'Añadir' })
}

async function enterDriver(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByPlaceholderText('Nombre'), 'Ada')
    await user.type(screen.getByPlaceholderText('#'), '7')
}

async function attachAvatar(user: ReturnType<typeof userEvent.setup>, container: HTMLElement) {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('Missing avatar file input')
    const file = new File(['avatar'], 'ada.png', { type: 'image/png' })
    await user.upload(input, file)
    return file
}

beforeEach(() => {
    upload.mockReset()
    onAdd.mockReset().mockResolvedValue(true)
    vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
    vi.unstubAllGlobals()
})

test('prefills a historical driver and reuses their avatar without uploading a file', async () => {
    const user = userEvent.setup()
    const driver: NonNullable<FormProps['existingPlayers']>[number] = {
        name: 'Bea',
        number: '12',
        avatar_url: '/avatars/bea.png',
    }
    render(<AddPlayerForm onAdd={onAdd} existingPlayers={[driver]} />)

    await user.click(screen.getByTitle('Usar existente'))
    const history = await screen.findByRole('dialog', { name: 'Seleccionar Piloto Existente' })
    await user.click(within(history).getByText(driver.name))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('Nombre')).toHaveValue(driver.name)
    expect(screen.getByPlaceholderText('#')).toHaveValue(driver.number)
    expect(screen.getByText('Imagen Recuperada')).toBeInTheDocument()

    await user.click(addButton())
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(driver.name, driver.number, driver.avatar_url)
    expect(upload).not.toHaveBeenCalled()
    expect(await screen.findByText('Subir Avatar')).toBeInTheDocument()
})

test('uploads the selected file before adding the driver and resets only after a successful add', async () => {
    const user = userEvent.setup()
    const pendingUpload = Promise.withResolvers<string>()
    const pendingAdd = Promise.withResolvers<boolean>()
    upload.mockReturnValueOnce(pendingUpload.promise)
    onAdd.mockReturnValueOnce(pendingAdd.promise)
    const { container } = render(<AddPlayerForm onAdd={onAdd} />)

    await enterDriver(user)
    const file = await attachAvatar(user, container)
    expect(screen.getByText(file.name)).toBeInTheDocument()
    const button = addButton()
    await user.click(button)

    expect(button).toBeDisabled()
    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload.mock.calls[0][0].get('file')).toBe(file)
    expect(onAdd).not.toHaveBeenCalled()

    await act(async () => pendingUpload.resolve('/avatars/ada.png'))
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Ada', '7', '/avatars/ada.png')
    expect(button).toBeDisabled()
    expect(screen.getByPlaceholderText('Nombre')).toHaveValue('Ada')
    expect(screen.getByPlaceholderText('#')).toHaveValue('7')
    expect(screen.getByText(file.name)).toBeInTheDocument()

    await act(async () => pendingAdd.resolve(true))
    expect(screen.getByPlaceholderText('Nombre')).toHaveValue('')
    expect(screen.getByPlaceholderText('#')).toHaveValue('')
    expect(screen.getByText('Subir Avatar')).toBeInTheDocument()
    expect(addButton()).toBeDisabled()
})

test('clears the inherited avatar when the next history profile has no avatar', async () => {
    const user = userEvent.setup()
    render(<AddPlayerForm onAdd={onAdd} existingPlayers={[
        { name: 'Bea', number: '12', avatar_url: '/avatars/bea.png' },
        { name: 'Cora', number: '2', avatar_url: null },
    ]} />)

    await user.click(screen.getByTitle('Usar existente'))
    await user.click(within(screen.getByRole('dialog')).getByText('Bea'))
    expect(screen.getByText('Imagen Recuperada')).toBeInTheDocument()
    await user.click(screen.getByTitle('Usar existente'))
    await user.click(within(screen.getByRole('dialog')).getByText('Cora'))
    expect(screen.queryByText('Imagen Recuperada')).not.toBeInTheDocument()
    await user.click(addButton())
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Cora', '2', undefined)
    expect(upload).not.toHaveBeenCalled()
})

test('alerts on an upload error, preserves the entry and does not add the driver', async () => {
    const user = userEvent.setup()
    upload.mockRejectedValueOnce(new Error('Could not upload avatar'))
    const { container } = render(<AddPlayerForm onAdd={onAdd} />)

    await enterDriver(user)
    const file = await attachAvatar(user, container)
    await user.click(addButton())

    await waitFor(() => expect(alert).toHaveBeenCalledExactlyOnceWith('Error subiendo imagen'))
    expect(onAdd).not.toHaveBeenCalled()
    expect(addButton()).toBeEnabled()
    expect(screen.getByPlaceholderText('Nombre')).toHaveValue('Ada')
    expect(screen.getByPlaceholderText('#')).toHaveValue('7')
    expect(screen.getByText(file.name)).toBeInTheDocument()
})
