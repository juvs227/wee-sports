import {expect, test, vi} from 'vitest';
import {focusControllerSection} from '@wee/src/controller/focusSection.js';

test('controller navigation focuses the new panel and scrolls only its own viewport', () => {
  const panel = {focus: vi.fn()};
  const target = {scrollTo: vi.fn(), parent: {postMessage: vi.fn()}};
  focusControllerSection(panel, target);
  expect(panel.focus).toHaveBeenCalledExactlyOnceWith({preventScroll: true});
  expect(target.scrollTo).toHaveBeenCalledExactlyOnceWith({top: 0, behavior: 'instant'});
  expect(target.parent.postMessage).not.toHaveBeenCalled();
});

test('an inactive controller frame leaves focus in the lobby', () => {
  const panel = {focus: vi.fn()};
  const target = {frameElement: {getClientRects: () => []}, scrollTo: vi.fn()};
  focusControllerSection(panel, target);
  expect(panel.focus).not.toHaveBeenCalled();
  expect(target.scrollTo).not.toHaveBeenCalled();
});
