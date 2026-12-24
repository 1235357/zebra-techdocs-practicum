// Pure-DOM word-level LCS diff helper for Zebra TechDocs Assistant.
// Zero DOM globals, zero external packages, bounded worst-case runtime (<2ms).

const TOKEN_RE = /(\s+|[^\s\w]+|\w+)/g;
const MAX_LCS_MIDDLE_TOKENS = 400;

function tokenize(text) {
  const s = String(text ?? '');
  if (!s) return [];
  const matches = s.match(TOKEN_RE);
  return matches ? matches : [s];
}

function pushMerged(out, op, text) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.op === op) {
    last.text += text;
  } else {
    out.push({ op, text });
  }
}

export function computeWordDiffTokens(originalText, proposedText) {
  const orig = String(originalText ?? '');
  const prop = String(proposedText ?? '');
  if (!orig && !prop) return [];
  if (orig === prop) return [{ op: 'equal', text: orig }];
  if (!orig) return [{ op: 'ins', text: prop }];
  if (!prop) return [{ op: 'del', text: orig }];

  const a = tokenize(orig);
  const b = tokenize(prop);

  // Strip common prefix
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  // Strip common suffix without crossing prefix
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const out = [];
  if (prefix > 0) {
    pushMerged(out, 'equal', a.slice(0, prefix).join(''));
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);
  const m = midA.length;
  const n = midB.length;

  if (m === 0 && n > 0) {
    pushMerged(out, 'ins', midB.join(''));
  } else if (n === 0 && m > 0) {
    pushMerged(out, 'del', midA.join(''));
  } else if (m > MAX_LCS_MIDDLE_TOKENS || n > MAX_LCS_MIDDLE_TOKENS) {
    pushMerged(out, 'del', midA.join(''));
    pushMerged(out, 'ins', midB.join(''));
  } else if (m > 0 && n > 0) {
    const stride = n + 1;
    const dp = new Uint16Array((m + 1) * stride);
    for (let i = m - 1; i >= 0; i--) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      const tokA = midA[i];
      for (let j = n - 1; j >= 0; j--) {
        if (tokA === midB[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        pushMerged(out, 'equal', midA[i]);
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        pushMerged(out, 'del', midA[i]);
        i += 1;
      } else {
        pushMerged(out, 'ins', midB[j]);
        j += 1;
      }
    }
    while (i < m) {
      pushMerged(out, 'del', midA[i]);
      i += 1;
    }
    while (j < n) {
      pushMerged(out, 'ins', midB[j]);
      j += 1;
    }
  }

  if (suffix > 0) {
    pushMerged(out, 'equal', a.slice(a.length - suffix).join(''));
  }

  return out;
}
