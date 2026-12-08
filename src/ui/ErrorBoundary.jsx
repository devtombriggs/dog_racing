import { Component } from 'react';

// Something in the game threw while drawing a screen: say so, and offer a way back, instead of a blank page.
// (Coins, dogs and progress are kept by the server, and settings by the browser: nothing is lost by starting again.)
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('The game stopped:', error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 24, background: '#17306f', color: '#fff', font: '700 16px/1.5 system-ui, sans-serif', textAlign: 'center' }}>
        <div style={{ maxWidth: 460 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 28 }}>Something went wrong</h1>
          <p style={{ margin: '0 0 16px' }}>The game has stopped. Your coins, dogs and progress are safe. Start it again to carry on.</p>
          <button onClick={() => window.location.reload()} style={{ padding: '12px 22px', border: '3px solid #fff', borderRadius: 14, background: '#ffd23f', color: '#17306f', font: 'inherit', cursor: 'pointer' }}>Start again</button>
          <p style={{ margin: '16px 0 0', opacity: 0.7, fontSize: 12, fontWeight: 400, wordBreak: 'break-word' }}>{String(this.state.error?.message ?? this.state.error)}</p>
        </div>
      </div>
    );
  }
}
