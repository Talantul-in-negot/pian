export type Tab = 'levels' | 'scores' | 'midi';

const EVENT = 'pian:tab';

/** Ask the app to show a section (used by the robot's answers, which live outside React). */
export const goTab = (tab: Tab) => window.dispatchEvent(new CustomEvent<Tab>(EVENT, { detail: tab }));

export function onGoTab(handler: (tab: Tab) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<Tab>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
