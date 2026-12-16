import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while rendering this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed.error && parsed.operationType) {
        message = `Sync permission or network issue during ${parsed.operationType} on ${parsed.path || 'data'}.`;
      }
    } catch {
      if (error.message) message = error.message.slice(0, 220);
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#06090F] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full glass-panel border rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-semibold text-white">Playback view interrupted</h1>
            <p className="text-sm text-slate-400 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1D6FFF] hover:bg-[#3B82FF] text-white transition-colors"
            >
              Return to Muse Six
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
