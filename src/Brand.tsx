import { ArrowDownRight } from 'lucide-react';

export function Brand({ link = false }: { link?: boolean }) {
  const Tag = link ? 'a' : 'div';
  return (
    <Tag className="brand" href={link ? '/' : undefined} aria-label={link ? 'Release Relay overview' : undefined}>
      <span className="brand-mark" aria-hidden="true">
        <ArrowDownRight size={21} strokeWidth={3} /><ArrowDownRight size={21} strokeWidth={3} />
      </span>
      <span>Release<span className="brand-accent">Relay</span></span>
    </Tag>
  );
}
