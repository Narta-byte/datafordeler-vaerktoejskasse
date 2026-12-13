import { describe, expect, test } from 'vitest';
import { ACCESS_BY_REGISTER, accessFor, type AccessLevel } from '../../src/lib/access';
import { catalogue, registers, snapshotsPresent } from './support/catalogue';

const levels: AccessLevel[] = ['apiKey', 'request', 'authority'];
const restricted = ['EJF', 'SVR', 'CPRPrivateSector', 'CPRPublicSector'];

describe('access table', () => {
  test('every value names a level, a Danish label and an official source', () => {
    for (const [register, access] of Object.entries(ACCESS_BY_REGISTER)) {
      expect(levels, register).toContain(access.level);
      expect(access.label.trim(), register).not.toBe('');
      expect(access.source.startsWith('https://'), register).toBe(true);
    }
  });

  test('explains a register that rejects an API key', () => {
    for (const [register, access] of Object.entries(ACCESS_BY_REGISTER)) {
      if (access.level === 'apiKey') {
        expect(access.reason, register).toBeUndefined();
        continue;
      }
      expect(access.reason?.trim(), register).not.toBe('');
      expect(access.requestUrl?.startsWith('https://datafordeler.dk/vejledning/brugeradgang/'), register).toBe(true);
    }
  });

  test('marks the four registers that are not open with an API key', () => {
    expect(accessFor('EJF')?.level).toBe('request');
    expect(accessFor('SVR')?.level).toBe('request');
    expect(accessFor('CPRPrivateSector')?.level).toBe('request');
    expect(accessFor('CPRPublicSector')?.level).toBe('authority');
  });

  test('returns nothing for a register outside the table', () => {
    expect(accessFor('Ukendt')).toBeUndefined();
    expect(accessFor('')).toBeUndefined();
  });
});

describe.skipIf(!snapshotsPresent)('access table against the catalogue', () => {
  test('every catalogue register has an access level', () => {
    for (const register of registers) {
      expect(ACCESS_BY_REGISTER[register], register).toBeDefined();
    }
  });

  test('holds no value for a register the catalogue does not list', () => {
    for (const register of Object.keys(ACCESS_BY_REGISTER)) {
      expect(registers, register).toContain(register);
    }
  });

  test('marks every other catalogue register as open with an API key', () => {
    for (const entry of catalogue.schemas) {
      if (restricted.includes(entry.register)) continue;
      expect(accessFor(entry.register)?.level, entry.register).toBe('apiKey');
    }
  });
});