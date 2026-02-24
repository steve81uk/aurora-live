import { motion } from 'framer-motion';

interface TemporalControlRailProps {
  speed: number;
  onSpeedChange: (speed: number) => void;
}

const SPEED_PRESETS = [-10, 1, 5, 20, 100, 200];

function toSliderValue(speed: number): number {
  const sign = speed < 0 ? -1 : 1;
  const abs = Math.max(1, Math.abs(speed));
  const log = Math.log10(abs) / Math.log10(200);
  return (sign * log + 1) / 2;
}

function fromSliderValue(v: number): number {
  const centered = (v - 0.5) * 2;
  const sign = centered < 0 ? -1 : 1;
  const mag = Math.pow(200, Math.abs(centered));
  const snapped = SPEED_PRESETS.reduce((best, cur) =>
    Math.abs(cur - sign * mag) < Math.abs(best - sign * mag) ? cur : best
  , SPEED_PRESETS[0]);
  return snapped;
}

export function TemporalControlRail({ speed, onSpeedChange }: TemporalControlRailProps) {
  const sliderValue = toSliderValue(speed);

  return (
    <div className="pointer-events-auto rounded-[1.25rem] border border-cyan-500/30 bg-black/60 p-3 backdrop-blur-xl shadow-[0_0_30px_rgba(34,211,238,0.22)]">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-cyan-300">Chronos Rail</span>
        <motion.span
          className="text-xs font-mono text-cyan-100"
          animate={{ opacity: [0.5, 1, 0.5], textShadow: ['0 0 4px rgba(34,211,238,0.2)', '0 0 12px rgba(34,211,238,0.8)', '0 0 4px rgba(34,211,238,0.2)'] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          {speed}x
        </motion.span>
      </div>

      <div className="relative h-8 mb-2 rounded-full border border-cyan-500/25 bg-gradient-to-r from-black/40 via-cyan-950/20 to-black/40 overflow-hidden">
        <svg viewBox="0 0 100 28" className="absolute inset-0 w-full h-full pointer-events-none">
          <path d="M2 20 Q50 4 98 20" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="1.2" />
          <path d="M2 20 Q50 4 98 20" fill="none" stroke="rgba(34,211,238,0.85)" strokeWidth="0.6" />
        </svg>
        <motion.div
          className="absolute top-1/2 -translate-y-1/2"
          style={{ insetInlineStart: `calc(${(sliderValue * 100).toFixed(1)}% - 10px)` }}
          animate={{ scale: [1, 1.18, 1], filter: ['drop-shadow(0 0 4px #22d3ee)', 'drop-shadow(0 0 10px #22d3ee)', 'drop-shadow(0 0 4px #22d3ee)'] }}
          transition={{ duration: 1.1, repeat: Infinity }}
        >
          <span className="text-cyan-300 text-xs">🚀</span>
        </motion.div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-2">
        {SPEED_PRESETS.map((s) => (
          <button
            key={s}
            onClick={() => onSpeedChange(s)}
            className={`px-2 py-1 rounded border text-[10px] font-mono transition-colors ${
              speed === s
                ? 'bg-cyan-600/40 border-cyan-400 text-cyan-100'
                : 'bg-black/50 border-cyan-500/30 text-cyan-300 hover:bg-cyan-900/30'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={sliderValue}
        onChange={(e) => onSpeedChange(fromSliderValue(parseFloat(e.target.value)))}
        className="w-full"
      />
    </div>
  );
}
