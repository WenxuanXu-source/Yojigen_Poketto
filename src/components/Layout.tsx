import { ArrowUpRight, Moon, Search, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { tools } from '../data/tools';
import Plaque from './Plaque';

function ToolSearch({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const matches = tools.filter((tool) => `${tool.name} ${tool.english} ${tool.keywords.join(' ')}`.toLowerCase().includes(query.toLowerCase()));

  useEffect(() => inputRef.current?.focus(), []);

  const open = (path: string) => {
    if (/^https?:/.test(path)) window.location.href = path;
    else navigate(path);
    onClose();
  };

  return (
    <div className="search-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="search-dialog" role="dialog" aria-modal="true" aria-label="搜尋工具">
        <div className="search-dialog__input">
          <Search size={20} />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜尋工具……" onKeyDown={(event) => {
            if (event.key === 'Enter' && matches[0]) open(matches[0].path);
          }} />
          <button className="icon-button" type="button" onClick={onClose} aria-label="關閉搜尋"><X size={18} /></button>
        </div>
        <div className="search-dialog__results">
          {matches.map((tool, index) => {
            const Icon = tool.icon;
            return (
              <button type="button" key={tool.id} onClick={() => open(tool.path)}>
                <Icon size={20} strokeWidth={1.4} />
                <span><strong>{tool.name}</strong><small>{tool.description}</small></span>
                <kbd>{index === 0 ? '↵' : tool.category}</kbd>
              </button>
            );
          })}
          {!matches.length && <p className="empty-state">沒有相符的工具，換個關鍵字試試。</p>}
        </div>
        <footer><span>輸入關鍵字篩選</span><span>Enter 開啟 · Esc 關閉</span></footer>
      </section>
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.pathname === '/') document.title = "Wenxuan Xu's Yojigen Poketto";
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem('wxb-theme', next);
  };

  return (
    <>
      <a className="skip-link" href="#main">跳至主要內容</a>
      <header className="site-header">
        <div className="header-inner container">
          <Link className="brand" to="/" aria-label="Wenxuan Xu's Yojigen Poketto 首頁">
            <Plaque compact />
            <span className="brand__text"><strong>Wenxuan Xu's Yojigen Poketto</strong><small>tools.wenxuanxu.uk</small></span>
          </Link>
          <nav className="main-nav" aria-label="主要導覽">
            <Link to="/">工具目錄</Link>
            {location.pathname === '/' ? <a href="#about">關於口袋</a> : <Link to="/#about">關於口袋</Link>}
            <a href="https://www.wenxuanxu.uk/" target="_blank" rel="noreferrer">主站 <ArrowUpRight size={12} /></a>
          </nav>
          <div className="header-actions">
            <button className="search-trigger" type="button" onClick={() => setSearchOpen(true)} aria-label="搜尋工具"><Search size={17} /><kbd>⌘ K</kbd></button>
            <button className="icon-button" type="button" onClick={toggleTheme} aria-label="切換深淺色主題">
              {theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </div>
      </header>
      {children}
      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <Plaque compact />
            <div><strong>Wenxuan Xu's<br />Yojigen Poketto</strong><p>把日常小事，收進四次元口袋。</p></div>
          </div>
          <div><h2>工具</h2><Link to="/tools/chinese-converter">繁簡轉換</Link><Link to="/tools/markdown-editor">Markdown 編輯</Link><a href="https://character.wenxuanxu.uk">中文拼字</a></div>
          <div><h2>連結</h2><a href="https://www.wenxuanxu.uk/">Wenxuan Xu</a><a href="https://www.wenxuanxu.uk/blog/">Blog</a><a href="https://www.wenxuanxu.uk/resources/">Online Resources</a></div>
          <div><h2>原則</h2><span>無需登入</span><span>本機處理</span><span>自由使用</span></div>
        </div>
        <div className="container footer-bottom"><span>© 2026 Wenxuan Xu</span><span>九件小物，各得其所。</span></div>
      </footer>
      {searchOpen && <ToolSearch onClose={() => setSearchOpen(false)} />}
    </>
  );
}
