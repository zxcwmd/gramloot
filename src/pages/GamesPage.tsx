import { Link } from 'react-router-dom';
import { ArrowRight, Info, ShieldCheck, Sparkles } from 'lucide-react';
import { HeroCaseBanner, ModeGrid } from '../components/GameBanners';
import { SectionTitle } from '../components/Common';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';

export function GamesPage() {
  const slots = useAsync(() => api.slotsConfig(), []);
  const rocket = useAsync(() => api.rocketHistory(), []);

  const slotRtp = slots.data?.config.theoreticalRtpPercent;
  const rocketEdge = rocket.data?.config.houseEdgePercent;
  const upgrade = useAsync(() => api.upgradeConfig(), []);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Игры</h1>
        <p className="mt-0.5 text-xs text-muted">Четыре режима с виртуальными Gram-монетами</p>
      </header>

      <HeroCaseBanner />
      <ModeGrid />

      <section>
        <SectionTitle title="Правила и математика" subtitle="Вероятности действуют до старта нового раунда" />
        <div className="space-y-2">
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-white">Слоты · Lucky Reels</div>
              <span className="chip text-[10px]">RTP ≈ {slotRtp !== undefined ? `${slotRtp}%` : '—'}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {slots.data?.config.rules ?? 'Загрузка правил…'}
            </p>
            <Link to="/games/slots" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              Открыть слоты <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-white">Ракетка · Rocket Cash</div>
              <span className="chip text-[10px]">edge {rocketEdge ?? '—'}%</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {rocket.data?.config.rules ?? 'Загрузка правил…'}
            </p>
            <Link to="/games/rocket" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
              Открыть ракетку <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-white">Апгрейды · Item Upgrade</div>
              <span className="chip text-[10px]">комиссия {upgrade.data?.config.edgePercent ?? '—'}%</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {upgrade.data?.config.rules ?? 'Загрузка правил…'}
            </p>
            <Link to="/upgrades" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300">
              Открыть апгрейды <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-accent/10">
            <ShieldCheck className="h-4 w-4 text-accent-400" />
          </span>
          <div className="text-[11px] leading-relaxed text-muted">
            <div className="text-[12px] font-semibold text-white">Честная игра на сервере</div>
            Ставки, генерация результатов, вероятности и начисления выполняются на сервере. Интерфейс только отображает
            ответ. Повторный запрос с тем же ключом идемпотентности не запускает игру и не списывает монеты.
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="chip text-[10px]">
            <Info className="h-3 w-3" /> без реальных ставок
          </span>
          <span className="chip text-[10px]">
            <Sparkles className="h-3 w-3" /> виртуальные награды
          </span>
          <Link to="/profile" className="chip text-[10px] text-accent-400">
            история операций
          </Link>
        </div>
      </section>
    </div>
  );
}
