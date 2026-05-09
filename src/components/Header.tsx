import { Search, MoreVertical, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import AasmaAssistant from './AasmaAssistant';

export default function Header() {
  const navigate = useNavigate();
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-[#0f0f0f]/90 backdrop-blur-xl border-b border-white/5 z-40 flex items-center justify-between px-4 sm:px-6 shadow-sm">
      <div className="flex items-center min-w-[120px]">
        <h1 onClick={() => navigate('/')} className="text-2xl font-bold tracking-tight cursor-pointer text-white flex items-center gap-1.5 hover:opacity-90 transition-opacity">
          Aasma <span className="text-red-500">2.0</span>
        </h1>
      </div>
      
      <div className="flex-1 flex items-center justify-center px-2">
         <AasmaAssistant />
      </div>

      <div className="flex items-center justify-end gap-3 relative min-w-[120px]" ref={menuRef}>
        <button onClick={() => navigate('/search')} className="p-1">
          <Search size={22} className="text-white" />
        </button>
        <button onClick={() => setShowMenu(!showMenu)} className="p-1">
          <MoreVertical size={22} className="text-white" />
        </button>
        
        {showMenu && (
          <div className="absolute top-10 right-0 w-48 bg-[#1a1a1a] border border-gray-800 rounded-xl shadow-2xl py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
            <button 
              onClick={() => {
                setShowMenu(false);
                navigate('/rewards');
              }} 
              className="w-full text-left px-4 py-3 text-sm font-medium hover:bg-gray-800 flex items-center gap-3 transition-colors text-gray-200"
            >
              <Share2 size={16} className="text-blue-500" />
              Share & Rewards
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
