import { useState, useEffect } from 'react';
import { Users, Film, DollarSign, Activity, Play } from 'lucide-react';
import { db } from '../../lib/firebase';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';

export default function AdminDashboard() {
  const [stats, setStats] = useState({ videosCount: 0, revenue: 0, subsCount: 0, viewsCount: 0 });
  const [videos, setVideos] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qVideos = query(collection(db, 'videos'), orderBy('created_at', 'desc'));
    const unsubVideos = onSnapshot(qVideos, (snap) => {
      const vids = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      setVideos(vids);
      const totalViews = vids.reduce((acc, v) => acc + (v.views || 0), 0);
      setStats(prev => ({ ...prev, videosCount: snap.size, viewsCount: totalViews }));
      if (loading) setLoading(false);
    });

    const qSubs = query(collection(db, 'user_subscriptions'), orderBy('created_at', 'desc'));
    const unsubSubs = onSnapshot(qSubs, (snap) => {
      const subList = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      setSubs(subList);
      // count active
      const now = Date.now();
      const active = subList.filter(s => s.status === 'active' || s.status === 'approved').length;
      setStats(prev => ({ ...prev, subsCount: active }));
    });

    const qPurchases = query(collection(db, 'purchases'));
    const unsubPurchases = onSnapshot(qPurchases, (snap) => {
      let rev = 0;
      snap.docs.forEach(doc => {
        const data = doc.data();
        if (data.status === 'approved') {
          rev += Number(data.amount || 0);
        }
      });
      setStats(prev => ({ ...prev, revenue: rev }));
    });

    return () => {
      unsubVideos();
      unsubSubs();
      unsubPurchases();
    };
  }, [loading]);

  const statCards = [
    { title: 'Total Videos', value: stats.videosCount, icon: Film, bg: 'bg-blue-500/10', color: 'text-blue-500' },
    { title: 'Total Views', value: stats.viewsCount, icon: Play, bg: 'bg-indigo-500/10', color: 'text-indigo-500' },
    { title: 'Active Subs', value: stats.subsCount, icon: Users, bg: 'bg-green-500/10', color: 'text-green-500' },
    { title: 'Total Revenue', value: `₹${stats.revenue}`, icon: DollarSign, bg: 'bg-yellow-500/10', color: 'text-yellow-500' }
  ];

  if (loading) {
     return <div className="p-8 text-gray-500 animate-pulse">Loading dashboard data...</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-2xl font-bold tracking-tight">Dashboard Overview</h2>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(s => (
          <div key={s.title} className="bg-[#1a1a1a] border border-gray-800 p-6 rounded-xl flex items-center gap-4 shadow-sm hover:border-gray-700 transition-colors">
            <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${s.bg}`}>
              <s.icon size={24} className={s.color} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-400">{s.title}</p>
              <p className="text-2xl font-bold mt-1">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-lg">Recent Videos</h3>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar">
            {videos.slice(0, 5).map((v: any) => (
              <div key={v.id} className="w-48 shrink-0 bg-gray-800/50 rounded-lg overflow-hidden border border-gray-700/50">
                <div className="aspect-video bg-gray-900 border-b border-gray-700 relative">
                  {v.thumbnail_url && <img src={v.thumbnail_url} className="w-full h-full object-cover" />}
                </div>
                <div className="p-3">
                  <h4 className="font-medium text-sm line-clamp-1">{v.title}</h4>
                  <p className="text-xs text-gray-500 mt-1">{v.views || 0} views</p>
                </div>
              </div>
            ))}
            {videos.length === 0 && <div className="text-gray-500 text-sm">No videos found.</div>}
          </div>
        </div>
        
        <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-lg">Recent Subscriptions</h3>
          </div>
          <div className="flex flex-col gap-3">
            {subs.slice(0, 5).map((s: any) => (
              <div key={s.id} className="flex items-center justify-between p-3 bg-gray-800/20 rounded-lg border border-gray-800">
                <div>
                  <h4 className="font-medium text-sm text-gray-200">{s.userName || s.user_name || 'Anonymous User'}</h4>
                  <p className="text-xs text-gray-500">{s.userEmail || s.user_email || 'No email'}</p>
                </div>
                <span className={`text-xs font-bold px-2 py-1 rounded tracking-widest uppercase ${
                  (s.status === 'approved' || s.status === 'active') ? 'bg-emerald-500/10 text-emerald-500' : 
                  s.status === 'rejected' ? 'bg-red-500/10 text-red-500' : 
                  'bg-yellow-500/10 text-yellow-500'
                }`}>
                  {s.status}
                </span>
              </div>
            ))}
            {subs.length === 0 && <div className="text-gray-500 text-sm">No recent requests.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
