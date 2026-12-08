import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { t } from '@/i18n';

interface State {
  error?: Error;
}

/** Keeps the app frame alive when a page throws while rendering; 重试 remounts the page, the tab bar stays usable. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = {};

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('render error', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const m = t();
    return (
      <div className="card" role="alert">
        <h2>{m.common.errorTitle}</h2>
        <p className="muted">{m.common.errorBody}</p>
        <p className="caption muted" style={{ wordBreak: 'break-word' }}>
          {this.state.error.message}
        </p>
        <div className="row">
          <button type="button" className="btn" onClick={() => this.setState({ error: undefined })}>
            {m.common.retry}
          </button>
          <Link to="/" className="btn secondary" onClick={() => this.setState({ error: undefined })}>
            {m.common.goHome}
          </Link>
        </div>
      </div>
    );
  }
}
