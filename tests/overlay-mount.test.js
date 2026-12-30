import test from 'node:test';
import assert from 'node:assert/strict';
import { findOverlayMount } from '../src/utils/dom-helpers.js';

// Minimal element stand-ins: only parentElement and a computed display/position are consulted.
function el(name, display, position = 'static', parent = null) {
  return { name, parentElement: parent, style: { display, position } };
}
const getStyle = (node) => node.style;

/**
 * The 2026 profile grid tile, as measured on instagram.com:
 * <a> (inline, static) > div (block, relative) > div (block, relative) > img
 */
function gridTile() {
  const link = el('link', 'inline');
  const outer = el('outer', 'block', 'relative', link);
  const inner = el('inner', 'block', 'relative', outer);
  const img = el('img', 'block', 'absolute', inner);
  return { link, outer, inner, img };
}

test('findOverlayMount keeps a block-level container', () => {
  const box = el('media', 'block');
  const img = el('img', 'block', 'static', box);
  assert.equal(findOverlayMount(box, img, getStyle), box);
});

test('findOverlayMount never mounts into the inline grid link; uses its outermost positioned wrapper', () => {
  const { link, outer, img } = gridTile();
  assert.equal(findOverlayMount(link, img, getStyle), outer);
});

test('findOverlayMount falls back to the outermost block wrapper when none is positioned', () => {
  const link = el('link', 'inline');
  const outer = el('outer', 'block', 'static', link);
  const inner = el('inner', 'flex', 'static', outer);
  const img = el('img', 'block', 'static', inner);
  assert.equal(findOverlayMount(link, img, getStyle), outer);
});

test('findOverlayMount skips inline and display:contents wrappers', () => {
  const link = el('link', 'inline');
  const block = el('block', 'block', 'relative', link);
  const contents = el('contents', 'contents', 'static', block);
  const span = el('span', 'inline-block', 'relative', contents);
  const img = el('img', 'block', 'static', span);
  assert.equal(findOverlayMount(link, img, getStyle), block);
});

test('findOverlayMount returns null when only inline boxes wrap the image', () => {
  const link = el('link', 'inline');
  const span = el('span', 'inline', 'static', link);
  const img = el('img', 'inline', 'static', span);
  assert.equal(findOverlayMount(link, img, getStyle), null);
});
