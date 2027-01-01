import { createClient } from "@/lib/supabase";
import { CreateCompetitionForm } from "@/components/CreateCompetitionForm";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import Link from 'next/link';
import { Calendar, Trophy, ChevronRight } from 'lucide-react';

async function getHistory() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('competitions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10); // Show recent 10
  return data || [];
}

export default async function Home() {
  const competitions = await getHistory();

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-8">

        {/* Main Create Card */}
        <Card className="bg-neutral-900 border-neutral-800 text-neutral-100">
          <CardHeader>
            <CardTitle className="text-4xl sm:text-5xl font-bold italic text-neutral-100 text-shadow-[0_1px_2px_#0008] mb-2 uppercase">Scalextric GP</CardTitle>
            <CardDescription className="text-neutral-200 font-medium">
              Gestor de Torneos Profesional
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateCompetitionForm />
          </CardContent>
        </Card>

        {/* History Section */}
        {competitions.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-xl font-semibold text-neutral-100 px-1">Historial de Competiciones</h3>
            <div className="grid gap-3">
              {competitions.map(comp => (
                <Link key={comp.id} href={comp.status === 'setup' ? `/competition/${comp.id}/setup` : `/competition/${comp.id}/live`}>
                  <div className="bg-neutral-900/50 border border-neutral-800 p-4 rounded-lg flex items-center justify-between hover:bg-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group">
                    <div className="space-y-1">
                      <div className="font-medium text-neutral-100 group-hover:text-blue-400 transition-colors">
                        {comp.name}
                      </div>
                      <div className="text-xs text-neutral-400 flex items-center gap-2">
                        <Calendar className="w-3 h-3" />
                        {new Date(comp.created_at).toLocaleDateString()}

                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider ${comp.status === 'finished' ? 'bg-neutral-800 text-neutral-400 border border-neutral-700' :
                          comp.status === 'active' ? 'bg-green-900/30 text-green-400 border border-green-900/50 animate-pulse' :
                            'bg-blue-900/30 text-blue-400 border border-blue-900/50'
                          }`}>
                          {comp.status === 'finished' ? 'Finalizada' : comp.status === 'active' ? 'En Vivo' : 'Setup'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-neutral-600 group-hover:text-white" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Footer Attribution */}
      <div className="mt-12 py-8 border-t border-white/5 w-full max-w-2xl text-center">
        <p className="text-xs font-black tracking-[0.2em] text-neutral-400 uppercase italic">
          Created by @alberto_leja
        </p>
      </div>
    </div>
  )
}
