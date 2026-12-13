/**
 * The argument controls for the chosen root.
 *
 * Scalar arguments are inputs. The `where` or `input` filter argument is a
 * checkbox plus a list of the filter fields the schema declares, because the
 * filter value itself is written as JSON in the variables pane and travels in the
 * link as a variable.
 */
import type { GraphQLSchema } from 'graphql';
import { inputFields, type ArgumentInfo, type FilterBounds, type RootInfo } from '../lib/schema';
import { danishDescription } from './description';
import { el, type Child } from './dom';

function boundsText(bounds: FilterBounds | undefined): string | null {
  if (!bounds) return null;
  const parts: string[] = [];
  if (bounds.maxListSize !== undefined) parts.push(`højst ${bounds.maxListSize} værdier`);
  if (bounds.minValue !== undefined || bounds.maxValue !== undefined) {
    const from = bounds.minValue ?? '-∞';
    const to = bounds.maxValue ?? '∞';
    parts.push(`mellem ${from} og ${to}`);
  }
  if (bounds.minStringLength !== undefined || bounds.maxStringLength !== undefined) {
    parts.push(`${bounds.minStringLength ?? 0}-${bounds.maxStringLength ?? '∞'} tegn`);
  }
  return parts.length ? parts.join(', ') : null;
}

function typeHint(argument: ArgumentInfo): string {
  const base = argument.typeName ?? argument.typeText;
  switch (base) {
    case 'Int':
      return 'Et heltal.';
    case 'Float':
      return 'Et tal.';
    case 'String':
      return 'En tekst.';
    case 'DafDateTime':
      return 'Et tidspunkt i ISO-8601, fx 2024-01-01T12:00:00.';
    default:
      return `Typen er ${base}.`;
  }
}

function nameHint(argument: ArgumentInfo): string | null {
  if (argument.name === 'first') return 'Antal resultater at hente. Mellem 0 og 1000.';
  if (argument.name === 'after') return 'Cursor fra pageInfo.endCursor.';
  return null;
}

function scalarField(options: {
  argument: ArgumentInfo;
  value: string;
  onArgument: (name: string, value: string) => void;
}): Child {
  const { argument, value, onArgument } = options;
  const description = argument.description === undefined ? null : danishDescription(argument.description);
  const hint = [nameHint(argument), description, typeHint(argument)].filter(Boolean).join(' ');
  return el('div', { class: 'field' }, [
    el('label', {
      class: 'field__label',
      attrs: { for: `arg-${argument.name}` },
      text: `${argument.name}${argument.isRequired ? ' (påkrævet)' : ''}`,
    }),
    el('input', {
      attrs: {
        id: `arg-${argument.name}`,
        name: argument.name,
        type: 'text',
        value,
        autocomplete: 'off',
        'aria-describedby': `arg-${argument.name}-hint`,
      },
      on: { input: event => onArgument(argument.name, (event.target as HTMLInputElement).value) },
    }),
    el('span', { class: 'field__label field__hint', id: `arg-${argument.name}-hint`, text: hint }),
  ]);
}

function filterControl(options: {
  schema: GraphQLSchema;
  argument: ArgumentInfo;
  active: boolean;
  onFilter: (active: boolean) => void;
}): Child {
  const { schema, argument, active, onFilter } = options;
  const fields = inputFields(schema, argument.typeName);
  const list = el('ul', { class: 'filter-fields' });
  for (const field of fields) {
    const bounds = boundsText(field.bounds);
    list.append(
      el('li', {}, [
        el('code', { text: field.name }),
        el('span', { class: 'tree__type', text: field.typeText }),
        field.isRequired ? el('span', { class: 'tree__flag', text: 'påkrævet' }) : null,
        bounds ? el('span', { class: 'tree__type', text: bounds }) : null,
      ]),
    );
  }

  return el('div', { class: 'field' }, [
    el('span', { class: 'field__label', id: 'filter-label', text: `Filter (${argument.name})` }),
    el('label', { class: 'tree__check' }, [
      el('input', {
        attrs: { id: 'filter-toggle', type: 'checkbox', checked: active, 'aria-describedby': 'filter-help' },
        on: { change: event => onFilter((event.target as HTMLInputElement).checked) },
      }),
      el('span', { text: 'Brug filter' }),
    ]),
    el('span', { class: 'field__hint', id: 'filter-help', text: 'Filterværdien skrives som JSON i variabelfeltet og følger med i linket som en variabel.' }),
    el('details', {}, [
      el('summary', { text: `${argument.typeName ?? 'Filter'} · ${fields.length} felter` }),
      fields.length ? list : el('p', { class: 'field__hint', text: 'Skemaet deklarerer ingen felter for dette filter.' }),
    ]),
  ]);
}

export function argumentsPanel(options: {
  schema: GraphQLSchema;
  root: RootInfo;
  arguments: Record<string, string>;
  filterActive: boolean;
  onArgument: (name: string, value: string) => void;
  onFilter: (active: boolean) => void;
}): HTMLElement {
  const { schema, root, arguments: values, filterActive, onArgument, onFilter } = options;
  const scalars = root.arguments.filter(argument => argument.kind !== 'input');
  const filters = root.arguments.filter(argument => argument.kind === 'input');

  return el('section', { class: 'panel', attrs: { 'aria-labelledby': 'arguments-heading' } }, [
    el('div', { class: 'panel-title' }, [
      el('h3', { id: 'arguments-heading', text: 'Argumenter' }),
      el('span', { class: 'count', text: root.name }),
    ]),
    root.arguments.length === 0
      ? el('p', { class: 'lede', text: 'Denne root tager ingen argumenter.' })
      : null,
    ...scalars.map(argument => scalarField({ argument, value: values[argument.name] ?? '', onArgument })),
    ...filters.map(argument => filterControl({ schema, argument, active: filterActive, onFilter })),
  ]);
}