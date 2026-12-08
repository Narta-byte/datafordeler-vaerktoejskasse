import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { refreshSchemas } from '../../scripts/refresh-schemas.mjs';

const dar = {
  register: 'DAR',
  title: 'Danmarks Adresseregister',
  serviceVersion: 'v3',
  documentationUrl: 'https://datafordeler.dk/dar-docs/',
  sourceUrl: 'https://datafordeler.dk/GraphQLSchema/DAR.graphql',
};
const sdl = 'type Query { DAR_Adresse: String }\n';
const docs = (version = '3.0.0') =>
  `<select id="dataset-versions"><option selected="selected">${version}</option></select>`;

test('refresh pairs the documented version with its schema and leaves the last index intact on failure', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'toolbox-schema-test-'));
  const dir = pathToFileURL(folder + '/');
  try {
    const fakeDownload = async url => new Response(url.pathname.endsWith('.graphql') ? sdl : docs());
    const catalog = await refreshSchemas([dar], dir, fakeDownload);
    const entry = catalog.schemas[0];
    expect(entry).toMatchObject({
      id: 'dar-v3',
      documentedVersion: '3.0.0',
      endpoint: 'https://graphql.datafordeler.dk/DAR/v3',
      sha256: createHash('sha256').update(sdl).digest('hex'),
    });
    expect(await readFile(new URL(entry.file, dir), 'utf8')).toBe(sdl);
    const index = new URL('index.json', dir);
    const saved = await readFile(index, 'utf8');

    await expect(refreshSchemas([dar], dir, async url =>
      new Response(url.pathname.endsWith('.graphql') ? sdl : docs('4.0.0')))).rejects.toThrow('expected v3');
    await expect(refreshSchemas([dar], dir, async url =>
      new Response(url.pathname.endsWith('.graphql') ? '<html>Unavailable</html>' : docs()))).rejects.toThrow('invalid GraphQL SDL');
    expect(await readFile(index, 'utf8')).toBe(saved);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
