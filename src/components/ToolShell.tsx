import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { tools } from '../data/tools';

export default function ToolShell({ id, children, wide = false }: { id: string; children: ReactNode; wide?: boolean }) {
  const tool = tools.find((item) => item.id === id)!;
  const Icon = tool.icon;

  useEffect(() => {
    document.title = `${tool.name} · Wenxuan Xu's Yojigen Poketto`;
  }, [tool.name]);

  return (
    <main className={`tool-page container ${wide ? 'tool-page--wide' : ''}`} id="main">
      <Link className="back-link" to="/">
        <ArrowLeft size={15} /> 返回工具目錄
      </Link>
      <header className="tool-heading">
        <div className="tool-heading__icon"><Icon size={28} strokeWidth={1.35} /></div>
        <div>
          <div className="eyebrow">{tool.english} · {tool.category}</div>
          <h1>{tool.name}</h1>
          <p>{tool.description}</p>
        </div>
        <div className="local-badge"><LockKeyhole size={14} /> 本機優先</div>
      </header>
      {children}
    </main>
  );
}
