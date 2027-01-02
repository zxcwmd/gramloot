import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../components/Button';

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl border border-white/10 bg-white/[0.04]">
        <Compass className="h-7 w-7 text-accent-400" />
      </div>
      <h1 className="text-2xl font-bold text-white">Страница не найдена</h1>
      <p className="mt-1 max-w-xs text-xs text-muted">
        Такого экрана в GramLOOT нет. Вернитесь на главную, чтобы продолжить собирать коллекцию.
      </p>
      <Link to="/" className="mt-5">
        <Button>На главную</Button>
      </Link>
    </div>
  );
}
