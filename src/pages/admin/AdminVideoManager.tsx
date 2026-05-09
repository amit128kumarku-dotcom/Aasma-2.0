import { useState, useEffect } from 'react';
import React from 'react';
import { Search } from 'lucide-react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useNavigate } from 'react-router-dom';

export default function AdminVideoManager() {
  const [videos, setVideos] = useState<any[]>([]);
  const [queryText, setQueryText] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const q = query(collection(db, 'videos'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
        const fetchedVideos = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setVideos(fetchedVideos);
    });
    return () => unsub();
  }, []);

  const filtered = videos.filter((v:any) => v.title?.toLowerCase().includes(queryText.toLowerCase()));

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a]">
        <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold tracking-tight">Video Manager</h2>
            <div className="relative w-72">
                <input 
                    type="text" 
                    value={queryText} onChange={e => setQueryText(e.target.value)}
                    placeholder="Search videos..."
                    className="w-full bg-[#1a1a1a] border border-gray-800 rounded-full pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <Search className="absolute left-3.5 top-2.5 text-gray-500" size={16} />
            </div>
        </div>

        <div className="flex-1 overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 pb-8">
                {filtered.map((v: any) => (
                    <div 
                        key={v.id} 
                        onClick={() => navigate(`/admin/videos/${v.id}`)}
                        className="bg-[#1a1a1a] border border-gray-800 rounded-xl overflow-hidden shadow-sm group cursor-pointer hover:border-gray-600 transition-colors"
                    >
                        <div className="relative aspect-video bg-gray-900 border-b border-gray-800">
                            {v.thumbnail_url && <img src={v.thumbnail_url} className="w-full h-full object-cover group-hover:opacity-80 transition-opacity" />}
                            {v.status !== 'published' && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center font-bold text-blue-400 capitalize">{v.status || 'Processing'}...</div>
                            )}
                        </div>
                        <div className="p-4">
                            <h3 className="font-semibold text-sm line-clamp-2 leading-tight">{v.title || 'Untitled Video'}</h3>
                        </div>
                    </div>
                ))}
            </div>
            {filtered.length === 0 && <div className="text-center text-gray-500 py-12">No videos found.</div>}
        </div>
    </div>
  );
}
