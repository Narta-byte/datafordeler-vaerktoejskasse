import { describe, expect, test } from 'vitest';
import { buildSchema, type GraphQLSchema } from 'graphql';
import {
  buildQueryText,
  emptyState,
  findField,
  parseQueryText,
  withField,
  withoutField,
  type BuilderState,
} from '../../src/lib/query';
import { roots } from '../../src/lib/schema';
import { SMALL_SDL } from './helpers';

const schema: GraphQLSchema = buildSchema(SMALL_SDL);
const dar = roots(schema).find(root => root.name === 'DAR_Adressepunkt')!;
const cvr = roots(schema).find(root => root.name === 'CVR_Virksomhed')!;
const cpr = roots(schema).find(root => root.name === 'CPRCustom_PrivateSectorPerson')!;
const status = roots(schema).find(root => root.name === 'DAF_RegisterImportStatus')!;

function state(overrides: Partial<BuilderState> = {}): BuilderState {
  return { ...emptyState('dar-v3'), ...overrides };
}

describe('buildQueryText', () => {
  test('wraps the fields of a connection root in nodes', () => {
    const text = buildQueryText(
      state({
        root: 'DAR_Adressepunkt',
        operationName: 'Adressepunkt',
        selection: [{ name: 'nodes', children: [{ name: 'adressebetegnelse', children: [] }] }],
        arguments: { first: '10' },
      }),
      dar,
    );
    expect(text).toBe(
      [
        'query Adressepunkt {',
        '  DAR_Adressepunkt(first: 10) {',
        '    nodes {',
        '      adressebetegnelse',
        '    }',
        '  }',
        '}',
      ].join('\n'),
    );
  });

  test('declares the filter argument as a variable and takes the value from the variables pane', () => {
    const text = buildQueryText(
      state({
        root: 'DAR_Adressepunkt',
        selection: [{ name: 'nodes', children: [{ name: 'id_lokalId', children: [] }] }],
        filter: { kommunekode: { eq: '0101' } },
      }),
      dar,
    );
    expect(text).toContain('query($where: DAR_AdressepunktFilterInput)');
    expect(text).toContain('where: $where');
    expect(text).not.toContain('kommunekode');
  });

  test('keeps an anonymous operation anonymous', () => {
    const text = buildQueryText(
      state({ root: 'DAF_RegisterImportStatus', selection: [{ name: 'lastUpdated', children: [] }] }),
      status,
    );
    expect(text.startsWith('{')).toBe(true);
    expect(text).not.toContain('query');
  });

  test('renders an argument-less root without an argument list', () => {
    const text = buildQueryText(
      state({ root: 'DAF_RegisterImportStatus', selection: [{ name: 'lastEventId', children: [] }] }),
      status,
    );
    expect(text).toContain('DAF_RegisterImportStatus {');
    expect(text).not.toContain('DAF_RegisterImportStatus(');
  });

  test('renders a plain list root without nodes', () => {
    const text = buildQueryText(
      state({
        registerId: 'cprprivatesector-v4',
        root: 'CPRCustom_PrivateSectorPerson',
        selection: [{ name: 'status', children: [] }],
        filter: { pnr: '1234' },
      }),
      cpr,
    );
    expect(text).toContain('CPRCustom_PrivateSectorPerson(input: $input)');
    expect(text).not.toContain('nodes');
    expect(text).toContain('  status');
  });

  test('names a root that has no registreringstid without promising one', () => {
    const text = buildQueryText(
      state({ root: 'CVR_Virksomhed', selection: [{ name: 'nodes', children: [{ name: 'cvrNummer', children: [] }] }] }),
      cvr,
    );
    expect(text).not.toContain('registreringstid');
    expect(text).toContain('CVR_Virksomhed {');
  });

  test('escapes a string argument and keeps reserved characters', () => {
    const value = 'abc+def#ghi & jkl"mno\\pør';
    const text = buildQueryText(
      state({ root: 'DAR_Adressepunkt', arguments: { after: value }, selection: [] }),
      dar,
    );
    expect(text).toContain(`after: "${value.replace(/(["\\])/g, '\\$1')}"`);
    const parsed = parseQueryText(text, schema);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.query.arguments.after).toBe(value);
  });

  test('omits arguments the visitor has not set', () => {
    const text = buildQueryText(state({ root: 'DAR_Adressepunkt', selection: [] }), dar);
    expect(text).toContain('  DAR_Adressepunkt\n');
    expect(text).not.toContain('(');
  });
});

describe('parseQueryText', () => {
  test('reads a generated query back into the builder state', () => {
    const text = buildQueryText(
      state({
        root: 'DAR_Adressepunkt',
        operationName: 'Adressepunkt',
        selection: [
          { name: 'nodes', children: [{ name: 'adresse', children: [{ name: 'postnummer', children: [] }] }] },
        ],
        arguments: { first: '5', virkningstid: '2024-01-01T00:00:00Z' },
        filter: { kommunekode: { eq: '0101' } },
      }),
      dar,
    );
    const parsed = parseQueryText(text, schema);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.query.root).toBe('DAR_Adressepunkt');
    expect(parsed.query.operationName).toBe('Adressepunkt');
    expect(parsed.query.selection).toEqual([
      { name: 'nodes', children: [{ name: 'adresse', children: [{ name: 'postnummer', children: [] }] }] },
    ]);
    expect(parsed.query.arguments).toEqual({ first: '5', virkningstid: '2024-01-01T00:00:00Z' });
    expect(parsed.query.variableArguments).toEqual({ where: 'where' });
    expect(parsed.query.declaredVariables).toEqual(['where']);
  });

  test('reads an inline filter object into the filter', () => {
    const parsed = parseQueryText(
      '{ DAR_Adressepunkt(where: { kommunekode: { eq: "0101" } }) { nodes { id_lokalId } } }',
      schema,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.query.filter).toEqual({ kommunekode: { eq: '0101' } });
    expect(parsed.query.variableArguments).toEqual({});
  });

  test('reports a syntax error with the message from the parser', () => {
    const parsed = parseQueryText('{ DAR_Adressepunkt { nodes', schema);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/Syntax/i);
  });

  test('reports more than one operation', () => {
    const parsed = parseQueryText('{ DAR_Adressepunkt { nodes { id_lokalId } } } query Anden { CVR_Virksomhed { nodes { cvrNummer } } }', schema);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/én forespørgsel/);
  });

  test('reports a subscription, because a GET link cannot run one', () => {
    const parsed = parseQueryText('subscription { DAR_AdressepunktAdded }', schema);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/subscription/i);
  });

  test('reports a root the schema does not know', () => {
    const parsed = parseQueryText('{ UkendtRod { a } }', schema);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/UkendtRod/);
  });
});

describe('selection helpers', () => {
  test('adds a nested field and creates its parents', () => {
    const selection = withField([], ['nodes', 'adresse', 'postnummer']);
    expect(selection).toEqual([
      { name: 'nodes', children: [{ name: 'adresse', children: [{ name: 'postnummer', children: [] }] }] },
    ]);
  });

  test('does not add the same field twice', () => {
    const once = withField([], ['nodes', 'id_lokalId']);
    expect(withField(once, ['nodes', 'id_lokalId'])).toEqual(once);
  });

  test('removes a field and prunes parents that are left empty', () => {
    const one = withField([], ['nodes', 'adresse', 'postnummer']);
    expect(withoutField(one, ['nodes', 'adresse', 'postnummer'])).toEqual([]);
    const two = withField(one, ['nodes', 'adresse', 'adressebetegnelse']);
    expect(withoutField(two, ['nodes', 'adresse', 'postnummer'])).toEqual([
      { name: 'nodes', children: [{ name: 'adresse', children: [{ name: 'adressebetegnelse', children: [] }] }] },
    ]);
  });

  test('finds a selected field by its path', () => {
    const selection = withField([], ['nodes', 'adresse', 'postnummer']);
    expect(findField(selection, ['nodes', 'adresse', 'postnummer'])?.name).toBe('postnummer');
    expect(findField(selection, ['nodes', 'fraværende'])).toBeUndefined();
  });
});