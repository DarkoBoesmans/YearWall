import { describe, expect, it } from 'vitest';
import { isTyping } from '../../src/stage/is-typing';

describe('isTyping', () => {
  it('is true for form fields', () => {
    for (const tag of ['input', 'select', 'textarea']) expect(isTyping(document.createElement(tag))).toBe(true);
  });
  it('is true for contenteditable', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    expect(isTyping(div)).toBe(true);
  });
  it('is false for buttons, body and null', () => {
    expect(isTyping(document.createElement('button'))).toBe(false);
    expect(isTyping(document.body)).toBe(false);
    expect(isTyping(null)).toBe(false);
  });
});
