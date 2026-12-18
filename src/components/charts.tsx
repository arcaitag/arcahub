"use client";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart, Legend } from "recharts";

const axis = { fontSize: 11, fill: "var(--fg-subtle)" };
const compact = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k`.replace(".", ",") : String(v));

function TipBox({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number; color?: string; payload?: { fill?: string } }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-card">
      {label && <p className="mb-0.5 font-medium text-fg">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-1.5 text-muted">
          <span className="size-2 rounded-sm" style={{ background: p.color ?? p.payload?.fill }} />
          {p.name}: <span className="font-medium text-fg tabular">{p.value.toLocaleString("de-CH")}{unit ? ` ${unit}` : ""}</span>
        </p>
      ))}
    </div>
  );
}

export function SimpleBars({ data, xKey, bars, unit, height = 200, stacked }: { data: Record<string, unknown>[]; xKey: string; bars: { key: string; label: string; color: string }[]; unit?: string; height?: number; stacked?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 4, left: -8, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={axis} />
        <YAxis tickLine={false} axisLine={false} tick={axis} width={44} tickFormatter={compact} />
        <Tooltip cursor={{ fill: "var(--surface-3)" }} content={<TipBox unit={unit} />} />
        {bars.length > 1 && <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11, color: "var(--fg-muted)" }} />}
        {bars.map((b, i) => (
          <Bar key={b.key} dataKey={b.key} name={b.label} fill={b.color} radius={stacked && i < bars.length - 1 ? 0 : [3, 3, 0, 0]} stackId={stacked ? "s" : undefined} maxBarSize={36} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleLine({ data, xKey, lines, unit, height = 220 }: { data: Record<string, unknown>[]; xKey: string; lines: { key: string; label: string; color: string }[]; unit?: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={axis} />
        <YAxis tickLine={false} axisLine={false} tick={axis} width={56} />
        <Tooltip content={<TipBox unit={unit} />} />
        {lines.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 11 }} />}
        {lines.map((l) => (
          <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={2} dot={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 180 }: { data: { name: string; value: number; color: string }[]; height?: number }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            <Tooltip content={<TipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular">{total}</span>
          <span className="text-2xs text-subtle">offen</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-sm" style={{ background: d.color }} />
            <span className="truncate text-muted">{d.name}</span>
            <span className="ml-auto font-medium tabular">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
