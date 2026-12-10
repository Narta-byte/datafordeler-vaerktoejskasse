/**
 * The public Datafordeler schema catalogue.
 *
 * `npm run schemas:refresh` writes `public/schemas/index.json` from the
 * official Datafordeler catalogue and the version feed. The builder reads that
 * file at runtime, so register codes, service versions and endpoints always
 * come from the official snapshot and never from a hardcoded list.
 *
 * Source: https://datafordeler.dk/api/dataoverview/get?id=1101
 */

export interface CatalogueEntry {
  register: string;
  title: string;
  documentationUrl: string;
  sourceUrl?: string;
  id: string;
  documentedVersion: string;
  serviceVersion: string;
  endpoint: string;
  file: string;
  sha256: string;
}

export interface Catalogue {
  downloadedAt: string;
  schemas: CatalogueEntry[];
}

export interface LoadOptions {
  /** The Vite base URL, for example `/datafordeler-vaerktoejskasse/`. */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/** Every failure that stops the builder from starting. The UI shows `message`. */
export class CatalogueError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'CatalogueError';
  }
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+(?:\.\d+)*$/;
const SERVICE_VERSION_PATTERN = /^v\d+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireText(entry: Record<string, unknown>, field: string, register: string): string {
  const value = entry[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CatalogueError(`Schema-kataloget: register ${register} mangler ${field}.`);
  }
  return value;
}

function parseEntry(value: unknown, position: number): CatalogueEntry {
  if (!isRecord(value)) {
    throw new CatalogueError(`Schema-kataloget: entry ${position + 1} er ikke en object.`);
  }
  const register = requireText(value, 'register', `#${position + 1}`);
  const id = requireText(value, 'id', register);
  if (!ID_PATTERN.test(id)) {
    throw new CatalogueError(`Schema-kataloget: register ${register} har et ugyldigt id (${id}).`);
  }
  const serviceVersion = requireText(value, 'serviceVersion', register);
  if (!SERVICE_VERSION_PATTERN.test(serviceVersion)) {
    throw new CatalogueError(
      `Schema-kataloget: register ${register} har en ugyldig serviceVersion (${serviceVersion}).`,
    );
  }
  const documentedVersion = requireText(value, 'documentedVersion', register);
  if (!VERSION_PATTERN.test(documentedVersion)) {
    throw new CatalogueError(
      `Schema-kataloget: register ${register} har en ugyldig documentedVersion (${documentedVersion}).`,
    );
  }
  const endpoint = requireText(value, 'endpoint', register);
  if (!endpoint.startsWith('https://')) {
    throw new CatalogueError(
      `Schema-kataloget: register ${register} har et endpoint, der ikke er https (${endpoint}).`,
    );
  }
  const file = requireText(value, 'file', register);
  if (file.includes('/') || file.includes('\\') || file.includes('..')) {
    throw new CatalogueError(`Schema-kataloget: register ${register} peger på en ugyldig file (${file}).`);
  }
  const sha256 = requireText(value, 'sha256', register);
  const entry: CatalogueEntry = {
    register,
    title: requireText(value, 'title', register),
    documentationUrl: requireText(value, 'documentationUrl', register),
    id,
    documentedVersion,
    serviceVersion,
    endpoint,
    file,
    sha256,
  };
  if (typeof value.sourceUrl === 'string' && value.sourceUrl !== '') entry.sourceUrl = value.sourceUrl;
  return entry;
}

/** Turn the catalogue JSON into a typed catalogue, or stop with a clear error. */
export function parseCatalogue(data: unknown): Catalogue {
  if (!isRecord(data)) {
    throw new CatalogueError('Schema-kataloget er ikke et object.');
  }
  const { schemas } = data;
  if (!Array.isArray(schemas) || schemas.length === 0) {
    throw new CatalogueError('Schema-kataloget indeholder ingen schemas.');
  }
  const entries = schemas.map(parseEntry);
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      throw new CatalogueError(`Schema-kataloget: id ${entry.id} optræder mere end én gang.`);
    }
    seen.add(entry.id);
  }
  const downloadedAt = typeof data.downloadedAt === 'string' ? data.downloadedAt : '';
  return { downloadedAt, schemas: entries };
}

/** The URL of the catalogue under the Pages project path. */
export function catalogueUrl(baseUrl?: string): string {
  const base = baseUrl ?? import.meta.env.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}schemas/index.json`;
}

/** Read the catalogue from the built site. */
export async function loadCatalogue(options: LoadOptions = {}): Promise<Catalogue> {
  const url = catalogueUrl(options.baseUrl);
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    throw new CatalogueError(`Kunne ikke hente schema-kataloget (${url}).`, { cause: error });
  }
  if (!response.ok) {
    throw new CatalogueError(`Schema-kataloget blev ikke fundet (${response.status}): ${url}.`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    throw new CatalogueError(`Schema-kataloget er ikke gyldig JSON (${url}).`, { cause: error });
  }
  return parseCatalogue(data);
}