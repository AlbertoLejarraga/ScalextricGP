'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Trophy, Users, Home } from 'lucide-react'
import { useEffect, useState } from 'react'


export function GlobalNav() {
    const pathname = usePathname()
    // Extract competition ID from path if present
    const match = pathname.match(/\/competition\/([^\/]+)/)
    const competitionId = match ? match[1] : null

    // Simple Race Clock
    const [time, setTime] = useState<string | null>(null)

    useEffect(() => {
        // Hydration fix: only show time after mount
        setTime(new Date().toLocaleTimeString())
        const timer = setInterval(() => {
            setTime(new Date().toLocaleTimeString())
        }, 1000)
        return () => clearInterval(timer)
    }, [])

    return (
        <nav className="fixed top-0 left-0 right-0 z-50 bg-neutral-950/80 backdrop-blur-md border-b border-white/5 shadow-2xl shadow-black/50">
            <div className="max-w-[1800px] mx-auto px-4 h-16 flex items-center justify-between">

                {/* Logo & ID */}
                <div className="flex items-center gap-4">
                    <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity group">
                        <div className="w-8 h-8 bg-gradient-to-tr from-blue-600 to-purple-600 rounded flex items-center justify-center transform group-hover:skew-x-[-10deg] transition-transform">
                            <Trophy className="w-4 h-4 text-white" />
                        </div>
                        <div className="flex flex-col">
                            <span className="font-bold text-xl sm:text-2xl italic bg-gradient-to-r from-white to-neutral-400 bg-clip-text text-transparent drop-shadow-[0_1px_2px_#0008] pr-1">
                                SCALEXTRIC GP
                            </span>
                            {/* Optional: We could fetch name here if we had a client-side context or lightweight fetch. 
                                 For now, we'll keep it clean as requested title change might need server data or context.
                                 Let's stick to the user Request: "En la parte del título... quiero que aparezca también el nombre de la competición actual"
                                 Since this is a client component, we might not have the name easily without fetching.
                                 Let's keep it simple: Show 'OFFICIAL TIMING' or similar if no name is available, 
                                 OR, if the user really wants the competition name here, we'd need to pass it via a Provider or fetch it.
                                 Given constraints, let's try to see if we can get it from a layout prop in the future, 
                                 but for now let's prioritize the CLOCK and Layout.
                                 
                                 Update on Re-read: "aparezca también el nombre de la competición actual dado al iniciar la configuración".
                                 This implies persistence. 
                                 I'll add a lightweight fetch effect for the name if competitionId exists.
                             */}
                            {competitionId && <CompetitionNameDisplay key={competitionId} id={competitionId} />}
                        </div>
                    </Link>
                </div>

                {/* Center: Race Clock */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden md:flex flex-col items-center justify-center group cursor-default">
                    <div className="px-6 py-1 bg-black/50 border border-white/10 rounded-full backdrop-blur-sm group-hover:border-red-500/30 transition-colors">
                        <span className="font-mono text-2xl font-bold bg-gradient-to-r from-red-500 to-yellow-500 bg-clip-text text-transparent tracking-widest tabular-nums leading-none">
                            {time || '--:--:--'}
                        </span>
                    </div>
                    <div className="text-[10px] font-bold text-neutral-400 tracking-[0.3em] mt-0.5 uppercase">Race Control Time</div>
                </div>

                {/* Right: Nav Links */}
                <div className="flex items-center gap-1 sm:gap-4">
                    <NavLink href="/" active={pathname === '/'} icon={<Home className="w-4 h-4" />} label="Inicio" />
                    <NavLink href="/stats" active={pathname.startsWith('/stats')} icon={<Users className="w-4 h-4" />} label="Pilotos" />
                </div>
            </div>
        </nav>
    )
}

// Helper to fetch/display name
function CompetitionNameDisplay({ id }: { id: string }) {
    const [name, setName] = useState<string | null>(null)

    useEffect(() => {
        const controller = new AbortController()

        // Simple fetch to get competition name
        const fetchName = async () => {
            const { createClient } = await import('@/lib/supabase-client')
            if (controller.signal.aborted) return

            const supabase = createClient()
            const { data } = await supabase
                .from('competitions')
                .select('name')
                .eq('id', id)
                .abortSignal(controller.signal)
                .single()

            if (!controller.signal.aborted && data) setName(data.name)
        }
        fetchName()
        return () => controller.abort()
    }, [id])

    if (!name) return null
    return (
        <span className="text-[10px] uppercase font-bold text-neutral-100 tracking-wider">
            {name}
        </span>
    )
}

function NavLink({ href, active, icon, label }: { href: string, active: boolean, icon: any, label: string }) {
    return (
        <Link
            href={href}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${active
                ? 'bg-white/10 text-white'
                : 'text-neutral-400 hover:text-neutral-100 hover:bg-white/5'
                }`}
        >
            {icon}
            <span className="hidden sm:inline">{label}</span>
        </Link>
    )
}
