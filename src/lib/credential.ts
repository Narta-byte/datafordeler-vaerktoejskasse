/**
 * The visitor's API key, held in the page and never written to a link.
 *
 * The key reaches the network only through `buildGetUrl` on the visitor's
 * explicit live open, and only at the endpoint the catalogue names for the
 * selected register.
 */
export interface CredentialStore {
  set(value: string): void;
  get(): string | null;
  has(): boolean;
  clear(): void;
}

/** A store that keeps one key for one page. Nothing is written to storage. */
export function createCredentialStore(): CredentialStore {
  let value: string | null = null;
  return {
    set(next: string): void {
      const trimmed = next.trim();
      value = trimmed === '' ? null : trimmed;
    },
    get(): string | null {
      return value;
    },
    has(): boolean {
      return value !== null;
    },
    clear(): void {
      value = null;
    },
  };
}