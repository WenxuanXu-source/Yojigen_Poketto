import { ArrowDown, ArrowUp, Download, FilePlus2, FileText, LockKeyhole, Trash2, X } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { useRef, useState } from 'react';
import ToolShell from '../../components/ToolShell';
import { downloadBlob, formatBytes } from '../../lib/browser';

interface PdfItem {
  id: string;
  file: File;
  pageCount: number;
}

export default function PdfMerger() {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [merging, setMerging] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: File[]) => {
    const pdfs = files.filter((file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
    if (!pdfs.length) {
      setMessage('請選擇 PDF 檔案。');
      return;
    }
    setLoading(true);
    setMessage('');
    const added: PdfItem[] = [];
    const rejected: string[] = [];
    for (const file of pdfs) {
      try {
        const document = await PDFDocument.load(await file.arrayBuffer());
        added.push({ id: crypto.randomUUID(), file, pageCount: document.getPageCount() });
      } catch {
        rejected.push(file.name);
      }
    }
    setItems((current) => [...current, ...added]);
    if (rejected.length) setMessage(`無法讀取：${rejected.join('、')}。檔案可能已加密或損毀。`);
    setLoading(false);
  };

  const move = (index: number, direction: -1 | 1) => {
    setItems((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + direction, 0, item);
      return next;
    });
  };

  const merge = async () => {
    setMerging(true);
    setMessage('');
    try {
      const merged = await PDFDocument.create();
      for (const item of items) {
        const source = await PDFDocument.load(await item.file.arrayBuffer());
        const pages = await merged.copyPages(source, source.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
      }
      merged.setProducer("Wenxuan Xu's Yojigen Poketto");
      merged.setCreationDate(new Date());
      const bytes = await merged.save();
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `yojigen-merged-${new Date().toISOString().slice(0, 10)}.pdf`, 'application/pdf');
      setMessage(`已合併 ${items.length} 份文件，共 ${merged.getPageCount()} 頁。`);
    } catch {
      setMessage('合併未完成。請確認所有 PDF 均未加密，且檔案沒有損毀。');
    } finally {
      setMerging(false);
    }
  };

  const totalPages = items.reduce((sum, item) => sum + item.pageCount, 0);
  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <ToolShell id="pdf">
      <section className="workspace-panel">
        <div className={`drop-zone ${dragging ? 'is-dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(Array.from(event.dataTransfer.files)); }}>
          <FilePlus2 size={32} strokeWidth={1.2} />
          <h2>{loading ? '正在讀取文件……' : '把 PDF 放在這裡'}</h2>
          <p>可一次選擇多份文件，之後再調整順序。</p>
          <button className="button button--primary" type="button" disabled={loading} onClick={() => inputRef.current?.click()}>選擇 PDF 檔案</button>
          <input ref={inputRef} className="visually-hidden" type="file" accept="application/pdf,.pdf" multiple onChange={(event) => { void addFiles(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
          <span className="drop-zone__privacy"><LockKeyhole size={13} /> 不會上傳至伺服器</span>
        </div>
        {items.length > 0 && <div className="file-list">
          <div className="file-list__summary"><span>{items.length} 份文件 · {totalPages} 頁 · {formatBytes(totalBytes)}</span><button className="icon-text-button" type="button" onClick={() => { setItems([]); setMessage(''); }}><Trash2 size={14} /> 全部移除</button></div>
          {items.map((item, index) => <div className="file-row" key={item.id}>
            <span className="file-row__index">{String(index + 1).padStart(2, '0')}</span><FileText size={22} strokeWidth={1.3} />
            <div className="file-row__name"><strong>{item.file.name}</strong><small>{item.pageCount} 頁 · {formatBytes(item.file.size)}</small></div>
            <div className="file-row__actions"><button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`上移 ${item.file.name}`}><ArrowUp size={16} /></button><button type="button" onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label={`下移 ${item.file.name}`}><ArrowDown size={16} /></button><button type="button" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} aria-label={`移除 ${item.file.name}`}><X size={16} /></button></div>
          </div>)}
          <div className="file-list__footer"><button className="button button--quiet" type="button" onClick={() => inputRef.current?.click()}><FilePlus2 size={15} /> 新增文件</button><button className="button button--primary" type="button" disabled={items.length < 2 || merging} onClick={() => void merge()}><Download size={15} /> {merging ? '正在合併……' : '合併並下載'}</button></div>
        </div>}
        {message && <p className="status-message" role="status">{message}</p>}
      </section>
      <aside className="tool-note"><strong>使用方式</strong><p>至少加入兩份 PDF，利用箭頭調整先後次序，再按「合併並下載」。加密 PDF 須先解除密碼保護。</p></aside>
    </ToolShell>
  );
}
