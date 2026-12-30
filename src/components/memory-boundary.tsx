"use client";
import { Component, type ReactNode } from "react";
export default class MemoryBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <section className="memories">
          <h2>Memories unavailable</h2>
          <p>Your connection or room access may have changed.</p>
          <button onClick={() => window.location.reload()}>Reconnect</button>
        </section>
      );
    return this.props.children;
  }
}
