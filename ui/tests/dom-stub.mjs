/**
 * Small DOM STUB for app.mjs integration tests. This is not a browser or an HTML
 * interpreter. It models only the text, control and event APIs the controller
 * needs. index.html supplies IDs, tag names and initial control attributes.
 *
 * It does not provide layout, CSS, accessibility-tree computation, HTML/script
 * execution, native validation, real file selection, event bubbling or trusted
 * keyboard actions. requestSubmit() below dispatches a synthetic submit event;
 * it cannot establish that a browser's native form behavior works.
 */
import {readFile} from 'node:fs/promises';

export const STUB_LIMITATIONS = Object.freeze([
  'No browser, layout, CSS or accessibility-tree execution.',
  'No HTML parsing or script execution; inert text checks cover controller sinks only.',
  'Events, requestSubmit and file reads are explicitly constructed test inputs.',
]);

const shell = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const VOID_TAGS = new Set(['input', 'img', 'meta', 'link', 'br', 'hr']);
const camel = value => value.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());

function attributes(source) {
  const result = new Map();
  for (const match of source.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gu)) {
    result.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '');
  }
  return result;
}

class StubEvent {
  constructor(type, init = {}) {
    Object.assign(this, {type, key: '', ctrlKey: false, metaKey: false, isComposing: false, repeat: false, defaultPrevented: false}, init);
  }
  preventDefault() { this.defaultPrevented = true; }
}

class StubNode {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.nodeType = tag === '#text' ? 3 : 1;
    this.ownerDocument = doc;
    this.parentNode = null;
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.className = '';
    this.value = '';
    this.checked = false;
    this.hidden = false;
    this.disabled = false;
    this.readOnly = false;
    this.files = [];
    this.requestSubmitCount = 0;
    this._text = '';
  }
  get childNodes() { return this.children; }
  // Model only the textarea API's newline normalization, not a native DOM.
  // HTML Standard: form-elements.html#concept-textarea-api-value.
  get value() { return this.tagName === 'TEXTAREA' ? this._value.replace(/\r\n?/gu, '\n') : this._value; }
  set value(value) { this._value = String(value ?? ''); }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  set textContent(value) {
    this.children.forEach(child => { child.parentNode = null; });
    this.children = [];
    this._text = String(value ?? '');
    this.ownerDocument.textWrites.push({node: this, text: this._text});
  }
  append(...values) {
    for (const value of values) {
      const child = typeof value === 'string' ? this.ownerDocument.createTextNode(value) : value;
      if (!(child instanceof StubNode)) throw new TypeError('The DOM stub accepts nodes or text only.');
      if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(n => n !== child);
      child.parentNode = this;
      this.children.push(child);
    }
  }
  replaceChildren(...values) {
    this.textContent = '';
    this.append(...values);
  }
  setAttribute(name, value) {
    const text = String(value);
    this.attributes.set(name, text);
    if (name === 'id') this.id = text;
    if (name === 'class') this.className = text;
    if (name.startsWith('data-')) this.dataset[camel(name.slice(5))] = text;
  }
  getAttribute(name) {
    if (name === 'class') return this.className;
    if (name.startsWith('data-')) return this.dataset[camel(name.slice(5))] ?? null;
    return this.attributes.get(name) ?? null;
  }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  dispatchEvent(event) {
    event.target = this;
    event.currentTarget = this;
    for (const callback of this.listeners.get(event.type) ?? []) callback.call(this, event);
    return !event.defaultPrevented;
  }
  requestSubmit() {
    if (this.tagName !== 'FORM') throw new Error('requestSubmit is only available on a form in this stub.');
    ++this.requestSubmitCount;
    this.dispatchEvent(new StubEvent('submit'));
  }
  focus() { this.ownerDocument.activeElement = this; }
  set innerHTML(_) { this.ownerDocument.rejectHTMLSink('innerHTML'); }
  set outerHTML(_) { this.ownerDocument.rejectHTMLSink('outerHTML'); }
  insertAdjacentHTML() { this.ownerDocument.rejectHTMLSink('insertAdjacentHTML'); }
}

export function createControllerDocument({baseURI = 'http://127.0.0.1:4173/index.html'} = {}) {
  const nodes = new Map();
  const doc = {
    baseURI, activeElement: null, createdElements: [], textWrites: [], htmlSinkCalls: [],
    getElementById(id) { return nodes.get(id) ?? null; },
    createElement(tag) {
      const node = new StubNode(tag, doc);
      doc.createdElements.push(node);
      return node;
    },
    createTextNode(text) { const node = new StubNode('#text', doc); node.textContent = text; return node; },
    rejectHTMLSink(name) {
      doc.htmlSinkCalls.push(name);
      throw new Error(`HTML sink ${name} is intentionally unsupported in this text-only DOM stub.`);
    },
  };
  doc.body = new StubNode('body', doc);
  doc.body.dataset.appAutostart = 'false';
  // This narrow scan reads shell declarations, not a browser DOM tree. Elements
  // without IDs and static page text are intentionally not reconstructed.
  for (const match of shell.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/giu)) {
    const tag = match[1].toLowerCase();
    const attrs = attributes(match[2]);
    const id = attrs.get('id');
    if (!id) continue;
    if (nodes.has(id)) throw new Error(`Duplicate shell ID: ${id}`);
    const node = new StubNode(tag, doc);
    for (const [key, value] of attrs) node.setAttribute(key, value);
    node.hidden = attrs.has('hidden');
    node.checked = attrs.has('checked');
    node.disabled = attrs.has('disabled');
    node.readOnly = attrs.has('readonly');
    node.value = attrs.get('value') ?? '';
    if (tag === 'select') {
      const end = shell.indexOf('</select>', match.index + match[0].length);
      if (end < 0) throw new Error(`Unclosed shell select: ${id}`);
      const options = [...shell.slice(match.index + match[0].length, end).matchAll(/<option\b([^>]*)>/giu)].map(m => attributes(m[1]));
      const selected = options.find(option => option.has('selected')) ?? options[0];
      node.value = selected?.get('value') ?? '';
    } else if (tag === 'textarea' && !VOID_TAGS.has(tag)) {
      const end = shell.indexOf('</textarea>', match.index + match[0].length);
      node.value = shell.slice(match.index + match[0].length, end);
    }
    nodes.set(id, node);
  }
  return doc;
}

export function fire(node, type, init = {}) {
  const event = new StubEvent(type, init);
  node.dispatchEvent(event);
  return event;
}

export function* walk(node) {
  yield node;
  for (const child of node.children) yield* walk(child);
}
