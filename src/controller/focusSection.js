/** Moving between controller panels stays within this phone frame's viewport. */
export function focusControllerSection(element, target = window) {
  if (!element || target.document?.hidden) return;
  const frame = target.frameElement;
  if (frame && !frame.getClientRects().length) return;
  element.focus?.({preventScroll: true});
  target.scrollTo?.({top: 0, behavior: 'instant'});
}
