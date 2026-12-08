import { useEffect, useMemo, useState } from 'react';
import { CatalogBrowser } from './components/CatalogBrowser';
import { EvidenceMatrixView } from './components/EvidenceMatrixView';
import { ModelRegistryView } from './components/ModelRegistryView';
import { ReportReader } from './components/ReportReader';
import { ResearchGeneratorModal } from './components/ResearchGeneratorModal';
import { ResearchPlanView } from './components/ResearchPlanView';
import { TopNav, type ActiveTab } from './components/TopNav';
import { SEEDED_REPORTS } from './data/reports';
import type { ResearchReport } from './types/catalog';

const STORAGE_KEY = 'uncharted_fields_generated_reports_v1';

function loadSavedReports(): ResearchReport[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [generatedReports, setGeneratedReports] = useState<ResearchReport[]>(() =>
    loadSavedReports()
  );
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorInitialPrompt, setGeneratorInitialPrompt] = useState<string | undefined>(
    undefined
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(generatedReports));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [generatedReports]);

  const allReports = useMemo(
    () => [...generatedReports, ...SEEDED_REPORTS],
    [generatedReports]
  );

  const selectedReport = useMemo(
    () => allReports.find((r) => r.id === selectedReportId) ?? null,
    [allReports, selectedReportId]
  );

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setSelectedReportId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReport = (reportId: string) => {
    setActiveTab('catalog');
    setSelectedReportId(reportId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReportCreated = (report: ResearchReport) => {
    setGeneratedReports((prev) => [report, ...prev]);
    setGeneratorOpen(false);
    setGeneratorInitialPrompt(undefined);
    setActiveTab('catalog');
    setSelectedReportId(report.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteGeneratedReport = (reportId: string) => {
    setGeneratedReports((prev) => prev.filter((r) => r.id !== reportId));
    if (selectedReportId === reportId) {
      setSelectedReportId(null);
    }
  };

  const handleOpenGeneratorWithPrompt = (promptText?: string) => {
    setGeneratorInitialPrompt(promptText);
    setGeneratorOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6] text-[#141413]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenGenerator={() => handleOpenGeneratorWithPrompt(undefined)}
      />

      <div className="flex-1">
        {selectedReport ? (
          <ReportReader
            report={selectedReport}
            onBack={() => {
              setSelectedReportId(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'catalog' ? (
          <CatalogBrowser
            reports={allReports}
            onSelectReport={handleOpenReport}
            onDeleteGeneratedReport={handleDeleteGeneratedReport}
            onOpenGenerator={() => handleOpenGeneratorWithPrompt(undefined)}
          />
        ) : activeTab === 'evidence' ? (
          <EvidenceMatrixView onOpenReport={handleOpenReport} />
        ) : activeTab === 'models' ? (
          <ModelRegistryView onOpenReport={handleOpenReport} />
        ) : (
          <ResearchPlanView
            onOpenReport={handleOpenReport}
            onLaunchPresetResearch={(q) => handleOpenGeneratorWithPrompt(q)}
          />
        )}
      </div>

      <footer className="mt-16 border-t border-stone-200 bg-[#F5F3EF]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-stone-500">
          <div className="font-mono">
            Uncharted Fields Research Catalog · Evidence Check Rev 1.1 &amp; Research Plan v0.1
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectTab('catalog')}
              className="hover:text-[#141413] transition-colors"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('evidence')}
              className="hover:text-[#141413] transition-colors"
            >
              Evidence Matrix
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('models')}
              className="hover:text-[#141413] transition-colors"
            >
              Model Registry
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('plan')}
              className="hover:text-[#141413] transition-colors"
            >
              Research Plan
            </button>
          </div>
        </div>
      </footer>

      <ResearchGeneratorModal
        isOpen={generatorOpen}
        initialPrompt={generatorInitialPrompt}
        nextReportIndex={SEEDED_REPORTS.length + generatedReports.length + 1}
        onClose={() => {
          setGeneratorOpen(false);
          setGeneratorInitialPrompt(undefined);
        }}
        onReportCreated={handleReportCreated}
      />
    </div>
  );
}
