import { ArrowUpRight } from 'lucide-react';
import {
  QUALITY_CONTROL_RULES,
  RESEARCH_QUESTIONS,
  RESEARCH_TRACKS,
  SESSION_MILESTONES,
} from '../data/evidenceTables';

interface ResearchPlanViewProps {
  onOpenReport: (reportId: string) => void;
  onLaunchPresetResearch: (prompt: string) => void;
}

export function ResearchPlanView({
  onOpenReport,
  onLaunchPresetResearch,
}: ResearchPlanViewProps) {
  const totalCreditsSpent = 787;
  const reviewThreshold = 1000;
  const totalCap = 2000;

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      <header className="pb-8 border-b border-stone-200">
        <p className="text-xs font-mono tracking-wider text-stone-500 mb-3">
          RESEARCH PLAN V0.1 · GATED SESSIONS 1–4 &amp; PHASE 3 VERIFIER QUEUE
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-[#141413]">
          Dataset Architecture, Tracks &amp; Run Log
        </h1>
        <p className="mt-3 text-base text-stone-600 max-w-3xl leading-relaxed">
          Operational ledger tracking the 14 research questions, 8 expansion tracks, Sessions 1–4
          growth milestones (0 schema validator errors across every gate), and the 14 quality
          control rules governing Phase 3 independent verification.
        </p>
      </header>

      {/* Session 1–4 Dataset Scale Growth */}
      <section aria-label="Session milestones" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-medium text-[#141413]">
              Sessions 1–4 Run Log (Gates G1–G4 Complete)
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Cumulative dataset rows across all ten canonical JSONL tables.
            </p>
          </div>
          <div className="text-xs font-mono text-stone-600 tabular-nums">
            Total reported spend: {totalCreditsSpent} / {totalCap} cap (review at {reviewThreshold})
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-[#F7F5F0] text-xs font-mono text-stone-600">
                  <th className="py-3 px-4 font-semibold">Session</th>
                  <th className="py-3 px-4 font-semibold">Date &amp; Gate</th>
                  <th className="py-3 px-4 font-semibold text-right">Sources</th>
                  <th className="py-3 px-4 font-semibold text-right">Claims</th>
                  <th className="py-3 px-4 font-semibold text-right">Measurements</th>
                  <th className="py-3 px-4 font-semibold text-right">Relations</th>
                  <th className="py-3 px-4 font-semibold text-right">Gaps</th>
                  <th className="py-3 px-4 font-semibold text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {SESSION_MILESTONES.map((row) => (
                  <tr key={row.session} className="hover:bg-[#FBF9F5] align-top">
                    <td className="py-3.5 px-4 font-semibold text-[#141413] whitespace-nowrap">
                      {row.session}
                    </td>
                    <td className="py-3.5 px-4 min-w-[260px]">
                      <div className="font-mono text-xs text-stone-700">
                        {row.date} · {row.phase}
                      </div>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">{row.summary}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums">
                      {row.sources.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums">
                      {row.claims.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums">
                      {row.measurements.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums">
                      {row.relations.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums">
                      {row.gaps.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right font-semibold text-[#1E3A8A] tabular-nums">
                      {row.credits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Eight Expansion Tracks */}
      <section aria-label="Eight research tracks" className="space-y-5">
        <h2 className="font-editorial text-2xl font-medium text-[#141413]">
          Phase 2 Expansion Tracks (Tracks 1–8)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {RESEARCH_TRACKS.map((track) => {
            const pct = Math.min(100, Math.round((track.creditsSpent / track.creditCap) * 100));
            return (
              <article
                key={track.id}
                className="bg-white border border-stone-200 rounded-lg p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-stone-500">
                  <span>
                    Track {track.id} · Wave {track.wave} · {track.priority}
                  </span>
                  <span className="text-emerald-800 font-medium">{track.status}</span>
                </div>
                <h3 className="font-editorial text-lg font-medium text-[#141413]">{track.name}</h3>
                <p className="text-xs font-mono text-stone-500">Anchors: {track.anchors}</p>
                <p className="text-sm text-stone-700 leading-relaxed">{track.highlights}</p>
                <div className="pt-2 space-y-1">
                  <div className="flex justify-between text-xs font-mono text-stone-600 tabular-nums">
                    <span>Credit spend</span>
                    <span>
                      {track.creditsSpent} / {track.creditCap} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-stone-100 rounded-sm overflow-hidden">
                    <div className="h-full bg-[#1E3A8A]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 14 Research Questions */}
      <section aria-label="Fourteen research questions" className="space-y-5">
        <div>
          <h2 className="font-editorial text-2xl font-medium text-[#141413]">
            Research Questions Index (RQ1–RQ14)
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Launch a targeted live research report directly from any question, or open its
            corresponding catalog dossier.
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-[#F7F5F0] text-xs font-mono text-stone-600">
                  <th className="py-3 px-4 font-semibold">ID</th>
                  <th className="py-3 px-4 font-semibold">Research Question</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Track &amp; Origin</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {RESEARCH_QUESTIONS.map((rq) => (
                  <tr key={rq.id} className="hover:bg-[#FBF9F5] align-top">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#141413] whitespace-nowrap">
                      {rq.id}
                    </td>
                    <td className="py-3.5 px-4 text-stone-800 leading-relaxed max-w-2xl">
                      {rq.question}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-stone-500 whitespace-nowrap">
                      <div>{rq.track}</div>
                      <div className="text-stone-400">{rq.origin}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-stone-700 whitespace-nowrap">
                      {rq.status}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {rq.relatedReportId && (
                          <button
                            type="button"
                            onClick={() => onOpenReport(rq.relatedReportId!)}
                            className="inline-flex items-center gap-0.5 font-mono text-xs font-medium text-[#1E3A8A] hover:underline"
                          >
                            <span>{rq.relatedReportId}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onLaunchPresetResearch(rq.question)}
                          className="text-xs font-medium text-stone-600 hover:text-[#141413] underline decoration-stone-300 underline-offset-2"
                        >
                          Research
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Next Up: Phase 3 Verifier & 14 Quality Control Rules */}
      <section aria-label="Quality control rules" className="space-y-6">
        <div className="bg-white border border-stone-200 rounded-lg p-6 sm:p-8">
          <p className="text-xs font-mono text-[#1E3A8A] font-semibold mb-2">
            NEXT GATE · SESSION 5 / PHASE 3 INDEPENDENT VERIFIER
          </p>
          <h2 className="font-editorial text-2xl font-medium text-[#141413]">
            Phase 3 Audit Queue &amp; 14 Quality Control Rules
          </h2>
          <p className="mt-2 text-sm text-stone-700 leading-relaxed max-w-3xl">
            Session 5 assigns a fresh verifier to re-open a stratified 10% sample (at least 60 read-tier
            rows) and 100% of changed anchor verdicts, starting with the 33 verdict deltas, the 42
            Track 5 claims resting on truncated abstracts, and excerpt-lowered Unverified rows.
          </p>

          <ol className="mt-6 pt-6 border-t border-stone-200 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            {QUALITY_CONTROL_RULES.map((rule) => (
              <li key={rule.num} className="text-sm leading-relaxed">
                <span className="font-mono text-xs font-semibold text-stone-500 mr-2 tabular-nums">
                  {String(rule.num).padStart(2, '0')}.
                </span>
                <strong className="text-[#141413]">{rule.title}:</strong>{' '}
                <span className="text-stone-600">{rule.rule}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
