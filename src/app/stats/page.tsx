import { createClient } from "@/lib/supabase";
import Link from 'next/link';
import { Card, CardContent } from "@/components/ui/card";
import { GlobalNav } from "@/components/GlobalNav";

async function getGlobalPlayers() {
    const supabase = await createClient();
    const { data } = await supabase
        .from('global_players')
        .select('*')
        .order('name');
    return data || [];
}

export default async function StatsIndexPage() {
    const players = await getGlobalPlayers();

    return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 pt-20 pb-10 px-4">
            <GlobalNav />
            <div className="max-w-5xl mx-auto space-y-8">
                <div className="text-center space-y-2">
                    <h1 className="text-4xl sm:text-5xl font-semibold bg-gradient-to-br from-white to-neutral-500 bg-clip-text text-transparent drop-shadow-[0_1px_2px_#0008]">
                        Pilotos Registrados
                    </h1>
                    <p className="text-neutral-200">Salón de la Fama - Histórico Global</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {players.map(p => (
                        <Link key={p.id} href={`/stats/${p.id}`} className="group">
                            <Card className="bg-neutral-900/50 border-neutral-800 hover:bg-neutral-800 transition-all hover:border-blue-900/50 overflow-hidden">
                                <CardContent className="p-6 flex flex-col items-center gap-4">
                                    {p.avatar_url ? (
                                        <div className="relative w-20 h-20">
                                            <img src={p.avatar_url} className="w-full h-full rounded-full object-cover border-2 border-neutral-700 group-hover:border-blue-500 transition-colors" />
                                        </div>
                                    ) : (
                                        <div className="w-20 h-20 rounded-full bg-neutral-800 flex items-center justify-center text-2xl font-bold text-neutral-400 border-2 border-dashed border-neutral-700 group-hover:border-blue-500 transition-colors">
                                            {p.name.charAt(0)}
                                        </div>
                                    )}
                                    <span className="font-medium truncate w-full text-center group-hover:text-blue-400 transition-colors">
                                        {p.name}
                                    </span>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    )
}
