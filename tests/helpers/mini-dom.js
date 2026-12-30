/**
 * mini-dom.js
 * A tiny DOM subset for unit tests: element trees with attribute selectors
 * (tag, [attr], [attr="v"], [attr$="v"], [attr^="v"], [attr*="v"], comma lists),
 * closest/contains, document order, cloneNode and remove.
 */

class TextNode {
  constructor(data) {
    this.data = data;
    this.parentElement = null;
  }

  get textContent() {
    return this.data;
  }

  cloneNode() {
    return new TextNode(this.data);
  }
}

const COMPOUND = /^([a-z0-9]*)((?:\[[^\]]+\])*)$/i;
const ATTRIBUTE = /\[([\w-]+)(?:([$^*]?=)"([^"]*)")?\]/g;

function matchesCompound(el, selector) {
  const match = selector.trim().match(COMPOUND);
  if (!match) throw new Error(`mini-dom: unsupported selector "${selector}"`);
  const [, tag, attrs] = match;
  if (tag && el.tagName !== tag.toUpperCase()) return false;

  for (const [, name, op, expected] of attrs.matchAll(ATTRIBUTE)) {
    const value = el.getAttribute(name);
    if (value === null) return false;
    if (op === '=' && value !== expected) return false;
    if (op === '$=' && !value.endsWith(expected)) return false;
    if (op === '^=' && !value.startsWith(expected)) return false;
    if (op === '*=' && !value.includes(expected)) return false;
  }
  return true;
}

export class Element {
  constructor(tag, attributes = {}, children = []) {
    this.tagName = tag.toUpperCase();
    this.attributes = { ...attributes };
    this.childNodes = [];
    this.parentElement = null;
    for (const child of children) {
      if (child !== null && child !== undefined && child !== false) this.append(child);
    }
  }

  append(child) {
    const node = typeof child === 'string' ? new TextNode(child) : child;
    node.parentElement = this;
    this.childNodes.push(node);
  }

  get children() {
    return this.childNodes.filter(n => n instanceof Element);
  }

  getAttribute(name) {
    return name in this.attributes ? String(this.attributes[name]) : null;
  }

  get alt() { return this.getAttribute('alt') || ''; }
  get src() { return this.getAttribute('src') || ''; }
  get currentSrc() { return this.src; }

  get textContent() {
    return this.childNodes.map(n => n.textContent).join('');
  }

  *_descendants() {
    for (const child of this.children) {
      yield child;
      yield* child._descendants();
    }
  }

  matches(selector) {
    return selector.split(',').some(part => matchesCompound(this, part));
  }

  querySelectorAll(selector) {
    return [...this._descendants()].filter(el => el.matches(selector));
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    for (let el = this; el; el = el.parentElement) {
      if (el.matches(selector)) return el;
    }
    return null;
  }

  contains(node) {
    for (let el = node; el; el = el.parentElement) {
      if (el === this) return true;
    }
    return false;
  }

  compareDocumentPosition(other) {
    let root = this;
    while (root.parentElement) root = root.parentElement;
    const order = [root, ...root._descendants()];
    return order.indexOf(other) > order.indexOf(this) ? 4 /* FOLLOWING */ : 2 /* PRECEDING */;
  }

  cloneNode() {
    return new Element(this.tagName, this.attributes, this.childNodes.map(n => n.cloneNode()));
  }

  remove() {
    const parent = this.parentElement;
    if (parent) parent.childNodes = parent.childNodes.filter(n => n !== this);
    this.parentElement = null;
  }
}

/** Shorthand: h('a', { href: '/x/' }, 'text', h('span')) */
export function h(tag, attributes = {}, ...children) {
  return new Element(tag, attributes, children);
}
