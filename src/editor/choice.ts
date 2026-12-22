export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  /** Optional colour chips shown above the label. */
  swatch?: readonly string[];
  /** Optional mini sheet shown above the label (preset cards): a month name on its colour, beside two hairlines. */
  sample?: ChoiceSample;
  /** Optional specimen shown above the label (title styles): a short text in the option's own type. */
  preview?: ChoicePreview;
}

export interface ChoicePreview {
  text: string;
  /** CSS font-family, font-weight, text-transform and letter-spacing; empty values keep the control's own. */
  font: string;
  weight: string;
  textCase: string;
  tracking: string;
}

export interface ChoiceSample {
  paper: string;
  ink: string;
  /** The month name's block and ink. */
  month: string;
  monthInk: string;
  text: string;
  /** CSS font-family, text-transform, font-weight, letter-spacing and font-stretch of the preset's labels. */
  font: string;
  textCase: string;
  weight: string;
  tracking: string;
  stretch: string;
}

export interface ChoiceGroup<T extends string> {
  root: HTMLFieldSetElement;
  value: T;
  disabled: boolean;
}

function sampleNode(sample: ChoiceSample): HTMLElement {
  const node = document.createElement('span');
  node.className = 'choice__sample';
  node.setAttribute('aria-hidden', 'true');
  node.style.backgroundColor = sample.paper;
  node.style.color = sample.ink;
  const month = document.createElement('span');
  month.className = 'choice__sample-label';
  month.textContent = sample.text;
  month.style.backgroundColor = sample.month;
  month.style.color = sample.monthInk;
  month.style.setProperty('font-family', sample.font);
  month.style.setProperty('text-transform', sample.textCase);
  month.style.setProperty('font-weight', sample.weight);
  month.style.setProperty('letter-spacing', sample.tracking);
  month.style.setProperty('font-stretch', sample.stretch);
  const lines = document.createElement('span');
  lines.className = 'choice__sample-lines';
  node.append(month, lines);
  return node;
}

function previewNode(preview: ChoicePreview): HTMLElement {
  const node = document.createElement('span');
  node.className = 'choice__preview';
  node.setAttribute('aria-hidden', 'true');
  node.textContent = preview.text;
  if (preview.font !== '') node.style.setProperty('font-family', preview.font);
  if (preview.weight !== '') node.style.setProperty('font-weight', preview.weight);
  if (preview.textCase !== '') node.style.setProperty('text-transform', preview.textCase);
  if (preview.tracking !== '') node.style.setProperty('letter-spacing', preview.tracking);
  return node;
}

/** A segmented radio group for two to five short options. Longer lists belong in a select. */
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
    if (option.sample || option.preview) label.classList.add('choice__label--swatch');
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
    if (option.sample) label.append(sampleNode(option.sample));
    if (option.preview) label.append(previewNode(option.preview));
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
