import DOMPurify from 'dompurify';
import { Bold, Code2, Download, Eye, FileUp, Heading2, Italic, Link2, List, ListOrdered, PanelLeftClose, Quote, Strikethrough, Table2 } from 'lucide-react';
import { marked } from 'marked';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import CopyButton from '../../components/CopyButton';
import ToolShell from '../../components/ToolShell';
import { downloadBlob } from '../../lib/browser';
import { getTextStats, stripMarkdown } from '../../lib/textStats';

const sample = `# 四次元口袋\n\n把想法寫在左邊，**排好的文章**會出現在右邊。\n\n## 一份簡短清單\n\n- 支援 *斜體*、**粗體**與~~刪除線~~\n- 支援 [連結](https://www.wenxuanxu.uk/)、引用與程式碼\n- 草稿自動保存在此裝置\n\n> 學而不思則罔，思而不學則殆。\n\n| 功能 | 狀態 |\n| --- | --- |\n| 即時預覽 | 已備妥 |\n| HTML 匯出 | 已備妥 |`;

type Format = 'bold' | 'italic' | 'strike' | 'heading' | 'quote' | 'code' | 'link' | 'list' | 'ordered' | 'table';

export default function MarkdownEditor() {
  const [markdown, setMarkdown] = useState(() => localStorage.getItem('yojigen-markdown') ?? sample);
  const [view, setView] = useState<'split' | 'edit' | 'preview'>('split');
  const [previewTheme, setPreviewTheme] = useState<'scholarly' | 'clean'>('scholarly');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const deferredMarkdown = useDeferredValue(markdown);
  const rendered = useMemo(() => DOMPurify.sanitize(marked.parse(deferredMarkdown, { gfm: true }) as string), [deferredMarkdown]);
  const stats = useMemo(() => getTextStats(stripMarkdown(markdown)), [markdown]);

  useEffect(() => localStorage.setItem('yojigen-markdown', markdown), [markdown]);

  const applyFormat = (format: Format) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = markdown.slice(start, end) || '文字';
    let replacement = selected;
    let cursorOffset = 0;
    if (format === 'bold') replacement = `**${selected}**`;
    if (format === 'italic') replacement = `*${selected}*`;
    if (format === 'strike') replacement = `~~${selected}~~`;
    if (format === 'heading') { replacement = `## ${selected}`; cursorOffset = 3; }
    if (format === 'quote') { replacement = `> ${selected}`; cursorOffset = 2; }
    if (format === 'code') replacement = selected.includes('\n') ? `\`\`\`\n${selected}\n\`\`\`` : `\`${selected}\``;
    if (format === 'link') replacement = `[${selected}](https://)`;
    if (format === 'list') { replacement = selected.split('\n').map((line) => `- ${line}`).join('\n'); cursorOffset = 2; }
    if (format === 'ordered') { replacement = selected.split('\n').map((line, index) => `${index + 1}. ${line}`).join('\n'); cursorOffset = 3; }
    if (format === 'table') replacement = '| 標題一 | 標題二 |\n| --- | --- |\n| 內容 | 內容 |';
    const next = `${markdown.slice(0, start)}${replacement}${markdown.slice(end)}`;
    setMarkdown(next);
    requestAnimationFrame(() => {
      textarea.focus();
      if (format === 'link') {
        const urlStart = start + selected.length + 3;
        textarea.setSelectionRange(urlStart, urlStart + 8);
      } else if (['bold', 'italic', 'strike', 'code'].includes(format)) {
        const offset = format === 'bold' || format === 'strike' ? 2 : 1;
        textarea.setSelectionRange(start + offset, start + offset + selected.length);
      } else {
        textarea.setSelectionRange(start + cursorOffset, start + cursorOffset + selected.length);
      }
    });
  };

  const exportHtml = () => {
    const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Markdown Export</title><style>body{max-width:760px;margin:48px auto;padding:0 24px;color:#24211b;font:18px/1.8 Georgia,'Songti TC',serif}h1,h2,h3{line-height:1.25}blockquote{margin-left:0;padding-left:20px;border-left:3px solid #a87a13;color:#665f53}pre{padding:16px;background:#f3eee4;overflow:auto}code{font-family:monospace}table{border-collapse:collapse;width:100%}th,td{padding:8px 12px;border:1px solid #ccc;text-align:left}img{max-width:100%}</style></head><body>${rendered}</body></html>`;
    downloadBlob(html, 'yojigen-document.html', 'text/html;charset=utf-8');
  };

  const toolbar: Array<{ action: Format; label: string; icon: typeof Bold }> = [
    { action: 'heading', label: '二級標題', icon: Heading2 }, { action: 'bold', label: '粗體', icon: Bold },
    { action: 'italic', label: '斜體', icon: Italic }, { action: 'strike', label: '刪除線', icon: Strikethrough },
    { action: 'quote', label: '引用', icon: Quote }, { action: 'code', label: '程式碼', icon: Code2 },
    { action: 'link', label: '連結', icon: Link2 }, { action: 'list', label: '無序清單', icon: List },
    { action: 'ordered', label: '有序清單', icon: ListOrdered }, { action: 'table', label: '表格', icon: Table2 },
  ];

  return (
    <ToolShell id="markdown" wide>
      <section className="markdown-studio">
        <div className="markdown-menubar">
          <div className="markdown-toolbar" role="toolbar" aria-label="Markdown 排版">
            {toolbar.map(({ action, label, icon: Icon }) => <button key={action} type="button" title={label} aria-label={label} onClick={() => applyFormat(action)}><Icon size={17} /></button>)}
          </div>
          <div className="markdown-file-actions"><input ref={fileRef} className="visually-hidden" type="file" accept=".md,.markdown,.txt,text/plain,text/markdown" onChange={(event) => { const file = event.target.files?.[0]; if (file) void file.text().then(setMarkdown); event.target.value = ''; }} /><button type="button" onClick={() => fileRef.current?.click()}><FileUp size={15} /> 匯入</button><button type="button" onClick={() => downloadBlob(markdown, 'yojigen-document.md', 'text/markdown;charset=utf-8')}><Download size={15} /> MD</button><button type="button" onClick={exportHtml}><Download size={15} /> HTML</button></div>
        </div>
        <div className="markdown-viewbar"><div role="group" aria-label="編輯器檢視"><button className={view === 'edit' ? 'is-active' : ''} type="button" onClick={() => setView('edit')}><PanelLeftClose size={14} /> 編輯</button><button className={view === 'split' ? 'is-active' : ''} type="button" onClick={() => setView('split')}>雙欄</button><button className={view === 'preview' ? 'is-active' : ''} type="button" onClick={() => setView('preview')}><Eye size={14} /> 預覽</button></div><select aria-label="預覽樣式" value={previewTheme} onChange={(event) => setPreviewTheme(event.target.value as 'scholarly' | 'clean')}><option value="scholarly">學術襯線</option><option value="clean">簡明黑體</option></select></div>
        <div className={`markdown-panes markdown-panes--${view}`}>
          {view !== 'preview' && <div className="markdown-input-pane"><div className="pane-heading"><span>MARKDOWN</span><small>自動保存</small></div><textarea ref={textareaRef} value={markdown} onChange={(event) => setMarkdown(event.target.value)} spellCheck={false} aria-label="Markdown 編輯區" /></div>}
          {view !== 'edit' && <div className="markdown-preview-pane"><div className="pane-heading"><span>預覽</span><CopyButton text={rendered} label="複製 HTML" /></div><article className={`markdown-preview markdown-preview--${previewTheme}`} dangerouslySetInnerHTML={{ __html: rendered }} /></div>}
        </div>
        <footer className="markdown-status"><span>{stats.totalWords} 字／詞 · {stats.charactersNoSpaces} 字元</span><span>草稿僅保存於目前瀏覽器</span></footer>
      </section>
    </ToolShell>
  );
}
