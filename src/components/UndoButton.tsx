'use client'

import { undoLastRace } from "@/actions/race"
import { Button } from "@/components/ui/button"
import { Undo2 } from "lucide-react"
import { useState } from "react"

export function UndoButton({ competitionId, disabled }: { competitionId: string, disabled: boolean }) {
    const [loading, setLoading] = useState(false)

    const handleUndo = async () => {
        if (!confirm('Are you sure you want to delete the last race result?')) return
        setLoading(true)
        const fallbackMessage = 'Failed to undo race result'
        try {
            const result = await undoLastRace(competitionId)
            if (!result.success) alert(result.message || fallbackMessage)
        } catch (error) {
            alert(error instanceof Error && error.message ? error.message : fallbackMessage)
        } finally {
            setLoading(false)
        }
    }

    return (
        <Button
            variant="ghost"
            size="sm"
            className="text-neutral-500 hover:text-red-400"
            disabled={disabled || loading}
            onClick={handleUndo}
        >
            <Undo2 className="w-4 h-4 mr-2" /> Undo
        </Button>
    )
}
