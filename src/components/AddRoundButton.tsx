'use client'

import { useState } from 'react'
import { addExtraRound } from '@/actions/competition'
import { PlusCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'

export function AddRoundButton({ competitionId }: { competitionId: string }) {
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    const handleAddRound = async () => {
        if (!confirm('¿Estás seguro de que quieres añadir una ronda extra? Esto creará una nueva carrera para cada piloto y extenderá el torneo.')) return

        setLoading(true)
        try {
            await addExtraRound(competitionId)
            router.refresh()
        } catch (error: any) {
            alert(error.message || 'Error añadiendo la ronda extra')
        } finally {
            setLoading(false)
        }
    }

    return (
        <button
            onClick={handleAddRound}
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full py-4 bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 hover:text-white font-bold uppercase tracking-widest rounded-xl transition-all border border-blue-500/30 hover:border-blue-400 mt-4"
            title="Añadir Ronda Extra"
        >
            <PlusCircle className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'AÑADIENDO...' : 'AÑADIR RONDA EXTRA'}
        </button>
    )
}
