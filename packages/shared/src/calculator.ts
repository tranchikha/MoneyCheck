const OPERATORS = new Set(['+', '-', '*', '/']);

function normalizeOperators(input: string): string {
  return input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
}

function isOperatorChar(ch: string): boolean {
  return OPERATORS.has(ch);
}

/**
 * Safe recursive-descent arithmetic parser supporting `+`, `-`, `*` (`×`), `/` (`÷`),
 * decimals, parentheses, and leading unary minus. Never uses `eval()` or `Function()`.
 *
 * Returns `null` on invalid expressions or division by zero; otherwise returns a finite
 * number rounded to at most 4 decimal places.
 */
export function evaluateCalculatorExpression(expr: string): number | null {
  const normalized = normalizeOperators(expr).replace(/\s+/g, '');
  if (normalized.length === 0) {
    return null;
  }

  let pos = 0;

  function peek(): string | undefined {
    return normalized[pos];
  }

  function consume(): string {
    const ch = normalized[pos];
    pos += 1;
    return ch ?? '';
  }

  function parseNumber(): number | null {
    const start = pos;
    let hasDigit = false;
    let hasDot = false;

    while (pos < normalized.length) {
      const ch = normalized[pos];
      if (ch !== undefined && ch >= '0' && ch <= '9') {
        hasDigit = true;
        pos += 1;
      } else if (ch === '.') {
        if (hasDot) {
          return null;
        }
        hasDot = true;
        pos += 1;
      } else {
        break;
      }
    }

    if (!hasDigit) {
      return null;
    }

    const slice = normalized.slice(start, pos);
    const value = Number(slice);
    return Number.isFinite(value) ? value : null;
  }

  function parsePrimary(): number | null {
    const ch = peek();
    if (ch === undefined) {
      return null;
    }
    if (ch === '(') {
      consume();
      const inner = parseExpr();
      if (inner === null || peek() !== ')') {
        return null;
      }
      consume();
      return inner;
    }
    return parseNumber();
  }

  function parseUnary(): number | null {
    if (peek() === '-') {
      consume();
      const primary = parsePrimary();
      if (primary === null) {
        return null;
      }
      return -primary;
    }
    return parsePrimary();
  }

  function parseTerm(): number | null {
    let left = parseUnary();
    if (left === null) {
      return null;
    }

    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseUnary();
      if (right === null) {
        return null;
      }
      if (op === '*') {
        left *= right;
      } else {
        if (right === 0) {
          return null;
        }
        left /= right;
      }
      if (!Number.isFinite(left)) {
        return null;
      }
    }

    return left;
  }

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) {
      return null;
    }

    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      if (right === null) {
        return null;
      }
      if (op === '+') {
        left += right;
      } else {
        left -= right;
      }
      if (!Number.isFinite(left)) {
        return null;
      }
    }

    return left;
  }

  const result = parseExpr();
  if (result === null || pos !== normalized.length || !Number.isFinite(result)) {
    return null;
  }

  const rounded = Number(result.toFixed(4));
  if (!Number.isFinite(rounded)) {
    return null;
  }
  return rounded === 0 ? 0 : rounded;
}

function getCurrentNumberSegment(expr: string): string {
  let lastOpIndex = -1;
  for (let i = expr.length - 1; i >= 0; i -= 1) {
    if (isOperatorChar(expr[i] ?? '')) {
      lastOpIndex = i;
      break;
    }
  }
  return expr.slice(lastOpIndex + 1);
}

/**
 * Pure state-transition helper for the embedded transaction calculator keypad.
 * Handles digits `'0'`-`'9'`, `'000'`, `'.'`, operators `+`, `-`, `*` (`×`), `/` (`÷`),
 * `'C'` (clear -> `'0'`), `'BS'` (backspace), and `'='` (evaluate to string).
 */
export function appendCalculatorToken(current: string, token: string): string {
  const expr = normalizeOperators(current).trim() || '0';
  const normalizedToken = normalizeOperators(token);

  if (normalizedToken === 'C') {
    return '0';
  }

  if (normalizedToken === 'BS') {
    if (expr.length <= 1 || expr === '0') {
      return '0';
    }
    const next = expr.slice(0, -1);
    if (next.length === 0 || next === '-') {
      return '0';
    }
    return next;
  }

  if (normalizedToken === '=') {
    const evaluated = evaluateCalculatorExpression(expr);
    return evaluated === null ? expr : String(evaluated);
  }

  if (isOperatorChar(normalizedToken)) {
    const lastChar = expr[expr.length - 1] ?? '';

    if (expr === '-') {
      return normalizedToken === '-' ? '-' : '0';
    }

    if (expr === '0' && normalizedToken === '-') {
      return '-';
    }

    if (isOperatorChar(lastChar)) {
      return `${expr.slice(0, -1)}${normalizedToken}`;
    }

    if (lastChar === '.') {
      return `${expr.slice(0, -1)}${normalizedToken}`;
    }

    return `${expr}${normalizedToken}`;
  }

  if (normalizedToken === '.') {
    const segment = getCurrentNumberSegment(expr);
    if (segment.includes('.')) {
      return expr;
    }
    if (segment.length === 0) {
      return `${expr}0.`;
    }
    return `${expr}.`;
  }

  if (normalizedToken === '000') {
    if (expr === '0') {
      return '0';
    }
    const segment = getCurrentNumberSegment(expr);
    if (segment.length === 0) {
      return `${expr}0`;
    }
    if (segment === '0') {
      return expr;
    }
    return `${expr}000`;
  }

  if (/^[0-9]$/.test(normalizedToken)) {
    if (expr === '0') {
      return normalizedToken;
    }
    const segment = getCurrentNumberSegment(expr);
    if (segment === '0') {
      return `${expr.slice(0, -1)}${normalizedToken}`;
    }
    return `${expr}${normalizedToken}`;
  }

  return expr;
}
