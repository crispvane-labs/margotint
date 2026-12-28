/**
 * MargoTint — Boolean & Standard Search Operator Parser (Help Search)
 *
 * Supports:
 * - Core Boolean operators: AND, OR, NOT, AND NOT, and shorthand -term
 * - Parentheses nesting: (term1 OR term2) AND term3
 * - Exact phrase matching: "rounded background"
 * - Truncation (*) and single-character wildcard (?): outlin*, colo?r
 * - Implicit AND between adjacent terms/clauses
 */

// Bounds parser recursion depth; far longer than any realistic Help query.
const MAX_QUERY_LENGTH = 256;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenize(query) {
  const tokens = [];
  let i = 0;
  const len = query.length;

  while (i < len) {
    const ch = query[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i += 1;
      continue;
    }

    if (ch === '"') {
      i += 1;
      let phrase = '';
      while (i < len && query[i] !== '"') {
        phrase += query[i];
        i += 1;
      }
      if (i < len && query[i] === '"') {
        i += 1;
      }
      if (phrase.trim().length > 0) {
        tokens.push({ type: 'PHRASE', value: phrase.trim() });
      }
      continue;
    }

    if (ch === '-' && i + 1 < len && !/\s/.test(query[i + 1])) {
      tokens.push({ type: 'NOT' });
      i += 1;
      continue;
    }

    let word = '';
    while (i < len && !/[\s()"]/.test(query[i])) {
      word += query[i];
      i += 1;
    }

    const upper = word.toUpperCase();
    if (upper === 'AND') {
      tokens.push({ type: 'AND' });
    } else if (upper === 'OR') {
      tokens.push({ type: 'OR' });
    } else if (upper === 'NOT') {
      tokens.push({ type: 'NOT' });
    } else if (word.length > 0) {
      tokens.push({ type: 'TERM', value: word });
    }
  }

  return tokens;
}

function buildTermRegex(pattern, isPhrase) {
  if (isPhrase) {
    const escaped = escapeRegex(pattern).replace(/\s+/g, '\\s+');
    return new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`, 'i');
  }

  if (/[*?#]/.test(pattern)) {
    return { test: (text) => matchesWildcard(pattern, text) };
  }
  return new RegExp(escapeRegex(pattern), 'i');
}

/**
 * Linear-time whole-word wildcard matcher (* = word chars or hyphens, ? or # = any one char).
 * Tracks pattern states in O(text x pattern) time, eliminating regex ReDoS backtracking.
 */
function matchesWildcard(pattern, text) {
  const pat = pattern.toLowerCase();
  const str = text.toLowerCase();
  const isWord = (ch) => ch !== undefined && /\w/.test(ch);

  const addState = (states, pos) => {
    states.add(pos);
    for (let p = pos; pat[p] === '*'; p += 1) states.add(p + 1);
  };

  let states = new Set();
  for (let i = 0; i <= str.length; i += 1) {
    if (!isWord(str[i - 1])) addState(states, 0);
    if (states.has(pat.length) && !isWord(str[i])) return true;
    if (i === str.length) break;

    const ch = str[i];
    const next = new Set();
    for (const pos of states) {
      if (pat[pos] === '*') {
        if (isWord(ch) || ch === '-') addState(next, pos);
      } else if (pat[pos] === '?' || pat[pos] === '#') {
        if (ch !== '\n') addState(next, pos + 1);
      } else if (pat[pos] === ch) {
        addState(next, pos + 1);
      }
    }
    states = next;
  }
  return false;
}

function parseExpression(tokens) {
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }

  function consume() {
    const tok = tokens[pos] || null;
    pos += 1;
    return tok;
  }

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === 'OR') {
      consume();
      const right = parseAnd();
      if (left && right) {
        left = { type: 'OR', left, right };
      } else {
        left = left || right;
      }
    }
    return left;
  }

  function parseAnd() {
    let left = parseUnary();
    while (peek()) {
      const next = peek();
      if (next.type === 'AND') {
        consume();
        const right = parseUnary();
        if (left && right) {
          left = { type: 'AND', left, right };
        } else {
          left = left || right;
        }
      } else if (
        next.type === 'TERM' ||
        next.type === 'PHRASE' ||
        next.type === 'LPAREN' ||
        next.type === 'NOT'
      ) {
        // Implicit AND
        const right = parseUnary();
        if (left && right) {
          left = { type: 'AND', left, right };
        } else {
          left = left || right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.type === 'NOT') {
      consume();
      const operand = parseUnary();
      return operand ? { type: 'NOT', operand } : null;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'LPAREN') {
      consume();
      const inner = parseOr();
      if (peek()?.type === 'RPAREN') {
        consume();
      }
      return inner;
    }

    if (tok.type === 'TERM') {
      consume();
      return { type: 'MATCH', regex: buildTermRegex(tok.value, false) };
    }

    if (tok.type === 'PHRASE') {
      consume();
      return { type: 'MATCH', regex: buildTermRegex(tok.value, true) };
    }

    // Unexpected operator token: skip gracefully so malformed queries never throw
    consume();
    return null;
  }

  let ast = parseOr();
  while (peek()) {
    if (peek().type === 'RPAREN') {
      consume();
      continue;
    }
    if (peek().type === 'AND') consume();
    const right = parseOr();
    ast = ast && right ? { type: 'AND', left: ast, right } : ast || right;
  }
  return ast;
}

function evaluateAst(node, haystack) {
  if (!node) return true;
  switch (node.type) {
    case 'MATCH':
      return node.regex.test(haystack);
    case 'NOT':
      return !evaluateAst(node.operand, haystack);
    case 'AND':
      return evaluateAst(node.left, haystack) && evaluateAst(node.right, haystack);
    case 'OR':
      return evaluateAst(node.left, haystack) || evaluateAst(node.right, haystack);
    default:
      return true;
  }
}

/**
 * Compile a search query string into a reusable predicate function.
 */
export function compileSearchQuery(query) {
  if (typeof query !== 'string' || query.trim().length === 0) {
    return () => true;
  }
  const tokens = tokenize(
    query.slice(0, MAX_QUERY_LENGTH).replace(/[\u201C\u201D]/g, '"')
  );
  if (tokens.length === 0) {
    return () => true;
  }
  const ast = parseExpression(tokens);
  if (!ast) {
    return () => true;
  }
  return (text) => evaluateAst(ast, typeof text === 'string' ? text : '');
}
