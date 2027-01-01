'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { 
    addTeam, 
    addPlayer, 
    startCompetition, 
    getExistingPlayers, 
    updateTeamColor,
    getCompetitionTeams,
    deleteTeam,
    removePlayer
} from '@/actions/competition'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Trash2, UserPlus, Trophy, Play, History, Settings2, Users, Flag, AlertCircle, CheckCircle2, X } from 'lucide-react'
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
    const [newTeamColor, setNewTeamColor] = useState('#3b82f6')
    const [loading, setLoading] = useState(false)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    // Tournament configuration
    const [driversPerTeam, setDriversPerTeam] = useState<number>(2)
    const [totalRaces, setTotalRaces] = useState<number>(9)

    // Existing Players Cache
    const [existingPlayers, setExistingPlayers] = useState<ExistingPlayer[]>([])

    useEffect(() => {
        getExistingPlayers().then(res => setExistingPlayers(res as ExistingPlayer[]))
        getCompetitionTeams(id).then(res => setTeams(res as LocalTeam[]))
    }, [id])

    const handleAddTeam = async () => {
        if (!newTeamName.trim()) return
        setErrorMessage(null)
        try {
            const t = await addTeam(id, newTeamName, newTeamColor)
            setTeams([...teams, { id: t.id, name: t.name, color: t.color, players: [] }])
            setNewTeamName('')
        } catch (e: any) {
            setErrorMessage(e.message || 'Error al añadir escudería')
        }
    }

    const handleDeleteTeam = async (teamId: string) => {
        if (!confirm('¿Seguro que quieres eliminar esta escudería y todos sus pilotos?')) return
        setErrorMessage(null)
        try {
            await deleteTeam(teamId)
            setTeams(teams.filter(t => t.id !== teamId))
        } catch (e: any) {
            setErrorMessage(e.message || 'Error al eliminar escudería')
        }
    }

    const handleUpdateColor = async (teamId: string, color: string) => {
        await updateTeamColor(teamId, color)
        setTeams(teams.map(t => t.id === teamId ? { ...t, color } : t))
    }

    const handleAddPlayer = async (teamId: string, name: string, number: string, avatarUrl?: string) => {
        if (!name || !number) return false
        setErrorMessage(null)
        try {
            const p = await addPlayer(teamId, name, number, avatarUrl)
            setTeams(teams.map(t => {
                if (t.id === teamId) {
                    return { ...t, players: [...t.players, { id: p.id, name: p.name, number: p.number, avatar_url: p.avatar_url }] }
                }
                return t
            }))
            return true
        } catch (e) {
            setErrorMessage(e instanceof Error && e.message ? e.message : 'Error al añadir piloto')
            return false
        }
    }

    const handleRemovePlayer = async (teamId: string, playerId: string) => {
        setErrorMessage(null)
        try {
            await removePlayer(playerId)
            setTeams(teams.map(t => {
                if (t.id === teamId) {
                    return { ...t, players: t.players.filter(p => p.id !== playerId) }
                }
                return t
            }))
        } catch (e: any) {
            setErrorMessage(e.message || 'Error al eliminar piloto')
        }
    }

    const handleStart = async () => {
        setLoading(true)
        setErrorMessage(null)
        try {
            await startCompetition(id, { driversPerTeam, totalRaces })
            router.push(`/competition/${id}/live`) // Redirect to Live
        } catch (e: any) {
            setErrorMessage(e.message || 'Error al iniciar el torneo')
            setLoading(false)
        }
    }

    // Validation helpers
    const playerCounts = teams.map(t => t.players.length)
    const allTeamsHavePlayers = teams.length >= 2 && playerCounts.every(c => c > 0)
    const isBalanced = allTeamsHavePlayers && playerCounts.every(c => c === playerCounts[0])
    const playersPerTeam = playerCounts[0] || 0
    const totalPlayers = teams.reduce((acc, t) => acc + t.players.length, 0)
    const driversInTrackPerRace = teams.length * driversPerTeam
    const canStart = teams.length >= 2 && isBalanced && playersPerTeam >= driversPerTeam

    return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
            <div className="max-w-4xl mx-auto space-y-6">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-3xl sm:text-4xl font-bold text-shadow-[0_1px_2px_#0008]">Configuración de Competición</h1>
                        <p className="text-neutral-200 text-sm mt-1">Configura las escuderías, pilotos y dinámica antes de comenzar</p>
                    </div>
                    <Button
                        onClick={handleStart}
                        disabled={loading || !canStart}
                        className="bg-green-600 hover:bg-green-500 font-bold px-6 py-6 text-base shadow-lg shadow-green-900/30"
                    >
                        <Play className="w-5 h-5 mr-2 fill-current" /> {loading ? 'Iniciando...' : 'Iniciar Torneo'}
                    </Button>
                </div>

                {/* Error Banner */}
                {errorMessage && (
                    <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl flex items-start justify-between gap-3 animate-in fade-in duration-200">
                        <div className="flex items-center gap-3">
                            <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
                            <div className="text-sm font-medium">{errorMessage}</div>
                        </div>
                        <button onClick={() => setErrorMessage(null)} className="text-red-400 hover:text-white">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* Tournament Mode & Race Selection */}
                <Card className="bg-neutral-900 border-neutral-800">
                    <CardHeader className="pb-3 border-b border-neutral-800/60">
                        <div className="flex items-center gap-2 text-blue-400">
                            <Settings2 className="w-5 h-5" />
                            <CardTitle className="text-lg text-neutral-100 uppercase tracking-wide">
                                Formato y Dinámica de Carrera
                            </CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Mode Selection */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold uppercase text-neutral-400 tracking-wider">
                                    Pilotos por Escudería en Pista
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDriversPerTeam(1)
                                            setTotalRaces(playersPerTeam > 0 ? playersPerTeam * playersPerTeam : 9)
                                        }}
                                        className={`p-3 rounded-lg border text-left transition-all ${
                                            driversPerTeam === 1 
                                                ? 'bg-blue-600/20 border-blue-500 text-white' 
                                                : 'bg-neutral-800/40 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
                                        }`}
                                    >
                                        <div className="font-bold text-sm">1 Piloto / Equipo</div>
                                        <div className="text-xs text-neutral-200 mt-1">Clásico: {teams.length} coches en pista</div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDriversPerTeam(2)
                                            setTotalRaces(9)
                                        }}
                                        className={`p-3 rounded-lg border text-left transition-all ${
                                            driversPerTeam === 2 
                                                ? 'bg-blue-600/20 border-blue-500 text-white' 
                                                : 'bg-neutral-800/40 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
                                        }`}
                                    >
                                        <div className="font-bold text-sm">2 Pilotos / Equipo</div>
                                        <div className="text-xs text-neutral-200 mt-1">8 coches en pista (con 4 equipos)</div>
                                    </button>
                                </div>
                            </div>

                            {/* Total Races Selection */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold uppercase text-neutral-400 tracking-wider">
                                    Carreras Iniciales del Torneo
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {[3, 6, 9, 12].map(races => (
                                        <button
                                            key={races}
                                            type="button"
                                            onClick={() => setTotalRaces(races)}
                                            className={`p-3 rounded-lg border text-center transition-all ${
                                                totalRaces === races 
                                                    ? 'bg-blue-600/20 border-blue-500 text-white font-bold' 
                                                    : 'bg-neutral-800/40 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
                                            }`}
                                        >
                                            <div className="text-sm">{races} carreras</div>
                                            <div className="text-[10px] text-neutral-400">
                                                {races === 9 ? '⭐ Recomendado' : `${races / 3} rondas`}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Status preview banner */}
                        <div className="bg-neutral-800/40 border border-neutral-800 rounded-lg p-3 text-xs flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                {canStart ? (
                                    <CheckCircle2 className="w-4 h-4 text-green-400" />
                                ) : (
                                    <AlertCircle className="w-4 h-4 text-amber-400" />
                                )}
                                <span className={canStart ? "text-neutral-200" : "text-amber-300"}>
                                    {teams.length === 0 ? (
                                        'Añade al menos 2 escuderías para comenzar'
                                    ) : !isBalanced ? (
                                        `Las escuderías deben tener el mismo número de pilotos (actualmente: ${playerCounts.join(', ')})`
                                    ) : (
                                        `${teams.length} escuderías con ${playersPerTeam} pilotos (${totalPlayers} pilotos en total). Parrilla de ${driversInTrackPerRace} pilotos por carrera.`
                                    )}
                                </span>
                            </div>
                            <div className="text-neutral-400 font-mono">
                                {totalRaces} carreras iniciales + opción de rondas extras
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Add Team Panel */}
                    <Card className="bg-neutral-900 border-neutral-800 h-fit">
                        <CardHeader>
                            <CardTitle className="text-neutral-100">Añadir Escudería</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-col gap-3">
                                <div className="flex gap-2">
                                    <Input
                                        value={newTeamName}
                                        onChange={e => setNewTeamName(e.target.value)}
                                        placeholder="Nombre Escudería"
                                        className="bg-neutral-800 border-neutral-700 text-neutral-100 flex-1"
                                    />
                                    <input
                                        type="color"
                                        value={newTeamColor}
                                        onChange={e => setNewTeamColor(e.target.value)}
                                        className="w-10 h-10 rounded border-0 bg-transparent cursor-pointer"
                                    />
                                </div>
                                <Button onClick={handleAddTeam} className="w-full">Añadir Escudería</Button>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Team List */}
                    {teams.map(team => (
                        <Card key={team.id} className="bg-neutral-900 border-neutral-800">
                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        value={team.color}
                                        onChange={e => handleUpdateColor(team.id, e.target.value)}
                                        className="w-6 h-6 rounded-full border-0 bg-transparent cursor-pointer"
                                    />
                                    <CardTitle className="text-xl text-neutral-100 wrap-anywhere">{team.name}</CardTitle>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-neutral-400 text-xs font-mono bg-neutral-800 px-2 py-0.5 rounded">
                                        {team.players.length} {team.players.length === 1 ? 'Piloto' : 'Pilotos'}
                                    </span>
                                    <button
                                        onClick={() => handleDeleteTeam(team.id)}
                                        className="text-neutral-500 hover:text-red-400 transition-colors p-1"
                                        title="Eliminar escudería"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    {team.players.map(p => (
                                        <div key={p.id} className="flex justify-between items-center bg-neutral-800/80 p-2 rounded text-sm text-neutral-200 group">
                                            <div className="flex items-center gap-2">
                                                {p.avatar_url ? (
                                                    <img src={p.avatar_url} alt={p.name} className="w-6 h-6 rounded-full object-cover" />
                                                ) : (
                                                    <div className="w-6 h-6 rounded-full bg-neutral-700 flex items-center justify-center text-xs font-mono">{p.number}</div>
                                                )}
                                                <span className="text-neutral-100">{p.name}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-neutral-400 text-xs font-mono">#{p.number}</span>
                                                <button
                                                    onClick={() => handleRemovePlayer(team.id, p.id)}
                                                    className="text-neutral-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
                                                    title="Eliminar piloto"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {team.players.length === 0 && (
                                        <div className="text-center py-3 text-neutral-400 text-xs italic">
                                            Sin pilotos asignados
                                        </div>
                                    )}
                                </div>
                                <div className="pt-2 border-t border-neutral-800">
                                    <h4 className="text-sm text-neutral-100 mb-2 uppercase tracking-wide font-semibold">Añadir Piloto</h4>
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
