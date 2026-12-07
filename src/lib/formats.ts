import { type Doc, type MNode, type Task, type Tree, titleOf } from './model';

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ');

/** Простой текстовый список с отступами табами. */
export function toOutline(doc: Doc, rootIds: string[]): string {
  const lines: string[] = [];
  const walk = (id: string, d: number) => {
    const n = doc.nodes[id];
    lines.push('\t'.repeat(d) + oneLine(n.text));
    n.children.forEach((c) => walk(c, d + 1));
  };
  rootIds.forEach((id) => walk(id, 0));
  return lines.join('\n');
}

export function toMarkdown(doc: Doc): string {
  const out: string[] = [];
  const mark = (n: MNode) => (n.task === 'done' ? '[x] ' : n.task === 'todo' ? '[ ] ' : '');
  const note = (n: MNode, indent: string) => {
    if (n.note) out.push(...n.note.split('\n').map((l) => indent + '> ' + l));
  };
  const bullets = (id: string, d: number) => {
    const n = doc.nodes[id];
    out.push('  '.repeat(d) + '- ' + mark(n) + oneLine(n.text));
    note(n, '  '.repeat(d + 1));
    n.children.forEach((c) => bullets(c, d + 1));
  };
  const root = doc.nodes[doc.root];
  out.push('# ' + mark(root) + oneLine(root.text));
  note(root, '');
  for (const cid of root.children) {
    const n = doc.nodes[cid];
    out.push('', '## ' + mark(n) + oneLine(n.text));
    note(n, '');
    n.children.forEach((c) => bullets(c, 0));
  }
  return out.join('\n') + '\n';
}

/** Разбор отступов / Markdown-списков / заголовков в дерево. */
export function parseOutline(src: string): Tree[] {
  const roots: Tree[] = [];
  const stack: { w: number; t: Tree }[] = [];
  let last: Tree | null = null;
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) continue;
    const expanded = raw.replace(/\t/g, '    ');
    const indent = expanded.length - expanded.trimStart().length;
    let s = expanded.trim();
    if (s.startsWith('>') && last) {
      const line = s.replace(/^>\s?/, '');
      last.note = last.note ? last.note + '\n' + line : line;
      continue;
    }
    let w = indent;
    const h = /^(#{1,6})\s+(.*)$/.exec(s);
    if (h) {
      w = -1000 + h[1].length;
      s = h[2];
    } else {
      s = s.replace(/^([-*+•]|\d+[.)])\s+/, '');
    }
    let task: Task | undefined;
    const tm = /^\[( |x|X)\]\s+(.*)$/.exec(s);
    if (tm) {
      task = tm[1] === ' ' ? 'todo' : 'done';
      s = tm[2];
    }
    if (!s) continue;
    const t: Tree = { text: s, children: [] };
    if (task) t.task = task;
    while (stack.length && stack[stack.length - 1].w >= w) stack.pop();
    if (stack.length) stack[stack.length - 1].t.children.push(t);
    else roots.push(t);
    stack.push({ w, t });
    last = t;
  }
  return roots;
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&#10;');

export function toOpml(doc: Doc): string {
  const walk = (id: string, d: number): string => {
    const n = doc.nodes[id];
    const pad = '  '.repeat(d + 2);
    const attrs =
      `text="${esc(n.text)}"` +
      (n.note ? ` _note="${esc(n.note)}"` : '') +
      (n.task === 'done' ? ' _status="checked"' : '');
    if (!n.children.length) return `${pad}<outline ${attrs}/>`;
    return `${pad}<outline ${attrs}>\n${n.children.map((c) => walk(c, d + 1)).join('\n')}\n${pad}</outline>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${esc(titleOf(doc))}</title></head>\n  <body>\n${walk(doc.root, 0)}\n  </body>\n</opml>\n`;
}

export function parseOpml(src: string): Tree[] {
  const xml = new DOMParser().parseFromString(src, 'text/xml');
  if (xml.querySelector('parsererror')) throw new Error('Некорректный XML');
  const conv = (el: Element): Tree => {
    const t: Tree = {
      text: el.getAttribute('text') ?? el.getAttribute('title') ?? '',
      children: Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'outline')
        .map(conv),
    };
    const note = el.getAttribute('_note');
    if (note) t.note = note;
    if (el.getAttribute('_status') === 'checked') t.task = 'done';
    return t;
  };
  const body = xml.querySelector('body');
  if (!body) throw new Error('В файле нет <body>');
  return Array.from(body.children)
    .filter((c) => c.tagName.toLowerCase() === 'outline')
    .map(conv);
}
