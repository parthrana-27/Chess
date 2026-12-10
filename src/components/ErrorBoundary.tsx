import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060911] p-6 text-slate-100">
          <div className="max-w-md rounded-xl border border-slate-800 bg-[#0D1322] p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              <h2 className="font-display text-lg font-semibold">Something went wrong</h2>
            </div>
            <p className="mb-4 text-sm text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              Reload OpeningIQ
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
