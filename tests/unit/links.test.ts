import { describe, expect, test } from 'vitest';
import type { CatalogueEntry } from '../../src/lib/catalog';
import {
  buildGetUrl,
  buildShareUrl,
  parseGetUrl,
  parseShareUrl,
  shareParts,
  stripCredential,
} from '../../src/lib/links';

const entry: CatalogueEntry = {
  register: 'DAR',
  title: 'DAR GraphQL skema',
  documentationUrl: 'https://datafordeler.dk/dataoversigt/danmarks-adresseregister-dar/dar-graphql-skema/',
  id: 'dar-v3',
  documentedVersion: '3.0.0',
  serviceVersion: 'v3',
  endpoint: 'https://graphql.datafordeler.dk/DAR/v3',
  file: 'dar-v3.67b913d3dcc679.graphql',
  sha256: '67b913d3dcc679a6459732d804d96bdffa9ebcee1fb99e5cb7f50ad',
};

const query = 'query Adressepunkt { DAR_Adressepunkt(first: 10) { nodes { id_lokalId } } }';
const variables = { where: { kommunekode: { eq: '0101' } } };

describe('buildGetUrl', () => {
  test('points at the official endpoint with the query encoded', () => {
    const url = buildGetUrl(entry, { query, variables, operationName: 'Adressepunkt' });
    expect(url.startsWith('https://graphql.datafordeler.dk/DAR/v3?')).toBe(true);
    expect(url).toContain('query=');
    expect(url).toContain('operationName=Adressepunkt');
  });

  test('leaves the key out when the visitor has not asked for a live open', () => {
    const url = buildGetUrl(entry, { query, variables, operationName: '' });
    expect(url).not.toContain('apiKey');
    expect(url).not.toContain('hemmelig');
  });

  test('adds the key only for the explicit live open', () => {
    const url = buildGetUrl(entry, { query, variables, operationName: '' }, { apiKey: 'hemmelig' });
    expect(url).toContain('apiKey=hemmelig');
    expect(stripCredential(url)).toBe(buildGetUrl(entry, { query, variables, operationName: '' }));
  });

  test('omits variables and operation name when they are empty', () => {
    const url = buildGetUrl(entry, { query });
    expect(url).not.toContain('variables');
    expect(url).not.toContain('operationName');
  });

  test('keeps Danish letters and reserved characters through a round trip', () => {
    const awkward = 'query { DAR_Adressepunkt { nodes { adressebetegnelse } } } # & + ø å æ "citater" \\';
    const url = buildGetUrl(entry, { query: awkward, variables: { where: { navn: { eq: 'Løbe & Co+#' } } } });
    const parsed = parseGetUrl(url);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.query).toBe(awkward);
    expect(parsed.variables).toEqual({ where: { navn: { eq: 'Løbe & Co+#' } } });
    expect(parsed.endpoint).toBe('https://graphql.datafordeler.dk/DAR/v3');
  });

  test('reports a link without a query', () => {
    const parsed = parseGetUrl('https://graphql.datafordeler.dk/DAR/v3?operationName=x');
    expect(parsed.ok).toBe(false);
  });

  test('reports variables that are not JSON', () => {
    const parsed = parseGetUrl('https://graphql.datafordeler.dk/DAR/v3?query=x&variables={%20u%E9');
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/JSON/i);
  });
});

describe('buildShareUrl and parseShareUrl', () => {
  const base = '/datafordeler-vaerktoejskasse/';

  test('encodes the register, the query, the variables and the operation name', () => {
    const url = buildShareUrl(base, { register: 'dar-v3', query, variables, operationName: 'Adressepunkt' });
    expect(url.startsWith(`${base}#/bygger?`)).toBe(true);
    const parsed = parseShareUrl(url);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.register).toBe('dar-v3');
    expect(parsed.query).toBe(query);
    expect(parsed.variables).toEqual(variables);
    expect(parsed.operationName).toBe('Adressepunkt');
  });

  test('never carries a key', () => {
    const url = buildShareUrl(base, { register: 'dar-v3', query, variables, operationName: '' });
    expect(url).not.toContain('apiKey');
    expect(url).not.toContain('hemmelig');
  });

  test('keeps Danish letters and reserved characters through a round trip', () => {
    const awkward = 'query { DAR_Adressepunkt { nodes { adressebetegnelse } } } # & + ø å æ "citater"';
    const url = buildShareUrl(base, {
      register: 'dar-v3',
      query: awkward,
      variables: { where: { navn: { eq: 'Løbe & Co+#' } } },
      operationName: '',
    });
    const parsed = parseShareUrl(url);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.query).toBe(awkward);
    expect(parsed.variables).toEqual({ where: { navn: { eq: 'Løbe & Co+#' } } });
    expect(parsed.operationName).toBe('');
  });

  test('reads a hash alone, as the browser gives it to the page', () => {
    const parsed = parseShareUrl('#/bygger?register=dar-v3&query=x');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.register).toBe('dar-v3');
    expect(parsed.query).toBe('x');
    expect(parsed.variables).toBeNull();
  });

  test('reports a link that does not point at the builder', () => {
    const parsed = parseShareUrl(`${base}#/ Andet`);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/byggeren/);
  });

  test('reports a link without a register', () => {
    const parsed = parseShareUrl(`${base}#/bygger?query=x`);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/register/);
  });

  test('reports variables that are not JSON', () => {
    const parsed = parseShareUrl(`${base}#/bygger?register=dar-v3&query=x&variables=%7B`);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors[0]).toMatch(/JSON/i);
  });

  test('reports a link that is not a URL', () => {
    expect(parseShareUrl('ikke et link').ok).toBe(false);
  });
});

describe('shareParts', () => {
  test('names exactly what the link carries', () => {
    const parts = shareParts({ register: 'dar-v3', query, variables, operationName: 'Adressepunkt' });
    expect(parts.map(part => part.name)).toEqual(['register', 'query', 'variables', 'operationName']);
    expect(parts[2].value).toBe(JSON.stringify(variables));
  });

  test('shows an empty operation name as nothing', () => {
    const parts = shareParts({ register: 'dar-v3', query, variables: null, operationName: '' });
    expect(parts[3].value).toBe('');
    expect(parts[2].value).toBe('');
  });
});

describe('stripCredential', () => {
  test('removes the key and keeps everything else', () => {
    const url = 'https://graphql.datafordeler.dk/DAR/v3?query=x&variables=%7B%7D&apiKey=hemmelig&operationName=y';
    expect(stripCredential(url)).toBe('https://graphql.datafordeler.dk/DAR/v3?query=x&variables=%7B%7D&operationName=y');
  });

  test('leaves a link without a key alone', () => {
    const url = 'https://graphql.datafordeler.dk/DAR/v3?query=x';
    expect(stripCredential(url)).toBe(url);
  });
});