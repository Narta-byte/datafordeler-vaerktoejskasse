/**
 * The toolbox app: hash routing, the register picker and the link builder.
 *
 * The state lives in one object. Every change ends in `update()`, which re-renders
 * the whole view inside `preserveFocus()`, so the caret and the focus survive. The
 * query text is the one exception: while the visitor types in it, `override` holds
 * their text and the builder state is merged from it, so the tree follows the text
 * without ever rewriting it under their fingers.
 */
import type { GraphQLSchema } from 'graphql';
import { accessFor } from '../lib/access';
import { CatalogueError, loadCatalogue, type Catalogue, type CatalogueEntry } from '../lib/catalog';
import { buildGetUrl, buildShareUrl, parseShareUrl, shareParts, stripCredential } from '../lib/links';
import { loadSchema, roots as listRoots, type RootInfo } from '../lib/schema';
import { buildQueryText, emptyState, parseQueryText, withoutField, withField, type BuilderState } from '../lib/query';
import { lintServiceRules, validateQuery, type Issue } from '../lib/validate';
import { argumentsPanel } from './arguments';
import { announce, copyText, el, preserveFocus, type Child } from './dom';
import { editorPanel } from './editor';
import { fieldPanel } from './field-tree';
import { linksPanel } from './links';
import { registerPicker } from './register-picker';
import { selectionPanel } from './selection';

interface State {
  route: 'home' | 'builder';
  catalogue: Catalogue | null;
  catalogueError: string | null;
  entry: CatalogueEntry | null;
  schema: GraphQLSchema | null;
  roots: RootInfo[];
  root: RootInfo | null;
  loading: boolean;
  loadError: string | null;
  builder: BuilderState | null;
  override: string | null;
  variablesText: string;
  variablesValue: unknown;
  variablesError: string | null;
  search: string;
  expanded: Set<string>;
  apiKey: string;
  copied: 'get' | 'share' | null;
  notice: string | null;
  shareError: string | null;
}

const state: State = {
  route: 'home',
  catalogue: null,
  catalogueError: null,
  entry: null,
  schema: null,
  roots: [],
  root: null,
  loading: false,
  loadError: null,
  builder: null,
  override: null,
  variablesText: '',
  variablesValue: null,
  variablesError: null,
  search: '',
  expanded: new Set(),
  apiKey: '',
  copied: null,
  notice: null,
  shareError: null,
};

function mount(): HTMLElement {
  const node = document.querySelector<HTMLElement>('#app');
  if (!node) throw new Error('Mangler #app i index.html.');
  return node;
}

function update(): void {
  preserveFocus(() => {
    mount().replaceChildren(state.route === 'home' ? homeView() : builderView());
  });
}

function variablesRecord(): Record<string, unknown> {
  const value = state.variablesValue;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function filterArgument(): string | null {
  return state.root?.arguments.find(argument => argument.kind === 'input')?.name ?? null;
}

function operationName(): string {
  return state.builder?.operationName ?? '';
}

function queryText(): string {
  if (state.override !== null) return state.override;
  return state.builder && state.root ? buildQueryText(state.builder, state.root) : '';
}

function issues(): Issue[] {
  const text = queryText();
  if (!state.schema || text.trim() === '') return [];
  return validateQuery(text, state.schema);
}

function warnings(): Issue[] {
  const text = queryText();
  if (!state.schema || text.trim() === '') return [];
  return lintServiceRules(text, state.schema, variablesRecord());
}

function getRequest(): { query: string; variables?: unknown; operationName?: string } {
  const value = state.variablesValue;
  return {
    query: queryText(),
    variables: value === null || value === undefined ? undefined : value,
    operationName: operationName(),
  };
}

function getUrl(): string {
  if (!state.entry) return '';
  return stripCredential(buildGetUrl(state.entry, getRequest()));
}

function shareUrl(): string {
  if (!state.entry) return '';
  const base = `${window.location.origin}${import.meta.env.BASE_URL ?? '/'}`;
  return stripCredential(
    buildShareUrl(base, {
      register: state.entry.register,
      query: queryText(),
      variables: state.variablesValue,
      operationName: operationName(),
    }),
  );
}

/* ------------------------------------------------------------------ changes */

function dropOverride(): void {
  state.override = null;
}

/** Read the typed query back into the builder state, when it can be read. */
function mergeQuery(text: string): void {
  if (!state.schema || !state.builder) return;
  const parsed = parseQueryText(text, state.schema);
  if (!parsed.ok) return;
  const query = parsed.query;
  if (query.root !== state.root?.name) {
    const next = state.roots.find(candidate => candidate.name === query.root);
    if (!next) return;
    state.root = next;
    state.builder = { ...emptyState(state.builder.registerId), root: next.name };
    state.expanded = new Set();
  }
  state.builder.selection = query.selection;
  state.builder.arguments = { ...state.builder.arguments, ...query.arguments };
  state.builder.operationName = query.operationName;

  const name = filterArgument();
  if (!name) return;
  const record = variablesRecord();
  const inline = query.filter !== null && query.filter !== undefined;
  if (inline) {
    state.variablesValue = { ...record, [name]: query.filter };
    state.builder.filter = query.filter;
  } else if (query.variableArguments[name]) {
    const value = name in record ? record[name] : {};
    state.variablesValue = { ...record, [name]: value };
    state.builder.filter = value;
  } else {
    const rest = { ...record };
    delete rest[name];
    state.variablesValue = Object.keys(rest).length > 0 ? rest : null;
    state.builder.filter = null;
  }
  state.variablesText = state.variablesValue === null ? '' : JSON.stringify(state.variablesValue, null, 2);
}

function toggleField(path: string[], checked: boolean): void {
  if (!state.builder) return;
  state.builder.selection = checked
    ? withField(state.builder.selection, path)
    : withoutField(state.builder.selection, path);
  dropOverride();
  update();
}

function expand(path: string[]): void {
  const key = path.join('.');
  if (state.expanded.has(key)) state.expanded.delete(key);
  else state.expanded.add(key);
  update();
}

/** Show a searched field in the tree by opening every level above it. */
function jump(path: string[]): void {
  state.search = '';
  state.expanded = new Set();
  for (let index = 1; index < path.length; index += 1) {
    state.expanded.add(path.slice(0, index).join('.'));
  }
  update();
}

function setArgument(name: string, value: string): void {
  if (!state.builder) return;
  state.builder.arguments = { ...state.builder.arguments, [name]: value };
  dropOverride();
  update();
}

function setFilter(active: boolean): void {
  if (!state.builder) return;
  const name = filterArgument();
  if (!name) return;
  const record = { ...variablesRecord() };
  if (active) {
    const value = name in record ? record[name] : {};
    record[name] = value;
    state.variablesValue = record;
    state.builder.filter = value;
  } else {
    delete record[name];
    state.variablesValue = Object.keys(record).length > 0 ? record : null;
    state.builder.filter = null;
  }
  state.variablesText = state.variablesValue === null ? '' : JSON.stringify(state.variablesValue, null, 2);
  dropOverride();
  update();
}

function setVariablesText(value: string): void {
  state.variablesText = value;
  state.variablesError = null;
  const trimmed = value.trim();
  if (trimmed === '') {
    state.variablesValue = null;
    if (state.builder) state.builder.filter = null;
    update();
    return;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    state.variablesValue = parsed;
    const name = filterArgument();
    if (state.builder && name) {
      state.builder.filter =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? ((parsed as Record<string, unknown>)[name] ?? null)
          : null;
    }
  } catch {
    state.variablesError =
      'Variabelfeltet indeholder ikke gyldig JSON. Retten læses ikke ind i linket, før feltet kan læses.';
  }
  update();
}

function setQueryText(value: string): void {
  state.override = value;
  mergeQuery(value);
  update();
}

function setOperationName(value: string): void {
  if (!state.builder) return;
  state.builder.operationName = value;
  dropOverride();
  update();
}

/* ------------------------------------------------------------------- actions */

async function copy(which: 'get' | 'share'): Promise<void> {
  const value = which === 'get' ? getUrl() : shareUrl();
  const ok = await copyText(value);
  if (!ok) {
    state.notice = 'Kunne ikke kopiere automatisk. Markér teksten i feltet og tryk Ctrl+C.';
    update();
    return;
  }
  state.copied = which;
  state.notice = null;
  update();
  announce(which === 'get' ? 'GET-link kopieret' : 'Delingslink kopieret');
  window.setTimeout(() => {
    state.copied = null;
    update();
  }, 2500);
}

function liveOpen(): void {
  if (!state.entry || !state.builder) return;
  const key = state.apiKey.trim();
  if (key === '') {
    state.notice = 'Skriv din API-nøgle for at åbne forespørgslen.';
    update();
    return;
  }
  const url = buildGetUrl(state.entry, getRequest(), { apiKey: key });
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    state.notice = 'Linket kunne ikke læses. Nøglen er ikke sendt.';
    update();
    return;
  }
  const official = new URL(state.entry.endpoint);
  if (target.origin !== official.origin || target.pathname !== official.pathname) {
    state.notice = `Linket peger ikke på ${state.entry.endpoint}. Nøglen er ikke sendt.`;
    update();
    return;
  }
  state.notice = null;
  update();
  const opened = window.open(url, '_blank', 'noopener');
  if (!opened) {
    state.notice = 'Browseren blokerede det nye vindue. Tillad pop op, eller kopiér GET-linket i stedet.';
    update();
  }
}

/* -------------------------------------------------------------------- loads */

async function ensureCatalogue(): Promise<void> {
  if (state.catalogue || state.catalogueError) return;
  state.loading = true;
  update();
  try {
    state.catalogue = await loadCatalogue();
  } catch (error) {
    state.catalogueError =
      error instanceof CatalogueError ? error.message : 'Kataloget over schemas kunne ikke læses.';
  } finally {
    state.loading = false;
    update();
  }
}

interface Restore {
  query: string;
  variables: unknown;
  operationName: string;
}

async function openRegister(id: string, restore?: Restore): Promise<void> {
  const entry = state.catalogue?.schemas.find(item => item.id === id);
  if (!entry) return;
  state.entry = entry;
  state.loading = true;
  state.loadError = null;
  state.root = null;
  state.roots = [];
  state.builder = null;
  state.override = null;
  state.search = '';
  state.expanded = new Set();
  state.notice = null;
  state.shareError = null;
  state.variablesValue = null;
  state.variablesText = '';
  state.variablesError = null;
  update();
  try {
    const schema = await loadSchema(entry);
    const listed = listRoots(schema);
    state.schema = schema;
    state.roots = listed;
    state.root = listed[0] ?? null;
    state.builder = { ...emptyState(entry.id), root: listed[0]?.name ?? '' };
    if (restore) {
      state.variablesValue = restore.variables ?? null;
      state.variablesText = restore.variables ? JSON.stringify(restore.variables, null, 2) : '';
      state.builder.operationName = restore.operationName;
      state.override = restore.query;
      mergeQuery(restore.query);
    }
  } catch (error) {
    state.loadError = error instanceof Error ? error.message : 'Skemaet for registeret kunne ikke læses.';
  } finally {
    state.loading = false;
    update();
  }
}

async function route(): Promise<void> {
  const hash = window.location.hash;
  const [routePart, search] = hash.replace(/^#/, '').split('?');
  const isBuilder = routePart.replace(/^\//, '') === 'bygger';
  state.route = isBuilder ? 'builder' : 'home';
  state.shareError = null;

  if (isBuilder) {
    await ensureCatalogue();
    if (search) {
      const parsed = parseShareUrl(hash);
      if (parsed.ok) {
        const entry = state.catalogue?.schemas.find(
          item => item.register.toLowerCase() === parsed.register.toLowerCase(),
        );
        if (!entry) {
          state.entry = null;
          state.shareError = `Delingslinket peger på registeret "${parsed.register}", som kataloget ikke kender.`;
        } else {
          await openRegister(entry.id, {
            query: parsed.query,
            variables: parsed.variables,
            operationName: parsed.operationName,
          });
          return;
        }
      } else {
        state.shareError = `Delingslinket kunne ikke læses: ${parsed.errors.join(' ')}`;
      }
    }
  }
  update();
}

/* -------------------------------------------------------------------- views */

function progress(message: string): Child {
  return el('div', { class: 'panel' }, [
    el('div', { class: 'progress', attrs: { role: 'status' } }, [
      el('span', { class: 'progress__bar' }, [el('span')]),
      el('span', { text: message }),
    ]),
  ]);
}

function notice(): Child | null {
  if (!state.notice) return null;
  return el('p', { class: 'callout callout--error', attrs: { role: 'alert' } }, [
    el('span', { text: state.notice }),
  ]);
}

function homeView(): Node {
  return el('div', {}, [
    el('h2', { text: 'GraphQL-link builder' }),
    el('p', {
      class: 'lede',
      text: 'Byg en forespørgsel til Datafordelerens GraphQL-tjenester. Kopiér et GET-link, der kan bruges igen, eller et delingslink til en kollega. Ingen af dem bærer en nøgle.',
    }),
    el('p', {}, [
      el('a', {
        class: 'button button--primary',
        attrs: { href: '#/bygger' },
      }, [el('span', { text: 'Åbn link builder' })]),
    ]),
    el('section', { class: 'panel' }, [
      el('h3', { text: 'Sådan virker det' }),
      el('ol', { class: 'steps' }, [
        el('li', { text: 'Vælg et register, dets root og de felter, du vil have med.' }),
        el('li', { text: 'Sæt argumenter som first, virkningstid og et filter.' }),
        el('li', { text: 'Kopiér GET-linket, eller delingslinket, og åbn forespørgslen i Datafordeleren.' }),
      ]),
    ]),
    el('p', {
      class: 'field__hint',
      text: 'Din API-nøgle bliver aldrig en del af et link, en fil i projektet eller en log.',
    }),
  ]);
}

function registerInfo(): Child {
  const entry = state.entry;
  if (!entry) return null;
  const access = accessFor(entry.register);
  return el('section', { class: 'panel' }, [
    el('div', { class: 'panel-title' }, [
      el('h3', { text: entry.title }),
      el('span', {
        class: access ? (access.level === 'apiKey' ? 'badge badge--ok' : 'badge badge--warn') : 'badge',
        text: access?.label ?? 'Adgang ukendt',
      }),
    ]),
    el('p', {
      class: 'field__hint',
      text: `Tjeneste ${entry.serviceVersion} · dokumenteret ${entry.documentedVersion} · ${state.roots.length} roots`,
    }),
    el('p', { class: 'field__hint' }, [
      el('span', { text: 'Endpoint: ' }),
      el('code', { text: entry.endpoint }),
    ]),
    el('p', {}, [
      el('a', { attrs: { href: entry.documentationUrl, rel: 'noreferrer' } }, [
        el('span', { text: 'Registerets side' }),
      ]),
    ]),
  ]);
}

function workbench(): Child {
  if (!state.schema || !state.root || !state.builder) return null;
  return el('div', { class: 'columns' }, [
    fieldPanel({
      schema: state.schema,
      roots: state.roots,
      root: state.root,
      selection: state.builder.selection,
      search: state.search,
      expanded: state.expanded,
      onSelectRoot: name => {
        const next = state.roots.find(candidate => candidate.name === name);
        if (!next || !state.builder) return;
        state.root = next;
        state.builder = { ...emptyState(state.builder.registerId), root: next.name };
        state.expanded = new Set();
        dropOverride();
        update();
      },
      onSearch: value => {
        state.search = value;
        update();
      },
      onToggle: toggleField,
      onExpand: expand,
      onJump: jump,
    }),
    selectionPanel({
      selection: state.builder.selection,
      onRemove: path => toggleField(path, false),
    }),
    argumentsPanel({
      schema: state.schema,
      root: state.root,
      arguments: state.builder.arguments,
      filterActive: state.builder.filter !== null && state.builder.filter !== undefined,
      onArgument: setArgument,
      onFilter: setFilter,
    }),
  ]);
}

function builderView(): Node {
  const entry = state.entry;
  const children: Child[] = [
    el('p', {}, [
      el('a', { attrs: { href: '#/' } }, [el('span', { text: 'Tilbage til værktøjskassen' })]),
    ]),
    el('h2', { text: 'GraphQL-link builder' }),
    el('p', {
      class: 'lede',
      text: 'Vælg et register og dets felter. Byggeren skriver forespørgslen, og du kopierer et link, der kan bruges igen.',
    }),
  ];

  if (state.catalogueError) {
    children.push(
      el('p', { class: 'callout callout--error', attrs: { role: 'alert' } }, [
        el('span', { text: state.catalogueError }),
      ]),
      el('p', {}, [
        el('button', {
          class: 'button',
          attrs: { type: 'button', id: 'retry-catalogue' },
          on: {
            click: () => {
              state.catalogueError = null;
              void ensureCatalogue();
            },
          },
        }, [el('span', { text: 'Prøv igen' })]),
      ]),
    );
  } else if (!state.catalogue) {
    children.push(progress('Læser kataloget over Datafordelerens registre …'));
  } else {
    children.push(
      registerPicker({
        catalogue: state.catalogue,
        selectedId: entry?.id ?? '',
        onSelect: id => {
          void openRegister(id);
        },
      }),
    );
  }

  if (state.shareError) {
    children.push(
      el('p', { class: 'callout callout--error', attrs: { role: 'alert' } }, [
        el('span', { text: state.shareError }),
      ]),
    );
  }

  if (entry) children.push(registerInfo());

  if (state.loading) {
    children.push(progress(`Læser skemaet for ${entry?.register ?? 'registeret'} …`));
  } else if (state.loadError) {
    children.push(
      el('p', { class: 'callout callout--error', attrs: { role: 'alert' } }, [
        el('span', { text: state.loadError }),
      ]),
      el('p', { class: 'field__hint', text: 'Vælg et andet register, eller prøv igen med det samme register.' }),
    );
  } else if (state.root && state.builder && entry) {
    children.push(workbench());
    children.push(
      editorPanel({
        operationName: operationName(),
        queryText: queryText(),
        variablesText: state.variablesText,
        issues: issues(),
        warnings: warnings(),
        onOperationName: setOperationName,
        onQuery: setQueryText,
        onVariables: setVariablesText,
      }),
    );
    // A root with no selected fields is not a query the service can run, so the
    // copy buttons wait for the first field. A hand-edited query is not blocked
    // here: the editor reports what is wrong with it.
    const blocked =
      state.override === null && state.builder.selection.length === 0
        ? 'Vælg mindst ét felt, før du kopierer linket.'
        : undefined;
    children.push(
      linksPanel({
        entry,
        access: accessFor(entry.register) ?? null,
        getUrl: getUrl(),
        shareUrl: shareUrl(),
        blocked,
        parts: shareParts({
          register: entry.register,
          query: queryText(),
          variables: state.variablesValue,
          operationName: operationName(),
        }),
        copied: state.copied,
        apiKey: state.apiKey,
        liveError: state.notice,
        onCopy: which => void copy(which),
        onKey: value => {
          state.apiKey = value;
          update();
        },
        onLiveOpen: liveOpen,
      }),
    );
  } else if (entry) {
    children.push(
      el('p', { class: 'callout callout--info' }, [
        el('span', { text: 'Registeret har ingen query-roots, så der er ingenting at bygge.' }),
      ]),
    );
  }

  children.push(notice());
  return el('div', {}, children);
}

/* --------------------------------------------------------------------- boot */

export function startApp(): void {
  window.addEventListener('hashchange', () => {
    void route();
  });
  void route();
}