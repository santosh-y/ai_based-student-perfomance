import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  firestoreDetails: {
    operationType?: string;
    path?: string | null;
    error?: string;
  } | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      firestoreDetails: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    try {
      const parsed = JSON.parse(error.message) as {
        operationType?: string;
        path?: string | null;
        error?: string;
      };
      if (parsed && parsed.operationType && parsed.error) {
        return {
          hasError: true,
          errorMessage: parsed.error,
          firestoreDetails: parsed,
        };
      }
    } catch {
      // Standard non-JSON error
    }

    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
      firestoreDetails: null,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      firestoreDetails: null,
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080D1A] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-xl bg-[#0F172A] border border-slate-800 p-8 space-y-5">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-100">
                Application Error Encountered
              </h2>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {this.state.errorMessage}
            </p>

            {this.state.firestoreDetails && (
              <div className="rounded-lg bg-[#080D1A] border border-slate-800 p-4 text-xs font-mono text-slate-400 space-y-1">
                <div>Operation: {this.state.firestoreDetails.operationType}</div>
                <div>Path: {this.state.firestoreDetails.path ?? 'N/A'}</div>
              </div>
            )}

            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
