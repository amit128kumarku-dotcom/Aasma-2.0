import { LayoutDashboard, Video, Upload, Users, CreditCard, Bell, MessageSquare, BarChart, Shield, Settings, Youtube, X, Bot } from 'lucide-react';
import { NavLink } from 'react-router-dom';

export default function Sidebar({ isOpen, setIsOpen }: { isOpen?: boolean, setIsOpen?: (val: boolean) => void }) {
  const items = [
    { name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { name: 'Assistant Control', path: '/admin/assistant', icon: Bot },
    { name: 'Video Manager', path: '/admin/videos', icon: Video },
    { name: 'Upload Video', path: '/admin/upload', icon: Upload },
    { name: 'Purchases', path: '/admin/purchases', icon: CreditCard },
    { name: 'Subscriptions', path: '/admin/subscriptions', icon: CreditCard },
    { name: 'Complaints', path: '/admin/complaints', icon: MessageSquare },
    { name: 'Users', path: '/admin/users', icon: Users },
    { name: 'Notifications', path: '/admin/notifications', icon: Bell },
    { name: 'Comments', path: '/admin/comments', icon: MessageSquare },
    { name: 'Analytics', path: '/admin/analytics', icon: BarChart },
    { name: 'Security', path: '/admin/security', icon: Shield },
    { name: 'Channel Modify', path: '/admin/channel', icon: Youtube },
    { name: 'Settings', path: '/admin/settings', icon: Settings },
  ];

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
         <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
            onClick={() => setIsOpen?.(false)}
         />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-gray-800 bg-[#0f0f0f] h-full flex flex-col shrink-0 transition-transform duration-300 md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-4 py-6 border-b border-gray-800 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
               Aasma <span className="text-red-500">2.0</span>
            </h2>
            <p className="text-xs text-gray-400 mt-2 uppercase tracking-wider font-semibold">Admin Panel</p>
          </div>
          <button className="md:hidden text-gray-400 hover:text-white p-2 -mr-2 rounded-lg hover:bg-gray-800 transition-colors" onClick={() => setIsOpen?.(false)}>
              <X size={20} />
          </button>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto w-full scrollbar-hide">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.name}
                to={item.path}
                end={item.path === '/admin'}
                onClick={() => setIsOpen?.(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors w-full ${
                    isActive ? 'bg-red-500/10 text-red-500' : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  }`
                }
              >
                <Icon size={18} />
                {item.name}
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
