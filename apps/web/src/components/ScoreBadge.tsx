export function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 75 ? "bg-emerald-500/15 text-emerald-300" : score >= 50 ? "bg-amber-500/15 text-amber-300" : "bg-slate-500/15 text-slate-300";
  return (
    <span className={`badge ${color}`} title="AI Content Potential Score — not a virality guarantee">
      {score}/100
    </span>
  );
}

const CATEGORY_COLORS: Record<string, string> = {
  funny: "bg-yellow-500/15 text-yellow-300",
  amazing: "bg-purple-500/15 text-purple-300",
  informative: "bg-blue-500/15 text-blue-300",
  educational: "bg-blue-500/15 text-blue-300",
  motivational: "bg-orange-500/15 text-orange-300",
  inspirational: "bg-pink-500/15 text-pink-300",
  emotional: "bg-rose-500/15 text-rose-300",
  sad: "bg-slate-500/15 text-slate-300",
  scenic: "bg-teal-500/15 text-teal-300",
  surprising: "bg-fuchsia-500/15 text-fuchsia-300",
  controversial: "bg-red-500/15 text-red-300",
  storytelling: "bg-indigo-500/15 text-indigo-300",
  life_advice: "bg-cyan-500/15 text-cyan-300",
  reaction: "bg-lime-500/15 text-lime-300",
  dramatic: "bg-red-500/15 text-red-300",
  interesting: "bg-brand-500/15 text-brand-300",
};

export function CategoryBadge({ label }: { label: string }) {
  const color = CATEGORY_COLORS[label] ?? "bg-slate-500/15 text-slate-300";
  return <span className={`badge ${color}`}>{label.replace("_", " ")}</span>;
}
