export default function Plaque({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`plaque ${compact ? 'plaque--compact' : ''}`} aria-hidden="true">
      <img className="plaque__image plaque__image--dark" src="/favicon/apple-touch-icon.png" alt="" />
      <img className="plaque__image plaque__image--light" src="/favicon/apple-touch-icon-light.png" alt="" />
    </span>
  );
}
