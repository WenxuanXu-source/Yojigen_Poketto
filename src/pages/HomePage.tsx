import { ArrowDown, ArrowUpRight, LockKeyhole, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { tools, type ToolCategory } from '../data/tools';

const categories: Array<'全部' | ToolCategory> = ['全部', '文字', '文檔', '計算', '時間', '人文'];

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'全部' | ToolCategory>('全部');
  const filtered = useMemo(() => tools.filter((tool) => {
    const matchesCategory = category === '全部' || tool.category === category;
    const haystack = `${tool.name} ${tool.english} ${tool.description} ${tool.keywords.join(' ')}`.toLowerCase();
    return matchesCategory && haystack.includes(query.trim().toLowerCase());
  }), [category, query]);

  return (
    <main id="main">
      <section className="hero container">
        <div className="hero__copy">
          <div className="eyebrow"><span /> A SMALL CABINET OF USEFUL THINGS</div>
          <p className="hero__owner">Wenxuan Xu's</p>
          <h1>Yojigen<br /><em>Poketto.</em></h1>
          <p className="hero__japanese" lang="ja">徐文軒の四次元ポケット</p>
          <p className="hero__intro">十件順手的小工具，收在一隻沒有邊界的口袋。<br />不必登入，不被打擾，取用之後，繼續前行。</p>
          <div className="hero__actions">
            <a className="button button--primary" href="#tools">打開口袋 <ArrowDown size={15} /></a>
            <span className="privacy-note"><LockKeyhole size={14} /> 檔案與文字不上傳</span>
          </div>
        </div>
        <div className="hero__object" aria-hidden="true">
          <div className="orbit orbit--outer" />
          <div className="orbit orbit--inner" />
          <span className="orbit-star orbit-star--one">✦</span>
          <span className="orbit-star orbit-star--two">·</span>
          <div className="pocket-grid">
            {['文', '字', '冊', '曆'].map((glyph, index) => <div key={glyph}><small>0{index + 1}</small><span>{glyph}</span></div>)}
          </div>
          <div className="object-caption"><span>四次元口袋</span><span>EST. 2026</span></div>
        </div>
      </section>

      <section className="tools-section container" id="tools">
        <div className="section-heading">
          <div><span className="section-number">01</span><h2>工具目錄</h2></div>
          <p>Tools for reading, writing & everyday reckoning.</p>
        </div>
        <div className="directory-controls">
          <label className="directory-search"><Search size={18} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="要找甚麼？輸入工具或功能……" aria-label="搜尋工具目錄" />{query && <button type="button" onClick={() => setQuery('')}>清除</button>}</label>
          <div className="category-tabs" role="group" aria-label="工具分類">
            {categories.map((item) => <button key={item} className={category === item ? 'is-active' : ''} type="button" onClick={() => setCategory(item)} aria-pressed={category === item}>{item}</button>)}
          </div>
        </div>
        <div className="tool-grid">
          {filtered.map((tool) => {
            const Icon = tool.icon;
            const number = tools.indexOf(tool) + 1;
            const external = /^https?:/.test(tool.path);
            const body = (
              <>
                <div className="tool-card__top"><span className="tool-card__number">{String(number).padStart(2, '0')} / {tool.category}</span><Icon size={23} strokeWidth={1.25} /></div>
                <span className="tool-card__glyph" aria-hidden="true">{tool.glyph}</span>
                <div className="tool-card__body"><small>{tool.english}</small><h3>{tool.name}</h3><p>{tool.description}</p></div>
                <div className="tool-card__footer"><span>{external ? '前往獨立站點' : '開啟工具'}</span><ArrowUpRight size={16} /></div>
              </>
            );
            return external ? (
              <a className="tool-card" href={tool.path} key={tool.id}>{body}</a>
            ) : (
              <Link className="tool-card" to={tool.path} key={tool.id}>{body}</Link>
            );
          })}
        </div>
        {!filtered.length && <div className="directory-empty"><Sparkles size={24} /><h3>口袋裡暫時沒有這件小物</h3><p>換個關鍵字，或看看其他分類。</p><button className="button button--quiet" type="button" onClick={() => { setQuery(''); setCategory('全部'); }}>重設搜尋</button></div>}
      </section>

      <section className="about-section container" id="about">
        <div className="section-heading"><div><span className="section-number">02</span><h2>關於口袋</h2></div></div>
        <div className="about-grid">
          <blockquote>「君子藏器於身，<br />待時而動。」<cite>《周易·繫辭下》</cite></blockquote>
          <div><p>Yojigen Poketto 是 Wenxuan Xu 的私人工具架，也是一個開放使用的線上口袋。這裡沒有帳號、追蹤或繁複流程，只有讀寫、文檔與日常計算真正用得上的功能。</p><p>除了匯率更新所需的一次網絡請求，文字、PDF 與拼字查詢均在你的瀏覽器內完成。關掉分頁之前，Markdown 草稿也會先保存在此裝置。</p><div className="about-facts"><span><strong>09</strong> 件工具</span><span><strong>00</strong> 次檔案上傳</span><span><strong>∞</strong> 口袋容量</span></div></div>
        </div>
      </section>
    </main>
  );
}
