/**
 * The offline check the release workflow runs against the downloaded snapshots.
 *
 * It reads `public/schemas/index.json` and the SDL files beside it, and checks
 * what the builder depends on: every snapshot parses, every register exposes a
 * query, every root accepts a minimal query, the catalogue version matches the
 * endpoint, and no committed file carries a credential. When the snapshots are
 * not present the suite skips with a message that names the missing file, so a
 * green run always says whether the snapshots were checked.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildSchema, validateSchema, type GraphQLSchema } from 'graphql';
import { describe, expect, test } from 'vitest';
import type { CatalogueEntry } from '../../src/lib/catalog';
import { fieldsOf, roots } from '../../src/lib/schema';
import { validateQuery } from '../../src/lib/validate';
import { catalogue, repository, schemaDirectory, snapshotsPresent } from './support/catalogue';

function read(entry: CatalogueEntry): string {
  return readFileSync(join(schemaDirectory, entry.file), 'utf8');
}

function build(entry: CatalogueEntry): GraphQLSchema {
  return buildSchema(read(entry));
}

/** One scalar leaf below a type, deep enough to reach a real field. */
function leafPath(schema: GraphQLSchema, typeName: string | null, depth = 0): string[] | null {
  if (!typeName || depth > 5) return null;
  for (const field of fieldsOf(schema, typeName)) {
    if (field.name.startsWith('__')) continue;
    if (!field.hasChildren) return [field.name];
    const nested = leafPath(schema, field.typeName, depth + 1);
    if (nested) return [field.name, ...nested];
  }
  return null;
}

function render(path: string[]): string {
  return path.map(step => `      ${step}`).join('\n');
}

/** The smallest value that satisfies a required argument. */
function minimalValue(argument: { typeText: string; kind: string }): string {
  if (argument.kind === 'input' || argument.kind === 'list') return argument.kind === 'input' ? '{}' : '[]';
  if (/Int|Float/.test(argument.typeText)) return '0';
  if (/Boolean/.test(argument.typeText)) return 'false';
  return '""';
}

describe.skipIf(!snapshotsPresent)('schema snapshots', () => {
  test('the catalogue lists registers', () => {
    expect(catalogue.schemas.length).toBeGreaterThan(0);
  });

  test('every snapshot parses and validates', { timeout: 120_000 }, () => {
    for (const entry of catalogue.schemas) {
      const schema = build(entry);
      expect(validateSchema(schema), entry.register).toEqual([]);
    }
  });

  test('every snapshot declares query fields', { timeout: 120_000 }, () => {
    for (const entry of catalogue.schemas) {
      const schema = build(entry);
      expect(roots(schema).length, entry.register).toBeGreaterThan(0);
    }
  });

  test('the catalogue version matches the endpoint', () => {
    for (const entry of catalogue.schemas) {
      const segments = new URL(entry.endpoint).pathname.split('/').filter(Boolean);
      expect(segments.at(-1), `${entry.register} endpoint`).toBe(entry.serviceVersion);
    }
  });

  test('every snapshot file matches its digest', () => {
    for (const entry of catalogue.schemas) {
      const digest = createHash('sha256').update(read(entry)).digest('hex');
      expect(digest, entry.register).toBe(entry.sha256);
    }
  });

  test('every root accepts a minimal query', { timeout: 180_000 }, () => {
    for (const entry of catalogue.schemas) {
      const schema = build(entry);
      for (const root of roots(schema)) {
        const entity = leafPath(schema, root.nodeTypeName);
        expect(entity, `${entry.register} ${root.name}`).not.toBeNull();
        if (!entity) continue;
        const paging = root.arguments.some(argument => argument.name === 'first');
        const required = root.arguments
          .filter(argument => argument.isRequired)
          .map(argument => `${argument.name}: ${minimalValue(argument)}`);
        const argumentsText = [...required, ...(paging ? ['first: 1'] : [])].join(', ');
        const call = argumentsText ? `${root.name}(${argumentsText})` : root.name;
        const wrapper =
          root.shape === 'connection' ? `\n    nodes {\n${render(entity)}\n    }` : `\n${render(entity)}`;
        const text = `{\n  ${call} {${wrapper}\n  }\n}`;
        expect(validateQuery(text, schema), `${entry.register} ${root.name}\n${text}`).toEqual([]);
      }
    }
  });
});

describe('committed files', () => {
  const skip = new Set(['.git', 'node_modules', 'dist', 'test-results', 'playwright-report', 'coverage']);
  const credential = /(apiKey|api_key|api-key|secret|password|client_id|client_secret)\s*[:=]\s*["']?[A-Za-z0-9_-]{20,}/i;

  function files(directory: string): string[] {
    const found: string[] = [];
    for (const name of readdirSync(directory)) {
      if (skip.has(name)) continue;
      const path = join(directory, name);
      const stats = statSync(path);
      if (stats.isDirectory()) found.push(...files(path));
      else if (stats.size < 5_000_000) found.push(path);
    }
    return found;
  }

  test('no committed file carries a credential', () => {
    const offenders: string[] = [];
    for (const path of files(repository)) {
      const text = readFileSync(path, 'utf8');
      const match = credential.exec(text);
      if (match) offenders.push(`${path.slice(repository.length)}: ${match[0].slice(0, 40)}`);
    }
    expect(offenders).toEqual([]);
  });
});