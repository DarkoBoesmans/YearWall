export const TAB_IDS = ['poster', 'content', 'style', 'export'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface Tab {
  id: TabId;
  label: string;
  panel: HTMLElement;
}

export interface Tabs {
  /** The sticky header (tablist) followed by the panels. */
  root: HTMLElement;
  /** The sticky header; callers may append a status line under the tablist. */
  header: HTMLElement;
  /** Shows this tab's panel without moving focus. */
  select(id: TabId): void;
}

/** An ARIA tablist with automatic activation: arrow keys, Home and End move selection and focus. */
export function mountTabs(tabs: Tab[], initial: TabId, onSelect: (id: TabId) => void): Tabs {
  const root = document.createElement('div');
  root.className = 'tabs';
  const list = document.createElement('div');
  list.className = 'tabs__list';
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Editor sections');
  const header = document.createElement('div');
  header.className = 'tabs__header';
  header.append(list);
  root.append(header);

  const buttons = tabs.map((tab) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tabs__tab';
    button.id = `tab-${tab.id}`;
    button.textContent = tab.label;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', `tabpanel-${tab.id}`);
    tab.panel.id = `tabpanel-${tab.id}`;
    tab.panel.classList.add('tabs__panel');
    tab.panel.setAttribute('role', 'tabpanel');
    tab.panel.setAttribute('aria-labelledby', button.id);
    list.append(button);
    root.append(tab.panel);
    return button;
  });

  let active: TabId | null = null;
  const select = (id: TabId, notify = true) => {
    if (id === active || !tabs.some((t) => t.id === id)) return;
    active = id;
    tabs.forEach((tab, i) => {
      const on = tab.id === id;
      const button = buttons[i];
      button?.setAttribute('aria-selected', String(on));
      if (button) button.tabIndex = on ? 0 : -1;
      tab.panel.hidden = !on;
    });
    if (notify) onSelect(id);
  };

  const focusAt = (index: number) => {
    const n = tabs.length;
    const i = ((index % n) + n) % n;
    const tab = tabs[i];
    if (!tab) return;
    select(tab.id);
    buttons[i]?.focus();
  };

  buttons.forEach((button, i) => {
    const tab = tabs[i];
    button.addEventListener('click', () => {
      if (tab) select(tab.id);
    });
    button.addEventListener('keydown', (e) => {
      const to =
        e.key === 'ArrowRight' ? i + 1
        : e.key === 'ArrowLeft' ? i - 1
        : e.key === 'Home' ? 0
        : e.key === 'End' ? tabs.length - 1
        : null;
      if (to === null) return;
      e.preventDefault();
      focusAt(to);
    });
  });

  select(tabs.some((t) => t.id === initial) ? initial : (tabs[0]?.id ?? initial), false);
  return { root, header, select: (id) => select(id) };
}
