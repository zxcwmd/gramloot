import type { SlotsConfig } from '../../types';

export function SlotsPaytable({ config }: { config: SlotsConfig }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[10px] uppercase tracking-wide text-muted">
        <span>Символ</span>
        <span className="text-right">×3</span>
        <span className="text-right">×2</span>
      </div>
      {config.symbols.map((symbol) => (
        <div key={symbol.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-lg">{symbol.icon}</span>
            <div>
              <div className="text-[12px] font-medium text-white">{symbol.label}</div>
              <div className="text-[9.5px] text-muted">шанс {symbol.chance}%</div>
            </div>
          </div>
          <span className="text-right text-[12px] font-semibold text-amber-300">×{symbol.payoutThree}</span>
          <span className="text-right text-[12px] font-semibold text-white/70">×{symbol.payoutTwo}</span>
        </div>
      ))}
      <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-[10.5px] leading-relaxed text-muted">
        {config.rules}
        {typeof config.theoreticalRtpPercent === 'number' && (
          <div className="mt-1 text-white/60">Теоретический возврат: ≈{config.theoreticalRtpPercent}% от ставки на дистанции.</div>
        )}
      </div>
    </div>
  );
}
