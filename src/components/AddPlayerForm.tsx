'use client'

import { useRef, useState } from 'react'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { UserPlus, Image as ImageIcon, Loader2, History } from 'lucide-react'
import { uploadAvatar } from "@/actions/storage"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

type PlayerData = { name: string; number: string | null; avatar_url: string | null }

export function AddPlayerForm({
    onAdd,
    existingPlayers = []
}: {
    onAdd: (name: string, number: string, avatarUrl: string | undefined) => Promise<boolean>,
    existingPlayers?: PlayerData[]
}) {
    const [name, setName] = useState('')
    const [num, setNum] = useState('')
    const [avatarFile, setAvatarFile] = useState<File | null>(null)
    const [prevAvatar, setPrevAvatar] = useState<string | undefined>(undefined)
    const [adding, setAdding] = useState(false)
    const [openHistory, setOpenHistory] = useState(false)
    const fileInput = useRef<HTMLInputElement>(null)

    const handleAdd = async () => {
        if (!name || !num || adding) return

        setAdding(true)
        try {
            let avatarUrl = prevAvatar
            if (avatarFile) {
                try {
                    const formData = new FormData()
                    formData.append('file', avatarFile)
                    avatarUrl = await uploadAvatar(formData)
                } catch {
                    alert('Error subiendo imagen')
                    return
                }
            }

            if (!await onAdd(name, num, avatarUrl)) return

            setName('')
            setNum('')
            setAvatarFile(null)
            setPrevAvatar(undefined)
            if (fileInput.current) fileInput.current.value = ''
        } finally {
            setAdding(false)
        }
    }

    const selectExisting = (p: PlayerData) => {
        setName(p.name)
        setNum(p.number || '')
        setPrevAvatar(p.avatar_url ?? undefined)
        setOpenHistory(false)
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Input
                        value={name} onChange={e => setName(e.target.value)}
                        placeholder="Nombre" className="h-9 bg-neutral-800 border-neutral-700 text-neutral-100 pr-8"
                    />
                    <Dialog open={openHistory} onOpenChange={setOpenHistory}>
                        <DialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="absolute right-0 top-0 h-9 w-9 text-neutral-400 hover:text-white" title="Usar existente">
                                <History className="w-4 h-4" />
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-neutral-900 border-neutral-800 text-neutral-100">
                            <DialogHeader>
                                <DialogTitle>Seleccionar Piloto Existente</DialogTitle>
                            </DialogHeader>
                            <div className="h-[300px] overflow-y-auto space-y-2 pr-2">
                                {existingPlayers.map((p, i) => (
                                    <div
                                        key={i}
                                        onClick={() => selectExisting(p)}
                                        className="flex items-center gap-3 p-2 hover:bg-neutral-800 rounded cursor-pointer transition-colors"
                                    >
                                        {p.avatar_url ? (
                                            <img src={p.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                                        ) : (
                                            <div className="w-8 h-8 rounded-full bg-neutral-700 flex items-center justify-center text-xs">?</div>
                                        )}
                                        <div className="flex flex-col">
                                            <span className="font-bold text-sm">{p.name}</span>
                                            <span className="text-xs text-neutral-400">#{p.number}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </DialogContent>
                    </Dialog>
                </div>

                <Input
                    value={num} onChange={e => setNum(e.target.value)}
                    placeholder="#" className="h-9 w-16 bg-neutral-800 border-neutral-700 text-neutral-100"
                />
            </div>

            <div className="flex justify-between items-center gap-2">
                <div className="relative flex-1">
                    <input
                        ref={fileInput}
                        type="file"
                        aria-label="Avatar del nuevo piloto"
                        accept="image/*"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                    />
                    <Button variant="outline" size="sm" className="w-full text-xs border-neutral-700 text-neutral-400 bg-neutral-800 hover:bg-neutral-700 justify-start px-2">
                        {avatarFile ? (
                            <span className="text-green-400 truncate">{avatarFile.name}</span>
                        ) : prevAvatar ? (
                            <span className="text-blue-400 flex items-center gap-2"><ImageIcon className="w-3 h-3" /> Imagen Recuperada</span>
                        ) : (
                            <span className="flex items-center gap-2"><ImageIcon className="w-3 h-3" /> Subir Avatar</span>
                        )}
                    </Button>
                </div>

                <Button size="sm" onClick={handleAdd} disabled={adding || !name} className="bg-blue-600 hover:bg-blue-500 text-white w-24">
                    {adding ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <UserPlus className="w-4 h-4 mr-1" />}
                    Añadir
                </Button>
            </div>
        </div>
    )
}
