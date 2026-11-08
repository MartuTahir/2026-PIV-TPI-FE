/**
 * Puts the page back at its top: every ancestor of `from` that scrolls on its own (the shell
 * scrolls inside, not the window) and the document itself. A page opened from a long one would
 * otherwise start where the previous one was left.
 * @param from an element of the new page
 */
export function scrollPageToTop(from: HTMLElement): void {
  for (let node = from.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    const scrolls = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    if (scrolls && node.scrollTop > 0) node.scrollTop = 0;
  }
  const root = document.scrollingElement;
  if (root && root.scrollTop > 0) root.scrollTop = 0;
}
