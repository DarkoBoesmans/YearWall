import { describe, expect, it, vi } from 'vitest';
import { choiceGroup } from '../../src/editor/choice';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
] as const;

function setup(selected: 'a' | 'b' = 'a') {
  const onChange = vi.fn<(value: 'a' | 'b') => void>();
  const group = choiceGroup('letter', 'Letter', [...OPTIONS], selected, onChange);
  document.body.replaceChildren(group.root);
  const radio = (value: string) => {
    const node = group.root.querySelector<HTMLInputElement>(`[name=letter][value=${value}]`);
    if (!node) throw new Error(`No radio ${value}`);
    return node;
  };
  return { group, onChange, radio };
}

describe('choiceGroup', () => {
  it('renders a fieldset with a legend and one radio plus label per option', () => {
    const { group } = setup();
    expect(group.root.tagName).toBe('FIELDSET');
    expect(group.root.classList.contains('choice')).toBe(true);
    expect(group.root.querySelector('legend.choice__legend')?.textContent).toBe('Letter');
    expect([...group.root.querySelectorAll('label.choice__label')].map((l) => l.textContent)).toEqual(['Alpha', 'Beta']);
    expect(group.root.querySelectorAll('input[type=radio].choice__input')).toHaveLength(2);
  });

  it('checks exactly the selected option', () => {
    const { group, radio } = setup('b');
    expect(radio('a').checked).toBe(false);
    expect(radio('b').checked).toBe(true);
    expect(group.value).toBe('b');
  });

  it('calls onChange with the value when another option is chosen', () => {
    const { group, onChange, radio } = setup();
    radio('b').click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('b');
    expect(group.value).toBe('b');
  });

  it('sets the value programmatically without calling onChange', () => {
    const { group, onChange, radio } = setup();
    group.value = 'b';
    expect(radio('b').checked).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disables the whole group', () => {
    const { group } = setup();
    group.disabled = true;
    expect(group.root.disabled).toBe(true);
  });
});
