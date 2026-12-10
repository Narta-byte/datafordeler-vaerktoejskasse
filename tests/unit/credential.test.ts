import { describe, expect, test } from 'vitest';
import { createCredentialStore } from '../../src/lib/credential';

describe('createCredentialStore', () => {
  test('holds nothing until the visitor types a key', () => {
    const store = createCredentialStore();
    expect(store.get()).toBeNull();
    expect(store.has()).toBe(false);
  });

  test('keeps the key until the visitor clears it', () => {
    const store = createCredentialStore();
    store.set('ng-AAPmelsen hemmelig');
    expect(store.get()).toBe('ng-AAPmelsen hemmelig');
    expect(store.has()).toBe(true);
    store.clear();
    expect(store.get()).toBeNull();
    expect(store.has()).toBe(false);
  });

  test('ignores an empty key', () => {
    const store = createCredentialStore();
    store.set('   ');
    expect(store.get()).toBeNull();
  });

  test('keeps two stores apart', () => {
    const first = createCredentialStore();
    const second = createCredentialStore();
    first.set('foerste');
    expect(second.get()).toBeNull();
  });
});