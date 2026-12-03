/**
 * Runs tasks one after another per key (a mailbox), in the order they were added; tasks of
 * different keys run side by side. A task that fails does not stop the ones after it.
 */
export class KeyedSerialQueue {
  private readonly tails = new Map<string, Promise<void>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const result = previous.then(task);
    const tail = result.then(() => undefined, () => undefined);
    this.tails.set(key, tail);
    // Nothing kept once the key has nothing left to run
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return result;
  }

  /** Whether tasks of this key are still running or waiting. */
  isBusy(key: string): boolean {
    return this.tails.has(key);
  }
}
