export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  /** Optional colour chips shown above the label (preset cards). */
  swatch?: readonly string[];
}

export interface ChoiceGroup<T extends string> {
  root: HTMLFieldSetElement;
  value: T;
  disabled: boolean;
}

/** A segmented radio group for two to four short options. Longer lists belong in a select. */
export function choiceGroup<T extends string>(
  name: string,
  legend: string,
  options: ReadonlyArray<ChoiceOption<T>>,
  selected: T,
  onChange: (value: T) => void,
): ChoiceGroup<T> {
  const root = document.createElement('fieldset');
  root.className = 'choice';
  const legendNode = document.createElement('legend');
  legendNode.className = 'choice__legend';
  legendNode.textContent = legend;
  root.append(legendNode);

  const segments = document.createElement('div');
  segments.className = 'choice__options';
  root.append(segments);

  const inputs = new Map<T, HTMLInputElement>();
  for (const option of options) {
    const wrap = document.createElement('span');
    wrap.className = 'choice__option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.className = 'choice__input';
    input.name = name;
    input.value = option.value;
    input.checked = option.value === selected;
    input.addEventListener('change', () => {
      if (input.checked) onChange(option.value);
    });
    const label = document.createElement('label');
    label.className = 'choice__label';
    if (option.swatch) {
      label.classList.add('choice__label--swatch');
      const chips = document.createElement('span');
      chips.className = 'choice__swatch';
      chips.setAttribute('aria-hidden', 'true');
      for (const colour of option.swatch) {
        const chip = document.createElement('span');
        chip.className = 'choice__chip';
        chip.style.backgroundColor = colour;
        chips.append(chip);
      }
      label.append(chips);
    }
    label.append(option.label);
    input.id = `choice-${name}-${option.value}`;
    label.htmlFor = input.id;
    wrap.append(input, label);
    segments.append(wrap);
    inputs.set(option.value, input);
  }

  return {
    root,
    get value() {
      for (const [value, input] of inputs) if (input.checked) return value;
      return selected;
    },
    set value(next: T) {
      const input = inputs.get(next);
      if (input) input.checked = true;
    },
    get disabled() {
      return root.disabled;
    },
    set disabled(next: boolean) {
      root.disabled = next;
    },
  };
}
