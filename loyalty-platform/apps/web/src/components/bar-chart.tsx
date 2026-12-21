/** Minimal accessible SVG bar chart (server component). */
export function BarChart({ data, format = (n) => String(n), height = 180, label }: {
  data: { x: string; y: number }[]; format?: (n: number) => string; height?: number; label: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.y));
  const w = 100 / Math.max(1, data.length);
  return (
    <figure>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="h-44 w-full" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2="100" y1={height * g} y2={height * g} stroke="var(--line)" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />)}
        {data.map((d, i) => {
          const h = (d.y / max) * (height - 4);
          return (
            <rect key={d.x} x={i * w + w * 0.15} width={w * 0.7} y={height - h} height={Math.max(h, d.y > 0 ? 1 : 0)} rx="0.6" fill="var(--brand-accent)">
              <title>{`${d.x} : ${format(d.y)}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-muted tabular">
        <span>{data[0]?.x}</span><span>max {format(max)}</span><span>{data.at(-1)?.x}</span>
      </figcaption>
    </figure>
  );
}
