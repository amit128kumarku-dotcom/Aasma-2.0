import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import BottomNav from './BottomNav';
import { useAuth } from '../hooks/useAuth';
import { Gift } from 'lucide-react';

export default function Layout() {
  const location = useLocation();
  const { user } = useAuth();
  const isVideoPage = location.pathname.startsWith('/video/');
  const hasReward = user?.rewardSubscriptionEnd && user.rewardSubscriptionEnd > Date.now();
  const isNormalActive = user?.subscriptionStatus === 'Active' || user?.subscriptionStatus === 'approved';

  return (
    <div className="flex flex-col min-h-[100dvh] bg-[#0f0f0f] text-white">
      {!isVideoPage && <Header />}
      
      {hasReward && !isVideoPage && !isNormalActive && (
          <div className="pt-14 w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold py-2 px-4 flex items-center justify-center gap-2 text-center shadow-lg pointer-events-none sticky top-0 z-40">
              <Gift size={14} className="animate-bounce"/> You earned 24 hours Premium! All features unlocked.
          </div>
      )}

      <div className={`flex-1 w-full flex flex-col ${isVideoPage ? '' : (hasReward && !isNormalActive ? 'pb-16' : 'pt-14 pb-16')} relative`}>
        <main className="flex-1 w-full relative">
          <Outlet />
        </main>
      </div>
      {!isVideoPage && <BottomNav />}
    </div>
  );
}
