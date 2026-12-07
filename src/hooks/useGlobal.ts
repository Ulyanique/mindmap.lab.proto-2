import { useEffect, type RefObject } from 'react';
import { useStore } from '../store';
import { type Doc } from '../lib/model';
import { type ArrowKey, type Layout, navigate } from '../lib/layout';
import { centerOnFocus, fitToScreen, importFile, zoomTo100 } from '../lib/io';
import { isTreeNodeElement } from '../lib/a11y';

type Ref = RefObject<{ doc: Doc; layout: Layout }>;

const isField = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  );
};

export function useShortcuts(ref: Ref) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const st = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.altKey && e.code === 'KeyK') {
        e.preventDefault();
        st.openPalette(st.palette ? null : 'all');
        return;
      }
      if (st.palette || st.help) {
        if (e.key === 'Escape') {
          st.openPalette(null);
          st.setHelp(false);
        }
        return;
      }
      if (st.confirm) {
        // Пока открыт диалог подтверждения, остальные хоткеи (включая Escape,
        // который иначе снял бы выделение на холсте) не должны просачиваться.
        // Enter намеренно не обрабатывается здесь: активирует ту кнопку
        // («Отмена»/«Удалить»), на которой сейчас фокус — обычное поведение
        // браузера для <button>, а не «Enter всегда подтверждает».
        if (e.key === 'Escape') st.resolveConfirm(false);
        return;
      }
      if (e.code === 'F1') {
        e.preventDefault();
        st.setHelp(true);
        return;
      }
      if (st.editing) return;
      if (mod && !e.altKey && e.code === 'KeyF') {
        e.preventDefault();
        st.openPalette('nodes');
        return;
      }
      if (isField(e.target)) return;

      const { doc, layout } = ref.current!;

      if (e.altKey && !mod) {
        let handled = true;
        switch (e.code) {
          case 'ArrowUp':
            st.moveSel(-1);
            break;
          case 'ArrowDown':
            st.moveSel(1);
            break;
          case 'ArrowLeft':
            st.outdent();
            break;
          case 'ArrowRight':
            st.indent();
            break;
          case 'Digit1':
            st.setSetting('sidebar', !st.settings.sidebar);
            break;
          case 'Digit2':
            st.setSetting('inspector', !st.settings.inspector);
            break;
          case 'Digit3':
            st.setSetting('minimap', !st.settings.minimap);
            break;
          case 'KeyN':
            st.newDoc();
            break;
          case 'KeyF':
            if (st.branchFocus) st.exitBranchFocus();
            else st.enterBranchFocus();
            break;
          default:
            handled = false;
        }
        if (handled) e.preventDefault();
        return;
      }

      if (mod) {
        let handled = true;
        switch (e.code) {
          case 'KeyZ':
            if (e.shiftKey) st.redo();
            else st.undo();
            break;
          case 'KeyY':
            st.redo();
            break;
          case 'KeyD':
            st.duplicate();
            break;
          case 'KeyA':
            st.selectAll();
            break;
          case 'KeyL':
            st.startLink();
            break;
          case 'KeyS':
            st.notify('Сохранение выполняется автоматически');
            break;
          case 'Enter':
            st.cycleTask();
            break;
          case 'Digit0':
          case 'Numpad0':
            fitToScreen();
            break;
          case 'Digit1':
          case 'Numpad1':
            zoomTo100();
            break;
          case 'Equal':
          case 'NumpadAdd':
            st.zoomBy(1.25);
            break;
          case 'Minus':
          case 'NumpadSubtract':
            st.zoomBy(0.8);
            break;
          case 'Period':
            centerOnFocus();
            break;
          default:
            handled = false;
        }
        if (handled) e.preventDefault();
        return;
      }

      // не перехватываем системные сочетания (Ctrl+R, F5, Ctrl+P и т. п.)
      // (Alt+Shift+… оставляем приложению — Ctrl/⌘ уже разобраны выше)
      const systemLike = e.altKey && !e.shiftKey;
      if (systemLike || e.code === 'F5' || e.code === 'F11' || e.code === 'F12') return;

      switch (e.key) {
        case 'Tab':
          // Tab/Shift+Tab — «дочерний узел»/«понизить уровень» только пока
          // реальный DOM-фокус уже стоит на узле дерева (см. roving tabindex
          // в MapGraphic/Canvas.tsx). Иначе мы бы навсегда отобрали у Tab его
          // обычную роль — войти в карту (на единственный узел с tabIndex=0)
          // и выйти из неё к остальному интерфейсу — и клавиатурный
          // пользователь в принципе не смог бы добраться до дерева без мыши.
          if (!isTreeNodeElement(document.activeElement)) return;
          e.preventDefault();
          if (e.shiftKey) st.outdent();
          else st.addChild();
          return;
        case 'Enter':
          e.preventDefault();
          st.addSibling(!e.shiftKey);
          return;
        case 'F2':
          e.preventDefault();
          st.startEdit();
          return;
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          st.deleteSel();
          return;
        case ' ':
          e.preventDefault();
          st.toggleCollapse();
          return;
        case 'Escape':
          if (st.branchFocus) st.exitBranchFocus();
          else if (st.linkFrom) st.cancelLink();
          else if (st.sel.length || st.selLink) st.select([]);
          // Ничего не осталось снимать — второй Escape выпускает реальный
          // DOM-фокус из дерева обратно в остальной интерфейс (Tab/Shift+Tab
          // на узле — это «дочерний узел»/«понизить уровень», а не переход
          // фокуса, так что без этого выхода клавиатурой из дерева было бы
          // не выбраться, см. lib/a11y.ts → isTreeNodeElement).
          else if (isTreeNodeElement(document.activeElement)) {
            (document.activeElement as HTMLElement).blur();
          }
          return;
        case 'Home':
          e.preventDefault();
          st.select([doc.root]);
          return;
        case 'ArrowUp':
        case 'ArrowDown':
        case 'ArrowLeft':
        case 'ArrowRight': {
          e.preventDefault();
          if (!st.focus || !doc.nodes[st.focus]) {
            st.select([doc.root]);
            return;
          }
          const next = navigate(layout, doc, st.focus, e.key as ArrowKey);
          if (next) st.select(e.shiftKey ? [...st.sel.filter((i) => i !== next), next] : [next]);
          return;
        }
        case '?':
          e.preventDefault();
          st.setHelp(true);
          return;
      }

      if (e.key.length === 1 && st.focus) {
        e.preventDefault();
        st.startEdit(st.focus, e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref]);
}

export function useClipboardAndDrop() {
  useEffect(() => {
    const skip = (e: Event) => {
      const st = useStore.getState();
      return isField(e.target) || st.editing || st.palette || st.help || !!window.getSelection()?.toString();
    };
    const onCopy = (e: ClipboardEvent) => {
      if (skip(e)) return;
      const st = useStore.getState();
      const text = st.copySel();
      if (!text) return;
      e.clipboardData?.setData('text/plain', text);
      e.preventDefault();
      st.notify('Скопировано');
    };
    const onCut = (e: ClipboardEvent) => {
      if (skip(e)) return;
      const st = useStore.getState();
      const text = st.cutSel();
      if (!text) return;
      e.clipboardData?.setData('text/plain', text);
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (skip(e)) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text) {
        e.preventDefault();
        useStore.getState().paste(text);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) {
        e.preventDefault();
        void importFile(f);
      }
    };
    window.addEventListener('copy', onCopy);
    window.addEventListener('cut', onCut);
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('copy', onCopy);
      window.removeEventListener('cut', onCut);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);
}
