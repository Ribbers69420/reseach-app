import { Download, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CatalogBrowser } from './components/CatalogBrowser';
import { CitationNetworkView } from './components/CitationNetworkView';
import { EvidenceMatrixView } from './components/EvidenceMatrixView';
import { ModelRegistryView } from './components/ModelRegistryView';
import { OfflineBanner } from './components/OfflineBanner';
import { PrintableReportView } from './components/PrintableReportView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportReader } from './components/ReportReader';
import { ResearchGeneratorModal } from './components/ResearchGeneratorModal';
import { ResearchPlanView } from './components/ResearchPlanView';
import { TopNav, type ActiveTab } from './components/TopNav';
import { SEEDED_REPORTS } from './data/reports';
import type { ResearchReport } from './types/catalog';
import {
  buildCatalogBackupPayload,
  computeNextReportIndex,
  parseCatalogBackupPayload,
  sanitizeStoredReports,
} from './utils/catalogEngine';

const STORAGE_KEY = 'uncharted_fields_generated_reports_v1';

function loadSavedReports(): ResearchReport[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeStoredReports(parsed);
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [printPreviewReportId, setPrintPreviewReportId] = useState<string | null>(null);
  const [networkFocusReportId, setNetworkFocusReportId] = useState<string | null>(null);
  const [generatedReports, setGeneratedReports] = useState<ResearchReport[]>(() =>
    loadSavedReports()
  );
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorInitialPrompt, setGeneratorInitialPrompt] = useState<string | undefined>(
    undefined
  );
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const nextReportIndex = useMemo(() => computeNextReportIndex(allReports), [allReports]);

  const selectedReport = useMemo(
    () => allReports.find((r) => r.id === selectedReportId) ?? null,
    [allReports, selectedReportId]
  );

  const printPreviewReport = useMemo(
    () => allReports.find((r) => r.id === printPreviewReportId) ?? null,
    [allReports, printPreviewReportId]
  );

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setSelectedReportId(null);
    setPrintPreviewReportId(null);
    if (tab !== 'network') {
      setNetworkFocusReportId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReport = (reportId: string) => {
    setActiveTab('catalog');
    setPrintPreviewReportId(null);
    setSelectedReportId(reportId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPrintView = (reportId: string) => {
    setPrintPreviewReportId(reportId);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenInNetwork = (reportId: string) => {
    setSelectedReportId(null);
    setPrintPreviewReportId(null);
    setNetworkFocusReportId(reportId);
    setActiveTab('network');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReportCreated = (report: ResearchReport) => {
    setGeneratedReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
    setGeneratorOpen(false);
    setGeneratorInitialPrompt(undefined);
    setActiveTab('catalog');
    setPrintPreviewReportId(null);
    setSelectedReportId(report.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteGeneratedReport = (reportId: string) => {
    setGeneratedReports((prev) => prev.filter((r) => r.id !== reportId));
    if (selectedReportId === reportId) {
      setSelectedReportId(null);
    }
    if (printPreviewReportId === reportId) {
      setPrintPreviewReportId(null);
    }
  };

  const handleOpenGeneratorWithPrompt = (promptText?: string) => {
    setGeneratorInitialPrompt(promptText);
    setGeneratorOpen(true);
  };

  const handleExportBackup = () => {
    const json = buildCatalogBackupPayload(generatedReports);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uncharted-fields-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      `Exported ${generatedReports.length} local ${generatedReports.length === 1 ? 'dossier' : 'dossiers'} to JSON.`
    );
    window.setTimeout(() => setBackupNotice(null), 4000);
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseCatalogBackupPayload(text);
      if (result.error) {
        setBackupNotice(result.error);
        return;
      }
      if (result.reports.length === 0) {
        setBackupNotice('No valid custom dossiers were found in that backup file.');
        return;
      }

      setGeneratedReports((prev) => {
        const existingIds = new Set([...SEEDED_REPORTS.map((r) => r.id), ...prev.map((r) => r.id)]);
        const merged = [...prev];
        let nextNum = computeNextReportIndex([...SEEDED_REPORTS, ...prev]);

        for (const incoming of result.reports) {
          const safeId = existingIds.has(incoming.id)
            ? `UF-R${String(nextNum++).padStart(2, '0')}`
            : incoming.id;
          existingIds.add(safeId);
          merged.unshift({ ...incoming, id: safeId, isGenerated: true });
        }
        return merged;
      });

      setBackupNotice(
        `Imported ${result.reports.length} ${result.reports.length === 1 ? 'dossier' : 'dossiers'}${
          result.skipped > 0 ? ` (${result.skipped} invalid skipped)` : ''
        }.`
      );
      window.setTimeout(() => setBackupNotice(null), 5000);
    } catch {
      setBackupNotice('Unable to read the selected backup file.');
    }
  };

  if (printPreviewReport) {
    return (
      <PrintableReportView
        report={printPreviewReport}
        onBack={() => {
          setPrintPreviewReportId(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6] text-[#141413]">
      <OfflineBanner />

      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenGenerator={() => handleOpenGeneratorWithPrompt(undefined)}
      />

      <div className="flex-1">
        {selectedReport ? (
          <ReportReader
            key={selectedReport.id}
            report={selectedReport}
            onBack={() => {
              setSelectedReportId(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenPrintView={() => handleOpenPrintView(selectedReport.id)}
            onOpenInNetwork={handleOpenInNetwork}
          />
        ) : activeTab === 'catalog' ? (
          <CatalogBrowser
            reports={allReports}
            onSelectReport={handleOpenReport}
            onPrintReport={handleOpenPrintView}
            onDeleteGeneratedReport={handleDeleteGeneratedReport}
            onOpenGenerator={() => handleOpenGeneratorWithPrompt(undefined)}
          />
        ) : activeTab === 'network' ? (
          <CitationNetworkView
            reports={allReports}
            initialFocusedReportId={networkFocusReportId}
            onOpenReport={handleOpenReport}
            onPrintReport={handleOpenPrintView}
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

      <footer className="mt-16 border-t border-stone-200 bg-[#F5F3EF] print:hidden">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-stone-500">
            <div className="space-y-1">
              <div className="font-mono text-stone-600">
                Uncharted Fields Research Catalog · Evidence Check Rev 1.1 &amp; Research Plan v0.1
              </div>
              {backupNotice && (
                <p role="status" className="text-xs font-medium text-[#1E3A8A]">
                  {backupNotice}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <PWAInstallButton />

              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Backup JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Import catalog JSON backup"
                onChange={(e) => void handleImportBackupFile(e)}
                className="hidden"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-stone-200/80 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
            <span>Offline-ready archival PWA · Self-hostable on Node.js 22+</span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleSelectTab('catalog')}
                className="hover:text-[#141413] transition-colors"
              >
                Catalog
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('network')}
                className="hover:text-[#141413] transition-colors"
              >
                Citation Network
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
        </div>
      </footer>

      <ResearchGeneratorModal
        isOpen={generatorOpen}
        initialPrompt={generatorInitialPrompt}
        nextReportIndex={nextReportIndex}
        onClose={() => {
          setGeneratorOpen(false);
          setGeneratorInitialPrompt(undefined);
        }}
        onReportCreated={handleReportCreated}
      />
    </div>
  );
}
