import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAuth } from '../../hooks/useAuth';
import { auth } from '../../lib/firebase';
import { useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useState } from 'react';

export default function AdminLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    auth.signOut();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f] text-white overflow-hidden">
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
      <div className="flex-1 flex flex-col min-w-0 relative">
        <header className="h-16 border-b border-gray-800 flex items-center px-4 md:px-6 justify-between bg-[#0f0f0f] z-10 w-full shrink-0">
          <div className="flex items-center gap-3">
            <button 
                onClick={() => setSidebarOpen(true)}
                className="p-2 md:hidden -ml-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
                aria-label="Open Menu"
             >
                <Menu size={24} />
            </button>
            <h1 className="text-xl font-bold tracking-tight text-white items-center gap-1.5 hidden sm:flex">Aasma <span className="text-red-500">2.0</span> <span className="text-sm font-medium text-gray-400 ml-2">Admin Panel</span></h1>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-1 sm:hidden">Aasma <span className="text-red-500">2.0</span></h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button onClick={() => window.open('/', '_blank')} className="px-3 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-xs sm:text-sm font-medium transition-colors hidden sm:block">
              Visit Website
            </button>
            <div className="relative group cursor-pointer">
              <img src={user?.profileImage || 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin'} className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-gray-600" />
              <div className="absolute right-0 top-12 w-48 bg-gray-800 rounded-md shadow-lg hidden group-hover:block border border-gray-700 p-2 text-sm z-50">
                <button onClick={() => window.open('/', '_blank')} className="w-full text-left px-3 py-2 hover:bg-gray-700 rounded-md sm:hidden text-blue-400">Visit Website</button>
                <button className="w-full text-left px-3 py-2 hover:bg-gray-700 rounded-md">Change Password</button>
                <button onClick={handleLogout} className="w-full text-left px-3 py-2 hover:bg-gray-700 rounded-md text-red-400">Logout</button>
              </div>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6 bg-[#0a0a0a]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
