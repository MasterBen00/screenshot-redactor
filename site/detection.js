const email = /[\p{L}\p{N}._%+-]+\s*@\s*[\p{L}\p{N}-]+(?:\s*\.\s*[\p{L}\p{N}-]+)*\s*\.\s*\p{L}{2,}/gu;
const phone = /(?<![\p{L}\p{N}._%+-])\+?\p{Nd}[\p{Nd}(). -]{5,}\p{Nd}(?![\p{L}\p{N}])/gu;
const date = /^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}-\d{4})$/;
const pad = 3;

function literalPattern(term) {
  const words = term.trim().split(/\s+/u);
  return new RegExp(words.map(word => word.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('\\s+'), 'giu');
}

export function findSuggestions(lines, terms, width, height) {
  const patterns = [
    { kind: 'Email address', pattern: email },
    { kind: 'Phone number', pattern: phone },
    ...terms.filter(term => term.trim()).map(term => ({ kind: 'Custom term', pattern: literalPattern(term) })),
  ];
  const results = [];
  const seen = new Set();
  for (const line of lines) {
    let text = '';
    const spans = [];
    for (const { text: word, bbox } of line.words ?? []) {
      if (!bbox || !word?.trim() || ![bbox.x0, bbox.y0, bbox.x1, bbox.y1].every(Number.isFinite)) continue;
      if (text) text += ' ';
      spans.push({ start: text.length, end: text.length + word.length, bbox });
      text += word;
    }
    for (const { kind, pattern } of patterns) {
      for (const match of text.matchAll(pattern)) {
        if (kind === 'Phone number') {
          const digits = match[0].match(/\p{Nd}/gu)?.length ?? 0;
          if (digits < 7 || digits > 15 || date.test(match[0])) continue;
        }
        const boxes = spans.filter(span => span.end > match.index && span.start < match.index + match[0].length);
        if (!boxes.length) continue;
        const x = Math.max(0, Math.floor(Math.min(...boxes.map(({ bbox }) => bbox.x0))) - pad);
        const y = Math.max(0, Math.floor(Math.min(...boxes.map(({ bbox }) => bbox.y0))) - pad);
        const right = Math.min(width, Math.ceil(Math.max(...boxes.map(({ bbox }) => bbox.x1))) + pad);
        const bottom = Math.min(height, Math.ceil(Math.max(...boxes.map(({ bbox }) => bbox.y1))) + pad);
        const key = [x, y, right, bottom].join(':');
        if (right <= x || bottom <= y || seen.has(key)) continue;
        seen.add(key);
        results.push({ kind, box: { x, y, width: right - x, height: bottom - y } });
        if (results.length === 100) return results;
      }
    }
  }
  return results;
}
