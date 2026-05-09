// @ts-nocheck
import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
          return this.props.fallback;
      }
      return (
        <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col items-center justify-center p-8">
          <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-6 max-w-2xl w-full">
              <h2 className="text-xl font-bold text-red-500 mb-4">Something went wrong</h2>
              <div className="bg-black/50 p-4 rounded text-sm text-red-300 font-mono overflow-auto max-h-96">
                <p className="font-bold">{this.state.error && this.state.error.toString()}</p>
                <p className="mt-2 text-xs">{this.state.errorInfo?.componentStack}</p>
              </div>
              <button 
                  onClick={() => window.location.reload()} 
                  className="mt-6 bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-6 rounded-lg"
              >
                  Reload Page
              </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
