/**
 * The selected fields, as a nested list the visitor can prune.
 *
 * Every selected field is listed, including the object fields that carry the
 * leaves. Removing a field removes everything below it, which is what
 * `withoutField` does: parents that are left without fields disappear.
 */
import { el, type Child } from './dom';
import type { SelectedField } from '../lib/query';

function rows(fields: SelectedField[], prefix: string[], onRemove: (path: string[]) => void): Child[] {
  const out: Child[] = [];
  for (const field of fields) {
    const path = [...prefix, field.name];
    out.push(
      el('li', {}, [
        el('span', {}, [
          el('span', { class: 'selected__name', text: field.name }),
          field.children.length
            ? el('span', { class: 'selected__depth', text: ` · ${field.children.length} derunder` })
            : null,
        ]),
        el('button', {
          class: 'remove',
          attrs: { type: 'button', 'aria-label': `Fjern ${path.join(' › ')}` },
          on: { click: () => onRemove(path) },
        }, [el('span', { attrs: { 'aria-hidden': 'true' }, text: 'Fjern' })]),
      ]),
    );
    if (field.children.length) {
      out.push(el('ul', { class: 'selected selected--child' }, rows(field.children, path, onRemove)));
    }
  }
  return out;
}

export function selectionPanel(options: {
  selection: SelectedField[];
  onRemove: (path: string[]) => void;
}): HTMLElement {
  const { selection, onRemove } = options;
  return el('section', { class: 'panel', attrs: { 'aria-labelledby': 'selection-heading' } }, [
    el('div', { class: 'panel-title' }, [
      el('h3', { id: 'selection-heading', text: 'Valgte felter' }),
      el('span', {
        class: 'count',
        text: selection.length === 0 ? 'ingen' : `${selection.length} på øverste niveau`,
      }),
    ]),
    selection.length === 0
      ? el('p', { class: 'lede', text: 'Ingen felter valgt. Markér felter i feltlisten.' })
      : el('ul', { class: 'selected' }, rows(selection, [], onRemove)),
  ]);
}