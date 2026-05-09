import { Home, Bell, Search, User } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
        setUnreadCount(0);
        return;
    }
    
    let allNotifs: Set<string> = new Set();
    let readNotifs: Set<string> = new Set();

    const q1 = query(collection(db, 'global_notifications'), where('targetType', '==', 'all'));
    const q2 = query(collection(db, 'global_notifications'), where('targetUsers', 'array-contains', user.uid));
    
    const updateCount = () => {
        let unread = 0;
        allNotifs.forEach(id => {
            if (!readNotifs.has(id)) unread++;
        });
        setUnreadCount(unread);
    };

    const unsub1 = onSnapshot(q1, snap => {
        snap.docs.forEach(d => allNotifs.add(d.id));
        updateCount();
    });
    const unsub2 = onSnapshot(q2, snap => {
        snap.docs.forEach(d => allNotifs.add(d.id));
        updateCount();
    });

    const qReads = query(collection(db, 'notification_reads'), where('userId', '==', user.uid));
    const unsubReads = onSnapshot(qReads, snap => {
        const reads = new Set<string>();
        snap.docs.forEach(d => reads.add(d.data().notificationId));
        readNotifs = reads;
        updateCount();
    });

    return () => {
        unsub1();
        unsub2();
        unsubReads();
    };
  }, [user]);

  const navItems = [
    { name: 'Home', path: '/', icon: Home },
    { name: 'Notifications', path: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Search', path: '/search', icon: Search },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 h-[64px] bg-[#0f0f0f] border-t border-gray-800 z-50 flex items-center justify-around px-2 pb-safe">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname === item.path;
        return (
          <button
            key={item.name}
            onClick={() => navigate(item.path)}
            className={`relative flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors ${isActive ? 'text-white' : 'text-gray-400 hover:text-gray-300'}`}
          >
            <div className="relative">
                <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
                {item.badge && item.badge > 0 ? (
                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center text-[9px] font-bold text-white border-2 border-[#0f0f0f]">
                        {item.badge > 9 ? '9+' : item.badge}
                    </div>
                ) : null}
            </div>
            <span className="text-[10px] font-medium">{item.name}</span>
          </button>
        );
      })}
    </nav>
  );
}
