import { Eraser } from 'lucide-react';
import { useMemo, useState } from 'react';
import CopyButton from '../../components/CopyButton';
import ToolShell from '../../components/ToolShell';
import { getTextStats, stripMarkdown } from '../../lib/textStats';

export default function WordCounter() {
  const [text, setText] = useState('');
  const [ignoreMarkdown, setIgnoreMarkdown] = useState(false);
  const stats = useMemo(() => getTextStats(ignoreMarkdown ? stripMarkdown(text) : text), [text, ignoreMarkdown]);
  const readingLabel = stats.readingMinutes === 0 ? '0 分鐘' : stats.readingMinutes < 1 ? '少於 1 分鐘' : `約 ${Math.ceil(stats.readingMinutes)} 分鐘`;
  const summary = `總計 ${stats.totalWords} 字／詞；中文字 ${stats.cjkCharacters}；英文詞 ${stats.latinWords}；字元 ${stats.characters}；段落 ${stats.paragraphs}；預計閱讀 ${readingLabel}。`;

  return (
    <ToolShell id="counter" wide>
      <section className="stats-grid" aria-label="字數統計結果">
        <div className="stat-card stat-card--primary"><small>總字／詞數</small><strong>{stats.totalWords.toLocaleString()}</strong><span>中文字逐字、英文逐詞計算</span></div>
        <div className="stat-card"><small>中文字</small><strong>{stats.cjkCharacters.toLocaleString()}</strong><span>CJK 漢字</span></div>
        <div className="stat-card"><small>英文詞</small><strong>{stats.latinWords.toLocaleString()}</strong><span>另有 {stats.numbers} 組數字</span></div>
        <div className="stat-card"><small>預計閱讀</small><strong className="stat-card__time">{readingLabel}</strong><span>中文 400 字／分鐘</span></div>
      </section>
      <section className="workspace-panel counter-workspace">
        <div className="pane-heading"><span>輸入文字</span><label className="check-label"><input type="checkbox" checked={ignoreMarkdown} onChange={(event) => setIgnoreMarkdown(event.target.checked)} /> 忽略 Markdown 標記</label></div>
        <textarea className="counter-textarea" value={text} onChange={(event) => setText(event.target.value)} placeholder="貼上文章、筆記或任何一段文字，統計會即時更新……" />
        <div className="pane-actions"><CopyButton text={summary} label="複製統計" disabled={!text} /><button className="icon-text-button" type="button" disabled={!text} onClick={() => setText('')}><Eraser size={14} /> 清空</button></div>
      </section>
      <section className="detail-stats">
        <div><span>字元（含空白）</span><strong>{stats.characters.toLocaleString()}</strong></div>
        <div><span>字元（不含空白）</span><strong>{stats.charactersNoSpaces.toLocaleString()}</strong></div>
        <div><span>段落</span><strong>{stats.paragraphs.toLocaleString()}</strong></div>
        <div><span>句子</span><strong>{stats.sentences.toLocaleString()}</strong></div>
        <div><span>行數</span><strong>{stats.lines.toLocaleString()}</strong></div>
      </section>
    </ToolShell>
  );
}
