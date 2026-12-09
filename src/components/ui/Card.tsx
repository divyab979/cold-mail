export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-slate-800 bg-slate-900/60 p-5 shadow-sm ${className}`}
    >
      {title ? <h2 className="mb-3 text-sm font-medium text-slate-300">{title}</h2> : null}
      {children}
    </section>
  );
}
