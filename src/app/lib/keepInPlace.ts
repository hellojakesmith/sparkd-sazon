/**
 * Adding something from a list must never move the list (Jake, 2026-12-11:
 * "as soon as I add it it kicks me off of it and then I have to scroll all
 * the way back down again").
 *
 * The shifts are real layout changes, not navigation alone: the staged meal
 * grows ABOVE the logger's search results, a planner banner appears above
 * the cards, portions re-solve and cards change height. Chromium's scroll
 * anchoring hides some of it; iOS Safari does not. So an add captures where
 * the tapped thing sat in the viewport, and after the re-render scrolls by
 * exactly the difference — same card, same spot, keep adding.
 */

export interface ScrollAnchor {
  el: Element;
  top: number;
}

export function captureAnchor(el: Element | null | undefined): ScrollAnchor | null {
  return el ? { el, top: el.getBoundingClientRect().top } : null;
}

/** The thing that actually scrolls: a dialog sheet, or the page. */
function scrollerFor(el: Element): Element | null {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}

export function restoreAnchor(anchor: ScrollAnchor | null) {
  if (!anchor) return;
  // Two frames: React has committed and the browser has laid out.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!anchor.el.isConnected) return;
    const delta = anchor.el.getBoundingClientRect().top - anchor.top;
    if (!delta) return;
    const scroller = scrollerFor(anchor.el);
    // 'instant' matters: the app sets scroll-behavior:smooth, and a smooth
    // correction reads as the page sliding away on its own.
    if (scroller) scroller.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior });
    else window.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior });
  }));
}

/** Run a synchronous state change, keeping `el` where it was on screen. */
export function keepInPlace(el: Element | null | undefined, change: () => void) {
  const anchor = captureAnchor(el);
  change();
  restoreAnchor(anchor);
}
