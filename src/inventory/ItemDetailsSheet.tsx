import { useNavigate } from 'react-router-dom';
import { Coins, Sparkles, TrendingUp } from 'lucide-react';
import type { InventoryEntry } from '../types';
import { Modal } from '../components/Modal';
import { ItemImage } from '../components/ItemImage';
import { RarityBadge } from '../components/RarityBadge';
import { Button } from '../components/Button';
import { rarityStyle } from '../lib/rarity';
import { formatDate, formatNumber } from '../lib/format';

export function ItemDetailsSheet({ entry, onClose }: { entry: InventoryEntry | null; onClose: () => void }) {
  const navigate = useNavigate();
  if (!entry) return <Modal open={false} onClose={onClose}>{null}</Modal>;
  const style = rarityStyle(entry.item.rarity);

  return (
    <Modal open={Boolean(entry)} onClose={onClose} title="Предмет" subtitle={entry.item.collection} size="sm">
      <div className="flex flex-col items-center">
        <div className="relative flex h-44 w-44 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full opacity-60 blur-2xl"
            style={{ background: `radial-gradient(circle, ${entry.item.rarity === 'legendary' ? '#F5B544' : '#229ED9'}55, transparent 70%)` }}
          />
          <ItemImage src={entry.item.imageUrl} alt={entry.item.name} size="100%" rarity={entry.item.rarity} />
        </div>
        <h3 className="mt-1 text-center text-lg font-bold text-white">{entry.item.name}</h3>
        <div className="mt-1.5 flex items-center gap-2">
          <RarityBadge rarity={entry.item.rarity} size="md" />
          <span className="chip text-[11px]">
            <Coins className="h-3 w-3 text-accent-400" /> {formatNumber(entry.item.valueCoins)}
          </span>
        </div>
        {entry.item.description && <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">{entry.item.description}</p>}

        <div className="mt-4 w-full space-y-1.5">
          <Row label="Коллекция" value={entry.item.collection} />
          <Row label="Источник" value={entry.item.source} />
          <Row label="Получен" value={formatDate(entry.acquiredAt)} />
          <Row label="Внутренний ID" value={entry.item.id} mono />
          <Row label="Редкость" value={style.label} />
        </div>

        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" icon={<Sparkles className="h-4 w-4" />} onClick={onClose}>
            Закрыть
          </Button>
          <Button
            icon={<TrendingUp className="h-4 w-4" />}
            onClick={() => {
              onClose();
              navigate('/upgrades', { state: { inventoryId: entry.id } });
            }}
          >
            В апгрейд
          </Button>
        </div>
        <p className="mt-2 text-center text-[9.5px] text-white/30">
          Название отображается без серийного номера. Предмет хранится на сервере и привязан к аккаунту.
        </p>
      </div>
    </Modal>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
      <span className="text-[10.5px] text-muted">{label}</span>
      <span className={`max-w-[60%] truncate text-right text-[11px] font-medium text-white/85 ${mono ? 'font-mono text-[10px]' : ''}`}>{value}</span>
    </div>
  );
}
