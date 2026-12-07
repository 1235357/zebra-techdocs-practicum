// Zero-dependency Node test helpers for IndexedDB (including HC-05 inactive-tx guard),
// non-reentrant Web Locks (HC-06), storage mocks, and minimal HTML template DOM parser.

export function createMemoryIndexedDB() {
  const databases = new Map();

  return {
    open(dbName, version = 1) {
      const openReq = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => {
        let dbRecord = databases.get(dbName);
        const isNew = !dbRecord || dbRecord.version < version;
        if (!dbRecord) {
          dbRecord = { name: dbName, version, stores: new Map() };
          databases.set(dbName, dbRecord);
        } else {
          dbRecord.version = version;
        }

        const dbApi = {
          name: dbName,
          version,
          onversionchange: null,
          objectStoreNames: {
            contains: name => dbRecord.stores.has(name),
          },
          createObjectStore(storeName, opts = {}) {
            const s = { keyPath: opts.keyPath || 'id', rows: new Map() };
            dbRecord.stores.set(storeName, s);
            return s;
          },
          transaction(storeName, mode = 'readonly') {
            const storeData = dbRecord.stores.get(storeName);
            if (!storeData) throw new Error(`ObjectStore not found: ${storeName}`);
            const snapshotBefore = new Map(
              [...storeData.rows.entries()].map(([k, v]) => [k, structuredClone(v)])
            );
            let active = true;
            let aborted = false;
            let pendingOps = 0;

            const txApi = {
              mode,
              error: null,
              oncomplete: null,
              onabort: null,
              onerror: null,
              abort() {
                if (aborted) return;
                aborted = true;
                active = false;
                storeData.rows = snapshotBefore;
                queueMicrotask(() => txApi.onabort?.());
              },
              objectStore(requestedName) {
                if (requestedName !== storeName) throw new Error('Store not in transaction scope');
                function runOp(fn) {
                  if (!active || aborted) {
                    const err = new Error('TransactionInactiveError: transaction already auto-committed or aborted');
                    err.name = 'TransactionInactiveError';
                    throw err;
                  }
                  pendingOps += 1;
                  const reqObj = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    pendingOps -= 1;
                    if (aborted) return;
                    try {
                      reqObj.result = fn();
                      reqObj.onsuccess?.();
                    } catch (e) {
                      reqObj.error = e;
                      txApi.error = e;
                      reqObj.onerror?.();
                    }
                    // Simulate Chromium microtask auto-commit if no new IDBRequest was queued synchronously inside onsuccess!
                    queueMicrotask(() => {
                      if (!aborted && active && pendingOps === 0) {
                        active = false;
                        txApi.oncomplete?.();
                      }
                    });
                  });
                  return reqObj;
                }

                return {
                  get: key => runOp(() => structuredClone(storeData.rows.get(key))),
                  getAll: () => runOp(() => [...storeData.rows.values()].map(v => structuredClone(v))),
                  count: () => runOp(() => storeData.rows.size),
                  add(val) {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    return runOp(() => {
                      const k = val[storeData.keyPath];
                      if (storeData.rows.has(k)) throw new Error('ConstraintError: key exists');
                      storeData.rows.set(k, structuredClone(val));
                      return k;
                    });
                  },
                  put(val) {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    return runOp(() => {
                      const k = val[storeData.keyPath];
                      storeData.rows.set(k, structuredClone(val));
                      return k;
                    });
                  },
                  delete(key) {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    return runOp(() => {
                      storeData.rows.delete(key);
                    });
                  },
                  clear() {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    return runOp(() => {
                      storeData.rows.clear();
                    });
                  },
                };
              },
            };

            queueMicrotask(() => {
              if (!aborted && active && pendingOps === 0) {
                active = false;
                txApi.oncomplete?.();
              }
            });

            return txApi;
          },
          close() {},
        };

        openReq.result = dbApi;
        if (isNew && typeof openReq.onupgradeneeded === 'function') {
          openReq.onupgradeneeded();
        }
        openReq.onsuccess?.();
      });
      return openReq;
    },
  };
}

export function createMemoryLocks() {
  const held = new Set();
  const waiters = new Map();

  return {
    async request(name, optsOrFn, maybeFn) {
      const opts = typeof optsOrFn === 'function' ? {} : optsOrFn || {};
      const fn = typeof optsOrFn === 'function' ? optsOrFn : maybeFn;
      if (opts.ifAvailable && held.has(name)) {
        return fn(null);
      }
      while (held.has(name)) {
        await new Promise(resolve => {
          const list = waiters.get(name) || [];
          list.push(resolve);
          waiters.set(name, list);
        });
      }
      held.add(name);
      try {
        return await fn({ name, mode: 'exclusive' });
      } finally {
        held.delete(name);
        const list = waiters.get(name) || [];
        const next = list.shift();
        if (next) next();
      }
    },
    isHeld(name) {
      return held.has(name);
    },
  };
}

export function createMemoryChromeStorage() {
  const data = new Map();
  return {
    QUOTA_BYTES: 10485760,
    async get(key) {
      if (key === null || key === undefined) return Object.fromEntries(data.entries());
      if (typeof key === 'string') {
        return data.has(key) ? { [key]: structuredClone(data.get(key)) } : {};
      }
      return {};
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) {
        data.set(k, structuredClone(v));
      }
    },
    async remove(key) {
      data.delete(key);
    },
    async getBytesInUse() {
      return JSON.stringify(Object.fromEntries(data.entries())).length;
    },
    _dump() {
      return Object.fromEntries(data.entries());
    },
  };
}

// Minimal recursive HTML parser supporting <template> DOM APIs used by forum-author-intake,
// official-document-intake, and version-label-audit in Node.js without external jsdom/linkedom.
function decodeHtmlEntities(str) {
  return String(str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function parseAttributes(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(attrStr))) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'param', 'source', 'track', 'wbr']);

class MiniNode {
  constructor(nodeType, tagName = '', attrs = {}, text = '') {
    this.nodeType = nodeType;
    this.tagName = tagName.toUpperCase();
    this.attrs = attrs;
    this.id = attrs.id || '';
    this.className = attrs.class || '';
    this._text = text;
    this.childNodes = [];
    this.parentNode = null;
  }
  appendChild(child) {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  getAttribute(name) {
    const k = String(name || '').toLowerCase();
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }
  get textContent() {
    if (this.nodeType === 3) return this._text;
    return this.childNodes.map(c => c.textContent).join('');
  }
  matches(selectorGroup) {
    if (this.nodeType !== 1) return false;
    const selectors = selectorGroup.split(',').map(s => s.trim()).filter(Boolean);
    return selectors.some(sel => matchSingleSelector(this, sel));
  }
  closest(selectorGroup) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(selectorGroup)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selectorGroup) {
    const results = [];
    const selectors = selectorGroup.split(',').map(s => s.trim()).filter(Boolean);
    function walk(node) {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (selectors.some(sel => matchChainSelector(child, sel))) {
            results.push(child);
          }
          walk(child);
        }
      }
    }
    walk(this);
    return results;
  }
  querySelector(selectorGroup) {
    return this.querySelectorAll(selectorGroup)[0] || null;
  }
}

function matchSingleSelector(el, token) {
  if (el.nodeType !== 1) return false;
  // Attribute selectors e.g. [hidden], [aria-hidden="true"], [id^="comment"], [style*="display:none"]
  const attrMatches = [...token.matchAll(/\[([a-zA-Z0-9_-]+)(?:([\^*]?=)"([^"]*)")?\]/g)];
  for (const am of attrMatches) {
    const attrName = am[1].toLowerCase();
    const op = am[2];
    const expected = am[3] ?? '';
    const has = Object.prototype.hasOwnProperty.call(el.attrs, attrName);
    if (!op) {
      if (!has) return false;
    } else {
      const actual = el.attrs[attrName] ?? '';
      if (op === '=' && actual !== expected) return false;
      if (op === '^=' && !actual.startsWith(expected)) return false;
      if (op === '*=' && !actual.toLowerCase().includes(expected.toLowerCase())) return false;
    }
  }
  const stripped = token.replace(/\[[^\]]+\]/g, '');
  if (!stripped) return attrMatches.length > 0;

  const classList = (el.className || '').split(/\s+/).filter(Boolean);
  const parts = stripped.match(/^[a-zA-Z0-9-]+|\.[a-zA-Z0-9_-]+|#[a-zA-Z0-9_-]+/g) || [];
  if (!parts.length) return false;
  for (const p of parts) {
    if (p.startsWith('.')) {
      if (!classList.includes(p.slice(1))) return false;
    } else if (p.startsWith('#')) {
      if (el.id !== p.slice(1)) return false;
    } else {
      if (el.tagName !== p.toUpperCase()) return false;
    }
  }
  return true;
}

function matchChainSelector(el, chainStr) {
  // Normalize '>' combinators vs descendant spaces
  const tokens = chainStr
    .replace(/\s*>\s*/g, ' > ')
    .trim()
    .split(/\s+/);
  let idx = tokens.length - 1;
  if (!matchSingleSelector(el, tokens[idx])) return false;
  idx -= 1;
  let cur = el;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx -= 1;
      cur = cur.parentNode;
      if (!cur || cur.nodeType !== 1 || !matchSingleSelector(cur, tokens[idx])) return false;
      idx -= 1;
    } else {
      const targetToken = tokens[idx];
      cur = cur.parentNode;
      while (cur && cur.nodeType === 1 && !matchSingleSelector(cur, targetToken)) {
        cur = cur.parentNode;
      }
      if (!cur || cur.nodeType !== 1) return false;
      idx -= 1;
    }
  }
  return true;
}

function parseHtmlIntoRoot(html) {
  const root = new MiniNode(11, '#fragment');
  const cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>|([^<]+)/g;
  const stack = [root];
  let m;
  while ((m = tagRe.exec(cleaned))) {
    if (m[3] !== undefined) {
      const txt = decodeHtmlEntities(m[3]);
      stack[stack.length - 1].appendChild(new MiniNode(3, '', {}, txt));
      continue;
    }
    const full = m[0];
    const tagLower = m[1].toLowerCase();
    const attrPart = m[2] || '';
    const isClose = full.startsWith('</');
    const isSelfClose = full.endsWith('/>') || VOID_TAGS.has(tagLower);

    if (isClose) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName.toLowerCase() === tagLower) {
          stack.length = i;
          break;
        }
      }
    } else {
      const node = new MiniNode(1, tagLower, parseAttributes(attrPart));
      stack[stack.length - 1].appendChild(node);
      if (!isSelfClose) stack.push(node);
    }
  }
  return root;
}

export function createMinimalDomDocument() {
  return {
    createElement(tag) {
      if (String(tag).toLowerCase() === 'template') {
        let content = new MiniNode(11, '#fragment');
        return {
          set innerHTML(val) {
            content = parseHtmlIntoRoot(val);
          },
          get content() {
            return content;
          },
        };
      }
      return new MiniNode(1, tag);
    },
  };
}
