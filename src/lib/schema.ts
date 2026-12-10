/**
 * Reflection over one Datafordeler schema snapshot.
 *
 * The builder never invents field or argument names: everything it offers comes
 * from the SDL that `npm run schemas:refresh` downloaded from the official
 * Datafordeler catalogue. Roots are read from `type Query` only, because a GET
 * link cannot run a subscription.
 */
import {
  buildASTSchema,
  getNamedType,
  isEnumType,
  isInputObjectType,
  isLeafType,
  isListType,
  isNonNullType,
  isObjectType,
  parse,
  validateSchema,
  type GraphQLArgument,
  type GraphQLField,
  type GraphQLNamedType,
  type GraphQLSchema,
  type InputValueDefinitionNode,
} from 'graphql';
import type { CatalogueEntry, LoadOptions } from './catalog';

/** A snapshot that cannot be fetched, parsed or validated. */
export class SchemaError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SchemaError';
  }
}

export type RootShape = 'connection' | 'list' | 'object' | 'scalar';

export interface ArgumentInfo {
  name: string;
  typeText: string;
  /** The named type of the argument, so a filter argument can be looked up. */
  typeName: string | null;
  isRequired: boolean;
  /** `input` marks a `where` or `input` filter object, which the visitor edits as JSON. */
  kind: 'scalar' | 'enum' | 'input' | 'list';
  description?: string;
  defaultValue?: string;
}

export interface FilterRequirement {
  /** Fields the query must select, such as `id_lokalId`. */
  fields: string[];
  /** Arguments the query must set, such as `virkningstid`. */
  arguments: string[];
}

export interface RootInfo {
  name: string;
  description?: string;
  arguments: ArgumentInfo[];
  returnType: string;
  /** The named type the root field returns, which is the top level of the field tree. */
  rootTypeName: string | null;
  shape: RootShape;
  /** The type whose fields the visitor selects, for example `DAR_Adressepunkt`. */
  nodeTypeName: string;
  filterRequirement?: FilterRequirement;
}

export interface FieldDescriptor {
  name: string;
  typeText: string;
  /** The named type the field returns, which is what the field tree expands. */
  typeName: string | null;
  kind: 'scalar' | 'enum' | 'object';
  hasChildren: boolean;
  /** The SDL marks the field with `@requiredField`. The builder shows it as a hint. */
  requiredField: boolean;
  description?: string;
}

export interface FilterBounds {
  maxListSize?: number;
  minValue?: number;
  maxValue?: number;
  minStringLength?: number;
  maxStringLength?: number;
}

export interface InputFieldInfo {
  name: string;
  typeText: string;
  isRequired: boolean;
  /** The named type of the field, so a filter object can be walked one level at a time. */
  typeTypeName: string | null;
  bounds?: FilterBounds;
}

export interface FieldHit {
  /** The field names from the root down to this field. */
  path: string[];
  field: FieldDescriptor;
}

const cache = new Map<string, Promise<GraphQLSchema>>();

/** Drop every parsed schema, so tests keep snapshots independent. */
export function clearSchemaCache(): void {
  cache.clear();
}

/** The URL of one snapshot under the Pages project path. */
export function schemaUrl(entry: CatalogueEntry, baseUrl?: string): string {
  const base = baseUrl ?? import.meta.env.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}schemas/${entry.file}`;
}

/** Parse the snapshot of one register, once per register id. */
export async function loadSchema(entry: CatalogueEntry, options: LoadOptions = {}): Promise<GraphQLSchema> {
  const pending = cache.get(entry.id);
  if (pending) return pending;
  const request = parseSnapshot(entry, options);
  cache.set(entry.id, request);
  try {
    return await request;
  } catch (error) {
    // A failed load must not stick, so the visitor can pick another register.
    cache.delete(entry.id);
    throw error;
  }
}

async function parseSnapshot(entry: CatalogueEntry, options: LoadOptions): Promise<GraphQLSchema> {
  const url = schemaUrl(entry, options.baseUrl);
  const fetchImpl = options.fetchImpl ?? fetch;
  let sdl: string;
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      throw new SchemaError(`Skema for ${entry.register} blev ikke fundet (${response.status}).`);
    }
    sdl = await response.text();
  } catch (error) {
    if (error instanceof SchemaError) throw error;
    throw new SchemaError(`Kunne ikke hente skema for ${entry.register}.`, { cause: error });
  }

  let document;
  try {
    document = parse(sdl);
  } catch (error) {
    throw new SchemaError(`Skema for ${entry.register} er ikke gyldig GraphQL (SDL).`, { cause: error });
  }
  try {
    const schema = buildASTSchema(document);
    const errors = validateSchema(schema);
    if (errors.length) {
      throw new SchemaError(`Skema for ${entry.register} er ikke et gyldigt skema: ${errors[0].message}`);
    }
    return schema;
  } catch (error) {
    if (error instanceof SchemaError) throw error;
    throw new SchemaError(`Skema for ${entry.register} kunne ikke læses.`, { cause: error });
  }
}

function namedType(type: unknown): GraphQLNamedType | null {
  return (getNamedType(type as never) as GraphQLNamedType | undefined) ?? null;
}

/** True when the type is a list, with or without a non-null wrapper. */
function isList(type: unknown): boolean {
  const inner = isNonNullType(type as never) ? (type as { ofType: unknown }).ofType : type;
  return isListType(inner as never);
}

function describeArgument(argument: GraphQLArgument): ArgumentInfo {
  const type = namedType(argument.type);
  let kind: ArgumentInfo['kind'] = 'scalar';
  if (isList(argument.type)) kind = 'list';
  else if (type && isInputObjectType(type)) kind = 'input';
  else if (type && isEnumType(type)) kind = 'enum';
  const info: ArgumentInfo = {
    name: argument.name,
    typeText: argument.type.toString(),
    typeName: type?.name ?? null,
    isRequired: argument.type.toString().endsWith('!'),
    kind,
  };
  if (argument.description) info.description = argument.description;
  if (argument.defaultValue !== undefined) info.defaultValue = String(argument.defaultValue);
  return info;
}

function filterRequirementOf(field: GraphQLField<unknown, unknown>): FilterRequirement | undefined {
  const directive = field.astNode?.directives?.find(item => item.name.value === 'filterRequirement');
  if (!directive) return undefined;
  const values = (argumentName: string): string[] => {
    const argument = directive.arguments?.find(item => item.name.value === argumentName);
    if (!argument || argument.value.kind !== 'ListValue') return [];
    return argument.value.values.flatMap(value => (value.kind === 'StringValue' ? [value.value] : []));
  };
  return { fields: values('requiresOneOfFields'), arguments: values('requiresOneOfArguments') };
}

/** The `type Query` roots, in the order the schema declares them. */
export function roots(schema: GraphQLSchema): RootInfo[] {
  const query = schema.getQueryType();
  if (!query) return [];
  return Object.values(query.getFields()).map(describeRoot);
}

function describeRoot(field: GraphQLField<unknown, unknown>): RootInfo {
  const type = namedType(field.type);
  const info: RootInfo = {
    name: field.name,
    arguments: field.args.map(describeArgument),
    returnType: field.type.toString(),
    rootTypeName: type?.name ?? null,
    shape: 'object',
    nodeTypeName: type?.name ?? field.name,
  };
  if (field.description) info.description = field.description;

  if (type && isObjectType(type) && isConnectionType(type)) {
    info.shape = 'connection';
    const nodes = type.getFields().nodes;
    if (nodes) {
      const nodeType = namedType(nodes.type);
      if (nodeType) info.nodeTypeName = nodeType.name;
    }
  } else if (isList(field.type)) {
    info.shape = 'list';
  } else if (type && isObjectType(type)) {
    info.shape = 'object';
  } else {
    info.shape = 'scalar';
  }

  const requirement = filterRequirementOf(field);
  if (requirement) info.filterRequirement = requirement;
  return info;
}

/** A Connection has `nodes` and `pageInfo`, the shape every Datafordeler register uses. */
export function isConnectionType(type: GraphQLNamedType | null | undefined): boolean {
  if (!type || !isObjectType(type)) return false;
  const fields = type.getFields();
  return Boolean(fields.nodes) && Boolean(fields.pageInfo);
}

function describeField(field: GraphQLField<unknown, unknown>): FieldDescriptor {
  const type = namedType(field.type);
  const kind: FieldDescriptor['kind'] =
    type && isEnumType(type) ? 'enum' : type && isLeafType(type) ? 'scalar' : 'object';
  const hasChildren = kind === 'object' && Boolean(type && isObjectType(type) && Object.keys(type.getFields()).length);
  const descriptor: FieldDescriptor = {
    name: field.name,
    typeText: field.type.toString(),
    typeName: type?.name ?? null,
    kind,
    hasChildren,
    requiredField: Boolean(
      field.astNode?.directives?.some(directive => directive.name.value === 'requiredField'),
    ),
  };
  if (field.description) descriptor.description = field.description;
  return descriptor;
}

/** The selectable fields of one type, in the order the schema declares them. */
export function fieldsOf(schema: GraphQLSchema, typeName: string | null | undefined): FieldDescriptor[] {
  const type = typeName ? schema.getType(typeName) : null;
  if (!type || !isObjectType(type)) return [];
  return Object.values(type.getFields()).map(describeField);
}

/** The fields of an input type, with the bounds their `@filterBounds` directive declares. */
export function inputFields(schema: GraphQLSchema, typeName: string | null | undefined): InputFieldInfo[] {
  const type = typeName ? schema.getType(typeName) : null;
  if (!type || !isInputObjectType(type)) return [];
  return Object.values(type.getFields()).map(field => {
    const info: InputFieldInfo = {
      name: field.name,
      typeText: field.type.toString(),
      isRequired: field.type.toString().endsWith('!'),
      typeTypeName: namedType(field.type)?.name ?? null,
    };
    const bounds = filterBoundsOf(field.astNode);
    if (bounds) info.bounds = bounds;
    return info;
  });
}

function filterBoundsOf(
  node: InputValueDefinitionNode | null | undefined,
): FilterBounds | undefined {
  const directive = node?.directives?.find(item => item.name.value === 'filterBounds');
  if (!directive) return undefined;
  const bounds: FilterBounds = {};
  for (const argument of directive.arguments ?? []) {
    if (argument.value.kind !== 'IntValue') continue;
    const value = Number(argument.value.value);
    switch (argument.name.value) {
      case 'MaxListSize':
        bounds.maxListSize = value;
        break;
      case 'MinValue':
        bounds.minValue = value;
        break;
      case 'MaxValue':
        bounds.maxValue = value;
        break;
      case 'MinStringLength':
        bounds.minStringLength = value;
        break;
      case 'MaxStringLength':
        bounds.maxStringLength = value;
        break;
    }
  }
  return Object.keys(bounds).length > 0 ? bounds : undefined;
}

/**
 * Find fields by name below one root. The walk visits each type once, so a
 * 1.1 MB schema such as GEODKV stays fast. `limit` caps the returned hits.
 */
export function searchFields(
  schema: GraphQLSchema,
  rootName: string,
  query: string,
  limit = 200,
): FieldHit[] {
  const needle = query.trim().toLowerCase();
  const root = schema.getQueryType()?.getFields()[rootName];
  if (!needle || !root) return [];
  const hits: FieldHit[] = [];
  const visited = new Set<string>();
  const queue: { type: GraphQLNamedType | null; path: string[] }[] = [{ type: namedType(root.type), path: [rootName] }];
  while (queue.length) {
    const step = queue.shift();
    if (!step?.type || !isObjectType(step.type) || visited.has(step.type.name)) continue;
    visited.add(step.type.name);
    for (const field of Object.values(step.type.getFields())) {
      const type = namedType(field.type);
      const path = [...step.path, field.name];
      if (field.name.toLowerCase().includes(needle) && hits.length < limit) {
        hits.push({ path, field: describeField(field) });
      }
      if (type && isObjectType(type)) queue.push({ type, path });
    }
  }
  return hits;
}