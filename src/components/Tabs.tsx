/** Page tabs as links (History, Reports, Settings) so Back and bookmarks work. */
export function Tabs({ items, current }: { items: { href: string; label: string; id: string }[]; current: string }) {
  return (
    <nav className="tabs" aria-label="Sections">
      {items.map((t) => (
        <a key={t.id} href={t.href} className="tab" aria-current={t.id === current ? "page" : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
