/**
 * The two links the builder produces, and the one place a key may appear.
 *
 * A GET link points at the official Datafordeler endpoint and carries the query,
 * the variables and the operation name. A share link points back at the builder
 * on the Pages project path and carries the same three things plus the register.
 * Neither link ever carries a key: `buildShareUrl` has no parameter for one, and
 * `buildGetUrl` adds one only for the visitor's explicit live open.
 *
 * Parameter names and the `apiKey` parameter follow
 * https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL+p%C3%A5+Datafordeleren
 */
import type { CatalogueEntry } from './catalog';

/** The hash route the builder listens on, so Pages needs no server rewrite. */
export const BUILDER_ROUTE = 'bygger';

/** The query parameter Datafordeler reads the API key from. */
export const CREDENTIAL_PARAMETER = 'apiKey';

export interface GetRequest {
  query: string;
  variables?: unknown;
  operationName?: string;
}

export interface ShareState {
  register: string;
  query: string;
  variables: unknown;
  operationName: string;
}

export interface LinkPart {
  name: string;
  value: string;
}

export type GetUrlParse =
  | { ok: true; endpoint: string; query: string; variables: unknown; operationName: string }
  | { ok: false; errors: string[] };

export type ShareUrlParse =
  | { ok: true; register: string; query: string; variables: unknown; operationName: string }
  | { ok: false; errors: string[] };

function carriesValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'object') return Object.keys(value as object).length > 0;
  return true;
}

function parseVariables(raw: string | null): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw === null) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, error: 'Variablene i linket er ikke gyldig JSON.' };
  }
}

/** The GET link for one register. `options.apiKey` is set only for a live open. */
export function buildGetUrl(
  entry: CatalogueEntry,
  request: GetRequest,
  options: { apiKey?: string } = {},
): string {
  const params = new URLSearchParams();
  params.set('query', request.query);
  if (carriesValue(request.variables)) params.set('variables', JSON.stringify(request.variables));
  if (request.operationName) params.set('operationName', request.operationName);
  if (options.apiKey) params.set(CREDENTIAL_PARAMETER, options.apiKey);
  return `${entry.endpoint}?${params.toString()}`;
}

/** Read a GET link back, which the smoke test uses to check the round trip. */
export function parseGetUrl(url: string): GetUrlParse {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, errors: ['Linket er ikke en gyldig URL.'] };
  }
  const query = parsed.searchParams.get('query');
  if (!query) return { ok: false, errors: ['Linket indeholder ingen query.'] };
  const variables = parseVariables(parsed.searchParams.get('variables'));
  if (!variables.ok) return { ok: false, errors: [variables.error] };
  return {
    ok: true,
    endpoint: `${parsed.origin}${parsed.pathname}`,
    query,
    variables: variables.value,
    operationName: parsed.searchParams.get('operationName') ?? '',
  };
}

/**
 * The share link. `base` is the site the builder runs on, for example
 * `https://example.github.io/datafordeler-vaerktoejskasse/`.
 */
export function buildShareUrl(base: string, state: ShareState): string {
  const params = new URLSearchParams();
  params.set('register', state.register);
  params.set('query', state.query);
  if (carriesValue(state.variables)) params.set('variables', JSON.stringify(state.variables));
  if (state.operationName) params.set('operationName', state.operationName);
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}#/${BUILDER_ROUTE}?${params.toString()}`;
}

function fragmentOf(href: string): string | null {
  // A share link can arrive as a whole URL, as a path, or as the hash alone.
  const index = href.indexOf('#');
  if (index !== -1) return href.slice(index);
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    try {
      return new URL(href).hash || null;
    } catch {
      return null;
    }
  }
  return null;
}

/** Read a share link back. The builder uses it to restore a shared draft. */
export function parseShareUrl(href: string): ShareUrlParse {
  const fragment = fragmentOf(href);
  if (fragment === null) return { ok: false, errors: ['Linket er ikke en gyldig URL.'] };
  const [routePart, ...rest] = fragment.replace(/^#/, '').split('?');
  const route = routePart.replace(/^\//, '');
  if (route !== BUILDER_ROUTE) {
    return { ok: false, errors: [`Linket peger på ${route || 'ingen side'}, ikke på byggeren.`] };
  }
  const params = new URLSearchParams(rest.join('?'));
  const register = params.get('register');
  if (!register) return { ok: false, errors: ['Linket indeholder intet register.'] };
  const query = params.get('query');
  if (!query) return { ok: false, errors: ['Linket indeholder ingen query.'] };
  const variables = parseVariables(params.get('variables'));
  if (!variables.ok) return { ok: false, errors: [variables.error] };
  return {
    ok: true,
    register,
    query,
    variables: variables.value,
    operationName: params.get('operationName') ?? '',
  };
}

/** What the share link carries, for the "Indhold i linket" panel. */
export function shareParts(state: ShareState): LinkPart[] {
  return [
    { name: 'register', value: state.register },
    { name: 'query', value: state.query },
    { name: 'variables', value: carriesValue(state.variables) ? JSON.stringify(state.variables) : '' },
    { name: 'operationName', value: state.operationName },
  ];
}

/** Remove the key parameter from a link, so a copied link can never carry it. */
export function stripCredential(url: string): string {
  const index = url.indexOf('?');
  if (index === -1) return url;
  const params = new URLSearchParams(url.slice(index + 1));
  if (!params.has(CREDENTIAL_PARAMETER)) return url;
  params.delete(CREDENTIAL_PARAMETER);
  const query = params.toString();
  return query ? `${url.slice(0, index)}?${query}` : url.slice(0, index);
}