import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { uploadAndSetAvatar } from '@/actions/profile'
import { AvatarEditor } from '@/components/AvatarEditor'

const { updateAvatar } = vi.hoisted(() => ({ updateAvatar: vi.fn<typeof uploadAndSetAvatar>() }))
vi.mock('@/actions/profile', () => ({ uploadAndSetAvatar: updateAvatar }))

const playerId = 'global-ada'
const NativeFormData = FormData

async function chooseFile(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
    const fileField = within(dialog).getByLabelText<HTMLInputElement>('Imagen del avatar')
    if (!fileField?.form) throw new Error('Missing avatar file input or form')
    const form = fileField.form
    const input = fileField
    expect(input).toBeRequired()

    const file = new File(['avatar'], 'ada.png', { type: 'image/png' })
    await user.upload(input, file)
    expect(input.files?.item(0)).toBe(file)

    const receivedForm = vi.fn<(source?: HTMLFormElement) => void>()
    // jsdom's native FormData does not see the FileList exposed by user-event.
    vi.stubGlobal('FormData', class extends NativeFormData {
        constructor(source?: HTMLFormElement, submitter?: HTMLElement) {
            super(source, submitter)
            receivedForm(source)
            const selected = input.files?.item(0)
            if (source === form && selected && this.has(input.name)) this.set(input.name, selected)
        }
    })

    const submit = () => {
        expect(saveButton(dialog)).toHaveAttribute('type', 'submit')
        // The native required-file check cannot see user-event's selection either.
        fireEvent.submit(form)
    }
    return { file, form, receivedForm, submit }
}

function saveButton(dialog: HTMLElement) {
    return within(dialog).getByRole('button', { name: 'Subir y Guardar' })
}

beforeEach(() => {
    updateAvatar.mockReset().mockResolvedValue({ success: true, avatarUrl: '/avatars/ada.png' })
    vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
    vi.unstubAllGlobals()
})

test('opens the avatar editor, submits the selected file as FormData and closes on success', async () => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof uploadAndSetAvatar>>>()
    updateAvatar.mockReturnValueOnce(pending.promise)
    render(<AvatarEditor playerId={playerId} currentAvatar="/avatars/old.png" />)

    const trigger = screen.getByRole('button', { name: 'Editar avatar' })
    await user.tab()
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Editar Avatar' })
    expect(within(dialog).getByRole('img', { name: 'Current' })).toHaveAttribute('src', '/avatars/old.png')
    const { file, form, receivedForm, submit } = await chooseFile(user, dialog)
    submit()

    await waitFor(() => expect(updateAvatar).toHaveBeenCalledExactlyOnceWith(playerId, expect.any(NativeFormData)))
    expect(receivedForm).toHaveBeenCalledExactlyOnceWith(form)
    expect(updateAvatar.mock.calls[0][1].get('file')).toBe(file)
    expect(saveButton(dialog)).toBeDisabled()

    await act(async () => pending.resolve({ success: true, avatarUrl: '/avatars/ada.png' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(alert).not.toHaveBeenCalled()
})

test('alerts on a rejected avatar update, stays open and can retry the same file', async () => {
    const user = userEvent.setup()
    updateAvatar.mockRejectedValueOnce(new Error('Avatar upload failed'))
    render(<AvatarEditor playerId={playerId} />)

    await user.click(screen.getByRole('button', { name: 'Editar avatar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar Avatar' })
    const { file, form, receivedForm, submit } = await chooseFile(user, dialog)
    submit()

    await waitFor(() => expect(alert).toHaveBeenCalledExactlyOnceWith('Error updating avatar'))
    expect(dialog).toBeInTheDocument()
    expect(saveButton(dialog)).toBeEnabled()
    submit()

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(receivedForm.mock.calls).toEqual([[form], [form]])
    expect(updateAvatar.mock.calls).toEqual([
        [playerId, expect.any(NativeFormData)],
        [playerId, expect.any(NativeFormData)],
    ])
    for (const [, data] of updateAvatar.mock.calls) expect(data.get('file')).toBe(file)
})

test('reports that a saved profile avatar could not be synced without closing the editor', async () => {
    const user = userEvent.setup()
    const message = 'El avatar del perfil se guardó, pero no se sincronizó con las competiciones.'
    updateAvatar.mockResolvedValueOnce({ success: false, message })
    render(<AvatarEditor playerId={playerId} />)

    await user.click(screen.getByRole('button', { name: 'Editar avatar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar Avatar' })
    const { submit } = await chooseFile(user, dialog)
    submit()

    await waitFor(() => expect(alert).toHaveBeenCalledExactlyOnceWith(message))
    expect(dialog).toBeInTheDocument()
    expect(saveButton(dialog)).toBeEnabled()
})
