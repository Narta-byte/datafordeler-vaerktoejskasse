/**
 * The query editor and the validation results.
 *
 * The textareas keep the visitor's own text while they type: the app re-renders
 * around them and `preserveFocus` puts the caret back. The query is read back
 * into the builder state, and the variables pane feeds the filter value.
 */
import type { Issue } from '../lib/validate';
import { danishMessage } from './messages';
import { el, type Child } from './dom';

function issueList(options: { issues: Issue[]; kind: 'error' | 'warn'; label: string }): Child | null {
  const { issues, kind, label } = options;
  if (issues.length === 0) return null;
  const list = el('ul', { class: `issues issues--${kind}`, attrs: { 'aria-label': label } });
  for (const issue of issues) {
    list.append(
      el('li', {}, [
        el('span', { text: danishMessage(issue.message) }),
        issue.line
          ? el('span', { class: 'issues__where', text: `Linje ${issue.line}${issue.column ? `, kolonne ${issue.column}` : ''}` })
          : null,
      ]),
    );
  }
  return el('div', {}, [el('h4', { class: 'visually-hidden', text: label }), list]);
}

export function editorPanel(options: {
  operationName: string;
  queryText: string;
  variablesText: string;
  issues: Issue[];
  warnings: Issue[];
  onOperationName: (value: string) => void;
  onQuery: (value: string) => void;
  onVariables: (value: string) => void;
}): HTMLElement {
  const { operationName, queryText, variablesText, issues, warnings } = options;

  const query = el('textarea', {
    attrs: {
      id: 'query-text',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      rows: 14,
      'aria-label': 'GraphQL-forespørgsel',
    },
    on: { input: event => options.onQuery((event.target as HTMLTextAreaElement).value) },
  });
  query.value = queryText;

  const variables = el('textarea', {
    attrs: {
      id: 'variables-text',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      rows: 6,
      'aria-label': 'Variabler som JSON',
      'aria-describedby': 'variables-help',
    },
    on: { input: event => options.onVariables((event.target as HTMLTextAreaElement).value) },
  });
  variables.value = variablesText;

  return el('section', { class: 'panel', attrs: { 'aria-labelledby': 'editor-heading' } }, [
    el('div', { class: 'panel-title' }, [
      el('h3', { id: 'editor-heading', text: 'Forespørgsel' }),
      issues.length === 0 && warnings.length === 0
        ? el('span', { class: 'count', text: 'ingen problemer' })
        : null,
    ]),
    el('div', { class: 'field' }, [
      el('label', {
        class: 'field__label',
        attrs: { for: 'operation-name' },
        text: 'Operation (valgfrit)',
      }),
      el('input', {
        attrs: { id: 'operation-name', type: 'text', value: operationName, autocomplete: 'off' },
        on: { input: event => options.onOperationName((event.target as HTMLInputElement).value) },
      }),
    ]),
    el('div', { class: 'field' }, [
      el('span', { class: 'field__label', id: 'query-label', text: 'Forespørgsel' }),
      query,
    ]),
    el('div', { class: 'field' }, [
      el('span', { class: 'field__label', text: 'Variabler (JSON)' }),
      variables,
      el('span', { class: 'field__hint', id: 'variables-help', text: 'Filterværdien står under navnet på filterargumentet, fx "where". Variabelfeltet følger med i både GET-linket og delingslinket.' }),
    ]),
    issues.length > 0
      ? el('p', { class: 'callout callout--error', attrs: { role: 'status' } }, [
          el('span', { class: 'callout__title', text: `${issues.length} problem${issues.length === 1 ? '' : 'er'} i forespørgslen` }),
        ])
      : null,
    issueList({ issues, kind: 'error', label: 'Problemer i forespørgslen' }),
    warnings.length > 0
      ? el('p', { class: 'callout callout--warn', attrs: { role: 'status' } }, [
          el('span', { class: 'callout__title', text: `${warnings.length} advarsel${warnings.length === 1 ? '' : 'er'} fra Datafordelerens regler` }),
        ])
      : null,
    issueList({ issues: warnings, kind: 'warn', label: 'Advarsler fra Datafordelerens regler' }),
    issues.length === 0 && warnings.length === 0
      ? el('p', { class: 'callout callout--ok', attrs: { role: 'status' }, text: 'Forespørgslen kan kopieres og deles.' })
      : null,
  ]);
}