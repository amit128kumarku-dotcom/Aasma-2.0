import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { Search as SearchIcon, Filter, Clock, ChevronDown, ListFilter } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import PremiumLockModal from '../components/PremiumLockModal';

export default function Search() {
  const [searchQuery, setSearchQuery] = useState('');
  const [allVideos, setAllVideos] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  
  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<string>('relevance');
  const [showFilters, setShowFilters] = useState(false);

  const [lockedVideoId, setLockedVideoId] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);

  const navigate = useNavigate();
  const { user, hasActiveSubscription } = useAuth();
  
  useEffect(() => {
    const fetchVids = async () => {
      try {
        const q = query(collection(db, 'videos'), where('status', '==', 'published'));
        const snap = await getDocs(q);
        const vids = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
        setAllVideos(vids);
      } catch (error) {
        console.error("Search fetch failed:", error);
      }
    };
    fetchVids();
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const qLower = searchQuery.toLowerCase().trim();
    
    if (qLower.length > 0) {
      // Auto-suggestions
      const titleMatches = allVideos
        .filter(v => v.title?.toLowerCase().includes(qLower))
        .map(v => v.title)
        .filter((value, index, self) => self.indexOf(value) === index) // Unique
        .slice(0, 5);
      
      setSuggestions(titleMatches);
    } else {
      setSuggestions([]);
    }

    // Apply filtering and sorting
    let filtered = allVideos;
    
    if (selectedCategory && selectedCategory !== 'All') {
        filtered = filtered.filter(v => v.category === selectedCategory);
    }

    if (qLower.length > 0) {
        filtered = filtered.filter(v => 
            v.title?.toLowerCase().includes(qLower) || 
            v.description?.toLowerCase().includes(qLower)
        );
    }

    // Sort
    let sorted = [...filtered];
    if (sortBy === 'newest') {
        sorted.sort((a, b) => b.created_at - a.created_at);
    } else if (sortBy === 'oldest') {
        sorted.sort((a, b) => a.created_at - b.created_at);
    } else if (sortBy === 'views') {
        sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else if (sortBy === 'relevance' && qLower.length > 0) {
        sorted.sort((a, b) => {
            const aTitle = a.title?.toLowerCase() || '';
            const bTitle = b.title?.toLowerCase() || '';
            const aExact = aTitle === qLower ? 1 : 0;
            const bExact = bTitle === qLower ? 1 : 0;
            if (aExact !== bExact) return bExact - aExact;
            
            const aInTitle = aTitle.includes(qLower) ? 1 : 0;
            const bInTitle = bTitle.includes(qLower) ? 1 : 0;
            if (aInTitle !== bInTitle) return bInTitle - aInTitle;
            
            return 0;
        });
    }

    setResults(sorted);

  }, [searchQuery, allVideos, selectedCategory, sortBy]);

  const handleVideoClick = (id: string, isFree: boolean) => {
     if (isFree || hasActiveSubscription) {
       navigate(`/video/${id}`);
     } else {
       setLockedVideoId(id);
     }
  };

  const handleSuggestionClick = (suggestion: string) => {
      setSearchQuery(suggestion);
      setShowSuggestions(false);
  };

  const categories = ['All', ...Array.from(new Set(allVideos.map(v => v.category).filter(Boolean)))];

  return (
    <div className="flex flex-col p-4 h-full">
        <div className="relative mb-4 z-50 flex gap-2" ref={wrapperRef}>
            <div className="relative flex-1">
                <input 
                    type="text" 
                    autoFocus
                    value={searchQuery}
                    onChange={e => {
                        setSearchQuery(e.target.value);
                        setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="Search videos..."
                    className="w-full bg-[#1a1a1a] border border-gray-700 rounded-lg pl-12 pr-4 py-3 text-white focus:outline-none focus:border-red-500 transition-colors"
                />
                <SearchIcon className="absolute left-4 top-3.5 text-gray-400" size={20} />
                
                {showSuggestions && suggestions.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-[#1a1a1a] border border-gray-700 rounded-lg shadow-xl overflow-hidden py-1 z-50">
                        {suggestions.map((suggestion, idx) => (
                            <div 
                                key={idx} 
                                onClick={() => handleSuggestionClick(suggestion)}
                                className="px-4 py-2 cursor-pointer hover:bg-gray-800 text-sm text-gray-200 flex items-center gap-3"
                            >
                                <SearchIcon size={14} className="text-gray-500" />
                                {suggestion}
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <button 
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center justify-center gap-2 px-4 rounded-lg font-medium transition-colors border ${showFilters ? 'bg-gray-800 border-gray-700 text-white' : 'bg-[#1a1a1a] border-gray-700 text-gray-400 hover:text-white'}`}
            >
                <ListFilter size={20} />
                <span className="hidden sm:inline">Filters</span>
            </button>
        </div>

        {/* Filters Panel */}
        {showFilters && (
            <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in slide-in-from-top-2 duration-200 z-40">
                <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1">Category</label>
                    <select 
                        value={selectedCategory} 
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="w-full bg-[#0f0f0f] border border-gray-700 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-blue-500"
                    >
                        {categories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1">Sort By</label>
                    <select 
                        value={sortBy} 
                        onChange={(e) => setSortBy(e.target.value)}
                        className="w-full bg-[#0f0f0f] border border-gray-700 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-blue-500"
                    >
                        <option value="relevance">Relevance</option>
                        <option value="newest">Newest First</option>
                        <option value="oldest">Oldest First</option>
                        <option value="views">Most Viewed</option>
                    </select>
                </div>
            </div>
        )}
        
        <div className="flex flex-col gap-4">
            {(!searchQuery && !showFilters) && results.length === 0 && (
                 <div className="text-center py-10 text-gray-500">Start typing to search...</div>
            )}

            {results.map((v: any) => (
                <div key={v.id} onClick={() => handleVideoClick(v.id, v.visibility === 'free')} className="flex gap-3 cursor-pointer group bg-[#111] p-2 rounded-xl hover:bg-gray-900 border border-transparent hover:border-gray-800 transition-all">
                    <div className="relative w-40 aspect-video bg-gray-800 rounded-lg overflow-hidden shrink-0 shadow-md">
                        {v.thumbnail_url && <img src={v.thumbnail_url} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />}
                        <div className="absolute bottom-1 right-1 bg-black/80 px-1 rounded text-[10px] font-medium text-white">
                            {v.duration || '10:00'}
                        </div>
                    </div>
                    <div className="flex-1 py-1">
                        <h3 className="font-medium text-sm line-clamp-2 leading-tight mb-2 group-hover:text-red-400 transition-colors text-gray-200">{v.title}</h3>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                           {v.category && (
                               <span className="text-[10px] bg-red-500/10 text-red-400 px-2 py-0.5 rounded font-medium border border-red-500/20">{v.category}</span>
                           )}
                           <span className="text-[11px] text-gray-500 font-medium">{(v.views || 0).toLocaleString()} views</span>
                        </div>
                        <div className="text-xs text-gray-500">{new Date(v.created_at).toLocaleDateString()}</div>
                    </div>
                </div>
            ))}
            {(searchQuery.length > 0 || showFilters) && results.length === 0 && allVideos.length > 0 && (
                <div className="text-center py-12 bg-[#111] rounded-2xl border border-gray-800 mt-4">
                    <SearchIcon size={48} className="mx-auto text-gray-600 mb-4 opacity-50" />
                    <div className="text-lg font-medium text-gray-300">No results found</div>
                    <div className="text-sm text-gray-500 mt-2">Try adjusting your search or filters</div>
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
