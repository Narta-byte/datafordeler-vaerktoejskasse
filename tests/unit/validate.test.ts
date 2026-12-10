import { buildSchema } from 'graphql';
import { describe, expect, test } from 'vitest';
import { SMALL_SDL } from './helpers';
import { lintServiceRules, validateQuery } from '../../src/lib/validate';

const schema = buildSchema(SMALL_SDL);

const list = (count: number): string =>
  Array.from({ length: count }, (_unused, index) => `"p${index}"`).join(', ');

describe('validateQuery', () => {
  test('accepts a valid query', () => {
    expect(validateQuery('{ DAR_Adressepunkt { nodes { id_lokalId } } }', schema)).toEqual([]);
  });

  test('reports a syntax error with its line', () => {
    const issues = validateQuery('{\n  DAR_Adressepunkt {\n    nodes\n', schema);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/Syntax/i);
    expect(typeof issues[0].line).toBe('number');
  });

  test('reports a field the type does not have', () => {
    const issues = validateQuery('{\n  DAR_Adressepunkt {\n    nodes {\n      ukendtFelt\n    }\n  }\n}', schema);
    expect(issues[0].message).toMatch(/ukendtFelt/);
    expect(issues[0].line).toBe(4);
  });

  test('reports an argument with the wrong type', () => {
    const issues = validateQuery('{ DAR_Adressepunkt(first: "ti") { nodes { id_lokalId } } }', schema);
    expect(issues[0].message).toMatch(/Int/);
    expect(issues[0].line).toBe(1);
  });

  test('reports a root the schema does not know', () => {
    const issues = validateQuery('{ UkendtRod { a } }', schema);
    expect(issues[0].message).toMatch(/UkendtRod/);
  });
});

describe('lintServiceRules', () => {
  test('warns once when a bitemporal root has neither a required field nor a required argument', () => {
    const issues = lintServiceRules('{ DAR_Adressepunkt { nodes { adressebetegnelse } } }', schema);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/id_lokalId/);
    expect(issues[0].message).toMatch(/virkningstid/);
  });

  test('stays quiet when the query selects a required field', () => {
    expect(lintServiceRules('{ DAR_Adressepunkt { nodes { id_lokalId } } }', schema)).toEqual([]);
  });

  test('stays quiet when the query sets a required argument', () => {
    expect(
      lintServiceRules('{ DAR_Adressepunkt(virkningstid: "2024-01-01T00:00:00Z") { nodes { adressebetegnelse } } }', schema),
    ).toEqual([]);
  });

  test('counts a variable only when it has a value', () => {
    const text = '{ DAR_Adressepunkt(virkningstid: $v) { nodes { adressebetegnelse } } }';
    expect(lintServiceRules(text, schema, { v: '2024-01-01T00:00:00Z' })).toEqual([]);
    expect(lintServiceRules(text, schema, {})).toHaveLength(1);
  });

  test('does not promise registreringstid for a root that has none', () => {
    expect(lintServiceRules('{ CVR_Virksomhed(virkningstid: "2024-01-01T00:00:00Z") { nodes { navn } } }', schema)).toEqual([]);
    const issues = lintServiceRules('{ CVR_Virksomhed { nodes { navn } } }', schema);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/cvrNummer/);
    expect(issues[0].message).not.toMatch(/registreringstid/);
  });

  test('warns when a list breaks MaxListSize', () => {
    expect(lintServiceRules(`{ CPRCustom_PrivateSectorPerson(input: { pnrIn: [${list(100)}] }) { status } }`, schema)).toEqual([]);
    const issues = lintServiceRules(`{ CPRCustom_PrivateSectorPerson(input: { pnrIn: [${list(101)}] }) { status } }`, schema);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/100/);
  });

  test('warns when a number breaks MinValue or MaxValue', () => {
    expect(lintServiceRules('{ CPRCustom_PrivateSectorPerson(input: { alder: 50 }) { status } }', schema)).toEqual([]);
    expect(lintServiceRules('{ CPRCustom_PrivateSectorPerson(input: { alder: 200 }) { status } }', schema)).toHaveLength(1);
    expect(lintServiceRules('{ CPRCustom_PrivateSectorPerson(input: { alder: -1 }) { status } }', schema)).toHaveLength(1);
  });

  test('reads the filter from the variables pane', () => {
    const text = '{ CPRCustom_PrivateSectorPerson(input: $input) { status } }';
    expect(lintServiceRules(text, schema, { input: { pnrIn: ['a', 'b'] } })).toEqual([]);
    expect(lintServiceRules(text, schema, { input: { alder: 900 } })).toHaveLength(1);
  });

  test('never blocks on @requiredField', () => {
    const issues = lintServiceRules('{ CPRCustom_PrivateSectorPerson { status } }', schema);
    expect(issues).toEqual([]);
  });

  test('stays quiet for a root without filter rules', () => {
    expect(lintServiceRules('{ DAF_RegisterImportStatus { lastUpdated } }', schema)).toEqual([]);
  });

  test('stays quiet when the query cannot be parsed', () => {
    expect(lintServiceRules('{ DAR_Adressepunkt { nodes', schema)).toEqual([]);
  });
});