/**
 * Validation of one query against one register schema.
 *
 * `validateQuery` reports what the GraphQL specification rejects. `lintServiceRules`
 * reports what Datafordeler's own rules reject but the schema cannot express:
 * `@filterRequirement` and `@filterBounds`. `@requiredField` is deliberately not a
 * blocker: the directive marks fields the service expects, and reading it as an
 * obligation would make the CPR custom schemas impossible to query.
 */
import {
  getNamedType,
  parse,
  validate,
  type FieldDefinitionNode,
  type FieldNode,
  type GraphQLError,
  type GraphQLField,
  type GraphQLSchema,
  type SelectionSetNode,
  type ValueNode,
} from 'graphql';
import { inputFields } from './schema';

export interface Issue {
  message: string;
  line?: number;
  column?: number;
}

function toIssue(error: unknown): Issue {
  const located = error as GraphQLError;
  const issue: Issue = { message: located.message };
  const location = located.locations?.[0];
  if (location) {
    issue.line = location.line;
    issue.column = location.column;
  }
  return issue;
}

/** Syntax and schema validation, as the GraphQL specification defines them. */
export function validateQuery(text: string, schema: GraphQLSchema): Issue[] {
  let document;
  try {
    document = parse(text);
  } catch (error) {
    return [toIssue(error)];
  }
  return validate(schema, document).map(toIssue);
}

function directiveValues(field: FieldDefinitionNode | null | undefined, name: string): Map<string, ValueNode> {
  const directive = field?.directives?.find(item => item.name.value === name);
  const values = new Map<string, ValueNode>();
  for (const argument of directive?.arguments ?? []) values.set(argument.name.value, argument.value);
  return values;
}

function stringList(value: ValueNode | undefined): string[] {
  if (!value || value.kind !== 'ListValue') return [];
  return value.values.flatMap(item => (item.kind === 'StringValue' ? [item.value] : []));
}

function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value as object).length > 0;
  return true;
}

/** An argument is provided when it is written inline or its variable has a value. */
function providedArgumentNames(field: FieldNode, variables: Record<string, unknown>): Set<string> {
  const provided = new Set<string>();
  for (const argument of field.arguments ?? []) {
    if (argument.value.kind === 'Variable') {
      if (hasValue(variables[argument.value.name.value])) provided.add(argument.name.value);
    } else {
      provided.add(argument.name.value);
    }
  }
  return provided;
}

/**
 * The fields of the returned entity that a query selects. For a connection that
 * is the list under `nodes`, for every other root it is the root's own fields.
 */
function selectedFieldNames(selectionSet: SelectionSetNode): Set<string> {
  const names = new Set<string>();
  const root = selectionSet.selections.find(selection => selection.kind === 'Field');
  if (!root || root.kind !== 'Field') return names;
  const children = root.selectionSet?.selections ?? [];
  const nodes = children.find(selection => selection.kind === 'Field' && selection.name?.value === 'nodes');
  const entity = nodes && nodes.kind === 'Field' ? (nodes.selectionSet?.selections ?? []) : children;
  for (const selection of entity) {
    if (selection.kind === 'Field' && selection.name) names.add(selection.name.value);
  }
  return names;
}

function resolveValue(value: ValueNode, variables: Record<string, unknown>): unknown {
  switch (value.kind) {
    case 'Variable':
      return variables[value.name.value];
    case 'ObjectValue': {
      const object: Record<string, unknown> = {};
      for (const field of value.fields) object[field.name.value] = resolveValue(field.value, variables);
      return object;
    }
    case 'ListValue':
      return value.values.map(item => resolveValue(item, variables));
    case 'NullValue':
      return null;
    case 'IntValue':
    case 'FloatValue':
      return Number(value.value);
    case 'BooleanValue':
      return value.value;
    default:
      return value.kind === 'EnumValue' ? value.value : value.kind === 'StringValue' ? value.value : undefined;
  }
}

function boundsIssues(
  schema: GraphQLSchema,
  typeName: string | null,
  value: unknown,
  path: string,
): Issue[] {
  if (!typeName || !hasValue(value) || typeof value !== 'object' || Array.isArray(value)) return [];
  const fields = inputFields(schema, typeName);
  const issues: Issue[] = [];
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const field = fields.find(item => item.name === key);
    const bounds = field?.bounds;
    const where = path ? `${path}.${key}` : key;
    if (bounds?.maxListSize !== undefined && Array.isArray(entry) && entry.length > bounds.maxListSize) {
      issues.push({
        message: `Feltet ${where} må højst indeholde ${bounds.maxListSize} værdier (MaxListSize: ${bounds.maxListSize}).`,
      });
    }
    if (typeof entry === 'number' && bounds) {
      if (bounds.minValue !== undefined && entry < bounds.minValue) {
        issues.push({ message: `Feltet ${where} skal være mindst ${bounds.minValue} (MinValue: ${bounds.minValue}).` });
      }
      if (bounds.maxValue !== undefined && entry > bounds.maxValue) {
        issues.push({ message: `Feltet ${where} skal være højst ${bounds.maxValue} (MaxValue: ${bounds.maxValue}).` });
      }
    }
    issues.push(...boundsIssues(schema, field?.typeTypeName ?? null, entry, where));
  }
  return issues;
}

/**
 * The service rules the schema cannot express. The result is a warning list: the
 * visitor can still copy the link, but the service may reject the query.
 */
export function lintServiceRules(
  text: string,
  schema: GraphQLSchema,
  variables: Record<string, unknown> = {},
): Issue[] {
  let document;
  try {
    document = parse(text);
  } catch {
    return [];
  }
  const operation = document.definitions.find(
    (definition): definition is Extract<(typeof document.definitions)[number], { kind: 'OperationDefinition' }> =>
      definition.kind === 'OperationDefinition',
  );
  if (!operation || operation.operation !== 'query') return [];
  const rootField = operation.selectionSet.selections.find(selection => selection.kind === 'Field');
  if (!rootField || rootField.kind !== 'Field') return [];
  const definition = schema.getQueryType()?.getFields()[rootField.name.value];
  if (!definition) return [];

  const issues: Issue[] = [];
  const requirement = directiveValues(definition.astNode, 'filterRequirement');
  if (requirement.size > 0) {
    const fields = stringList(requirement.get('requiresOneOfFields'));
    const required = stringList(requirement.get('requiresOneOfArguments'));
    const selected = selectedFieldNames(operation.selectionSet);
    const provided = providedArgumentNames(rootField, variables);
    const fieldHit = fields.some(name => selected.has(name));
    const argumentHit = required.some(name => provided.has(name));
    if (!fieldHit && !argumentHit) {
      const parts: string[] = [];
      if (fields.length) parts.push(`felterne ${fields.join(', ')}`);
      if (required.length) parts.push(`argumenterne ${required.join(', ')}`);
      issues.push({ message: `Serveren kræver mindst ét af ${parts.join(' eller ')}.` });
    }
  }

  const written = new Map(
    (rootField.arguments ?? []).map(argument => [argument.name.value, argument.value] as const),
  );
  for (const argument of definition.args) {
    const node = written.get(argument.name);
    if (!node) continue;
    const value = resolveValue(node, variables);
    if (!hasValue(value)) continue;
    issues.push(...boundsIssues(schema, getNamedType(argument.type)?.name ?? null, value, argument.name));
  }
  return issues;
}