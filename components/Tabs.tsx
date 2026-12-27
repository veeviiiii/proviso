/** Choose what a list shows. */
export function Tabs<K extends string>({ options, value, onChange, label }: { options: { key: K; name: string; count?: number }[]; value: K; onChange: (key: K) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 rounded-2xl">
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)} className={`btn ${value === o.key ? "btn-strong" : "btn-quiet"}`}>
          {o.name}
          {o.count !== undefined && <span className="opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
