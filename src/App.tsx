import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './state/AppContext';
import { AppShell } from './components/AppShell';
import { AuthGate, SplashScreen } from './pages/AuthGate';
import { HomePage } from './pages/HomePage';
import { CasesPage } from './pages/CasesPage';
import { GamesPage } from './pages/GamesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ProfilePage } from './pages/ProfilePage';
import { ShopPage } from './pages/ShopPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SlotsPage } from './games/slots/SlotsPage';
import { RocketPage } from './games/rocket/RocketPage';
import { UpgradesPage } from './games/upgrades/UpgradesPage';
import { Skeleton } from './components/Skeleton';
import { EmptyState } from './components/Common';
import { Button } from './components/Button';
import { Link } from 'react-router-dom';

const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })));

function AdminGuard() {
  const { me } = useApp();
  if (!me?.user.isAdmin) {
    return (
      <div className="px-4 py-10">
        <EmptyState
          title="Доступ только для администраторов"
          description="Сервер проверяет права на каждом запросе. Если вы администратор, войдите через аккаунт из TELEGRAM_OWNER_ID или ADMIN_TELEGRAM_IDS."
          action={
            <Link to="/">
              <Button variant="secondary">На главную</Button>
            </Link>
          }
        />
      </div>
    );
  }
  return (
    <Suspense fallback={<div className="space-y-3 p-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-40 w-full" /></div>}>
      <AdminPage />
    </Suspense>
  );
}

function RoutesView() {
  const { status } = useApp();
  const location = useLocation();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'blocked') return <AuthGate />;

  return (
    <AppShell>
      <Routes location={location}>
        <Route path="/" element={<HomePage />} />
        <Route path="/cases" element={<CasesPage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/games/slots" element={<SlotsPage />} />
        <Route path="/games/rocket" element={<RocketPage />} />
        <Route path="/upgrades" element={<UpgradesPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin" element={<AdminGuard />} />
        <Route path="/admin/:tab" element={<AdminGuard />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <RoutesView />
    </AppProvider>
  );
}
