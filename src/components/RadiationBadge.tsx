interface RadiationBadgeProps {
  level: string;
}

export function RadiationBadge({ level }: RadiationBadgeProps) {
  const cls =
    level === 'S5' ? 'text-red-300 border-red-500/60 bg-red-900/30' :
    level === 'S4' ? 'text-red-400 border-red-500/40 bg-red-900/20' :
    level === 'S3' ? 'text-orange-300 border-orange-500/40 bg-orange-900/20' :
    level === 'S2' ? 'text-amber-300 border-amber-500/40 bg-amber-900/20' :
    level === 'S1' ? 'text-yellow-300 border-yellow-500/40 bg-yellow-900/20' :
    'text-green-300 border-green-500/40 bg-green-900/20';

  return (
    <span className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-mono ${cls}`}>
      {level}
    </span>
  );
}
