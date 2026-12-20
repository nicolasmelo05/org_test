import type { LiveEvent } from '@test-hub/shared';

type Listener = (event: LiveEvent) => void;

/** Barramento em memória que alimenta o painel ao vivo (SSE). */
export class EventHub {
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(event: LiveEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  get size(): number {
    return this.listeners.size;
  }
}
