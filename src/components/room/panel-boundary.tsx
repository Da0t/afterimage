"use client";
import { Component, type ReactNode } from "react";

/** Keeps the room usable when one panel fails, for example after access is removed. */
export default class PanelBoundary extends Component<
  {
    title: string;
    className?: string;
    /** Shows nothing when it fails. */
    silent?: boolean;
    children: ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed && this.props.silent) return null;
    if (this.state.failed)
      return (
        <section className={this.props.className}>
          <h2>{this.props.title} unavailable</h2>
          <p>
            Your connection dropped, or you no longer have access to this room.
          </p>
          <button onClick={() => window.location.reload()}>Reconnect</button>
        </section>
      );
    return this.props.children;
  }
}
