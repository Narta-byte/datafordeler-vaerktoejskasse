import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { discoverSchemaSources, refreshSchemas } from '../../scripts/refresh-schemas.mjs';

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

const discoveryManifest = {
  catalogueUrl: 'https://datafordeler.dk/api/dataoverview/get?id=1101',
  versionFeedUrl: 'https://datafordeler.dk/api/graphqlversion/get',
  requiredRegisters: ['DAR', 'CPRPublicSector'],
  variants: {
    CPRPublicSector: {
      queryPrefix: 'CPRCustom_PublicSectorPerson',
      endpointPath: '/CPR/custom/PublicSector',
    },
  },
};

function dataset(register, type = 'GraphQL Schema') {
  return {
    fileDownloadServiceId: register,
    title: `${register} GraphQL skema`,
    url: `/dataoversigt/example/${register.toLowerCase()}-graphql-skema/`,
    info: { serviceType: { title: type } },
  };
}

function catalogueDownload(datasets, publishedVersions = []) {
  return async url => {
    if (url.href === discoveryManifest.catalogueUrl) {
      return Response.json({ status: 'ok', result: [{ datasets }] });
    }
    if (url.href === discoveryManifest.versionFeedUrl) return Response.json(publishedVersions);
    const route = datasets.find(item => item.url === url.pathname);
    if (route) return new Response(docs(route.fileDownloadServiceId === 'CPRPublicSector' ? '4.0.0' : '2.0.0'));
    const register = url.pathname.match(/^\/GraphQLSchema\/(\w+)\.graphql$/)?.[1];
    if (register && datasets.some(item => item.fileDownloadServiceId === register && item.info.serviceType.title === 'GraphQL Schema')) {
      const field = register === 'CPRPublicSector' ? 'CPRCustom_PublicSectorPerson' : `${register}_Entry`;
      return new Response(`type Query { ${field}: String }\n`);
    }
    return new Response(null, { status: 404 });
  };
}

test('discovery refreshes every public schema and pairs versions with the appropriate service route', async () => {
  const datasets = [dataset('DAR'), dataset('CPRPublicSector'), dataset('NEW'), dataset('Filtered', 'GraphQL Query')];
  const fetchFile = catalogueDownload(datasets, [{ schemaName: 'DAR', versionNumber: 3 }]);
  const folder = await mkdtemp(join(tmpdir(), 'toolbox-discovery-test-'));
  const dir = pathToFileURL(folder + '/');
  try {
    const sources = await discoverSchemaSources(discoveryManifest, fetchFile);
    const catalog = await refreshSchemas(sources, dir, fetchFile);
    expect(catalog.schemas.map(schema => schema.register)).toEqual(['CPRPublicSector', 'DAR', 'NEW']);
    expect(catalog.schemas).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'cprpublicsector-v4',
        endpoint: 'https://graphql.datafordeler.dk/CPR/custom/PublicSector/v4',
      }),
      expect.objectContaining({ id: 'dar-v3', documentedVersion: '2.0.0', serviceVersion: 'v3' }),
      expect.objectContaining({ id: 'new-v2', documentedVersion: '2.0.0' }),
    ]));
    const saved = await readFile(new URL('index.json', dir), 'utf8');
    const missingExport = async url => url.pathname === '/GraphQLSchema/NEW.graphql'
      ? new Response(null, { status: 404 })
      : fetchFile(url);
    await expect(refreshSchemas(sources, dir, missingExport)).rejects.toThrow('/GraphQLSchema/NEW.graphql returned HTTP 404');
    expect(await readFile(new URL('index.json', dir), 'utf8')).toBe(saved);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('discovery reports missing required exports and rejects an off-site documentation link', async () => {
  await expect(discoverSchemaSources(discoveryManifest, catalogueDownload([dataset('DAR')])))
    .rejects.toThrow('missing schemas for CPRPublicSector');
  const foreign = { ...dataset('DAR'), url: 'https://example.com/dataoversigt/foreign/' };
  await expect(discoverSchemaSources(discoveryManifest, catalogueDownload([foreign, dataset('CPRPublicSector')])))
    .rejects.toThrow('does not link to a Datafordeler documentation page');
});
