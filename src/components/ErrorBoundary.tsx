import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncharted Fields ErrorBoundary caught:', error, info.componentStack);
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleResetLocalState = () => {
    try {
      window.localStorage.removeItem('uncharted_fields_generated_reports_v1');
    } catch {
      // Ignore storage access errors
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F8F6] text-[#141413] flex items-center justify-center p-6">
          <div
            role="alert"
            className="max-w-lg w-full bg-white border border-stone-200 rounded-lg p-8 space-y-5"
          >
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="text-xs font-mono font-semibold uppercase tracking-wider">
                Catalog View Recovery
              </p>
            </div>
            <h1 className="font-editorial text-2xl font-medium text-[#141413]">
              The catalog view encountered an unexpected error
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              Your seeded Uncharted Fields archive is intact. You can retry rendering the current
              view, or clear corrupted locally stored dossiers if a bad import caused the issue.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono text-stone-500 bg-[#F9F8F6] border border-stone-200 rounded p-3 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleRecover}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Retry View</span>
              </button>
              <button
                type="button"
                onClick={this.handleResetLocalState}
                className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition-colors"
              >
                Clear Local Custom Dossiers
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
