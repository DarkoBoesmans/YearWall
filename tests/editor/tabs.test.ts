import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountTabs, TAB_IDS, type TabId } from '../../src/editor/tabs';

function setup(initial: TabId = 'poster') {
  const panel = (text: string) => {
    const node = document.createElement('div');
    node.textContent = text;
    return node;
  };
  const onSelect = vi.fn<(id: TabId) => void>();
  const tabs = mountTabs(
    [
      { id: 'poster', label: 'Poster', panel: panel('poster body') },
      { id: 'content', label: 'Content', panel: panel('content body') },
      { id: 'style', label: 'Style', panel: panel('style body') },
      { id: 'export', label: 'Export', panel: panel('export body') },
    ],
    initial,
    onSelect,
  );
  document.body.append(tabs.root);
  const tabButtons = () => [...tabs.root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
  const visiblePanels = () =>
    [...tabs.root.querySelectorAll<HTMLElement>('[role=tabpanel]')].filter((p) => !p.hidden);
  const key = (el: HTMLElement, k: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  return { tabs, onSelect, tabButtons, visiblePanels, key };
}

describe('mountTabs', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders a tablist with four labelled tabs', () => {
    const { tabs, tabButtons } = setup();
    expect(tabs.root.querySelectorAll('[role=tablist]')).toHaveLength(1);
    expect(tabButtons().map((b) => b.textContent)).toEqual(['Poster', 'Content', 'Style', 'Export']);
  });

  it('shows only the active panel', () => {
    const { visiblePanels, tabButtons } = setup('style');
    expect(visiblePanels().map((p) => p.textContent)).toEqual(['style body']);
    tabButtons()[1]?.click();
    expect(visiblePanels().map((p) => p.textContent)).toEqual(['content body']);
  });

  it('sets aria-selected, aria-controls and a roving tabindex', () => {
    const { tabButtons } = setup('content');
    for (const button of tabButtons()) {
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
      expect(panel?.getAttribute('role')).toBe('tabpanel');
      expect(panel?.getAttribute('aria-labelledby')).toBe(button.id);
    }
    expect(tabButtons().map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false']);
    expect(tabButtons().map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1]);
  });

  it('moves selection and focus with ArrowRight, ArrowLeft, Home and End', () => {
    const { tabButtons, key } = setup();
    const [poster, content, , exportTab] = tabButtons();
    if (!poster || !content || !exportTab) throw new Error('tabs missing');
    poster.focus();
    key(poster, 'ArrowRight');
    expect(document.activeElement).toBe(content);
    expect(content.getAttribute('aria-selected')).toBe('true');
    key(content, 'ArrowLeft');
    expect(document.activeElement).toBe(poster);
    key(poster, 'ArrowLeft');
    expect(document.activeElement).toBe(exportTab);
    key(exportTab, 'Home');
    expect(document.activeElement).toBe(poster);
    key(poster, 'End');
    expect(document.activeElement).toBe(exportTab);
    expect(exportTab.getAttribute('aria-selected')).toBe('true');
  });

  it('calls onSelect on a change, not for the initial tab', () => {
    const { tabs, tabButtons, onSelect } = setup();
    expect(onSelect).not.toHaveBeenCalled();
    tabButtons()[2]?.click();
    expect(onSelect).toHaveBeenLastCalledWith('style');
    tabs.select('export');
    expect(onSelect).toHaveBeenLastCalledWith('export');
    expect(document.activeElement).not.toBe(tabButtons()[3]);
  });
});

describe('TAB_IDS', () => {
  it('lists the tab ids in order', () => {
    expect(TAB_IDS).toEqual(['poster', 'content', 'style', 'export']);
  });
});
