'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { addTeam, addPlayer, startCompetition, getExistingPlayers } from '@/actions/competition'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Trash2, UserPlus, Trophy, Play, History } from 'lucide-react'
import { AddPlayerForm } from "@/components/AddPlayerForm"

// We define a simpler type for the action result to match UI needs
type ExistingPlayer = {
    name: string;
    number: string | null;
    avatar_url: string | null;
}

type LocalTeam = {
    id: string;
    name: string;
    color: string;
    players: { id: string, name: string, number: string, avatar_url?: string }[];
}

export default function SetupPage() {
    const params = useParams()
    const id = params.id as string
    const router = useRouter()

    const [teams, setTeams] = useState<LocalTeam[]>([])
    const [newTeamName, setNewTeamName] = useState('')
    const [loading, setLoading] = useState(false)

    // Existing Players Cache
    const [existingPlayers, setExistingPlayers] = useState<ExistingPlayer[]>([])

    useEffect(() => {
        getExistingPlayers().then(res => setExistingPlayers(res as ExistingPlayer[]))
    }, [])

    const handleAddTeam = async () => {
        if (!newTeamName.trim()) return
        const t = await addTeam(id, newTeamName, '#3b82f6')
        setTeams([...teams, { id: t.id, name: t.name, color: t.color, players: [] }])
        setNewTeamName('')
    }

    const handleAddPlayer = async (teamId: string, name: string, number: string, avatarUrl?: string) => {
        if (!name || !number) return
        const p = await addPlayer(teamId, name, number, avatarUrl)
        setTeams(teams.map(t => {
            if (t.id === teamId) {
                return { ...t, players: [...t.players, { id: p.id, name: p.name, number: p.number, avatar_url: p.avatar_url }] }
            }
            return t
        }))
    }

    const handleStart = async () => {
        setLoading(true)
        try {
            await startCompetition(id)
            router.push(`/competition/${id}/live`) // Redirect to Live
        } catch (e: any) {
            alert('Error al iniciar')
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-neutral-950 text-white p-6">
            <div className="max-w-4xl mx-auto space-y-6">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-bold">Configuración de Competición</h1>
                        <p className="text-neutral-400 text-sm mt-1">Añade equipos y pilotos antes de comenzar</p>
                    </div>
                    <Button
                        onClick={handleStart}
                        disabled={loading || teams.length < 2}
                        className="bg-green-600 hover:bg-green-500"
                    >
                        <Play className="w-4 h-4 mr-2" /> Iniciar Torneo
                    </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Add Team Panel */}
                    <Card className="bg-neutral-900 border-neutral-800 h-fit">
                        <CardHeader>
                            <CardTitle className="text-white">Añadir Escudería</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex gap-2">
                                <Input
                                    value={newTeamName}
                                    onChange={e => setNewTeamName(e.target.value)}
                                    placeholder="Nombre Escudería"
                                    className="bg-neutral-800 border-neutral-700 text-white"
                                />
                                <Button onClick={handleAddTeam}>Añadir</Button>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Team List */}
                    {teams.map(team => (
                        <Card key={team.id} className="bg-neutral-900 border-neutral-800">
                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                <CardTitle className="text-lg font-medium text-white">{team.name}</CardTitle>
                                <span className="text-neutral-500 text-sm">{team.players.length} Pilotos</span>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    {team.players.map(p => (
                                        <div key={p.id} className="flex justify-between items-center bg-neutral-800 p-2 rounded text-sm text-neutral-200">
                                            <div className="flex items-center gap-2">
                                                {p.avatar_url ? (
                                                    <img src={p.avatar_url} alt={p.name} className="w-6 h-6 rounded-full object-cover" />
                                                ) : (
                                                    <div className="w-6 h-6 rounded-full bg-neutral-700 flex items-center justify-center text-xs">{p.number}</div>
                                                )}
                                                <span>{p.name}</span>
                                            </div>
                                            <span className="text-neutral-500">#{p.number}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="pt-2 border-t border-neutral-800">
                                    <h4 className="text-xs text-neutral-500 mb-2 uppercase tracking-wider font-bold">Añadir Piloto</h4>
                                    <AddPlayerForm
                                        onAdd={(n, num, img) => handleAddPlayer(team.id, n, num, img)}
                                        existingPlayers={existingPlayers}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </div>
    )
}
