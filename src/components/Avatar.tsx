import { useMemo } from 'react';
import { cn } from '../lib/cn';

const FRAME_GRADIENTS: Record<string, string> = {
  'frame-aurora': 'linear-gradient(135deg,#4ADE80,#229ED9,#A855F7)',
  'frame-gold': 'linear-gradient(135deg,#FFE7A3,#F5B544,#C77B12)',
  'frame-neon': 'linear-gradient(135deg,#F472B6,#A855F7,#38BDF8)',
};

interface AvatarProps {
  photoUrl?: string | null;
  name: string;
  size?: number;
  frameId?: string | null;
  className?: string;
  isPremium?: boolean;
}

export function Avatar({ photoUrl, name, size = 40, frameId, className, isPremium }: AvatarProps) {
  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'G';
  }, [name]);

  const frame = frameId ? FRAME_GRADIENTS[frameId] : null;

  return (
    <div
      className={cn('relative flex-none rounded-full p-[2px]', className)}
      style={{ width: size, height: size, background: frame ?? 'linear-gradient(135deg,rgba(255,255,255,0.22),rgba(34,158,217,0.55))' }}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-ink-700">
        {photoUrl ? (
          <img src={photoUrl} alt={name} className="h-full w-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <span className="text-sm font-semibold text-white/85" style={{ fontSize: Math.max(11, size * 0.33) }}>
            {initials}
          </span>
        )}
      </div>
      {isPremium && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white ring-2 ring-ink-900">
          ★
        </span>
      )}
    </div>
  );
}
