export type EventHandler<TPayload> = (payload: TPayload) => void;
export type Unsubscribe = () => void;

/**
 * Strongly-typed synchronous EventBus for cross-system communication.
 * Pure TypeScript with zero DOM/React dependencies.
 */
export class EventBus<TEvents extends { [K in keyof TEvents]: unknown }> {
  private readonly listeners = new Map<keyof TEvents, Set<EventHandler<never>>>();

  on<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): Unsubscribe {
    let bucket = this.listeners.get(event);
    if (bucket === undefined) {
      bucket = new Set<EventHandler<never>>();
      this.listeners.set(event, bucket);
    }
    bucket.add(handler as EventHandler<never>);
    return () => {
      this.off(event, handler);
    };
  }

  once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): Unsubscribe {
    const unsubscribe = this.on(event, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  off<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): void {
    const bucket = this.listeners.get(event);
    if (bucket === undefined) {
      return;
    }
    bucket.delete(handler as EventHandler<never>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
    const bucket = this.listeners.get(event);
    if (bucket === undefined || bucket.size === 0) {
      return;
    }
    // Snapshot listeners so handlers may safely unsubscribe during emit
    const snapshot = Array.from(bucket) as Array<EventHandler<TEvents[K]>>;
    for (const handler of snapshot) {
      handler(payload);
    }
  }

  listenerCount<K extends keyof TEvents>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  clear(): void {
    this.listeners.clear();
  }
}
