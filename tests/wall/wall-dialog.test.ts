import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { UNITS_KEY } from '../../src/wall/real-size';
import { openWallMockup } from '../../src/wall/wall-dialog';

const setup = () => {
  const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const onUseSize = vi.fn();
  const dialog = openWallMockup(opener, { doc: () => doc, onUseSize });
  return { doc, opener, onUseSize, dialog };
};

const pick = (dialog: HTMLElement, selector: string) => {
  const input = dialog.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`missing ${selector}`);
  input.checked = true;
  input.dispatchEvent(new Event('change'));
};

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

describe('wall mockup dialog', () => {
  it('is a labelled dialog with the live sheet, an aria-label scene and the real sizes', () => {
    const { dialog } = setup();
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.getAttribute('aria-labelledby')).toBe('wall-title');
    expect(dialog.querySelector('#wall-title')?.textContent).toBe('See it on your wall');
    const scene = dialog.querySelector('.wall__scene');
    expect(scene?.getAttribute('role')).toBe('img');
    expect(scene?.getAttribute('aria-label')).toContain('A1 poster, 84.1 \u00d7 59.4 cm');
    expect(scene?.getAttribute('aria-label')).toContain('150 cm above the floor');
    expect(dialog.querySelector('.wall__sheet .poster')).not.toBeNull();
    expect((dialog.querySelector('.wall__sheet') as HTMLElement).inert).toBe(true);
    expect([...dialog.querySelectorAll('.wall__term')].map((n) => n.textContent)).toContain('Writing lines');
  });

  it('remembers the units and redraws the labels', () => {
    const { dialog } = setup();
    pick(dialog, '#choice-units-imperial');
    expect(localStorage.getItem(UNITS_KEY)).toBe('imperial');
    expect(dialog.querySelector('.wall__scene')?.getAttribute('aria-label')).toContain('33.1 \u00d7 23.4 in');
  });

  it('tries another paper without touching the document until Use this size', () => {
    const { dialog, doc, onUseSize } = setup();
    const use = dialog.querySelector<HTMLButtonElement>('.wall__use');
    expect(use?.disabled).toBe(true);
    pick(dialog, '#choice-wall-paper-A3');
    expect(doc.poster.paper).toBe('A1');
    expect(use?.disabled).toBe(false);
    expect(dialog.querySelector('.wall__scene')?.getAttribute('aria-label')).toContain('A3 poster, 42 \u00d7 29.7 cm');
    use?.click();
    expect(onUseSize).toHaveBeenCalledWith('A3');
  });

  it('Use this size keeps the keyboard in place: focus moves to the checked paper, not the page', () => {
    const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
    const opener = document.createElement('button');
    document.body.append(opener);
    const dialog = openWallMockup(opener, { doc: () => doc, onUseSize: (paper) => { doc.poster.paper = paper; } });
    pick(dialog, '#choice-wall-paper-A3');
    const use = dialog.querySelector<HTMLButtonElement>('.wall__use');
    use?.focus();
    use?.click();
    expect(use?.disabled).toBe(true);
    expect(document.activeElement).toBe(dialog.querySelector('#choice-wall-paper-A3'));
    expect(dialog.querySelector('.wall__status')?.textContent).toBe('The poster is now A3.');
  });

  it('closes on Close and hands focus back to the opener', () => {
    const { dialog, opener } = setup();
    dialog.querySelector<HTMLButtonElement>('.wall__close')?.click();
    expect(document.querySelector('dialog.wall')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
