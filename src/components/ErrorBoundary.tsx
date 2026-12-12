import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'page' | 'section';
  title?: string;
  description?: string;
  onBack?: () => void;
  backLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {
      hasError: true,
      message: 'Something went wrong while loading this section — please try again',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[MidhulaFarmHut] ErrorBoundary caught:', error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      const {
        variant = 'page',
        title = 'Something went wrong',
        description,
        onBack,
        backLabel = 'Back to Store',
      } = this.props;

      const displayMessage =
        description ||
        this.state.message ||
        'Something went wrong while loading this section — please try again';

      if (variant === 'section') {
        return (
          <div className="site-container py-12">
            <div className="rounded-xl metal-card p-6 text-center max-w-md mx-auto space-y-3">
              <div className="mx-auto w-11 h-11 rounded-full bg-[#D61F93]/15 border border-[#D61F93]/40 text-[#FF5EBB] flex items-center justify-center">
                <AlertTriangle size={20} aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-[#F4F4F6] m-0">{title}</h2>
              <p className="text-sm text-[#A6A6AE] m-0">{displayMessage}</p>
              <div className="pt-1 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="btn-pill btn-primary"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Try Again</span>
                </button>
              </div>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[#0C0C0D] text-[#D7D7DC] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl metal-card p-7 text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-[#D61F93]/15 border border-[#D61F93]/40 text-[#FF5EBB] flex items-center justify-center">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg uppercase tracking-wider text-[#F4F4F6] m-0">
              {title}
            </h1>
            <p className="text-sm text-[#A6A6AE] mt-2 mb-6 break-words">{displayMessage}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-pill btn-primary"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reload Page</span>
              </button>
              {onBack && (
                <button type="button" onClick={onBack} className="btn-pill btn-outline">
                  <span>{backLabel}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
