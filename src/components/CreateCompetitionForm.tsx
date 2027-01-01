'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCompetition } from '@/actions/competition'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Play } from 'lucide-react'

export function CreateCompetitionForm() {
    const [name, setName] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    const handleCreate = async () => {
        if (!name.trim()) return
        setLoading(true)
        try {
            const comp = await createCompetition(name)
            router.push(`/competition/${comp.id}/setup`)
        } catch (e) {
            alert('Error al crear competición')
            setLoading(false)
        }
    }

    return (
        <div className="space-y-4">
            <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-400">Nueva Competición</label>
                <div className="flex gap-2">
                    <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nombre (ej: GP Verano 2026)"
                        className="bg-neutral-800 border-neutral-700 text-neutral-100 placeholder:text-neutral-400"
                    />
                    <Button
                        onClick={handleCreate}
                        disabled={loading || !name.trim()}
                        className="bg-blue-600 hover:bg-blue-500 text-white"
                    >
                        {loading ? '...' : <Play className="w-4 h-4" />}
                    </Button>
                </div>
            </div>
        </div>
    )
}
