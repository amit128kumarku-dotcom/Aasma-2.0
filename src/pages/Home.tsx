import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { doc, onSnapshot, collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useNavigate } from 'react-router-dom';
import PremiumLockModal from '../components/PremiumLockModal';
import { useSubscriberCount } from '../hooks/useSubscriberCount';

export default function Home() {
  const { user } = useAuth();
  const [videos, setVideos] = useState<any[]>([]);
  const [stats, setStats] = useState({ name: 'Aasma 2.0', subscribers: 0, logo: '', banner: '', subscribeLink: '' });
  const [categories, setCategories] = useState<string[]>(['Latest', 'Popular', 'Oldest', 'Viral', 'Community']);
  const [category, setCategory] = useState('Latest');
  const [lockedVideoId, setLockedVideoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const dynamicSubscribersCount = useSubscriberCount();

  useEffect(() => {
     setStats(prev => ({ ...prev, subscribers: dynamicSubscribersCount }));
  }, [dynamicSubscribersCount]);

  useEffect(() => {
    // Fetch stats
    const unsub = onSnapshot(doc(db, 'settings', 'channel'), (doc) => {
      if (doc.exists()) {
        setStats(prev => ({...prev, ...doc.data()} as any));
      }
    });

    const unsubCat = onSnapshot(doc(db, 'settings', 'categories'), (docSnap) => {
        if (docSnap.exists() && docSnap.data().items) {
             setCategories(docSnap.data().items.map((c: any) => c.name));
        } else {
             setCategories(['Latest', 'Popular', 'Oldest', 'Viral', 'Community']);
        }
    });

    return () => { unsub(); unsubCat(); };
  }, []);

  useEffect(() => {
    setLoading(true);
    let q = query(
      collection(db, 'videos'),
      where('status', '==', 'published')
    );

    const unsub = onSnapshot(q, (snapshot) => {
      let fetchedVideos = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      
      // Client side sort & filter for categories to reduce index requirements
      // Filter out orphaned videos (option b: remain hidden until reassigned)
      const validCategories = new Set(categories);
      fetchedVideos = fetchedVideos.filter((v: any) => 
         validCategories.has(v.category) || 
         v.category === 'Community' || 
         v.category === 'Oldest' || 
         v.category === 'Viral' ||
         v.category === 'Latest' || 
         v.category === 'Popular'
      );

      if (category === 'Latest') {
        fetchedVideos.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else if (category === 'Oldest') {
        fetchedVideos.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      } else if (category === 'Popular' || category === 'Viral') {
        fetchedVideos.sort((a, b) => (b.views || 0) - (a.views || 0));
      } else if (category === 'Community') {
        fetchedVideos = fetchedVideos.filter(v => v.category === 'Community');
        fetchedVideos.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else {
        fetchedVideos = fetchedVideos.filter(v => v.category === category);
        fetchedVideos.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      setVideos(fetchedVideos);
      setLoading(false);
    });

    return () => unsub();
  }, [category]);

  const hasActiveSubscription = () => {
    if (user?.isAdmin) return true;
    if (user?.subscriptionStatus === 'Active') return true;
    if (user?.rewardExpiry) {
      if (typeof user.rewardExpiry === 'number' && Date.now() < user.rewardExpiry) return true;
    }
    return false;
  };

  const handleVideoClick = (id: string, isFree: boolean) => {
    if (isFree || hasActiveSubscription()) {
      navigate(`/video/${id}`);
    } else {
      setLockedVideoId(id);
    }
  };

  if (loading) {
     return (
       <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
         <div className="w-8 h-8 border-4 border-red-500 border-t-transparent rounded-full animate-spin mb-4 shadow-[0_0_15px_rgba(239,68,68,0.5)]"></div>
         <h2 className="text-xl font-bold text-white mb-2">Loading Aasma...</h2>
         <p className="text-gray-400 text-sm">Organizing the best videos for you</p>
       </div>
     );
  }

  return (
    <div className="flex flex-col pb-6">
      {/* Banner */}
      <div className="w-full h-32 md:h-48 bg-gray-800">
        {stats.banner && <img src={stats.banner} className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
      </div>
      
      {/* Channel Info */}
      <div className="px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src={stats.logo || 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aasma'} className="w-14 h-14 rounded-full border border-gray-700" onError={(e) => { e.currentTarget.src = 'https://api.dicebear.com/7.x/avataaars/svg?seed=AasmaFallback'; }} />
          <div>
            <h2 className="text-xl font-bold">{stats.name}</h2>
            <p className="text-sm text-gray-400">@{stats.name.replace(/\s+/g, '')} • {stats.subscribers} subscribers</p>
          </div>
        </div>
        {stats.subscribeLink ? (
            <a href={stats.subscribeLink} target="_blank" rel="noopener noreferrer" className="bg-white text-black px-4 py-2 rounded-full font-semibold text-sm hover:bg-gray-200 transition-colors">
                Subscribe
            </a>
        ) : (
            <button className="bg-white text-black px-4 py-2 rounded-full font-semibold text-sm">
                Subscribe
            </button>
        )}
      </div>
      
      {/* Categories */}
      <div className="flex px-4 gap-3 overflow-x-auto no-scrollbar py-2">
        {categories.map(cat => (
          <button 
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-4 py-1.5 rounded-lg whitespace-nowrap text-sm transition-colors ${category === cat ? 'bg-white text-black font-semibold' : 'bg-[#272727] text-white hover:bg-[#3f3f3f]'}`}
          >
            {cat}
          </button>
        ))}
      </div>
      
      {/* Videos Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 px-4 mt-4">
        {videos.map((v: any) => (
          <div key={v.id} onClick={() => handleVideoClick(v.id, v.visibility === 'free')} className="cursor-pointer group">
            <div className="relative aspect-video bg-gray-800 rounded-xl overflow-hidden mb-2">
              {v.thumbnail_url && <img src={v.thumbnail_url} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
              <div className="absolute bottom-1.5 right-1.5 bg-black/80 px-1.5 rounded text-xs font-medium">
                {v.duration || '10:00'}
              </div>
            </div>
            <h3 className="font-medium text-sm line-clamp-2 leading-tight mb-1">{v.title}</h3>
            <div className="text-xs text-gray-400">
              Aasma 2.0 • {v.views} views • {new Date(v.created_at).toLocaleDateString()}
            </div>
          </div>
        ))}
        {videos.length === 0 && (
          <div className="col-span-full text-center py-12 text-gray-500">
            No videos found for this category
          </div>
        )}
      </div>
      <PremiumLockModal 
        isOpen={lockedVideoId !== null} 
        onClose={() => setLockedVideoId(null)} 
        videoId={lockedVideoId as string} 
      />
    </div>
  );
}
