import React from 'react';
import { createPortal } from 'react-dom';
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
  Image as ImageIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  RotateCcw,
  Languages,
  Table as TableIcon
} from 'lucide-react';
import { BlockFormatOption, TextAlignOption } from '../../utils/richTextHelper';

export interface FloatingContextualToolbarProps {
  visible: boolean;
  position: {
    top: number;
    left: number;
    placement: 'top' | 'bottom';
  };
  activeStates: Record<string, boolean>;
  activeBlock: BlockFormatOption;
  activeAlign: TextAlignOption;
  activeLinkElement: HTMLAnchorElement | null;
  onApplyBlockFormat: (format: BlockFormatOption) => void;
  onExecCommand: (command: string, value?: string) => void;
  onApplyAlignment: (align: TextAlignOption) => void;
  onOpenLinkModal: () => void;
  onUnlink: () => void;
  onOpenImageModal: () => void;
  onOpenTableModal: () => void;
  onInsertArabicBlock: () => void;
  onUndo: () => void;
  onResetFormat: () => void;
  selectedFont?: string;
  onFontChange?: (font: string) => void;
  fontOptions?: Array<{ label: string; value: string }>;
  toolbarRef?: React.RefObject<HTMLDivElement | null>;
  onMarkSection?: (type: 'ringkas' | 'mendetail') => void;
}

export const FloatingContextualToolbar: React.FC<FloatingContextualToolbarProps> = ({
  visible,
  position,
  activeStates,
  activeBlock,
  activeAlign,
  activeLinkElement,
  onApplyBlockFormat,
  onExecCommand,
  onApplyAlignment,
  onOpenLinkModal,
  onUnlink,
  onOpenImageModal,
  onOpenTableModal,
  onInsertArabicBlock,
  onUndo,
  onResetFormat,
  selectedFont,
  onFontChange,
  fontOptions,
  toolbarRef,
  onMarkSection
}) => {
  if (typeof document === 'undefined' || !document.body) return null;

  const activeBtnClass = 'bg-[#FFEFB3] text-[#013E37] border-[#D6AD52] neo:bg-[#F2D98A] neo:text-[#102C2B] neo:border-[#171717] font-extrabold shadow-2xs';
  const inactiveBtnClass = 'bg-[#FFFDF7] text-[#182C25] neo:text-[#171717] border-transparent hover:border-[#E6DEC8] hover:bg-[#FAF7F0] neo:hover:bg-white neo:hover:border-[#171717]';

  // Prevent mousedown from blurring contentEditable and collapsing selection
  const handleToolbarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const toolbarNode = (
    <div
      ref={toolbarRef as any}
      data-testid="floating-contextual-toolbar"
      role="toolbar"
      aria-label="Floating Formatting Toolbar"
      onMouseDown={handleToolbarMouseDown}
      style={{
        position: 'fixed',
        top: `${position.top}px`,
        left: `${position.left}px`,
        zIndex: 99999,
        visibility: visible ? 'visible' : 'hidden',
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
        transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, -3px, 0) scale(0.98)',
        transition: 'opacity 0.1s ease, transform 0.1s ease'
      }}
      className="bg-[#FFFDF7] neo:bg-[#FAF7F0] border border-[#E6DEC8] neo:border-2 neo:border-[#171717] shadow-lg neo:shadow-[4px_4px_0px_#171717] rounded-lg neo:rounded-md p-1 sm:p-1.5 flex items-center gap-1 max-w-[calc(100vw-20px)] overflow-x-auto select-none text-[#182C25] neo:text-[#171717]"
    >
      {/* 0. Font Family Selector */}
      {fontOptions && fontOptions.length > 0 && onFontChange && (
        <div className="flex items-center gap-1 shrink-0 border-r border-[#E6DEC8] neo:border-[#171717]/20 pr-1 mr-0.5">
          <select
            data-testid="floating-rte-font"
            onMouseDown={handleToolbarMouseDown}
            value={selectedFont || 'Plus Jakarta Sans'}
            onChange={(e) => onFontChange(e.target.value)}
            className="px-1.5 py-1 text-[11px] font-bold rounded neo:rounded-xs bg-white text-[#182C25] neo:text-[#171717] border border-[#E6DEC8] neo:border-[#171717] cursor-pointer max-w-[125px] sm:max-w-[145px] truncate"
            title="Pilih Jenis Font"
          >
            {fontOptions.map((f) => (
              <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                {f.label.split(' ')[0]} {f.label.includes('(') ? f.label.slice(f.label.indexOf('(')) : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 1. Block Formatting (P, H1, H2, H3, Blockquote) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-p"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyBlockFormat('p')}
          className={`px-1.5 py-1 rounded neo:rounded-xs border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
            activeBlock === 'p' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Paragraf Normal (P)"
        >
          <Pilcrow className="w-3.5 h-3.5" />
          <span className="text-[11px] font-extrabold hidden sm:inline">Normal</span>
        </button>

        <button
          type="button"
          data-testid="floating-rte-h1"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyBlockFormat('h1')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeBlock === 'h1' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 1 (Judul Utama)"
        >
          <Heading1 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-h2"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyBlockFormat('h2')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeBlock === 'h2' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 2 (Subjudul)"
        >
          <Heading2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-h3"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyBlockFormat('h3')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeBlock === 'h3' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Heading 3 (Sub-subjudul)"
        >
          <Heading3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-blockquote"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyBlockFormat('blockquote')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeBlock === 'blockquote' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Kutipan (Blockquote)"
        >
          <Quote className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>

      <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />

      {/* 2. Inline Text Style (Bold, Italic, Underline, Strikethrough) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-bold"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('bold')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.bold ? activeBtnClass : inactiveBtnClass
          }`}
          title="Tebal (Bold)"
        >
          <Bold className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-italic"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('italic')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.italic ? activeBtnClass : inactiveBtnClass
          }`}
          title="Miring (Italic)"
        >
          <Italic className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-underline"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('underline')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.underline ? activeBtnClass : inactiveBtnClass
          }`}
          title="Garis Bawah (Underline)"
        >
          <Underline className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-strikethrough"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('strikeThrough')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.strikeThrough ? activeBtnClass : inactiveBtnClass
          }`}
          title="Coretan (Strikethrough)"
        >
          <Strikethrough className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>

      <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />

      {/* 3. Text Alignment (Left, Center, Right, Justify) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-align-left"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyAlignment('left')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeAlign === 'left' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Rata Kiri"
        >
          <AlignLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-align-center"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyAlignment('center')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeAlign === 'center' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Rata Tengah"
        >
          <AlignCenter className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-align-right"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyAlignment('right')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeAlign === 'right' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Rata Kanan"
        >
          <AlignRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-align-justify"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onApplyAlignment('justify')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeAlign === 'justify' ? activeBtnClass : inactiveBtnClass
          }`}
          title="Rata Kiri-Kanan (Justify)"
        >
          <AlignJustify className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>

      <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />

      {/* 4. Lists (Bullet, Numbered) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-ul"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('insertUnorderedList')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.ul ? activeBtnClass : inactiveBtnClass
          }`}
          title="Daftar Poin (Bullet List)"
        >
          <List className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-ol"
          onMouseDown={handleToolbarMouseDown}
          onClick={() => onExecCommand('insertOrderedList')}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeStates.ol ? activeBtnClass : inactiveBtnClass
          }`}
          title="Daftar Angka (Numbered List)"
        >
          <ListOrdered className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>

      <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />

      {/* 5. Hyperlink, Image & Table Insert */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-link"
          onMouseDown={handleToolbarMouseDown}
          onClick={onOpenLinkModal}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${
            activeLinkElement ? activeBtnClass : inactiveBtnClass
          }`}
          title="Sisipkan atau Edit Tautan (Hyperlink)"
        >
          <LinkIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        {activeLinkElement && (
          <button
            type="button"
            data-testid="floating-rte-unlink"
            onMouseDown={handleToolbarMouseDown}
            onClick={onUnlink}
            className="p-1 sm:p-1.5 bg-rose-600 neo:bg-[#F04438] text-white border border-rose-700 neo:border-[#171717] rounded neo:rounded-xs transition cursor-pointer"
            title="Hapus Tautan (Unlink)"
          >
            <Unlink className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        )}

        <button
          type="button"
          data-testid="floating-rte-image"
          onMouseDown={handleToolbarMouseDown}
          onClick={onOpenImageModal}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${inactiveBtnClass}`}
          title="Sisipkan Gambar"
        >
          <ImageIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#013E37] neo:text-[#06251D]" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-table"
          onMouseDown={handleToolbarMouseDown}
          onClick={onOpenTableModal}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${inactiveBtnClass}`}
          title="Buat Tabel Baru"
        >
          <TableIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#013E37] neo:text-[#06251D]" />
        </button>
      </div>

      <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />

      {/* 6. Arabic block helper, Undo, and Reset format */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          data-testid="floating-rte-arabic"
          onMouseDown={handleToolbarMouseDown}
          onClick={onInsertArabicBlock}
          className="px-1.5 py-1 bg-[#013E37] text-[#FFFDF7] border border-[#123D32] hover:bg-[#123D32] neo:bg-[#06251D] neo:text-[#D9AC45] neo:border-[#171717] neo:hover:bg-[#0B3026] rounded neo:rounded-xs text-xs font-extrabold transition flex items-center gap-1 cursor-pointer"
          title="Sisipkan Blok Teks Bahasa Arab (RTL)"
        >
          <Languages className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-[11px]">+ Arab</span>
        </button>

        <button
          type="button"
          data-testid="floating-rte-undo"
          onMouseDown={handleToolbarMouseDown}
          onClick={onUndo}
          className={`p-1 sm:p-1.5 rounded neo:rounded-xs border transition cursor-pointer ${inactiveBtnClass}`}
          title="Batalkan (Undo)"
        >
          <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="floating-rte-reset-format"
          onMouseDown={handleToolbarMouseDown}
          onClick={onResetFormat}
          className="p-1 sm:p-1.5 bg-rose-600 neo:bg-[#F04438] text-white border border-rose-700 neo:border-[#171717] rounded neo:rounded-xs transition cursor-pointer"
          title="Hapus Format (Kembalikan ke Normal)"
        >
          <span className="text-[11px] font-black px-0.5">Tx</span>
        </button>
      </div>

      {/* 7. Quick QA Section Designation if enabled */}
      {onMarkSection && (
        <>
          <div className="h-4 w-[1.5px] bg-[#E6DEC8] neo:bg-[#171717]/25 mx-0.5 shrink-0" />
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="floating-mark-ringkas"
              onMouseDown={handleToolbarMouseDown}
              onClick={() => onMarkSection('ringkas')}
              className="px-2 py-1 bg-[#013E37] hover:bg-[#123D32] text-[#FFFDF7] border border-[#123D32] neo:bg-[#123D32] neo:hover:bg-[#1a4f41] neo:text-[#D6AD52] neo:border-[#171717] rounded neo:rounded-xs text-[11px] font-extrabold transition flex items-center gap-1 cursor-pointer shadow-2xs"
              title="Tandai seleksi sebagai Jawaban Ringkas"
            >
              <span>📌 Ringkas</span>
            </button>
            <button
              type="button"
              data-testid="floating-mark-mendetail"
              onMouseDown={handleToolbarMouseDown}
              onClick={() => onMarkSection('mendetail')}
              className="px-2 py-1 bg-[#FFEFB3] hover:bg-[#f7e29a] text-[#013E37] border border-[#D6AD52] neo:bg-[#D6AD52] neo:hover:bg-[#e2bb63] neo:text-[#171717] neo:border-[#171717] rounded neo:rounded-xs text-[11px] font-extrabold transition flex items-center gap-1 cursor-pointer shadow-2xs"
              title="Tandai seleksi sebagai Jawaban Mendetail"
            >
              <span>📌 Mendetail</span>
            </button>
          </div>
        </>
      )}
    </div>
  );

  return createPortal(toolbarNode, document.body);
};
