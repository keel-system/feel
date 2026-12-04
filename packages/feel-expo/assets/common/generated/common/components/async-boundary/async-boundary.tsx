import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { messages } from '../../messages';
import { Alert } from '../alert/alert';
import { Button } from '../button/button';
import { Loading, Skeleton } from '../loading/loading';

interface ErrorBoundaryProps {
  onReset: () => void;
  children: ReactNode;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  reset = () => {
    this.props.onReset();
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Alert
        tone="error"
        actions={
          <Button size="sm" onPress={this.reset}>
            {messages.retry}
          </Button>
        }
      >
        {messages.error}
      </Alert>
    );
  }
}

export interface AsyncBoundaryProps {
  /** loading: of the section in the design. */
  loading?: 'spinner' | 'skeleton';
  children: ReactNode;
}

/**
 * Loading and error states of one section that reads with useSuspenseQuery: the rest of the screen
 * keeps working while it loads or fails, and Retry refetches only its queries.
 */
export function AsyncBoundary({ loading = 'spinner', children }: AsyncBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary onReset={reset}>
          <Suspense fallback={loading === 'skeleton' ? <Skeleton /> : <Loading />}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
