/**
 * The query document the builder produces and reads back.
 *
 * The builder keeps one source of truth: the structured state. `buildQueryText`
 * renders it, and `parseQueryText` reads an edited document back into it. Filter
 * objects travel as GraphQL variables, so their values live in the variables
 * pane and are encoded in the `variables` link parameter, never inlined.
 */
import {
  parse,
  type GraphQLSchema,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValueNode,
} from 'graphql';
import type { RootInfo } from './schema';

export interface SelectedField {
  name: string;
  children: SelectedField[];
}

export interface BuilderState {
  /** The catalogue id of the selected register, for example `dar-v3`. */
  registerId: string;
  /** The query root, for example `DAR_Adressepunkt`. */
  root: string;
  /** The operation name. An empty name keeps the operation anonymous. */
  operationName: string;
  /** The selected fields, nested. */
  selection: SelectedField[];
  /** Scalar root arguments such as `first`, `after` and `virkningstid`. */
  arguments: Record<string, string>;
  /** The `where` or `input` filter object. `null` means the visitor set none. */
  filter: unknown;
}

export interface ParsedQuery {
  root: string;
  operationName: string;
  selection: SelectedField[];
  arguments: Record<string, string>;
  filter: unknown;
  /** Maps a root argument name to the variable it is bound to, such as `where` to `where`. */
  variableArguments: Record<string, string>;
  declaredVariables: string[];
}

export type ParseResult = { ok: true; query: ParsedQuery } | { ok: false; errors: string[] };

const INDENT = '  ';

export function emptyState(registerId: string): BuilderState {
  return { registerId, root: '', operationName: '', selection: [], arguments: {}, filter: null };
}

function quote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Render one scalar argument as a GraphQL literal. */
function literal(value: string, typeText: string): string {
  const base = typeText.replace(/!|\[|\]/g, '');
  if (base === 'Int' || base === 'Float') return value.trim();
  return quote(value);
}

function renderSelection(selection: SelectedField[], depth: number): string[] {
  const pad = INDENT.repeat(depth);
  return selection.flatMap(field =>
    field.children.length === 0
      ? [`${pad}${field.name}`]
      : [`${pad}${field.name} {`, ...renderSelection(field.children, depth + 1), `${pad}}`],
  );
}

/** Render the builder state as a GraphQL document. */
export function buildQueryText(state: BuilderState, root: RootInfo): string {
  const variables: string[] = [];
  const argumentsOut: string[] = [];
  for (const argument of root.arguments) {
    if (argument.kind === 'input') {
      if (state.filter === null || state.filter === undefined) continue;
      variables.push(`$${argument.name}: ${argument.typeText}`);
      argumentsOut.push(`${argument.name}: $${argument.name}`);
      continue;
    }
    const value = state.arguments[argument.name];
    if (value === undefined || value.trim() === '') continue;
    argumentsOut.push(`${argument.name}: ${literal(value, argument.typeText)}`);
  }

  const head = [
    state.operationName ? `query ${state.operationName}` : variables.length ? 'query' : '',
    variables.length ? `(${variables.join(', ')})` : '',
  ].join('');
  const call = argumentsOut.length ? `${root.name}(${argumentsOut.join(', ')})` : root.name;
  // A root without fields is valid syntax but not a valid query, so the builder
  // shows it without braces and the editor reports the missing sub selection.
  const body =
    state.selection.length === 0
      ? [`  ${call}`]
      : [`  ${call} {`, ...renderSelection(state.selection, 2), '  }'];
  return [head ? `${head} {` : '{', ...body, '}'].join('\n');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function valueToText(value: ValueNode): string {
  switch (value.kind) {
    case 'StringValue':
    case 'EnumValue':
    case 'IntValue':
    case 'FloatValue':
      return value.value;
    case 'BooleanValue':
      return value.value ? 'true' : 'false';
    default:
      return '';
  }
}

function valueFromAst(value: ValueNode): unknown {
  switch (value.kind) {
    case 'ObjectValue': {
      const object: Record<string, unknown> = {};
      for (const field of value.fields) object[field.name.value] = valueFromAst(field.value);
      return object;
    }
    case 'ListValue':
      return value.values.map(valueFromAst);
    case 'NullValue':
      return null;
    default:
      return valueToText(value);
  }
}

/** Turn a selection set into the builder tree, or `null` when it holds a fragment. */
function toSelection(selectionSet: SelectionSetNode): SelectedField[] | null {
  const fields: SelectedField[] = [];
  for (const selection of selectionSet.selections) {
    // Fragments are outside the first release, so the builder refuses them.
    if (selection.kind !== 'Field') return null;
    const children = selection.selectionSet ? toSelection(selection.selectionSet) : [];
    if (children === null) return null;
    fields.push({ name: selection.name.value, children });
  }
  return fields;
}

/** Read a GraphQL document back into the builder state. */
export function parseQueryText(text: string, schema: GraphQLSchema): ParseResult {
  let document;
  try {
    document = parse(text);
  } catch (error) {
    return { ok: false, errors: [messageOf(error)] };
  }

  const operations = document.definitions.filter(
    (definition): definition is OperationDefinitionNode => definition.kind === 'OperationDefinition',
  );
  if (operations.length === 0) return { ok: false, errors: ['Dokumentet indeholder ingen forespørgsel.'] };
  if (operations.length > 1) {
    return { ok: false, errors: ['Dokumentet må indeholde kun én forespørgsel ad gangen.'] };
  }
  const operation = operations[0];
  if (operation.operation !== 'query') {
    return { ok: false, errors: [`En ${operation.operation} kan ikke sendes som et GET-link.`] };
  }

  const rootField = operation.selectionSet.selections.find(selection => selection.kind === 'Field');
  if (!rootField || rootField.kind !== 'Field') {
    return { ok: false, errors: ['Forespørgslen peger på en rod, som dokumentet ikke angiver.'] };
  }
  if (!schema.getQueryType()?.getFields()[rootField.name.value]) {
    return { ok: false, errors: [`Skemaet kender ikke roden ${rootField.name.value}.`] };
  }

  const selection = rootField.selectionSet ? toSelection(rootField.selectionSet) : [];
  if (selection === null) return { ok: false, errors: ['Byggeren understøtter ikke fragments.'] };

  const argumentsOut: Record<string, string> = {};
  const variableArguments: Record<string, string> = {};
  let filter: unknown = null;
  for (const argument of rootField.arguments ?? []) {
    const name = argument.name.value;
    if (argument.value.kind === 'Variable') {
      variableArguments[name] = argument.value.name.value;
      continue;
    }
    if (argument.value.kind === 'ObjectValue') {
      filter = valueFromAst(argument.value);
      continue;
    }
    argumentsOut[name] = valueToText(argument.value);
  }

  return {
    ok: true,
    query: {
      root: rootField.name.value,
      operationName: operation.name?.value ?? '',
      selection,
      arguments: argumentsOut,
      filter,
      variableArguments,
      declaredVariables: (operation.variableDefinitions ?? []).map(variable => variable.variable.name.value),
    },
  };
}

/** The selected field at a path, or nothing when it is not selected. */
export function findField(selection: SelectedField[], path: string[]): SelectedField | undefined {
  const [name, ...rest] = path;
  const field = selection.find(item => item.name === name);
  if (!field) return undefined;
  return rest.length === 0 ? field : findField(field.children, rest);
}

/** Add a field at a path, creating the parent fields it needs. */
export function withField(selection: SelectedField[], path: string[]): SelectedField[] {
  const [name, ...rest] = path;
  const index = selection.findIndex(field => field.name === name);
  if (index === -1) return [...selection, { name, children: rest.length ? withField([], rest) : [] }];
  const field = selection[index];
  if (rest.length === 0) return selection;
  const children = withField(field.children, rest);
  return selection.map((item, position) => (position === index ? { ...item, children } : item));
}

/** Remove a field at a path and prune every parent that is left without fields. */
export function withoutField(selection: SelectedField[], path: string[]): SelectedField[] {
  const [name, ...rest] = path;
  const kept: SelectedField[] = [];
  for (const field of selection) {
    if (field.name !== name) {
      kept.push(field);
    } else if (rest.length > 0) {
      const children = withoutField(field.children, rest);
      if (children.length > 0) kept.push({ ...field, children });
    }
  }
  return kept;
}