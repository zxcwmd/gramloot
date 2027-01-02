import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Coins, Info, ListTree, PackageOpen, Percent } from 'lucide-react';
import type { CaseOpenResult, LootCase } from '../../types';
import { api, ApiError } from '../../services/api';
import { useApp } from '../../state/AppContext';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { ItemImage } from '../../components/ItemImage';
import { RarityBadge } from '../../components/RarityBadge';
import { RewardOverlay } from '../../components/RewardOverlay';
import { formatNumber } from '../../lib/format';
import { newIdempotencyKey } from '../../lib/cn';
import { CaseRoulette } from './CaseRoulette';
import { haptic } from '../../telegram/sdk';

interface CaseOpenModalProps {
  lootCase: LootCase | null;
  onClose: () => void;
  onOpened: () => void;
}

export function CaseOpenModal({ lootCase, onClose, onOpened }: CaseOpenModalProps) {
  const { wallet, applyWallet, toast, refresh } = useApp();
  const [opening, setOpening] = useState(false);
  const [result, setResult] = useState<CaseOpenResult | null>(null);
  const [spinId, setSpinId] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [showContents, setShowContents] = useState(false);

  useEffect(() => {
    setResult(null);
    setSpinning(false);
    setRevealed(false);
    setShowContents(false);
  }, [lootCase?.id]);

  const canAfford = lootCase ? wallet.coins >= lootCase.priceCoins : false;
  const contents = lootCase?.contents ?? [];

  const handleOpen = async () => {
    if (!lootCase || opening || spinning) return;
    if (!canAfford) {
      toast({ title: 'Недостаточно монет', description: 'Пополните баланс бонусом или заберите награду в играх.', variant: 'warning' });
      return;
    }

    setOpening(true);
    setRevealed(false);
    haptic('medium');
    try {
      const data = await api.openCase(lootCase.id, newIdempotencyKey('case'));
      setResult(data);
      setSpinId((value) => value + 1);
      setSpinning(true);
      applyWallet({ coins: data.balance });
      onOpened();
    } catch (error) {
      toast({
        title: 'Кейс не открылся',
        description: error instanceof ApiError ? error.message : 'Попробуйте ещё раз',
        variant: 'error',
      });
    } finally {
      setOpening(false);
    }
  };

  const handleSpinFinished = useCallback(() => {
    setSpinning(false);
    setRevealed(true);
    haptic('success');
    void refresh();
  }, [refresh]);

  return (
    <>
      <Modal
        open={Boolean(lootCase)}
        onClose={() => {
          if (spinning) return;
          onClose();
        }}
        dismissible={!spinning}
        hideClose={spinning}
        title={lootCase?.name}
        subtitle={lootCase ? `${lootCase.itemCount} предметов · цена ${formatNumber(lootCase.priceCoins)} Gram-монет` : undefined}
        size="lg"
        footer={
          lootCase ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setShowContents((value) => !value)}
                icon={<ListTree className="h-4 w-4" />}
              >
                {showContents ? 'Скрыть шансы' : 'Шансы'}
              </Button>
              <Button
                variant="primary"
                className="flex-[1.4]"
                size="lg"
                loading={opening}
                disabled={spinning || !canAfford}
                icon={<PackageOpen className="h-4 w-4" />}
                onClick={() => void handleOpen()}
              >
                {spinning ? 'Открывается…' : `Открыть · ${formatNumber(lootCase.priceCoins)}`}
              </Button>
            </div>
          ) : null
        }
      >
        {lootCase && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex h-20 w-20 flex-none items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full opacity-50 blur-xl"
                  style={{ background: `radial-gradient(circle, ${lootCase.accent}88, transparent 70%)` }}
                />
                <img src={lootCase.imageUrl} alt={lootCase.name} className="relative h-20 w-20 object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-xs leading-relaxed text-muted">{lootCase.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="chip border-accent/25 bg-accent/10 text-[10px] text-accent-400">
                    <Coins className="h-3 w-3" />
                    {formatNumber(lootCase.priceCoins)}
                  </span>
                  <span className="chip text-[10px]">
                    <Percent className="h-3 w-3" /> прозрачные шансы
                  </span>
                </div>
              </div>
            </div>

            <CaseRoulette
              strip={result?.strip ?? []}
              winnerIndex={result?.winnerIndex ?? 0}
              spinning={spinning}
              spinId={spinId}
              onFinished={handleSpinFinished}
            />

            {!canAfford && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-2.5 text-[11px] text-amber-200/90">
                <Info className="h-3.5 w-3.5 flex-none" />
                Недостаточно Gram-монет. Заберите ежедневный бонус на главной или сыграйте в бесплатные режимы.
              </div>
            )}

            {result && !spinning && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
              >
                <ItemImage src={result.item.imageUrl} alt={result.item.name} rarity={result.item.rarity} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wide text-muted">Выпало в этом раунде</div>
                  <div className="truncate text-sm font-semibold text-white">{result.item.name}</div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <RarityBadge rarity={result.item.rarity} showIcon={false} />
                    <span className="text-[10px] text-muted">{formatNumber(result.item.valueCoins)} G</span>
                  </div>
                </div>
              </motion.div>
            )}

            {showContents && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
                <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                  <span>Содержимое и вероятности</span>
                  <span>{contents.length} предметов</span>
                </div>
                <div className="space-y-1.5">
                  {contents
                    .slice()
                    .sort((a, b) => b.chance - a.chance)
                    .map((entry) => (
                      <div key={entry.item.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2">
                        <ItemImage src={entry.item.imageUrl} alt={entry.item.name} size={32} glow={false} rarity={entry.item.rarity} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11.5px] font-medium text-white">{entry.item.name}</div>
                          <div className="text-[9.5px] text-muted">{entry.item.collection}</div>
                        </div>
                        <RarityBadge rarity={entry.item.rarity} showIcon={false} />
                        <div className="w-14 text-right text-[11px] font-semibold text-white/85">{entry.chance.toFixed(2)}%</div>
                      </div>
                    ))}
                </div>
                <div className="mt-2 text-[10px] text-white/35">
                  Вероятности фиксируются на сервере и применяются в момент открытия. Сумма шансов = 100%.
                </div>
              </motion.div>
            )}

            <button
              type="button"
              onClick={() => setShowContents((value) => !value)}
              className="flex w-full items-center justify-center gap-1 text-[11px] text-muted"
            >
              <ChevronDown className={`h-3 w-3 transition-transform ${showContents ? 'rotate-180' : ''}`} />
              {showContents ? 'Свернуть список' : 'Показать все предметы и шансы'}
            </button>
          </div>
        )}
      </Modal>

      <RewardOverlay
        open={revealed && Boolean(result)}
        item={result?.item ?? null}
        title="Предмет в инвентаре!"
        subtitle={result?.caseName}
        actionLabel="Отлично"
        onClose={() => {
          setRevealed(false);
          setResult(null);
          setSpinning(false);
        }}
        extra={
          <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-[10px] text-muted">
            Открыть ещё можно сразу после закрытия этого окна
          </div>
        }
      />
    </>
  );
}
