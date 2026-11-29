import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { copyText } from '../lib/browser';

export default function CopyButton({ text, label = '複製', disabled = false }: { text: string; label?: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await copyText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button className="button button--quiet" type="button" onClick={handleCopy} disabled={disabled || !text}>
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {copied ? '已複製' : label}
    </button>
  );
}
