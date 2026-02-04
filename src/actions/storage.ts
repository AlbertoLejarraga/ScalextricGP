'use server'

import { createClient } from '@/lib/supabase'

export async function uploadAvatar(formData: FormData) {
    const supabase = await createClient()
    const file = formData.get('file') as File

    if (!file) throw new Error('No file')

    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`

    const { error } = await supabase.storage
        .from('avatars')
        .upload(fileName, file)

    if (error) throw new Error('Upload failed: ' + error.message)

    const { data } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName)

    return data.publicUrl
}
