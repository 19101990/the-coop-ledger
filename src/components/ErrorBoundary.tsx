import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Shown instead of the crashed part; `retry` renders that part again. */
  fallback: (retry: () => void) => React.ReactNode;
}

/** Keeps a crash in one part from blanking the whole app. (React only supports this as a class.) */
export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Part of the app crashed:', error, info.componentStack);
  }

  render() {
    if (this.state.crashed) return this.props.fallback(() => this.setState({ crashed: false }));
    return this.props.children;
  }
}
