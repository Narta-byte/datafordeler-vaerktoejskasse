import { describe, expect, test } from 'vitest';
import { CatalogueError, catalogueUrl, loadCatalogue, parseCatalogue } from '../../src/lib/catalog';
import { INDEX_PATH, SMALL_CATALOGUE, fakeFetch, fixtureFiles } from './helpers';

const base = '/datafordeler-vaerktoejskasse/';

describe('parseCatalogue', () => {
  test('reads the catalogue written by the refresh script', () => {
    const catalogue = parseCatalogue(SMALL_CATALOGUE);
    expect(catalogue.schemas).toHaveLength(2);
    expect(catalogue.schemas[0]).toMatchObject({
      register: 'DAR',
      id: 'dar-v3',
      serviceVersion: 'v3',
      endpoint: 'https://graphql.datafordeler.dk/DAR/v3',
      file: 'dar-v3.67b913d3dcc679.graphql',
    });
  });

  test('keeps every register in arrival order', () => {
    const catalogue = parseCatalogue(SMALL_CATALOGUE);
    expect(catalogue.schemas.map(entry => entry.register)).toEqual(['DAR', 'CPRPrivateSector']);
  });

  test.each([
    ['an object without schemas', { downloadedAt: '2026-12-08T18:51:06.773Z' }],
    ['a null body', null],
    ['an array body', []],
  ])('rejects %s', (_name, body) => {
    expect(() => parseCatalogue(body)).toThrow(CatalogueError);
  });

  test('rejects a register without an endpoint', () => {
    const broken = structuredClone(SMALL_CATALOGUE);
    delete (broken.schemas[0] as { endpoint?: string }).endpoint;
    expect(() => parseCatalogue(broken)).toThrow(/DAR.*endpoint/i);
  });

  test('rejects an endpoint that is not an official https service URL', () => {
    const broken = structuredClone(SMALL_CATALOGUE);
    broken.schemas[0].endpoint = 'http://graphql.datafordeler.dk/DAR/v3';
    expect(() => parseCatalogue(broken)).toThrow(CatalogueError);
  });

  test('rejects a register id that is not a versioned register code', () => {
    const broken = structuredClone(SMALL_CATALOGUE);
    broken.schemas[0].id = 'dar/latest';
    expect(() => parseCatalogue(broken)).toThrow(/id/i);
  });

  test('rejects a service version that is not a major version', () => {
    const broken = structuredClone(SMALL_CATALOGUE);
    broken.schemas[0].serviceVersion = '3.0.0';
    expect(() => parseCatalogue(broken)).toThrow(/serviceVersion/i);
  });

  test('rejects two registers that share an id', () => {
    const duplicate = structuredClone(SMALL_CATALOGUE);
    duplicate.schemas[1].id = duplicate.schemas[0].id;
    expect(() => parseCatalogue(duplicate)).toThrow(/dar-v3/);
  });

  test('rejects a schema file that points outside the schema folder', () => {
    const broken = structuredClone(SMALL_CATALOGUE);
    broken.schemas[0].file = '../../package.json';
    expect(() => parseCatalogue(broken)).toThrow(/file/i);
  });
});

describe('catalogueUrl', () => {
  test('joins the GitHub Pages project path with the schema folder', () => {
    expect(catalogueUrl(base)).toBe(`${base}schemas/index.json`);
    expect(catalogueUrl('/')).toBe('/schemas/index.json');
    expect(catalogueUrl('')).toBe('/schemas/index.json');
  });
});

describe('loadCatalogue', () => {
  test('reads the catalogue under the Pages project path', async () => {
    const fetchImpl = fakeFetch(fixtureFiles(), base);
    const catalogue = await loadCatalogue({ baseUrl: base, fetchImpl });
    expect(catalogue.schemas.map(entry => entry.id)).toEqual(['dar-v3', 'cprprivatesector-v4']);
    expect(fetchImpl.urls).toEqual([`${base}schemas/index.json`]);
  });

  test('defaults the base to the Vite base URL', async () => {
    const fetchImpl = fakeFetch(fixtureFiles());
    await loadCatalogue({ fetchImpl });
    expect(fetchImpl.urls[0].endsWith(INDEX_PATH)).toBe(true);
  });

  test('reports a missing catalogue as a catalogue error', async () => {
    const fetchImpl = fakeFetch({});
    await expect(loadCatalogue({ baseUrl: base, fetchImpl })).rejects.toThrow(CatalogueError);
  });

  test('reports a catalogue that is not JSON', async () => {
    const fetchImpl = fakeFetch({ [INDEX_PATH]: '<html>feeds</html>' }, base);
    await expect(loadCatalogue({ baseUrl: base, fetchImpl })).rejects.toThrow(/JSON/i);
  });

  test('reports a catalogue whose body is valid JSON but not a catalogue', async () => {
    const fetchImpl = fakeFetch(fixtureFiles('{"hello":"world"}'), base);
    await expect(loadCatalogue({ baseUrl: base, fetchImpl })).rejects.toThrow(CatalogueError);
  });

  test('keeps the schema file name the refresh script wrote', async () => {
    const fetchImpl = fakeFetch(fixtureFiles(), base);
    const catalogue = await loadCatalogue({ baseUrl: base, fetchImpl });
    expect(catalogue.schemas[0].file).toBe('dar-v3.67b913d3dcc679.graphql');
    expect(catalogue.schemas[1].documentationUrl).toContain('dataoversigt');
  });
});