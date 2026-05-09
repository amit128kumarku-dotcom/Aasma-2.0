import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { auth, db } from '../lib/firebase';
import { collection, query, where, orderBy, limit, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, CreditCard, ChevronRight, Clock, AlertTriangle, Edit2, Archive, Loader2, Camera } from 'lucide-react';
import { uploadImageToCloudinary } from '../lib/api';

import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [latestSub, setLatestSub] = useState<any>(null);
  
  // Profile editing state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
     if (!user) return;
     const q = query(collection(db, 'user_subscriptions'), where('userId', '==', user.uid), orderBy('created_at', 'desc'), limit(1));
     const unsub = onSnapshot(q, (snap) => {
         if (!snap.empty) {
             setLatestSub({ id: snap.docs[0].id, ...snap.docs[0].data() });
         } else {
             setLatestSub(null);
         }
     }, (error) => {
         handleFirestoreError(error, OperationType.LIST, 'user_subscriptions');
     });
     return () => unsub();
  }, [user]);

  useEffect(() => {
    if (user?.name) {
      setEditName(user.name);
    }
  }, [user?.name]);

  const handleLogout = () => {
    auth.signOut();
    navigate('/login');
  };

  const saveProfile = async () => {
    if (!user || !editName.trim()) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        name: editName.trim()
      });
      setIsEditing(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user || !e.target.files || !e.target.files[0]) return;
    
    setUploadingImage(true);
    try {
      const file = e.target.files[0];
      const url = await uploadImageToCloudinary(file);
      await updateDoc(doc(db, 'users', user.uid), {
        profileImage: url
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    } finally {
      setUploadingImage(false);
    }
  };

  const isActive = user?.subscriptionStatus === 'Active' || user?.subscriptionStatus === 'approved' || (user?.rewardSubscriptionEnd && user.rewardSubscriptionEnd > Date.now());

  return (
    <div className="flex flex-col p-4 pb-24">
      {/* Profile Header */}
      <div className="flex flex-col items-center mt-6 mb-8 text-center bg-[#0a0a0a]/80 backdrop-blur-xl p-6 rounded-2xl border border-white/5 shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
        <div className="relative mb-4 group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImageUpload} 
            accept="image/*" 
            className="hidden" 
          />
          <div className="relative w-24 h-24 rounded-full border-2 border-white/10 overflow-hidden bg-gray-900 shadow-xl group-hover:border-blue-500/50 transition-colors">
             {uploadingImage ? (
                <div className="w-full h-full flex items-center justify-center bg-black/50">
                   <Loader2 size={24} className="text-white animate-spin" />
                </div>
             ) : (
                <img src={user?.profileImage || `https://api.dicebear.com/7.x/initials/svg?seed=${user?.name}`} 
                     className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" />
             )}
             <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={24} className="text-white" />
             </div>
          </div>
          {isActive && (
            <div className="absolute bottom-0 right-0 bg-gradient-to-br from-green-400 to-green-600 rounded-full p-1.5 border-2 border-[#1a1a1a] shadow-lg" title="Verified Active Subscriber">
               <ShieldCheck size={16} className="text-white" />
            </div>
          )}
        </div>
        
        {isEditing ? (
          <div className="flex items-center gap-2 mb-2 w-full max-w-xs">
            <input 
               type="text" 
               value={editName}
               onChange={(e) => setEditName(e.target.value)}
               className="w-full bg-black/50 border border-white/20 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-center text-lg font-bold"
               autoFocus
            />
            <button onClick={saveProfile} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-bold shadow-md hover:bg-blue-500 transition-colors">
               Save
            </button>
            <button onClick={() => setIsEditing(false)} className="bg-gray-800 text-white px-3 py-1.5 rounded-lg text-sm font-bold hover:bg-gray-700 transition-colors">
               Cancel
            </button>
          </div>
        ) : (
          <h2 className="text-xl font-bold tracking-tight mb-1 flex items-center justify-center gap-2 group cursor-pointer text-white" onClick={() => setIsEditing(true)}>
              {user?.name}
              <Edit2 size={14} className="text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity" />
              {isActive && <span className="bg-gradient-to-r from-green-500 to-emerald-500 text-white text-[10px] uppercase font-bold px-2 py-0.5 rounded-full shadow-sm">Pro</span>}
          </h2>
        )}
        <p className="text-gray-400 text-sm mb-2">{user?.email}</p>
        <div className="text-[10px] text-gray-500 bg-white/5 px-3 py-1 rounded-full font-mono font-medium tracking-widest border border-white/5">PASSWORD: ••••••••</div>
      </div>

      <div className="space-y-4">
        {!isActive ? (
          latestSub && (latestSub.status === 'pending' || latestSub.status === 'rejected') ? (
            <button onClick={() => navigate(`/transaction/${latestSub.id}?type=subscription`)} className={`w-full p-4 rounded-xl flex items-center justify-between transition-all group shadow-lg ${latestSub.status === 'pending' ? 'bg-gradient-to-r from-yellow-600 to-yellow-500 shadow-yellow-900/20' : 'bg-gradient-to-r from-red-600 to-red-500 shadow-red-900/20'} hover:scale-[1.02]`}>
              <div className="flex items-center gap-3 font-semibold text-white">
                <div className="bg-white/20 p-2.5 rounded-lg group-hover:scale-110 transition-transform shadow-inner">
                    {latestSub.status === 'pending' ? <Clock size={20} className="text-white" /> : <AlertTriangle size={20} className="text-white" />}
                </div>
                <div className="flex flex-col items-start gap-0.5">
                   <span className="leading-tight">{latestSub.status === 'pending' ? 'Subscription Pending' : 'Subscription Rejected'}</span>
                   <span className="text-white/80 text-xs font-medium">Click to view details</span>
                </div>
              </div>
              <ChevronRight className="text-white/60" />
            </button>
          ) : (
            <button onClick={() => navigate('/subscription')} className="w-full bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 p-4 rounded-xl flex items-center justify-between transition-all group shadow-[0_10px_25px_-5px_rgba(220,38,38,0.4)] hover:shadow-[0_15px_30px_-5px_rgba(220,38,38,0.5)] hover:-translate-y-1">
              <div className="flex items-center gap-3 font-bold text-white tracking-wide">
                <div className="bg-white/20 p-2.5 rounded-xl group-hover:rotate-6 transition-transform shadow-inner text-white"><CreditCard size={22} /></div>
                <span>Get Premium Subscription</span>
              </div>
              <ChevronRight className="text-white/60 group-hover:translate-x-1 transition-transform" />
            </button>
          )
        ) : (
          <div className="w-full bg-green-500/10 border border-green-500/30 p-4 rounded-xl flex items-center justify-between text-green-400 font-semibold shadow-inner backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <ShieldCheck size={22} className="text-green-500 drop-shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
              <span className="tracking-wide">Subscription Active</span>
            </div>
            {user?.rewardSubscriptionEnd && (
               <span className="text-xs text-green-500/70">Valid till {new Date(user.rewardSubscriptionEnd).toLocaleDateString()}</span>
            )}
          </div>
        )}

        <button onClick={() => navigate('/records')} className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 p-4 rounded-xl flex items-center justify-between transition-all group shadow-[0_10px_25px_-5px_rgba(79,70,229,0.4)] hover:shadow-[0_15px_30px_-5px_rgba(79,70,229,0.5)] hover:-translate-y-1">
            <div className="flex items-center gap-3 font-bold text-white tracking-wide">
              <div className="bg-white/20 p-2.5 rounded-xl group-hover:rotate-6 transition-transform shadow-inner text-white"><Archive size={22} /></div>
              <span>My Records</span>
            </div>
            <ChevronRight className="text-white/60 group-hover:translate-x-1 transition-transform" />
        </button>

        <button onClick={handleLogout} className="w-full bg-[#111] hover:bg-red-500/10 border border-white/5 hover:border-red-500/30 p-4 rounded-xl flex items-center justify-center text-gray-400 hover:text-red-500 transition-all font-semibold gap-2 mt-4 hover:shadow-[0_0_20px_rgba(239,68,68,0.15)]">
            <LogOut size={20} />
            Logout
        </button>
      </div>
    </div>
  );
}

