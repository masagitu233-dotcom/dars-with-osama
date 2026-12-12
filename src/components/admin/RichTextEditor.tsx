import React, { useRef, useEffect, useState, useCallback, useImperativeHandle } from 'react';
import { FloatingContextualToolbar } from './FloatingContextualToolbar';
import { calculateFloatingToolbarPosition } from '../../utils/floatingToolbarHelper';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Unlink,
  ExternalLink,
  Image as ImageIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  RotateCcw,
  X,
  Languages,
  Table as TableIcon,
  Trash2,
  Rows,
  Columns,
  Type,
  AlertCircle
} from 'lucide-react';
import { uploadFileToStorage } from '../../firebase/services';
import {
  sanitizeRichTextHtml,
  normalizeHyperlinkUrl,
  convertPastedPlainTextToHtml,
  escapeHtml,
  linkifyPlainTextSegment,
  TextAlignOption,
  BlockFormatOption
} from '../../utils/richTextHelper';
import { ResilientGoogleDriveImage } from '../common/ResilientGoogleDriveImage';
import {
  isGoogleDriveUrl,
  extractGoogleDriveFileId,
  resolveDisplayImageUrl,
  getGoogleDriveViewerUrl
} from '../../utils/googleDriveHelper';

export interface RichTextEditorRef {
  markSelectionAs: (type: 'ringkas' | 'mendetail') => { success: boolean; reason?: string };
  unmarkSection: (type: 'ringkas' | 'mendetail') => boolean;
  focus: () => void;
  getEditorElement: () => HTMLDivElement | null;
}

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  qaSectionMode?: boolean;
  workspaceMode?: boolean;
  documentHeader?: React.ReactNode;
}

const FONT_OPTIONS = [
  { label: 'Plus Jakarta Sans (Default)', value: 'Plus Jakarta Sans' },
  { label: 'Amiri (Arab / Naskh)', value: 'Amiri' },
  { label: 'Tajawal (Arab Modern)', value: 'Tajawal' },
  { label: 'Scheherazade (Arab Tradisional)', value: 'Scheherazade New' },
  { label: 'Cairo (Arab Bold)', value: 'Cairo' },
  { label: 'Merriweather (Serif)', value: 'Merriweather' },
  { label: 'Georgia (Serif Klasik)', value: 'Georgia' },
  { label: 'Times New Roman (Serif Tradisional)', value: 'Times New Roman' },
  { label: 'Monospace (Kode)', value: 'monospace' },
  { label: 'Tahoma / Sans', value: 'Tahoma' }
];

function sanitizeAndLinkifyHtml(rawHtml: string): string {
  const sanitized = sanitizeRichTextHtml(rawHtml);
  if (typeof DOMParser === 'undefined') {
    return sanitized;
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitized, 'text/html');

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodesToProcess: Text[] = [];
    let currentNode = walker.nextNode();
    while (currentNode) {
      const parentEl = currentNode.parentElement;
      if (
        parentEl &&
        !parentEl.closest('a, script, style, code, pre') &&
        /(?:https?:\/\/|mailto:|www\.)[^\s<>"'`]+/i.test(currentNode.nodeValue || '')
      ) {
        textNodesToProcess.push(currentNode as Text);
      }
      currentNode = walker.nextNode();
    }

    for (const textNode of textNodesToProcess) {
      const rawText = textNode.nodeValue || '';
      const linkedHtml = linkifyPlainTextSegment(rawText);
      if (linkedHtml !== escapeHtml(rawText)) {
        const temp = doc.createElement('span');
        temp.innerHTML = linkedHtml;
        const frag = doc.createDocumentFragment();
        while (temp.firstChild) {
          frag.appendChild(temp.firstChild);
        }
        textNode.parentNode?.replaceChild(frag, textNode);
      }
    }

    doc.querySelectorAll('table').forEach(el => {
      el.className = 'w-full min-w-[580px] border-collapse border border-[#D9CEB4] neo:border-2 neo:border-[#171717] text-xs sm:text-sm my-0';
      const parent = el.parentElement;
      if (!parent?.classList.contains('table-responsive-wrapper') && !parent?.classList.contains('overflow-x-auto')) {
        const wrapper = doc.createElement('div');
        wrapper.className = 'table-responsive-wrapper w-full overflow-x-auto my-4 max-w-full rounded-lg neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717] shadow-xs';
        el.parentNode?.insertBefore(wrapper, el);
        wrapper.appendChild(el);
      }
    });
    doc.querySelectorAll('td, th').forEach(el => {
      el.classList.add('border', 'border-[#D9CEB4]', 'neo:border-[#171717]', 'p-2');
    });

    return sanitizeRichTextHtml(doc.body.innerHTML);
  } catch {
    return sanitized;
  }
}

export const RichTextEditor = React.forwardRef<RichTextEditorRef, RichTextEditorProps>(
  (
    {
      value,
      onChange,
      placeholder = 'Tuliskan artikel atau materi pembelajaran di sini...',
      minHeight = '320px',
      qaSectionMode = false,
      workspaceMode = false,
      documentHeader
    },
    ref
  ) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const savedRangeRef = useRef<Range | null>(null);

    const unmarkSection = useCallback(
      (type: 'ringkas' | 'mendetail') => {
        if (!editorRef.current) return false;
        const section = editorRef.current.querySelector(`section[data-qa-section="${type}"]`);
        if (!section) return false;

        const contentDiv = section.querySelector('[data-section-content]');
        const parent = section.parentNode;
        if (!parent) return false;

        if (contentDiv) {
          while (contentDiv.firstChild) {
            parent.insertBefore(contentDiv.firstChild, section);
          }
        }
        parent.removeChild(section);
        onChange(editorRef.current.innerHTML);
        return true;
      },
      [onChange]
    );

    const markSelectionAs = useCallback(
      (type: 'ringkas' | 'mendetail') => {
        if (!editorRef.current) return { success: false, reason: 'no_editor' };

        let range: Range | null = null;
        const sel = window.getSelection();

        if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.anchorNode)) {
          range = sel.getRangeAt(0);
        } else if (
          savedRangeRef.current &&
          editorRef.current.contains(savedRangeRef.current.commonAncestorContainer)
        ) {
          range = savedRangeRef.current;
        }

        if (!range || range.collapsed || !range.toString().trim()) {
          return { success: false, reason: 'no_selection' };
        }

        // 1. If an existing section of this type exists, unwrap it first so there's only one
        unmarkSection(type);

        // 2. Extract selected contents
        const fragment = range.extractContents();

        // Clean any accidental nested boundary nodes inside the fragment
        const boundaries = fragment.querySelectorAll('[data-qa-boundary]');
        boundaries.forEach((b) => b.remove());

        // 3. Build section container with visual boundaries
        const isRingkas = type === 'ringkas';
        const label = isRingkas ? 'RINGKAS' : 'MENDETAIL';
        const borderClass = isRingkas ? 'border-[#013E37] neo:border-[#123D32]' : 'border-[#D6AD52] neo:border-[#D6AD52]';
        const bgClass = isRingkas ? 'bg-[#FAF7F0] neo:bg-[#FAF7F0]' : 'bg-[#FFFDF7] neo:bg-[#FDFBF7]';
        const shadowClass = isRingkas ? 'shadow-xs neo:shadow-[3px_3px_0px_#123D32]' : 'shadow-xs neo:shadow-[3px_3px_0px_#D6AD52]';
        const badgeHeaderBg = isRingkas ? 'bg-[#013E37] text-[#FFFDF7] neo:bg-[#123D32] neo:text-[#D6AD52]' : 'bg-[#FFEFB3] text-[#013E37] neo:bg-[#D6AD52] neo:text-[#171717]';

        const sectionEl = document.createElement('section');
        sectionEl.setAttribute('data-qa-section', type);
        sectionEl.className = `dars-qa-marked-section ${type} my-4 p-3.5 sm:p-4 rounded-xl neo:rounded-md border neo:border-2 ${borderClass} ${bgClass} text-[#182C25] neo:text-[#171717] ${shadowClass} transition-all`;

        // Header boundary
        const headerEl = document.createElement('div');
        headerEl.setAttribute('contenteditable', 'false');
        headerEl.setAttribute('data-qa-boundary', 'start');
        headerEl.className = `dars-qa-boundary-start select-none py-1.5 px-3 mb-2 rounded-lg neo:rounded text-[11px] font-bold neo:font-extrabold uppercase tracking-wider flex items-center justify-between border ${badgeHeaderBg} border-[#D9CEB4] neo:border-[#171717]`;
        headerEl.innerHTML = `<span>📌 [AWAL JAWABAN ${label}]</span><span class="text-[9px] font-mono opacity-80">Batas Visual Editor</span>`;

        // Body container
        const bodyEl = document.createElement('div');
        bodyEl.setAttribute('data-section-content', type);
        bodyEl.className = 'dars-qa-section-content space-y-2';
        bodyEl.appendChild(fragment);

        // Footer boundary
        const footerEl = document.createElement('div');
        footerEl.setAttribute('contenteditable', 'false');
        footerEl.setAttribute('data-qa-boundary', 'end');
        footerEl.className = `dars-qa-boundary-end select-none py-1.5 px-3 mt-2 rounded-lg neo:rounded text-[11px] font-bold neo:font-extrabold uppercase tracking-wider flex items-center justify-between border ${badgeHeaderBg} border-[#D9CEB4] neo:border-[#171717]`;
        footerEl.innerHTML = `<span>🏁 [AKHIR JAWABAN ${label}]</span><span class="text-[9px] font-mono opacity-80">Batas Akhir</span>`;

        sectionEl.appendChild(headerEl);
        sectionEl.appendChild(bodyEl);
        sectionEl.appendChild(footerEl);

        range.insertNode(sectionEl);

        if (editorRef.current) {
          onChange(editorRef.current.innerHTML);
        }
        setFloatingToolbarVisible(false);
        savedRangeRef.current = null;

        return { success: true };
      },
      [onChange, unmarkSection]
    );

    useImperativeHandle(
      ref,
      () => ({
        markSelectionAs,
        unmarkSection,
        focus: () => editorRef.current?.focus(),
        getEditorElement: () => editorRef.current
      }),
      [markSelectionAs, unmarkSection]
    );

  const [editorError, setEditorError] = useState<string | null>(null);

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkModalError, setLinkModalError] = useState<string | null>(null);

  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [showTableModal, setShowTableModal] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [tableHeader, setTableHeader] = useState(true);

  const [activeStates, setActiveStates] = useState<Record<string, boolean>>({});
  const [activeBlock, setActiveBlock] = useState<BlockFormatOption>('p');
  const [activeAlign, setActiveAlign] = useState<TextAlignOption>('left');
  const [selectedFont, setSelectedFont] = useState<string>(FONT_OPTIONS[0].value);
  const [activeTableInfo, setActiveTableInfo] = useState<{ table: HTMLTableElement; cell: HTMLTableCellElement } | null>(null);
  const [activeLinkElement, setActiveLinkElement] = useState<HTMLAnchorElement | null>(null);

  // Floating Contextual Toolbar states
  const [floatingToolbarVisible, setFloatingToolbarVisible] = useState(false);
  const [floatingToolbarPosition, setFloatingToolbarPosition] = useState<{
    top: number;
    left: number;
    placement: 'top' | 'bottom';
  }>({ top: 0, left: 0, placement: 'top' });
  const floatingToolbarRef = useRef<HTMLDivElement>(null);
  const isMouseDownInsideEditorRef = useRef(false);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (savedRangeRef.current && editorRef.current) {
      editorRef.current.focus();
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  };

  const updateFloatingToolbar = useCallback(() => {
    if (!editorRef.current) {
      setFloatingToolbarVisible(false);
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setFloatingToolbarVisible(false);
      return;
    }

    // Selection must be contained within this editor
    if (
      !editorRef.current.contains(sel.anchorNode) ||
      !editorRef.current.contains(sel.focusNode)
    ) {
      setFloatingToolbarVisible(false);
      return;
    }

    const text = sel.toString();
    if (!text || !text.trim()) {
      setFloatingToolbarVisible(false);
      return;
    }

    // Save range
    savedRangeRef.current = sel.getRangeAt(0).cloneRange();

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    if (rect.height === 0 || rect.bottom <= 0 || rect.top >= window.innerHeight) {
      setFloatingToolbarVisible(false);
      return;
    }

    // Determine if editor is inside modal dialog or popup
    const modalAncestor = editorRef.current.closest('.fixed, [role="dialog"], .modal') as HTMLElement | null;
    const candidateScrollContainer = editorRef.current.closest(
      '[data-editor-scroll-container="true"], .overflow-y-auto, .overflow-auto'
    ) as HTMLElement | null;

    let scrollContainer: HTMLElement | null = candidateScrollContainer;
    if (scrollContainer && typeof window !== 'undefined') {
      const overflowY = window.getComputedStyle(scrollContainer).overflowY;
      if (overflowY !== 'auto' && overflowY !== 'scroll') {
        scrollContainer = scrollContainer.parentElement?.closest('.overflow-y-auto, .overflow-auto') as HTMLElement | null;
      }
    }

    let containerRect: { top: number; bottom: number; left?: number; right?: number } | undefined = undefined;
    if (scrollContainer && scrollContainer !== document.documentElement && scrollContainer !== document.body) {
      const cRect = scrollContainer.getBoundingClientRect();
      containerRect = {
        top: cRect.top,
        bottom: cRect.bottom,
        left: cRect.left,
        right: cRect.right
      };
    }

    const minTopBoundary = modalAncestor ? 12 : 70;

    const toolbarWidth = floatingToolbarRef.current?.offsetWidth || 560;
    const toolbarHeight = floatingToolbarRef.current?.offsetHeight || 44;

    const pos = calculateFloatingToolbarPosition(
      rect,
      { width: toolbarWidth, height: toolbarHeight },
      { width: window.innerWidth, height: window.innerHeight },
      { minTopBoundary, padding: 12, offset: 8, containerRect }
    );

    if (pos.isVisible) {
      setFloatingToolbarPosition({
        top: pos.top,
        left: pos.left,
        placement: pos.placement
      });
      setFloatingToolbarVisible(true);
    } else {
      setFloatingToolbarVisible(false);
    }
  }, []);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      if (document.activeElement !== editorRef.current) {
        editorRef.current.innerHTML = value || '';
      }
    }
  }, [value]);

  const getEnclosingBlockElement = (node: Node | null): HTMLElement | null => {
    if (!node || !editorRef.current) return null;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement);
    if (!el || !editorRef.current.contains(el)) return null;
    const block = el.closest('p, h1, h2, h3, h4, h5, h6, blockquote, li, div') as HTMLElement | null;
    if (block && block !== editorRef.current && editorRef.current.contains(block)) {
      return block;
    }
    return null;
  };

  const updateActiveStates = () => {
    if (!editorRef.current) return;

    const sel = window.getSelection();
    const insideEditor = sel && sel.anchorNode && editorRef.current.contains(sel.anchorNode);
    if (!insideEditor) return;

    const blockEl = getEnclosingBlockElement(sel.anchorNode);

    if (blockEl) {
      const tag = blockEl.tagName.toLowerCase();
      if (tag === 'h1') setActiveBlock('h1');
      else if (tag === 'h2') setActiveBlock('h2');
      else if (tag === 'h3') setActiveBlock('h3');
      else if (tag === 'blockquote') setActiveBlock('blockquote');
      else setActiveBlock('p');
    } else {
      setActiveBlock('p');
    }

    let detectedAlign: TextAlignOption = 'left';
    if (blockEl) {
      const inlineAlign = (blockEl.style.textAlign || blockEl.getAttribute('align') || '').toLowerCase();
      if (inlineAlign === 'justify' || inlineAlign === 'center' || inlineAlign === 'right' || inlineAlign === 'left') {
        detectedAlign = inlineAlign as TextAlignOption;
      } else if (document.queryCommandState('justifyFull')) {
        detectedAlign = 'justify';
      } else if (document.queryCommandState('justifyCenter')) {
        detectedAlign = 'center';
      } else if (document.queryCommandState('justifyRight')) {
        detectedAlign = 'right';
      }
    } else {
      if (document.queryCommandState('justifyFull')) detectedAlign = 'justify';
      else if (document.queryCommandState('justifyCenter')) detectedAlign = 'center';
      else if (document.queryCommandState('justifyRight')) detectedAlign = 'right';
    }
    setActiveAlign(detectedAlign);

    setActiveStates({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strikeThrough: document.queryCommandState('strikeThrough'),
      ul: document.queryCommandState('insertUnorderedList'),
      ol: document.queryCommandState('insertOrderedList')
    });

    if (sel && sel.anchorNode) {
      const parent = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as Element);
      if (parent && parent instanceof Element) {
        const link = parent.closest('a') as HTMLAnchorElement | null;
        if (link && editorRef.current.contains(link)) {
          setActiveLinkElement(link);
        } else {
          setActiveLinkElement(null);
        }

        const cell = parent.closest('td, th') as HTMLTableCellElement | null;
        const table = parent.closest('table') as HTMLTableElement | null;
        if (cell && table && editorRef.current.contains(table)) {
          setActiveTableInfo({ table, cell });
        } else {
          setActiveTableInfo(null);
        }
      } else {
        setActiveLinkElement(null);
        setActiveTableInfo(null);
      }
    }
  };

  useEffect(() => {
    const handleSelectionChange = () => {
      updateActiveStates();
      if (!isMouseDownInsideEditorRef.current) {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !editorRef.current?.contains(sel.anchorNode)) {
          setFloatingToolbarVisible(false);
        } else if (sel && !sel.isCollapsed && editorRef.current?.contains(sel.anchorNode) && editorRef.current?.contains(sel.focusNode)) {
          updateFloatingToolbar();
        }
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [updateFloatingToolbar]);

  // Recalculate floating position when scrolling or resizing
  useEffect(() => {
    const handleScrollOrResize = () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && editorRef.current?.contains(sel.anchorNode)) {
        updateFloatingToolbar();
      } else {
        setFloatingToolbarVisible(false);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [updateFloatingToolbar]);

  // Hide floating toolbar when clicking outside editor and floating toolbar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        editorRef.current &&
        !editorRef.current.contains(target) &&
        floatingToolbarRef.current &&
        !floatingToolbarRef.current.contains(target)
      ) {
        setFloatingToolbarVisible(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
    updateActiveStates();
  };

  const execCommand = (command: string, commandValue: string = '') => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const applyBlockFormat = (format: BlockFormatOption) => {
    if (!editorRef.current) return;
    editorRef.current.focus();

    const sel = window.getSelection();
    const currentBlock = sel && sel.anchorNode ? getEnclosingBlockElement(sel.anchorNode) : null;
    const preservedAlign = currentBlock?.style?.textAlign || '';

    document.execCommand('formatBlock', false, `<${format}>`);

    const afterSel = window.getSelection();
    const afterBlock = afterSel && afterSel.anchorNode ? getEnclosingBlockElement(afterSel.anchorNode) : null;

    if (afterBlock && afterBlock.tagName.toLowerCase() !== format && afterBlock.tagName.toLowerCase() !== 'li') {
      const replacement = document.createElement(format);
      replacement.innerHTML = afterBlock.innerHTML;
      if (preservedAlign || afterBlock.style.textAlign) {
        replacement.style.textAlign = preservedAlign || afterBlock.style.textAlign;
      }
      afterBlock.replaceWith(replacement);

      if (afterSel) {
        const range = document.createRange();
        range.selectNodeContents(replacement);
        range.collapse(false);
        afterSel.removeAllRanges();
        afterSel.addRange(range);
      }
    } else if (afterBlock && preservedAlign) {
      afterBlock.style.textAlign = preservedAlign;
    }

    setActiveBlock(format);
    emitChange();
  };

  const applyAlignment = (align: TextAlignOption) => {
    if (!editorRef.current) return;
    editorRef.current.focus();

    const cmdMap: Record<TextAlignOption, string> = {
      left: 'justifyLeft',
      center: 'justifyCenter',
      right: 'justifyRight',
      justify: 'justifyFull'
    };

    document.execCommand(cmdMap[align], false, '');

    const sel = window.getSelection();
    let stamped = false;

    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const blocks = editorRef.current.querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote, li, div');
      blocks.forEach((b) => {
        const blockEl = b as HTMLElement;
        if (range.intersectsNode(blockEl)) {
          blockEl.removeAttribute('align');
          blockEl.style.textAlign = align;
          stamped = true;
        }
      });

      if (!stamped) {
        const enclosing = getEnclosingBlockElement(sel.anchorNode);
        if (enclosing) {
          enclosing.removeAttribute('align');
          enclosing.style.textAlign = align;
          stamped = true;
        }
      }
    }

    if (!stamped && editorRef.current) {
      const hasBlock = editorRef.current.querySelector('p, h1, h2, h3, h4, blockquote, ul, ol, div');
      if (!hasBlock) {
        const content = editorRef.current.innerHTML || '<br>';
        editorRef.current.innerHTML = `<p style="text-align: ${align};">${content}</p>`;
      }
    }

    setActiveAlign(align);
    emitChange();
  };

  const handleInput = () => {
    emitChange();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.anchorNode && sel.anchorNode.nodeType === Node.TEXT_NODE) {
        const textNode = sel.anchorNode as Text;
        const parentEl = textNode.parentElement;
        if (parentEl && !parentEl.closest('a')) {
          const offset = sel.anchorOffset;
          const textBefore = (textNode.nodeValue || '').slice(0, offset);
          const match = textBefore.match(/((?:https?:\/\/|mailto:|www\.)[^\s<>"'`]+)$/i);
          if (match) {
            const rawUrl = match[1];
            const safeHref = normalizeHyperlinkUrl(rawUrl);
            if (safeHref) {
              const startOffset = offset - rawUrl.length;
              const range = document.createRange();
              range.setStart(textNode, startOffset);
              range.setEnd(textNode, offset);

              const anchor = document.createElement('a');
              anchor.href = safeHref;
              anchor.target = '_blank';
              anchor.rel = 'noopener noreferrer';
              anchor.className = 'text-[#013E37] neo:text-[#06251D] underline font-bold hover:opacity-80';
              anchor.textContent = rawUrl;

              range.deleteContents();
              range.insertNode(anchor);

              const afterRange = document.createRange();
              afterRange.setStartAfter(anchor);
              afterRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(afterRange);
              emitChange();
            }
          }
        }
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (['Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'a', 'A'].includes(e.key)) {
      updateFloatingToolbar();
    }
  };

  const handleFontChange = (fontValue: string) => {
    setSelectedFont(fontValue);
    saveSelection();
    restoreSelection();
    execCommand('fontName', fontValue);
  };

  const handleOpenLinkModal = () => {
    saveSelection();
    setLinkModalError(null);
    const sel = window.getSelection();
    const selectedStr = sel ? sel.toString().trim() : '';

    if (activeLinkElement) {
      setLinkUrl(activeLinkElement.getAttribute('href') || '');
      setLinkText(activeLinkElement.textContent || selectedStr || '');
    } else {
      setLinkUrl('');
      setLinkText(selectedStr);
    }
    setShowLinkModal(true);
  };

  const handleInsertLink = () => {
    const safeHref = normalizeHyperlinkUrl(linkUrl);
    if (!safeHref) {
      setLinkModalError('Format URL tidak valid atau tidak diizinkan. Gunakan https://, http://, atau mailto:.');
      return;
    }

    restoreSelection();

    if (activeLinkElement && editorRef.current?.contains(activeLinkElement)) {
      activeLinkElement.href = safeHref;
      activeLinkElement.target = '_blank';
      activeLinkElement.rel = 'noopener noreferrer';
      activeLinkElement.className = 'text-[#013E37] neo:text-[#06251D] underline font-bold hover:opacity-80';
      if (linkText.trim()) {
        activeLinkElement.textContent = linkText.trim();
      }
      emitChange();
    } else {
      const sel = window.getSelection();
      const currentSelectedText = sel ? sel.toString().trim() : '';
      const label = linkText.trim() || currentSelectedText || safeHref;
      const anchorHtml = `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="text-[#013E37] neo:text-[#06251D] underline font-bold hover:opacity-80">${escapeHtml(label)}</a>`;
      document.execCommand('insertHTML', false, anchorHtml);
      emitChange();
    }

    setLinkUrl('');
    setLinkText('');
    setLinkModalError(null);
    setShowLinkModal(false);
  };

  const handleUnlink = () => {
    if (activeLinkElement && editorRef.current?.contains(activeLinkElement)) {
      const textNode = document.createTextNode(activeLinkElement.textContent || '');
      activeLinkElement.replaceWith(textNode);
      setActiveLinkElement(null);
      emitChange();
    } else {
      execCommand('unlink');
    }
  };

  const handleInsertImage = () => {
    restoreSelection();
    if (imageUrl) {
      const trimmedUrl = imageUrl.trim();
      const safeCaption = escapeHtml(imageCaption || '');
      const isDrive = isGoogleDriveUrl(trimmedUrl);
      const fileId = extractGoogleDriveFileId(trimmedUrl);

      const directSrc = isDrive && fileId ? resolveDisplayImageUrl(trimmedUrl) : trimmedUrl;
      const driveAttrs = isDrive && fileId ? ` data-drive-id="${fileId}" data-original-src="${escapeHtml(trimmedUrl)}"` : '';

      const imgHtml = `<figure class="my-6 max-w-full"><img src="${escapeHtml(directSrc)}"${driveAttrs} alt="${safeCaption || 'Gambar Artikel'}" class="w-full h-auto max-w-full rounded-xl neo:rounded-lg border border-[#E6DEC8] neo:border-2 neo:border-[#171717]" loading="lazy" />${safeCaption ? `<figcaption class="text-center text-xs text-[#5C6358] neo:text-[#171717]/70 mt-2 font-semibold neo:font-bold">${safeCaption}</figcaption>` : ''}</figure><p><br></p>`;
      execCommand('insertHTML', imgHtml);
      setImageUrl('');
      setImageCaption('');
      setShowImageModal(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setEditorError('Harap pilih berkas gambar yang valid (JPG, PNG, WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setEditorError('Ukuran berkas gambar maksimal 5 MB.');
      return;
    }

    setEditorError(null);
    setUploadingImage(true);
    setUploadProgress(10);

    try {
      const downloadUrl = await uploadFileToStorage(file, 'blog_images', (pct) => {
        setUploadProgress(pct);
      });
      setImageUrl(downloadUrl);
    } catch (err: any) {
      setEditorError('Gagal mengunggah gambar: ' + (err.message || String(err)));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleInsertTable = () => {
    restoreSelection();
    const rowsCount = Math.max(1, Math.min(20, tableRows));
    const colsCount = Math.max(1, Math.min(10, tableCols));

    let headerHtml = '';
    if (tableHeader) {
      let ths = '';
      for (let c = 1; c <= colsCount; c++) {
        ths += `<th class="border border-[#D9CEB4] neo:border-2 neo:border-[#171717] px-2.5 py-1.5 sm:px-3 sm:py-2 font-bold neo:font-extrabold text-left bg-[#FAF7F0] neo:bg-[#FAF7F0] text-[#182C25] neo:text-[#171717]">Judul Kolom ${c}</th>`;
      }
      headerHtml = `<thead><tr>${ths}</tr></thead>`;
    }

    let tbodyRows = '';
    for (let r = 1; r <= rowsCount; r++) {
      let tds = '';
      for (let c = 1; c <= colsCount; c++) {
        tds += `<td class="border border-[#D9CEB4] neo:border-2 neo:border-[#171717] px-2.5 py-1.5 sm:px-3 sm:py-2 text-[#182C25] neo:text-[#171717]">Baris ${r}, Kolom ${c}</td>`;
      }
      tbodyRows += `<tr>${tds}</tr>`;
    }

    const tableHtml = `<div class="table-responsive-wrapper w-full overflow-x-auto my-4"><table class="w-full border-collapse border border-[#D9CEB4] neo:border-2 neo:border-[#171717] text-xs sm:text-sm">${headerHtml}<tbody>${tbodyRows}</tbody></table></div><p><br></p>`;
    execCommand('insertHTML', tableHtml);
    setShowTableModal(false);
  };

  const handleAddRow = (above = false) => {
    if (!activeTableInfo) return;
    const { cell } = activeTableInfo;
    const tr = cell.closest('tr');
    if (!tr) return;

    const colsCount = tr.children.length;
    const newTr = document.createElement('tr');
    for (let i = 0; i < colsCount; i++) {
      const td = document.createElement('td');
      td.className = 'border border-[#D9CEB4] neo:border-2 neo:border-[#171717] px-2.5 py-1.5 sm:px-3 sm:py-2';
      td.innerHTML = 'Data Baru';
      newTr.appendChild(td);
    }

    if (above) {
      tr.parentNode?.insertBefore(newTr, tr);
    } else {
      tr.parentNode?.insertBefore(newTr, tr.nextSibling);
    }
    handleInput();
  };

  const handleAddColumn = (left = false) => {
    if (!activeTableInfo) return;
    const { table, cell } = activeTableInfo;
    const colIndex = Array.from(cell.parentNode?.children || []).indexOf(cell);
    if (colIndex < 0) return;

    const rows = Array.from(table.querySelectorAll('tr'));
    rows.forEach(tr => {
      const isHeader = tr.parentNode?.nodeName === 'THEAD' || tr.querySelector('th');
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.className = 'border border-[#D9CEB4] neo:border-2 neo:border-[#171717] px-2.5 py-1.5 sm:px-3 sm:py-2 font-bold';
      newCell.innerHTML = isHeader ? 'Kolom Baru' : 'Data Baru';

      const targetCell = tr.children[colIndex];
      if (targetCell) {
        if (left) {
          tr.insertBefore(newCell, targetCell);
        } else {
          tr.insertBefore(newCell, targetCell.nextSibling);
        }
      } else {
        tr.appendChild(newCell);
      }
    });
    handleInput();
  };

  const handleDeleteRow = () => {
    if (!activeTableInfo) return;
    const { cell } = activeTableInfo;
    const tr = cell.closest('tr');
    if (tr) {
      tr.remove();
      setActiveTableInfo(null);
      handleInput();
    }
  };

  const handleDeleteColumn = () => {
    if (!activeTableInfo) return;
    const { table, cell } = activeTableInfo;
    const colIndex = Array.from(cell.parentNode?.children || []).indexOf(cell);
    if (colIndex < 0) return;

    const rows = Array.from(table.querySelectorAll('tr'));
    rows.forEach(tr => {
      if (tr.children[colIndex]) {
        tr.children[colIndex].remove();
      }
    });
    setActiveTableInfo(null);
    handleInput();
  };

  const handleDeleteTable = () => {
    if (!activeTableInfo) return;
    const wrapper = activeTableInfo.table.closest('.overflow-x-auto') || activeTableInfo.table;
    wrapper.remove();
    setActiveTableInfo(null);
    handleInput();
  };

  const insertArabicBlock = () => {
    const arabicHtml = `<div class="my-4 p-4 bg-[#FAF7F0] neo:bg-[#FAF7F0] rounded-xl neo:rounded-md border border-[#E6DEC8] neo:border-2 neo:border-[#171717] text-right font-amiri text-xl text-[#182C25] neo:text-[#171717] leading-relaxed" dir="rtl">نَصٌّ عَرَبِيٌّ مُشَكَّلٌ هُنَا...</div><p><br></p>`;
    execCommand('insertHTML', arabicHtml);
  };

  const handleCopy = (e: React.ClipboardEvent) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const container = document.createElement('div');
    for (let i = 0; i < selection.rangeCount; i++) {
      container.appendChild(selection.getRangeAt(i).cloneContents());
    }

    const htmlContent = container.innerHTML;
    const plainText = selection.toString();

    if (htmlContent) {
      e.clipboardData.setData('text/html', htmlContent);
      e.clipboardData.setData('text/plain', plainText);
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const rawHtml = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : '';

    if (text && !/\s/.test(text.trim())) {
      const directUrl = normalizeHyperlinkUrl(text.trim());
      if (directUrl) {
        const htmlToInsert = convertPastedPlainTextToHtml(text.trim(), selectedText);
        document.execCommand('insertHTML', false, htmlToInsert);
        handleInput();
        return;
      }
    }

    if (rawHtml) {
      const cleanHtml = sanitizeAndLinkifyHtml(rawHtml);
      document.execCommand('insertHTML', false, cleanHtml);
    } else if (text) {
      const formatted = convertPastedPlainTextToHtml(text, selectedText);
      document.execCommand('insertHTML', false, formatted);
    }
    handleInput();
  };

  const activeBtnClass = 'bg-[#FFEFB3] text-[#013E37] border-[#D6AD52] font-bold neo:bg-[#F2D98A] neo:text-[#102C2B] neo:border-[#171717] neo:font-extrabold';
  const inactiveBtnClass = 'bg-[#FFFDF7] text-[#182C25] border-transparent hover:bg-[#FAF7F0] hover:border-[#E6DEC8] neo:text-[#171717] neo:hover:bg-white neo:hover:border-[#171717]';

  return (
    <div
      className={
        workspaceMode
          ? 'flex flex-col flex-1 min-h-0 bg-[#FFFDF7] transition-colors'
          : 'border border-[#E6DEC8] neo:border-2 neo:border-[#171717] rounded-xl neo:rounded-md overflow-hidden bg-[#FFFDF7] transition-colors shadow-sm neo:shadow-[4px_4px_0px_#171717]'
      }
    >
      {/* Inline Editor Error Banner */}
      {editorError && (
        <div className="px-3 py-2 bg-[#F04438] border-b border-[#D92D20] neo:border-b-2 neo:border-[#171717] text-white text-xs font-bold flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{editorError}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditorError(null)}
            className="p-0.5 hover:bg-black/15 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editor Main Toolbar */}
      <div
        data-testid="rich-text-editor-toolbar"
        className={
          workspaceMode
            ? 'px-3 sm:px-5 lg:px-6 py-1.5 bg-[#FAF7F0] neo:bg-[#FAF7F0] border-b border-[#E6DEC8] neo:border-[#171717]/15 flex flex-wrap items-center justify-start lg:justify-center gap-1 text-[#182C25] neo:text-[#171717] shrink-0'
            : 'p-2 bg-[#FAF7F0] neo:bg-[#F8F3E8] border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] flex flex-wrap items-center gap-1.5 text-[#182C25] neo:text-[#171717] shrink-0'
        }
      >
        {/* Font Selection Dropdown */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-[#E6DEC8] neo:border-r-2 neo:border-[#171717]/25">
          <Type className="w-3.5 h-3.5 text-[#013E37] neo:text-[#06251D] shrink-0 ml-1" />
          <select
            value={selectedFont}
            onChange={(e) => handleFontChange(e.target.value)}
            className="nb-input px-2 py-1 text-xs font-bold cursor-pointer max-w-[140px] sm:max-w-[165px] truncate"
            title="Pilih Jenis Font Tulisan"
          >
            {FONT_OPTIONS.map(font => (
              <option key={font.value} value={font.value}>{font.label}</option>
            ))}
          </select>
        </div>

        {/* Paragraph (Normal) & Headings (H1, H2, H3) */}
        <button
          type="button"
          data-testid="rte-format-p"
          onClick={() => applyBlockFormat('p')}
          className={`px-2 py-1 rounded-sm border text-xs font-extrabold transition flex items-center gap-1 cursor-pointer ${
            activeBlock === 'p' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Paragraf Normal (Kembalikan ke Teks Biasa)"
        >
          <Pilcrow className="w-3.5 h-3.5" />
          <span>Normal</span>
        </button>
        <button
          type="button"
          data-testid="rte-format-h1"
          onClick={() => applyBlockFormat('h1')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${
            activeBlock === 'h1' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 1 (Judul Utama)"
        >
          <Heading1 className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-format-h2"
          onClick={() => applyBlockFormat('h2')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${
            activeBlock === 'h2' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 2 (Subjudul)"
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-format-h3"
          onClick={() => applyBlockFormat('h3')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${
            activeBlock === 'h3' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 3 (Sub-subjudul)"
        >
          <Heading3 className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Inline formatting */}
        <button
          type="button"
          data-testid="rte-bold"
          onClick={() => execCommand('bold')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.bold ? activeBtnClass : inactiveBtnClass}`}
          title="Tebal (Bold)"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-italic"
          onClick={() => execCommand('italic')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.italic ? activeBtnClass : inactiveBtnClass}`}
          title="Miring (Italic)"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-underline"
          onClick={() => execCommand('underline')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.underline ? activeBtnClass : inactiveBtnClass}`}
          title="Garis Bawah (Underline)"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-strikethrough"
          onClick={() => execCommand('strikeThrough')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.strikeThrough ? activeBtnClass : inactiveBtnClass}`}
          title="Coretan (Strikethrough)"
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Alignment: Left, Center, Right, Justify */}
        <button
          type="button"
          data-testid="rte-align-left"
          onClick={() => applyAlignment('left')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeAlign === 'left' ? activeBtnClass : inactiveBtnClass}`}
          title="Rata Kiri"
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-align-center"
          onClick={() => applyAlignment('center')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeAlign === 'center' ? activeBtnClass : inactiveBtnClass}`}
          title="Rata Tengah"
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-align-right"
          onClick={() => applyAlignment('right')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeAlign === 'right' ? activeBtnClass : inactiveBtnClass}`}
          title="Rata Kanan"
        >
          <AlignRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-align-justify"
          onClick={() => applyAlignment('justify')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeAlign === 'justify' ? activeBtnClass : inactiveBtnClass}`}
          title="Rata Kiri-Kanan (Justify)"
        >
          <AlignJustify className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Lists & Quotes */}
        <button
          type="button"
          data-testid="rte-ul"
          onClick={() => execCommand('insertUnorderedList')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.ul ? activeBtnClass : inactiveBtnClass}`}
          title="Daftar Poin (Bullet List)"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-ol"
          onClick={() => execCommand('insertOrderedList')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${activeStates.ol ? activeBtnClass : inactiveBtnClass}`}
          title="Daftar Angka (Numbered List)"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="rte-blockquote"
          onClick={() => applyBlockFormat('blockquote')}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${
            activeBlock === 'blockquote' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Kutipan (Blockquote)"
        >
          <Quote className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Table Creation */}
        <button
          type="button"
          onClick={() => { saveSelection(); setShowTableModal(true); }}
          className={`px-2 py-1 rounded-sm border transition flex items-center gap-1 font-extrabold text-xs cursor-pointer ${inactiveBtnClass}`}
          title="Buat Tabel Baru"
        >
          <TableIcon className="w-4 h-4 text-[#013E37] neo:text-[#06251D]" />
          <span className="hidden sm:inline">Tabel</span>
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Media & Links */}
        <button
          type="button"
          data-testid="rte-insert-link"
          onClick={handleOpenLinkModal}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${
            activeLinkElement ? activeBtnClass : inactiveBtnClass
          }`}
          title="Sisipkan atau Edit Tautan (Hyperlink)"
        >
          <LinkIcon className="w-4 h-4" />
        </button>
        {activeLinkElement && (
          <button
            type="button"
            data-testid="rte-unlink"
            onClick={handleUnlink}
            className="p-1.5 bg-[#F04438] text-white border border-[#171717] rounded-sm transition cursor-pointer"
            title="Hapus Tautan (Unlink)"
          >
            <Unlink className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          data-testid="rte-insert-image"
          onClick={() => { saveSelection(); setShowImageModal(true); }}
          className={`p-1.5 rounded-sm border transition cursor-pointer ${inactiveBtnClass}`}
          title="Sisipkan Gambar"
        >
          <ImageIcon className="w-4 h-4 text-[#013E37] neo:text-[#06251D]" />
        </button>

        <div className="h-4 w-px bg-[#E6DEC8] neo:w-[2px] neo:bg-[#171717]/20 mx-0.5" />

        {/* Arabic Text Block Helper */}
        <button
          type="button"
          onClick={insertArabicBlock}
          className="px-2 py-1 bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] border border-[#123D32] neo:bg-[#06251D] neo:text-[#D9AC45] neo:border-[#171717] neo:hover:bg-[#0B3026] rounded-md neo:rounded-sm text-xs font-semibold neo:font-extrabold transition flex items-center gap-1 cursor-pointer"
          title="Sisipkan Blok Teks Bahasa Arab (RTL)"
        >
          <Languages className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">+ Teks Arab</span>
        </button>

        <button
          type="button"
          data-testid="rte-reset-format"
          onClick={() => {
            execCommand('removeFormat');
            applyBlockFormat('p');
          }}
          className="p-1.5 bg-[#F04438] text-white border border-[#D92D20] neo:border-[#171717] rounded-sm transition ml-auto cursor-pointer"
          title="Hapus Format & Kembalikan ke Paragraf Normal"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Contextual Active Hyperlink Action Bar */}
      {activeLinkElement && (
        <div className="px-3 py-1.5 bg-[#FAF7F0] neo:bg-[#F8F3E8] border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] flex flex-wrap items-center justify-between gap-2 text-xs text-[#182C25] neo:text-[#171717] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <LinkIcon className="w-3.5 h-3.5 text-[#013E37] neo:text-[#06251D] shrink-0" />
            <span className="font-bold neo:font-extrabold shrink-0">Tautan Aktif:</span>
            <a
              href={activeLinkElement.getAttribute('href') || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#013E37] neo:text-[#06251D] truncate max-w-xs sm:max-w-md inline-flex items-center gap-1 font-bold"
            >
              <span className="truncate">{activeLinkElement.getAttribute('href')}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenLinkModal}
              className="nb-btn nb-btn-secondary px-2 py-0.5 text-xs"
            >
              Edit URL
            </button>
            <button
              type="button"
              onClick={handleUnlink}
              className="nb-btn nb-btn-danger px-2 py-0.5 text-xs"
            >
              Hapus Tautan
            </button>
          </div>
        </div>
      )}

      {/* Contextual Table Controls Action Bar */}
      {activeTableInfo && (
        <div className="px-3 py-2 bg-[#FAF7F0] neo:bg-[#F8F3E8] border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] flex flex-wrap items-center gap-2 text-xs text-[#182C25] neo:text-[#171717] shrink-0">
          <span className="font-bold neo:font-extrabold flex items-center gap-1 mr-1">
            <TableIcon className="w-3.5 h-3.5 text-[#013E37] neo:text-[#06251D]" /> Pengeditan Tabel:
          </span>

          <button
            type="button"
            onClick={() => handleAddRow(true)}
            className="nb-btn nb-btn-secondary px-2 py-1 text-xs"
          >
            <Rows className="w-3 h-3" /> + Baris Atas
          </button>

          <button
            type="button"
            onClick={() => handleAddRow(false)}
            className="nb-btn nb-btn-secondary px-2 py-1 text-xs"
          >
            <Rows className="w-3 h-3" /> + Baris Bawah
          </button>

          <button
            type="button"
            onClick={() => handleAddColumn(true)}
            className="nb-btn nb-btn-secondary px-2 py-1 text-xs"
          >
            <Columns className="w-3 h-3" /> + Kolom Kiri
          </button>

          <button
            type="button"
            onClick={() => handleAddColumn(false)}
            className="nb-btn nb-btn-secondary px-2 py-1 text-xs"
          >
            <Columns className="w-3 h-3" /> + Kolom Kanan
          </button>

          <button
            type="button"
            onClick={handleDeleteRow}
            className="nb-btn nb-btn-danger px-2 py-1 text-xs"
          >
            Hapus Baris
          </button>

          <button
            type="button"
            onClick={handleDeleteColumn}
            className="nb-btn nb-btn-danger px-2 py-1 text-xs"
          >
            Hapus Kolom
          </button>

          <button
            type="button"
            onClick={handleDeleteTable}
            className="nb-btn nb-btn-danger px-2 py-1 text-xs ml-auto"
          >
            <Trash2 className="w-3 h-3" /> Hapus Tabel
          </button>
        </div>
      )}

      {/* Content Editable Body */}
      {workspaceMode ? (
        <div
          data-editor-scroll-container="true"
          data-testid="frameless-document-canvas"
          onClick={(e) => {
            if (e.target === e.currentTarget && editorRef.current) {
              editorRef.current.focus();
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#FFFDF7] cursor-text"
        >
          <div className="max-w-[74ch] mx-auto w-full px-5 sm:px-10 lg:px-12 pt-6 sm:pt-9 lg:pt-11 pb-24">
            {documentHeader && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="cursor-auto"
              >
                {documentHeader}
              </div>
            )}

            <div
              ref={editorRef}
              contentEditable
              data-testid="rich-text-editor-body"
              onInput={handleInput}
              onBlur={handleInput}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              onMouseDown={() => {
                isMouseDownInsideEditorRef.current = true;
              }}
              onMouseUp={() => {
                isMouseDownInsideEditorRef.current = false;
                updateFloatingToolbar();
              }}
              onDoubleClick={() => {
                isMouseDownInsideEditorRef.current = false;
                setTimeout(updateFloatingToolbar, 10);
              }}
              onCopy={handleCopy}
              onPaste={handlePaste}
              style={{ minHeight }}
              className="w-full bg-transparent border-0 shadow-none focus:outline-hidden text-[15.5px] sm:text-[17px] text-[#182C25] neo:text-[#1C1E1D] leading-[1.82] prose max-w-none rich-editor-content"
              data-placeholder={placeholder}
            />
          </div>
        </div>
      ) : (
        <div
          ref={editorRef}
          contentEditable
          data-testid="rich-text-editor-body"
          onInput={handleInput}
          onBlur={handleInput}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onMouseDown={() => {
            isMouseDownInsideEditorRef.current = true;
          }}
          onMouseUp={() => {
            isMouseDownInsideEditorRef.current = false;
            updateFloatingToolbar();
          }}
          onDoubleClick={() => {
            isMouseDownInsideEditorRef.current = false;
            setTimeout(updateFloatingToolbar, 10);
          }}
          onCopy={handleCopy}
          onPaste={handlePaste}
          style={{ minHeight }}
          className="p-4 focus:outline-hidden text-sm sm:text-base text-[#182C25] neo:text-[#171717] leading-relaxed max-w-none prose rich-editor-content"
          data-placeholder={placeholder}
        />
      )}

      {/* Floating Contextual Toolbar */}
      <FloatingContextualToolbar
        visible={floatingToolbarVisible}
        position={floatingToolbarPosition}
        activeStates={activeStates}
        activeBlock={activeBlock}
        activeAlign={activeAlign}
        activeLinkElement={activeLinkElement}
        onApplyBlockFormat={(fmt) => {
          applyBlockFormat(fmt);
          setTimeout(updateFloatingToolbar, 10);
        }}
        onExecCommand={(cmd, val) => {
          execCommand(cmd, val);
          setTimeout(updateFloatingToolbar, 10);
        }}
        onApplyAlignment={(aln) => {
          applyAlignment(aln);
          setTimeout(updateFloatingToolbar, 10);
        }}
        onOpenLinkModal={handleOpenLinkModal}
        onUnlink={() => {
          handleUnlink();
          setTimeout(updateFloatingToolbar, 10);
        }}
        onOpenImageModal={() => {
          saveSelection();
          setShowImageModal(true);
        }}
        onOpenTableModal={() => {
          saveSelection();
          setShowTableModal(true);
        }}
        onInsertArabicBlock={() => {
          insertArabicBlock();
          setTimeout(updateFloatingToolbar, 10);
        }}
        onUndo={() => {
          execCommand('undo');
          setTimeout(updateFloatingToolbar, 10);
        }}
        onResetFormat={() => {
          execCommand('removeFormat');
          applyBlockFormat('p');
          setTimeout(updateFloatingToolbar, 10);
        }}
        selectedFont={selectedFont}
        onFontChange={(font) => {
          handleFontChange(font);
          setTimeout(updateFloatingToolbar, 10);
        }}
        fontOptions={FONT_OPTIONS}
        toolbarRef={floatingToolbarRef}
        onMarkSection={qaSectionMode ? markSelectionAs : undefined}
      />

      {/* Table Creation Modal */}
      {showTableModal && (
        <div className="fixed inset-0 z-70 bg-[#0B2E28]/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="nb-card bg-[#FFFDF7] p-6 w-full max-w-md space-y-5">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-3">
              <h4 className="font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] text-base flex items-center gap-2">
                <TableIcon className="w-5 h-5 text-[#013E37] neo:text-[#06251D]" />
                <span>Buat Tabel Baru</span>
              </h4>
              <button type="button" onClick={() => setShowTableModal(false)} className="nb-btn nb-btn-secondary p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                    Jumlah Baris
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tableRows}
                    onChange={(e) => setTableRows(Number(e.target.value) || 1)}
                    className="nb-input w-full px-3.5 py-2.5 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                    Jumlah Kolom
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={tableCols}
                    onChange={(e) => setTableCols(Number(e.target.value) || 1)}
                    className="nb-input w-full px-3.5 py-2.5 text-xs font-semibold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={tableHeader}
                  onChange={(e) => setTableHeader(e.target.checked)}
                  className="w-4 h-4 accent-[#013E37] neo:accent-[#06251D] rounded"
                />
                <span className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717]">
                  Gunakan Baris Judul Header (Thead)
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717]/20">
              <button
                type="button"
                onClick={() => setShowTableModal(false)}
                className="nb-btn nb-btn-secondary px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleInsertTable}
                className="nb-btn nb-btn-primary px-5 py-2 text-xs"
              >
                Sisipkan Tabel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-70 bg-[#0B2E28]/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="nb-card bg-[#FFFDF7] p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-3">
              <h4 className="font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] text-base flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-[#013E37] neo:text-[#06251D]" />
                <span>Sisipkan Tautan (Hyperlink)</span>
              </h4>
              <button type="button" onClick={() => setShowLinkModal(false)} className="nb-btn nb-btn-secondary p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {linkModalError && (
              <div className="p-3 rounded-lg neo:rounded-md bg-[#F04438] border border-[#D92D20] neo:border-2 neo:border-[#171717] text-white text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{linkModalError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                  Teks Tautan (Opsional)
                </label>
                <input
                  type="text"
                  data-testid="rte-link-text-input"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Contoh: Kunjungi Referensi Kitab"
                  className="nb-input w-full px-3.5 py-2.5 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                  Alamat URL Tautan *
                </label>
                <input
                  type="url"
                  data-testid="rte-link-url-input"
                  value={linkUrl}
                  onChange={(e) => {
                    setLinkUrl(e.target.value);
                    if (linkModalError) setLinkModalError(null);
                  }}
                  placeholder="https://darswithosama.com"
                  className="nb-input w-full px-3.5 py-2.5 text-xs"
                />
                <p className="text-[11px] text-[#5C6358] neo:text-[#171717]/70 mt-1">
                  Tips: Anda juga dapat langsung menempelkan (paste) URL ke dalam editor untuk membuatnya menjadi hyperlink otomatis.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717]/20">
              <button
                type="button"
                onClick={() => setShowLinkModal(false)}
                className="nb-btn nb-btn-secondary px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="rte-link-submit-btn"
                onClick={handleInsertLink}
                className="nb-btn nb-btn-primary px-4 py-2 text-xs"
              >
                Terapkan Tautan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Modal */}
      {showImageModal && (
        <div className="fixed inset-0 z-70 bg-[#0B2E28]/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="nb-card bg-[#FFFDF7] p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] neo:border-b-2 neo:border-[#171717] pb-3">
              <h4 className="font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] text-base">Sisipkan Gambar dalam Konten</h4>
              <button type="button" onClick={() => setShowImageModal(false)} className="nb-btn nb-btn-secondary p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                  Unggah dari Perangkat:
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="w-full text-xs text-[#182C25] neo:text-[#171717] file:mr-4 file:py-2 file:px-4 file:rounded-lg neo:file:rounded-md file:border file:border-[#123D32] neo:file:border-2 neo:file:border-[#171717] file:text-xs file:font-bold neo:file:font-extrabold file:bg-[#013E37] file:text-[#FFFDF7] neo:file:bg-[#D9AC45] neo:file:text-[#171717] cursor-pointer"
                />
                {uploadingImage && (
                  <div className="mt-2 space-y-1">
                    <p className="text-[10px] font-bold text-[#013E37] neo:text-[#06251D]">Mengunggah gambar... {uploadProgress}%</p>
                    <div className="w-full h-2 bg-[#FAF7F0] neo:bg-white border border-[#D9CEB4] neo:border-[#171717] rounded-sm overflow-hidden">
                      <div className="h-full bg-[#013E37] neo:bg-[#D9AC45] transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div className="text-center text-xs text-[#5C6358] neo:text-[#171717]/60 font-bold neo:font-extrabold uppercase">atau</div>

              <div>
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                  Atau Masukkan Tautan / URL Gambar:
                </label>
                <input
                  type="url"
                  data-testid="rte-image-url-input"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/... atau https://images.unsplash.com/..."
                  className="nb-input w-full px-3.5 py-2.5 text-xs font-medium"
                />
                <p className="text-[11px] text-[#5C6358] neo:text-[#171717]/70 mt-1">
                  Mendukung tautan Google Drive publik, URL hosting gambar eksternal, atau unggahan berkas.
                </p>
                {imageUrl && isGoogleDriveUrl(imageUrl) && (
                  <div className="mt-2 p-2.5 rounded-lg neo:rounded-md bg-[#FAF7F0] neo:bg-[#FAF7F0] border border-[#D6AD52] neo:border-2 neo:border-[#123D32] text-xs space-y-1 animate-fade-in">
                    <div className="flex items-center gap-1.5 font-bold text-[#013E37] neo:text-[#123D32]">
                      <span>✓ Tautan Google Drive Terdeteksi</span>
                      {extractGoogleDriveFileId(imageUrl) && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#D9CEB4] neo:border-[#171717]">
                          ID: {extractGoogleDriveFileId(imageUrl)}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#5C6358] neo:text-[#525855] leading-tight">
                      Sistem akan mengonversi URL preview Drive menjadi sumber gambar berkualitas tinggi secara otomatis. Pastikan setelan berbagi di Google Drive telah diatur ke: <strong>&quot;Siapa saja yang memiliki link&quot;</strong>.
                    </p>
                    {extractGoogleDriveFileId(imageUrl) && (
                      <div className="pt-1">
                        <a
                          href={getGoogleDriveViewerUrl(imageUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#013E37] neo:text-[#123D32] underline hover:opacity-80"
                        >
                          Buka berkas di Google Drive ↗
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-bold neo:font-extrabold text-[#182C25] neo:text-[#171717] block mb-1">
                  Keterangan Gambar (Caption):
                </label>
                <input
                  type="text"
                  data-testid="rte-image-caption-input"
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  placeholder="Deskripsi singkat gambar..."
                  className="nb-input w-full px-3.5 py-2.5 text-xs"
                />
              </div>

              {imageUrl && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#5C6358] neo:text-[#171717]/80 block">
                    Pratinjau Tampilan Gambar:
                  </span>
                  <div className="aspect-video w-full rounded-xl neo:rounded-md bg-[#FAF7F0] neo:bg-white overflow-hidden border border-[#E6DEC8] neo:border-2 neo:border-[#171717] relative">
                    <ResilientGoogleDriveImage
                      src={imageUrl}
                      alt={imageCaption || 'Pratinjau Gambar'}
                      aspectRatioClass="aspect-video"
                      imageClassName="w-full h-full object-cover"
                      isAdmin={true}
                      showAdminDiagnostic={true}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6DEC8] neo:border-t-2 neo:border-[#171717]/20">
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="nb-btn nb-btn-secondary px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="rte-image-submit-btn"
                onClick={handleInsertImage}
                disabled={!imageUrl}
                className="nb-btn nb-btn-primary px-4 py-2 text-xs disabled:opacity-50"
              >
                Sisipkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

RichTextEditor.displayName = 'RichTextEditor';
