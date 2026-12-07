import { extractTree, insertTree, sortByDoc, topLevel } from '../lib/model';
import { parseOutline, toOutline } from '../lib/formats';
import { makeApply, makeCur } from './helpers';
import type { ClipboardSlice, Slice } from './types';

/** Копирование/вырезание/вставка поддеревьев как outline-текста. */
export function createClipboardSlice(): Slice<ClipboardSlice> {
  return (set, get) => {
    const cur = makeCur(get);
    const apply = makeApply(set, get);
    return {
      clip: null,

      copySel: () => {
        const s = get();
        const doc = cur();
        const ids = sortByDoc(doc, topLevel(doc, s.sel));
        if (!ids.length) return '';
        const text = toOutline(doc, ids);
        set({ clip: { trees: ids.map((i) => extractTree(doc, i)), text } });
        return text;
      },
      cutSel: () => {
        const text = get().copySel();
        get().deleteSel();
        return text;
      },
      paste: (text) => {
        const s = get();
        const trees = s.clip && s.clip.text === text ? s.clip.trees : parseOutline(text);
        if (!trees.length) return;
        let doc = cur();
        const parent = s.focus && doc.nodes[s.focus] ? s.focus : doc.root;
        const ids: string[] = [];
        for (const t of trees) {
          const r = insertTree(doc, parent, t);
          doc = r.doc;
          ids.push(r.id);
        }
        apply(doc, { extra: { sel: ids, focus: ids[0], selLink: null } });
        get().notify(`Вставлено узлов: ${trees.length}`);
      },
    };
  };
}
