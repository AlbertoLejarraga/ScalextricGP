'use client'

import { useState } from 'react'
import { reorganizePendingRaces } from '@/actions/competition'
import { Shuffle } from 'lucide-react'
import { useRouter } from 'next/navigation'

export function ReorganizeButton({ competitionId, disabled }: { competitionId: string, disabled: boolean }) {
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    if (disabled) return null; // Only show if we can reorganize

    const handleReorganize = async () => {
        if (!confirm('¿Estás seguro de que quieres reorganizar el orden de las carreras? Esto aplicará el nuevo algoritmo para distribuir los descansos de forma más justa.')) return

        setLoading(true)
        try {
            await reorganizePendingRaces(competitionId)
            router.refresh()
        } catch (error: any) {
            alert(error.message || 'Error reorganizando las carreras')
        } finally {
            setLoading(false)
        }
    }

    return (
        <button
            onClick={handleReorganize}
            disabled={loading || disabled}
            className="flex items-center gap-2 px-3 py-1.5 bg-neutral-800/80 hover:bg-neutral-700/80 text-neutral-200 hover:text-neutral-100 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors border border-white/5"
            title="Reorganizar Carreras"
        >
            <Shuffle className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Pensando...' : 'Reorganizar'}
        </button>
    )
}
