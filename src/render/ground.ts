/** Colour per month: the element sits on its month's colour, with the month ink for text and lines (see .month-ground). */
export function applyMonthGround(node: HTMLElement, month: number): void {
  if (month < 1 || month > 12) return;
  node.classList.add('month-ground');
  node.style.setProperty('--ground', `var(--month-${month})`);
}
