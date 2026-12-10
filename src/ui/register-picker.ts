/**
 * The register picker: one select, grouped by access level.
 *
 * Datafordeler does not publish the access level in the schema catalogue, so the
 * groups come from the committed table in `src/lib/access.ts`. Every option shows
 * the register code and the service version it points at.
 */
import type { Catalogue, CatalogueEntry } from '../lib/catalog';
import { accessFor } from '../lib/access';
import { el } from './dom';

const GROUPS: { label: string; levels: string[] }[] = [
  { label: 'Åben med API-key', levels: ['apiKey'] },
  { label: 'Kræver anmodning', levels: ['request', 'authority'] },
];

export function findEntry(catalogue: Catalogue, register: string): CatalogueEntry | undefined {
  const wanted = register.trim().toLowerCase();
  return catalogue.schemas.find(entry => entry.register.toLowerCase() === wanted);
}

export function registerPicker(options: {
  catalogue: Catalogue;
  selectedId: string | null;
  onSelect: (id: string) => void;
}): HTMLElement {
  const { catalogue, selectedId, onSelect } = options;
  const select = el('select', {
    id: 'register-select',
    attrs: { 'aria-describedby': 'register-count' },
    on: {
      change: event => onSelect((event.target as HTMLSelectElement).value),
    },
  });

  for (const group of GROUPS) {
    const entries = catalogue.schemas.filter(entry => group.levels.includes(accessFor(entry.register)?.level ?? 'apiKey'));
    if (entries.length === 0) continue;
    const optgroup = el('optgroup', { attrs: { label: group.label } });
    for (const entry of entries) {
      optgroup.append(
        el('option', {
          text: `${entry.register} (${entry.serviceVersion})`,
          attrs: { value: entry.id, selected: entry.id === selectedId },
        }),
      );
    }
    select.append(optgroup);
  }

  return el('div', { class: 'field' }, [
    el('label', { class: 'field__label', attrs: { for: 'register-select' }, text: 'Register' }),
    select,
    el('p', {
      class: 'field__hint',
      id: 'register-count',
      text: `${catalogue.schemas.length} registre i kataloget. Listen er grupperet efter adgang.`,
    }),
  ]);
}