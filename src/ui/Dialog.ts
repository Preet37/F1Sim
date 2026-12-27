import './story.css';

/**
 * The game's own message boxes.
 *
 * `alert` and `confirm` stop the page, look like the browser rather than the
 * game, and on a phone name the web address in large letters.
 */

interface Button { label: string; value: boolean; cls: string }

let open: (() => void) | null = null;

function show(title: string, message: string, buttons: Button[]): Promise<boolean> {
  open?.();
  return new Promise((resolve) => {
    const before = document.activeElement as HTMLElement | null;
    const veil = document.createElement('div');
    veil.className = 'dialog-veil screen';
    const box = document.createElement('div');
    box.className = 'dialog';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    const h = document.createElement('div');
    h.className = 'dialog-title';
    h.textContent = title;
    const p = document.createElement('div');
    p.className = 'dialog-text';
    p.textContent = message;
    const row = document.createElement('div');
    row.className = 'dialog-row';
    box.append(h, p, row);
    veil.appendChild(box);

    const done = (value: boolean): void => {
      open = null;
      window.removeEventListener('keydown', key, true);
      veil.remove();
      before?.focus?.();
      resolve(value);
    };
    // Escape is always the answer that changes nothing.
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done(false); return; }
      if (e.key === 'Tab') {
        const all = [...row.querySelectorAll('button')];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      }
    };
    open = () => done(false);
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = b.cls;
      el.textContent = b.label;
      el.addEventListener('click', () => done(b.value));
      row.appendChild(el);
    }
    window.addEventListener('keydown', key, true);
    (document.getElementById('app') ?? document.body).appendChild(veil);
    // The safe button is first, and has the focus.
    (row.firstElementChild as HTMLElement | null)?.focus();
  });
}

/** Something to read, and one button. */
export function tell(title: string, message: string): Promise<boolean> {
  return show(title, message, [{ label: 'OK', value: true, cls: 'btn primary' }]);
}

/** A question whose answer cannot be taken back. Resolves false unless they say yes. */
export function ask(title: string, message: string, yes: string, no = 'Cancel'): Promise<boolean> {
  return show(title, message, [
    { label: no, value: false, cls: 'btn ghost' },
    { label: yes, value: true, cls: 'btn primary' },
  ]);
}
