/**
 * Small DOM helpers, so the panels stay readable.
 *
 * The app re-renders a view after every change. `preserveFocus` keeps the caret
 * and the focused element alive across that re-render, which is what makes the
 * editors and the search box usable with a keyboard.
 */
export interface Props {
  id?: string;
  class?: string;
  text?: string;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  on?: Record<string, (event: Event) => void>;
}

export type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.id) node.id = props.id;
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const [name, handler] of Object.entries(props.on ?? {})) node.addEventListener(name, handler);
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }
  return node;
}

export function clear(node: Element): void {
  node.replaceChildren();
}

let region: HTMLElement | null = null;

/** A polite live region, created once, so state changes are announced. */
export function liveRegion(): HTMLElement {
  if (region && region.isConnected) return region;
  region = el('div', {
    class: 'visually-hidden',
    attrs: { 'aria-live': 'polite', 'aria-atomic': 'true', role: 'status' },
  });
  document.body.append(region);
  return region;
}

export function announce(message: string): void {
  const node = liveRegion();
  node.textContent = '';
  // Clearing first makes a repeated message announce again.
  window.setTimeout(() => {
    node.textContent = message;
  }, 30);
}

interface FocusMark {
  id: string;
  start: number | null;
  end: number | null;
}

/**
 * Remember the focused element by its id. Textareas and inputs keep a selection
 * range; buttons and checkboxes do not, but their id still survives the rerender.
 */
function markOf(node: Element | null): FocusMark | null {
  if (!node || !node.id) return null;
  const start =
    node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
      ? node.selectionStart
      : null;
  const end =
    node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
      ? node.selectionEnd
      : null;
  return { id: node.id, start, end };
}

/** Run a re-render and put the caret and the focus back where they were. */
export function preserveFocus<T>(run: () => T): T {
  const mark = markOf(document.activeElement);
  const result = run();
  if (!mark) return result;
  const node = document.getElementById(mark.id);
  if (!node) return result;
  node.focus({ preventScroll: true });
  if (mark.start !== null && mark.end !== null) {
    try {
      (node as HTMLInputElement | HTMLTextAreaElement).setSelectionRange(mark.start, mark.end);
    } catch {
      // Some input types refuse a selection range. The focus is what matters.
    }
  }
  return result;
}

/** Copy text, and report whether it worked, without throwing into the caller. */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the selection fallback below.
  }
  const holder = el('textarea', { attrs: { 'aria-hidden': 'true', tabindex: -1 } });
  holder.value = value;
  holder.style.position = 'fixed';
  holder.style.opacity = '0';
  document.body.append(holder);
  holder.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  holder.remove();
  return ok;
}