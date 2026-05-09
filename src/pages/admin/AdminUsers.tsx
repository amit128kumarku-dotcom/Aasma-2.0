import { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { ShieldAlert, Trash2, Ban } from 'lucide-react';

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'users'), (snap) => {
        setUsers(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    return () => unsub();
  }, []);

  const handleBlock = async (id: string, current: boolean) => {
      await updateDoc(doc(db, 'users', id), { isBlocked: !current });
  };

  const handleDelete = async (id: string) => {
      if(confirm('Are you sure you want to delete this user?')) {
          await deleteDoc(doc(db, 'users', id));
      }
  }

  const filtered = users.filter((u:any) => u.name?.toLowerCase().includes(query.toLowerCase()) || u.email?.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a]">
        <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold tracking-tight">User Management</h2>
            <input 
                type="text" 
                value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Search users..."
                className="w-72 bg-[#1a1a1a] border border-gray-800 rounded-full px-4 py-2 text-sm text-white focus:outline-none focus:border-red-500"
            />
        </div>

        <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-[#1a1a1a] text-gray-400 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                        <th className="px-4 py-3 rounded-tl-lg">User</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Subscription</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3 rounded-tr-lg text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                    {filtered.map(u => (
                        <tr key={u.id} className="hover:bg-gray-800/30 transition-colors">
                            <td className="px-4 py-3 flex items-center gap-3">
                                <img src={u.profileImage || `https://api.dicebear.com/7.x/initials/svg?seed=${u.name}`} className="w-8 h-8 rounded-full bg-gray-800" />
                                <span className={u.isBlocked ? 'text-gray-500 line-through' : 'text-gray-200'}>{u.name}</span>
                            </td>
                            <td className="px-4 py-3 text-gray-400">{u.email}</td>
                            <td className="px-4 py-3">
                                <span className={`text-[10px] font-bold px-2 py-1 rounded-full uppercase ${u.subscriptionStatus === 'Active' ? 'bg-green-500/20 text-green-500' : 'bg-gray-800 text-gray-400'}`}>
                                    {u.subscriptionStatus}
                                </span>
                            </td>
                            <td className="px-4 py-3">
                                {u.isAdmin ? <span className="text-blue-500 text-xs font-bold uppercase flex items-center gap-1"><ShieldAlert size={14}/> Admin</span> : 'User'}
                            </td>
                            <td className="px-4 py-3 text-right">
                                {!u.isAdmin && (
                                    <div className="flex items-center justify-end gap-2">
                                        <button onClick={() => handleBlock(u.id, u.isBlocked)} className={`p-1.5 rounded-lg transition-colors ${u.isBlocked ? 'bg-yellow-500/20 text-yellow-500' : 'hover:bg-gray-800 text-gray-400 hover:text-white'}`} title={u.isBlocked ? "Unblock" : "Block User"}>
                                            <Ban size={16} />
                                        </button>
                                        <button onClick={() => handleDelete(u.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-400 hover:text-red-500 transition-colors" title="Delete User">
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
             {filtered.length === 0 && <div className="text-center text-gray-500 py-12 bg-[#1a1a1a] rounded-b-lg">No users found.</div>}
        </div>
    </div>
  );
}
