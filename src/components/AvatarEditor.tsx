'use client'

import { useState } from "react"
import { Pencil, Check, X, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"

export function AvatarEditor({ playerId, currentAvatar }: { playerId: string, currentAvatar?: string }) {
    const [isOpen, setIsOpen] = useState(false)
    const [isLoading, setIsLoading] = useState(false)

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setIsLoading(true)

        try {
            const formData = new FormData(e.currentTarget)
            const { uploadAndSetAvatar } = await import('@/actions/profile')
            const result = await uploadAndSetAvatar(playerId, formData)
            if (!result.success) {
                alert(result.message)
                return
            }
            setIsOpen(false)
        } catch (error) {
            console.error(error)
            alert('Error updating avatar')
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Editar avatar" className="absolute bottom-0 right-0 rounded-full bg-neutral-900 border border-neutral-700 hover:bg-neutral-800 h-8 w-8">
                    <Pencil className="w-4 h-4 text-neutral-400" />
                </Button>
            </DialogTrigger>
            <DialogContent className="bg-neutral-900 border-neutral-800 text-neutral-100">
                <DialogHeader>
                    <DialogTitle>Editar Avatar</DialogTitle>
                    <DialogDescription className="text-neutral-400">
                        Sube una imagen para el perfil del piloto.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 py-4">
                    <div className="flex justify-center">
                        {currentAvatar ? (
                            <img src={currentAvatar} alt="Current" className="w-24 h-24 rounded-full object-cover border-4 border-neutral-800 opacity-50" />
                        ) : (
                            <div className="w-24 h-24 rounded-full bg-neutral-800 flex items-center justify-center border-4 border-neutral-700">
                                <span className="text-xs text-neutral-400">Actual</span>
                            </div>
                        )}
                    </div>

                    <Input
                        aria-label="Imagen del avatar"
                        name="file"
                        type="file"
                        accept="image/*"
                        className="bg-neutral-950 border-neutral-800 text-neutral-100 file:text-neutral-100 file:bg-neutral-800 file:border-0 file:rounded-md file:mr-4 file:px-2 file:py-1"
                        required
                    />

                    <div className="flex gap-2 justify-end">
                        <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="border-neutral-700 text-neutral-200 hover:bg-neutral-800 hover:text-neutral-100">Cancel</Button>
                        <Button type="submit" disabled={isLoading} className="bg-blue-600 hover:bg-blue-700 text-white">
                            {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Subir y Guardar
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    )
}
