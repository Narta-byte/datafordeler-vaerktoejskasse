/**
 * The two links, the copy buttons, the "Indhold i linket" disclosure and the
 * live open.
 *
 * The GET link and the share link that are shown and copied never carry a key.
 * The key field feeds the live open only, and the live open checks that the URL
 * still points at the official endpoint before it hands the key to the browser.
 */
import type { CatalogueEntry } from '../lib/catalog';
import type { AccessInfo } from '../lib/access';
import type { LinkPart } from '../lib/links';
import { el, type Child } from './dom';

function copyRow(options: {
  id: string;
  label: string;
  value: string;
  copied: boolean;
  buttonLabel: string;
  /** Set when the query cannot be copied yet. Shown in place of the button. */
  blocked?: string;
  onCopy: () => void;
}): Child {
  const { id, label, value, copied, buttonLabel, blocked, onCopy } = options;
  return el('div', { class: 'field' }, [
    el('label', { class: 'field__label', attrs: { for: id }, text: label }),
    el('div', { class: 'link-row' }, [
      el('input', {
        attrs: { id, type: 'text', value, readonly: true, spellcheck: 'false' },
        on: { focus: event => (event.target as HTMLInputElement).select() },
      }),
      blocked
        ? el('span', { class: 'field__hint', attrs: { role: 'status' }, text: blocked })
        : el('button', {
            class: copied ? 'button button--copied' : 'button',
            attrs: { id: `${id}-copy`, type: 'button' },
            on: { click: onCopy },
          }, [el('span', { text: copied ? 'Kopieret' : buttonLabel })]),
    ]),
  ]);
}

function partsList(parts: LinkPart[]): Child {
  const list = el('ul', { class: 'parts' });
  for (const part of parts) {
    list.append(
      el('li', {}, [
        el('span', { class: 'parts__name', text: part.name }),
        el('span', {
          class: 'parts__value',
          text: part.value === '' ? '(tom)' : part.value,
        }),
      ]),
    );
  }
  return list;
}

export function linksPanel(options: {
  entry: CatalogueEntry;
  /** Nothing when the access table does not cover the register. */
  access: AccessInfo | null;
  getUrl: string;
  shareUrl: string;
  parts: LinkPart[];
  copied: 'get' | 'share' | null;
  apiKey: string;
  liveError: string | null;
  /** Shown instead of the copy buttons while the query is not copyable. */
  blocked?: string;
  onCopy: (which: 'get' | 'share') => void;
  onKey: (value: string) => void;
  onLiveOpen: () => void;
}): HTMLElement {
  const { entry, access, getUrl, shareUrl, parts, copied, apiKey, liveError, blocked } = options;

  const children: Child[] = [
    el('div', { class: 'panel-title' }, [el('h3', { id: 'links-heading', text: 'Links' })]),
    copyRow({
      id: 'get-url',
      label: 'GET-link til Datafordeleren',
      value: getUrl,
      copied: copied === 'get',
      buttonLabel: 'Kopier GET-link',
      blocked,
      onCopy: () => options.onCopy('get'),
    }),
    copyRow({
      id: 'share-url',
      label: 'Delingslink',
      value: shareUrl,
      copied: copied === 'share',
      buttonLabel: 'Kopier delingslink',
      blocked,
      onCopy: () => options.onCopy('share'),
    }),
    el('details', {}, [
      el('summary', { text: 'Indhold i linket' }),
      el('p', {
        class: 'field__hint',
        text: 'Delingslinket peger på denne side og bærer fire parametre. Ingen af dem indeholder et API-key.',
      }),
      partsList(parts),
    ]),
  ];

  if (access === null) {
    children.push(
      el('p', { class: 'callout callout--warn' }, [
        el('span', { class: 'callout__title', text: 'Adgangen er ikke oplyst' }),
        el('span', { text: 'Værktøjskassen kender ikke adgangen til dette register. Slå den op på registerets side, før du sender en forespørgsel.' }),
      ]),
      el('p', { class: 'actions' }, [
        el('a', {
          class: 'button',
          attrs: { href: entry.documentationUrl, rel: 'noreferrer' },
        }, [el('span', { text: 'Registerets side' })]),
      ]),
    );
  } else if (access.level === 'apiKey') {
    children.push(
      el('div', { class: 'field' }, [
        el('label', {
          class: 'field__label',
          attrs: { for: 'api-key' },
          text: 'API-key (kun til live åbning)',
        }),
        el('input', {
          attrs: {
            id: 'api-key',
            type: 'password',
            value: apiKey,
            autocomplete: 'off',
            spellcheck: 'false',
            'aria-describedby': 'api-key-help',
          },
          on: { input: event => options.onKey((event.target as HTMLInputElement).value) },
        }),
        el('span', {
          class: 'field__hint',
          id: 'api-key-help',
          text: 'Nøglen bliver liggende i browserens hukommelse under besøget. Den bliver aldrig en del af et kopieret link, en fil i projektet eller en log.',
        }),
      ]),
      el('div', { class: 'actions' }, [
        el('button', {
          class: 'button button--primary',
          attrs: { id: 'live-open', type: 'button', disabled: apiKey.trim() === '' },
          on: { click: options.onLiveOpen },
        }, [el('span', { text: 'Åbn i Datafordeleren' })]),
      ]),
      apiKey.trim() === ''
        ? el('p', { class: 'field__hint', text: 'Skriv dit API-key for at åbne forespørgslen i Datafordeleren.' })
        : el('p', {
            class: 'callout callout--warn',
            text: 'Åbner et link med dit API-key i adresselinjen. Del ikke det link med dig.',
          }),
    );
  } else {
    children.push(
      el('p', { class: 'callout callout--warn' }, [
        el('span', { class: 'callout__title', text: access.label }),
        el('span', { text: access.reason ?? '' }),
      ]),
      el('p', { class: 'actions' }, [
        el('a', {
          class: 'button button--primary',
          attrs: { href: access.requestUrl ?? entry.documentationUrl, rel: 'noreferrer' },
        }, [el('span', { text: 'Anmod om adgang' })]),
      ]),
    );
  }

  children.push(
    el('p', { class: 'field__hint' }, [
      el('span', { text: `Endpoint: ` }),
      el('code', { text: entry.endpoint }),
    ]),
  );

  if (liveError) {
    children.push(el('p', { class: 'callout callout--error', attrs: { role: 'alert' }, text: liveError }));
  }

  return el('section', { class: 'panel', attrs: { 'aria-labelledby': 'links-heading' } }, children);
}