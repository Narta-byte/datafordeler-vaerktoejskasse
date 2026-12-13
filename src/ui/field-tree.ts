/**
 * The field panel: the root select, the search box and the field tree.
 *
 * Object fields are toggles, not checkboxes. A GraphQL object field is only valid
 * with a sub selection, so the builder never offers to select one on its own. Leaf
 * fields are checkboxes. Children are rendered when a toggle is opened, which keeps
 * a 1.1 MB schema such as GEODKV responsive.
 */
import type { GraphQLSchema } from 'graphql';
import { fieldsOf, searchFields, type FieldDescriptor, type RootInfo } from '../lib/schema';
import { findField, type SelectedField } from '../lib/query';
import { danishDescription } from './description';
import { el, type Child } from './dom';

const SEARCH_LIMIT = 200;

export function isSelected(selection: SelectedField[], path: string[]): boolean {
  return findField(selection, path) !== undefined;
}

function leafRow(options: {
  field: FieldDescriptor;
  path: string[];
  selection: SelectedField[];
  onToggle: (path: string[], checked: boolean) => void;
  showPath?: string;
}): Child {
  const { field, path, selection, onToggle, showPath } = options;
  const input = el('input', {
    attrs: {
      id: `field-${path.join('-')}`,
      type: 'checkbox',
      checked: isSelected(selection, path),
      'aria-label': `${showPath ?? path.join(' › ')} (${field.typeText})`,
    },
    on: {
      change: event => onToggle(path, (event.target as HTMLInputElement).checked),
    },
  });
  return el('li', {}, [
    el('div', { class: 'tree__row' }, [
      el('label', { class: 'tree__check' }, [
        input,
        el('span', { class: 'tree__name' }, [
          el('span', { text: field.name }),
          el('span', { class: 'tree__type', text: field.typeText }),
        ]),
      ]),
      field.requiredField ? el('span', { class: 'tree__flag', text: 'påkrævet' }) : null,
    ]),
  ]);
}

function branch(options: {
  schema: GraphQLSchema;
  field: FieldDescriptor;
  path: string[];
  selection: SelectedField[];
  expanded: Set<string>;
  onToggle: (path: string[], checked: boolean) => void;
  onExpand: (path: string[]) => void;
  depth: number;
}): Child {
  const { schema, field, path, selection, expanded, onToggle, onExpand, depth } = options;
  const key = path.join('.');
  const open = expanded.has(key);
  const toggle = el('button', {
    class: 'tree__toggle',
    attrs: {
      id: `toggle-${key}`,
      type: 'button',
      // `el()` drops boolean attributes, so serialize the state as a string.
      'aria-expanded': String(open),
      'aria-controls': `sub-${key}`,
    },
    on: {
      click: () => onExpand(path),
    },
  }, [
    el('span', { class: 'tree__caret', attrs: { 'aria-hidden': 'true' }, text: '▸' }),
    el('span', { text: field.name }),
    el('span', { class: 'tree__type', text: field.typeText }),
  ]);
  const children = open && depth < 8 ? treeLevel({ schema, typeName: field.typeName, path, selection, expanded, onToggle, onExpand, depth: depth + 1 }) : [];
  return el('li', {}, [
    el('div', { class: 'tree__row' }, [toggle]),
    open ? el('ul', { attrs: { id: `sub-${key}` } }, children) : null,
  ]);
}

function treeLevel(options: {
  schema: GraphQLSchema;
  typeName: string | null;
  path: string[];
  selection: SelectedField[];
  expanded: Set<string>;
  onToggle: (path: string[], checked: boolean) => void;
  onExpand: (path: string[]) => void;
  depth: number;
}): Child[] {
  const { schema, typeName, path, selection, expanded, onToggle, onExpand, depth } = options;
  return fieldsOf(schema, typeName)
    .filter(field => !field.name.startsWith('__'))
    .map(field =>
      field.hasChildren
        ? branch({ schema, field, path: [...path, field.name], selection, expanded, onToggle, onExpand, depth })
        : leafRow({ field, path: [...path, field.name], selection, onToggle }),
    );
}

function searchResults(options: {
  schema: GraphQLSchema;
  root: RootInfo;
  query: string;
  selection: SelectedField[];
  onToggle: (path: string[], checked: boolean) => void;
  onJump: (path: string[]) => void;
}): Child {
  const { schema, root, query, selection, onToggle, onJump } = options;
  const hits = searchFields(schema, root.name, query, SEARCH_LIMIT);
  if (hits.length === 0) {
    return el('p', { class: 'count', text: `Ingen felt matcher "${query.trim()}".` });
  }
  const list = el('ul', { class: 'plain' });
  for (const hit of hits) {
    const path = hit.path.slice(1);
    list.append(
      el('li', { class: 'search-hit' }, [
        hit.field.hasChildren
          ? el('button', {
              class: 'remove',
              attrs: { type: 'button' },
              on: { click: () => onJump(path) },
            }, [el('span', { text: 'Vis i træet' })])
          : el('label', { class: 'tree__check' }, [
              el('input', {
                attrs: { type: 'checkbox', checked: isSelected(selection, path) },
                on: { change: event => onToggle(path, (event.target as HTMLInputElement).checked) },
              }),
              el('span', { text: hit.field.name }),
            ]),
        el('span', { class: 'search-hit__path', text: path.join(' › ') }),
      ]),
    );
  }
  return el('div', {}, [
    el('p', {
      class: 'count',
      text:
        hits.length >= SEARCH_LIMIT
          ? `De første ${SEARCH_LIMIT} resultater. Prøv et mere præcist søgeord.`
          : `${hits.length} resultater. Felter med underfelter kan vises i træet.`,
    }),
    list,
  ]);
}

export function fieldPanel(options: {
  schema: GraphQLSchema;
  roots: RootInfo[];
  root: RootInfo;
  selection: SelectedField[];
  search: string;
  expanded: Set<string>;
  onSelectRoot: (name: string) => void;
  onSearch: (value: string) => void;
  onToggle: (path: string[], checked: boolean) => void;
  onExpand: (path: string[]) => void;
  onJump: (path: string[]) => void;
}): HTMLElement {
  const { schema, roots, root, selection, search, expanded, onSelectRoot, onSearch, onToggle, onExpand, onJump } = options;

  const select = el('select', {
    id: 'root-select',
    on: { change: event => onSelectRoot((event.target as HTMLSelectElement).value) },
  });
  for (const candidate of roots) {
    select.append(
      el('option', { text: candidate.name, attrs: { value: candidate.name, selected: candidate.name === root.name } }),
    );
  }

  const searchInput = el('input', {
    id: 'field-search',
    attrs: { type: 'search', value: search, placeholder: 'fx vejkode, kommunekode, navn' },
    on: { input: event => onSearch((event.target as HTMLInputElement).value) },
  });

  const body = search.trim()
    ? searchResults({ schema, root, query: search, selection, onToggle, onJump })
    : el('ul', { class: 'tree' }, treeLevel({ schema, typeName: root.rootTypeName ?? root.nodeTypeName, path: [], selection, expanded, onToggle, onExpand, depth: 0 }));

  return el('section', { class: 'panel panel--scroll', attrs: { 'aria-labelledby': 'fields-heading' } }, [
    el('div', { class: 'panel-title' }, [
      el('h3', { id: 'fields-heading', text: 'Felter' }),
      el('span', { class: 'count', text: root.shape === 'connection' ? 'Connection' : root.shape === 'list' ? 'Liste' : 'Objekt' }),
    ]),
    el('div', { class: 'field' }, [
      el('label', { class: 'field__label', attrs: { for: 'root-select' }, text: 'Root' }),
      select,
      root.description
        ? el('span', { class: 'field__hint', text: danishDescription(root.description) })
        : null,
    ]),
    el('div', { class: 'field' }, [
      el('label', { class: 'field__label', attrs: { for: 'field-search' }, text: 'Søg i felterne' }),
      searchInput,
    ]),
    body,
  ]);
}