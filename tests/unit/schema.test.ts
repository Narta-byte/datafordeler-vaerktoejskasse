import { beforeEach, describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';
import { SchemaError, clearSchemaCache, fieldsOf, inputFields, loadSchema, roots, schemaUrl, searchFields } from '../../src/lib/schema';
import { OTHER_SDL_PATH, SDL_PATH, SMALL_CATALOGUE, fakeFetch, fixtureFiles } from './helpers';

const base = '/datafordeler-vaerktoejskasse/';
const entry = SMALL_CATALOGUE.schemas[0];
const other = SMALL_CATALOGUE.schemas[1];

function loader(files = fixtureFiles()) {
  const fetchImpl = fakeFetch(files, base);
  return { fetchImpl, options: { baseUrl: base, fetchImpl } };
}

beforeEach(() => clearSchemaCache());

describe('schemaUrl', () => {
  test('points at the snapshot file under the Pages base', () => {
    expect(schemaUrl(entry, base)).toBe(`${base}schemas/dar-v3.67b913d3dcc679.graphql`);
    expect(schemaUrl(other)).toContain('/schemas/cprprivatesector-v4.');
  });
});

describe('loadSchema', () => {
  test('parses the snapshot of the selected register', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).toContain('DAR_Adressepunkt');
  });

  test('parses each snapshot once and reuses it', async () => {
    const { fetchImpl, options } = loader();
    await loadSchema(entry, options);
    await loadSchema(entry, options);
    expect(fetchImpl.urls.filter(url => url.endsWith('.graphql'))).toHaveLength(1);
  });

  test('fetches a second register without re-fetching the first', async () => {
    const { fetchImpl, options } = loader();
    await loadSchema(entry, options);
    await loadSchema(other, options);
    expect(fetchImpl.urls).toContain(`${base}schemas/dar-v3.67b913d3dcc679.graphql`);
    expect(fetchImpl.urls).toContain(`${base}schemas/cprprivatesector-v4.af55991e5f5f5f5f.graphql`);
  });

  test('reports a missing snapshot with the register name', async () => {
    const { options } = loader({});
    await expect(loadSchema(entry, options)).rejects.toThrow(SchemaError);
    await expect(loadSchema(entry, options)).rejects.toThrow(/DAR/);
  });

  test('reports an SDL that cannot be parsed', async () => {
    const { options } = loader(fixtureFiles(undefined, 'type Query { this is not SDL'));
    await expect(loadSchema(entry, options)).rejects.toThrow(/DAR/);
    await expect(loadSchema(entry, options)).rejects.toThrow(SchemaError);
  });

  test('reports an SDL that parses but is not a valid schema', async () => {
    const { options } = loader(fixtureFiles(undefined, 'type Query { missing: UkjendtType }'));
    await expect(loadSchema(entry, options)).rejects.toThrow(SchemaError);
  });
});

describe('roots', () => {
  test('lists the query roots with their arguments and shape', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const listed = roots(schema);
    expect(listed.map(root => root.name)).toEqual([
      'DAR_Adressepunkt',
      'CVR_Virksomhed',
      'CPRCustom_PrivateSectorPerson',
      'DAF_RegisterImportStatus',
    ]);
  });

  test('describes a connection root with bitemporal arguments', async () => {
    const { options } = loader();
    const root = roots(await loadSchema(entry, options)).find(item => item.name === 'DAR_Adressepunkt');
    expect(root?.shape).toBe('connection');
    expect(root?.nodeTypeName).toBe('DAR_Adressepunkt');
    expect(root?.rootTypeName).toBe('DAR_AdressepunktConnection');
    expect(root?.arguments.map(item => item.name)).toEqual([
      'first',
      'after',
      'registreringstid',
      'virkningstid',
      'where',
    ]);
    expect(root?.arguments.find(item => item.name === 'where')?.kind).toBe('input');
    expect(root?.arguments.find(item => item.name === 'where')?.typeName).toBe('DAR_AdressepunktFilterInput');
    expect(root?.arguments.find(item => item.name === 'first')?.kind).toBe('scalar');
    expect(root?.arguments.find(item => item.name === 'first')?.typeName).toBe('Int');
  });

  test('does not promise registreringstid for a root that has none', async () => {
    const { options } = loader();
    const root = roots(await loadSchema(entry, options)).find(item => item.name === 'CVR_Virksomhed');
    expect(root?.arguments.map(item => item.name)).not.toContain('registreringstid');
  });

  test('describes a plain list root that takes input', async () => {
    const { options } = loader();
    const root = roots(await loadSchema(entry, options)).find(item => item.name === 'CPRCustom_PrivateSectorPerson');
    expect(root?.shape).toBe('list');
    expect(root?.nodeTypeName).toBe('CPRCustom_PrivateSectorPerson');
    expect(root?.rootTypeName).toBe('CPRCustom_PrivateSectorPerson');
    expect(root?.arguments.map(item => item.name)).toEqual(['input']);
  });

  test('describes an argument-less root without a filter argument', async () => {
    const { options } = loader();
    const root = roots(await loadSchema(entry, options)).find(item => item.name === 'DAF_RegisterImportStatus');
    expect(root?.shape).toBe('object');
    expect(root?.arguments).toEqual([]);
    expect(root?.filterRequirement).toBeUndefined();
  });

  test('reads the filterRequirement rule of the root', async () => {
    const { options } = loader();
    const root = roots(await loadSchema(entry, options)).find(item => item.name === 'DAR_Adressepunkt');
    expect(root?.filterRequirement).toEqual({
      fields: ['datafordelerRowId', 'id_lokalId'],
      arguments: ['registreringstid', 'virkningstid'],
    });
  });

  test('hides subscription roots', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    expect(schema.getSubscriptionType()).toBeDefined();
    expect(roots(schema).map(root => root.name)).not.toContain('DAR_AdressepunktAdded');
  });
});

describe('fieldsOf', () => {
  test('names the type each field returns and whether it has children', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const fields = fieldsOf(schema, 'DAR_Adressepunkt');
    expect(fields.find(field => field.name === 'kommunekode')).toMatchObject({
      typeName: 'String',
      kind: 'scalar',
      hasChildren: false,
    });
    expect(fields.find(field => field.name === 'adresse')).toMatchObject({
      typeName: 'DAR_Adresse',
      kind: 'object',
      hasChildren: true,
    });
  });

  test('returns nothing for a type that is not an object', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    expect(fieldsOf(schema, 'String')).toEqual([]);
    expect(fieldsOf(schema, null)).toEqual([]);
  });

  test('marks a field the SDL flags with @requiredField', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const fields = fieldsOf(schema, 'CPRCustom_PrivateSectorPerson');
    expect(fields.find(field => field.name === 'personnavn')?.requiredField).toBe(true);
    expect(fields.find(field => field.name === 'status')?.requiredField).toBe(false);
  });
});

describe('inputFields', () => {
  test('reads the bounds a @filterBounds directive declares', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const fields = inputFields(schema, 'PrivateSectorPersonInput');
    expect(fields.find(field => field.name === 'pnrIn')?.bounds).toEqual({ maxListSize: 100 });
    expect(fields.find(field => field.name === 'alder')?.bounds).toEqual({ minValue: 0, maxValue: 120 });
    expect(fields.find(field => field.name === 'pnr')?.bounds).toBeUndefined();
  });

  test('returns nothing for a type that is not an input', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    expect(inputFields(schema, 'DAR_Adressepunkt')).toEqual([]);
    expect(inputFields(schema, null)).toEqual([]);
  });
});

describe('searchFields', () => {
  test('finds a field by name and reports the path to it', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const hits = searchFields(schema, 'DAR_Adressepunkt', 'postnummer');
    expect(hits).toHaveLength(1);
    expect(hits[0].path).toEqual(['DAR_Adressepunkt', 'nodes', 'adresse', 'postnummer']);
    expect(hits[0].field.typeText).toBe('String');
  });

  test('finds a field whatever the case of the query', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    const hits = searchFields(schema, 'DAR_Adressepunkt', 'ID_LOKAL');
    expect(hits.map(hit => hit.field.name)).toEqual(['id_lokalId']);
  });

  test('returns nothing when no field matches', async () => {
    const { options } = loader();
    const schema = await loadSchema(entry, options);
    expect(searchFields(schema, 'DAR_Adressepunkt', 'zzz')).toEqual([]);
  });
});