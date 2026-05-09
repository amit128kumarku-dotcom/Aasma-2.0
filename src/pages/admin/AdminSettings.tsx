import React, { useState, useEffect } from 'react';
import { Settings, Save, Smartphone, QrCode, CreditCard, Upload, Loader2, Database, Cloud, Bot, KeyRound, Wifi, WifiOff } from 'lucide-react';
import { doc, getDoc, setDoc, onSnapshot, collection, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { uploadImageToCloudinary } from '../../lib/api';
import SubscriptionPlanManager from '../../components/admin/SubscriptionPlanManager';

export default function AdminSettings() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState({
    upiId: '',
    phoneNumber: '',
    upiAccountHolderName: '',
  });

  // AI Config
  const [aiKey, setAiKey] = useState('');
  const [aiSaving, setAiSaving] = useState(false);
  const [aiStatus, setAiStatus] = useState<'LOADING' | 'CONNECTED' | 'IDLE'>('LOADING');

  // Storage Stats
  const [firebaseUsed, setFirebaseUsed] = useState(0);
  const [cloudinaryUsed, setCloudinaryUsed] = useState(0);
  const FIREBASE_LIMIT = 1024 * 1024 * 1024; // 1GB
  const CLOUDINARY_LIMIT = 25 * 1024 * 1024 * 1024; // 25GB
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'payment'), (docSnap) => {
        if (docSnap.exists()) {
            setData(docSnap.data() as any);
        }
    });

    const unsubStats = onSnapshot(doc(db, 'system', 'storageStats'), (docSnap) => {
       if (docSnap.exists()) {
           const s = docSnap.data();
           setCloudinaryUsed(s.cloudinaryBytes || 0);
       }
    });

    const calculateFirestoreSize = async () => {
        try {
           const collections = ['videos', 'users', 'purchases', 'subscriptions', 'user_subscriptions'];
           let totalBytes = 0;
           for(const c of collections) {
               const snap = await getDocs(collection(db, c));
               snap.docs.forEach(d => {
                   totalBytes += new Blob([JSON.stringify(d.data())]).size;
               });
           }
           setFirebaseUsed(totalBytes);
           setStatsLoading(false);
        } catch (e) {
            console.error("Failed to calc size", e);
            setStatsLoading(false);
        }
    };
    
    calculateFirestoreSize();
    
    // Check AI status
    fetch('/api/settings/aikey/status')
      .then(res => res.json())
      .then(data => setAiStatus(data.status))
      .catch(() => setAiStatus('IDLE'));
    
    return () => { unsub(); unsubStats(); };
  }, []);

  const uploadToCloudinary = async (file: File): Promise<string> => {
    return uploadImageToCloudinary(file);
  };

  const updateCloudinaryStats = async (bytes: number) => {
      try {
          const statsRef = doc(db, 'system', 'storageStats');
          const snap = await getDoc(statsRef);
          if(snap.exists()) {
              await setDoc(statsRef, { cloudinaryBytes: (snap.data().cloudinaryBytes || 0) + bytes }, { merge: true });
          } else {
              await setDoc(statsRef, { cloudinaryBytes: bytes, firebaseBytes: 0 });
          }
      } catch (e) {
          console.error(e);
      }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.upiAccountHolderName) return alert("Account Holder Name is mandatory");

    setLoading(true);
    try {
        await setDoc(doc(db, 'settings', 'payment'), {
            ...data
        }, { merge: true });
        
        alert('Settings saved successfully!');
    } catch (err: any) {
        console.error(err);
        alert("Failed to save: " + err.message);
    }
    setLoading(false);
  };

  const handleSaveAiKey = async (e: React.FormEvent) => {
     e.preventDefault();
     if (!aiKey) return;
     setAiSaving(true);
     try {
         const res = await fetch('/api/settings/aikey', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({ apiKey: aiKey })
         });
         const data = await res.json();
         if (data.success) {
             setAiStatus('CONNECTED');
             setAiKey('');
             
             // Log the action without sensitive key data
             await setDoc(doc(collection(db, 'ai_learning_logs', 'global', 'events')), {
                 userId: 'admin',
                 action_type: 'AI_CONFIG_UPDATED',
                 status: 'success',
                 timestamp: new Date().toISOString() // Or serverTimestamp if imported
             });

             alert('AI Configuration updated successfully!');
         } else {
             await setDoc(doc(collection(db, 'ai_learning_logs', 'global', 'events')), {
                 userId: 'admin',
                 action_type: 'AI_CONFIG_UPDATED',
                 status: 'error',
                 details: data.error || 'Failed',
                 timestamp: new Date().toISOString()
             });
             alert(data.error || 'Failed to update key');
         }
     } catch (e: any) {
         console.error(e);
         await setDoc(doc(collection(db, 'ai_learning_logs', 'global', 'events')), {
             userId: 'admin',
             action_type: 'AI_CONFIG_UPDATED',
             status: 'error',
             details: e.message,
             timestamp: new Date().toISOString()
         });
         alert('Failed: ' + e.message);
     }
     setAiSaving(false);
  };

  const formatBytes = (bytes: number) => {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold flex items-center gap-2 text-white">
          <Settings className="text-blue-500" />
          System Settings
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="col-span-1 border border-gray-800 bg-[#1a1a1a] rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-gray-800 flex items-center gap-2 font-bold text-lg text-white">
            <Settings size={18} /> Configuration
          </div>
          <div className="p-4 flex items-center gap-3 font-semibold text-white border-l-4 border-blue-500 bg-blue-500/10 cursor-pointer transition-colors">
            <CreditCard size={18} className="text-blue-400" /> Payment & Billing
          </div>
        </div>

        <div className="col-span-2 border border-gray-800 bg-[#1a1a1a] rounded-xl overflow-hidden">
           <div className="p-6 border-b border-gray-800 bg-gray-900/50">
               <h3 className="text-lg font-bold flex items-center gap-2 text-white">
                 <CreditCard size={20} className="text-blue-500" /> Payment Settings
               </h3>
           </div>
           
           <form onSubmit={handleSave} className="p-6 space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">UPI ID</label>
                  <input
                    type="text" required
                    value={data.upiId} onChange={e => setData({...data, upiId: e.target.value})}
                    placeholder="e.g. yourname@ybl"
                    className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">UPI Account Holder Name</label>
                  <input
                    type="text" required
                    value={data.upiAccountHolderName} onChange={e => setData({...data, upiAccountHolderName: e.target.value})}
                    placeholder="Mandatory field"
                    className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Phone Number</label>
                  <input
                    type="text" 
                    value={data.phoneNumber} onChange={e => setData({...data, phoneNumber: e.target.value})}
                    placeholder="For GPay/PhonePe"
                    className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-56 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-8 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                  {loading ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
           </form>

           <div className="border-t border-gray-800">
               <SubscriptionPlanManager />
           </div>
        </div>

        {/* AI Settings Column */}
        <div className="col-span-1 lg:col-span-3 border border-gray-800 bg-[#1a1a1a] rounded-xl overflow-hidden mt-6">
            <div className="p-6 border-b border-gray-800 bg-gray-900/50 flex items-center justify-between">
               <h3 className="text-lg font-bold flex items-center gap-2 text-white">
                 <Bot size={20} className="text-purple-500" /> AI Configuration
               </h3>
               <div className={`text-xs px-3 py-1 rounded-full flex items-center gap-1.5 font-bold ${aiStatus === 'CONNECTED' ? 'bg-green-500/20 text-green-400' : aiStatus === 'LOADING' ? 'bg-gray-800 text-gray-400' : 'bg-red-500/20 text-red-400'}`}>
                   {aiStatus === 'CONNECTED' ? <Wifi size={12}/> : <WifiOff size={12}/>}
                   {aiStatus}
               </div>
            </div>
            <form onSubmit={handleSaveAiKey} className="p-6">
                <p className="text-sm text-gray-400 mb-6 max-w-3xl">Securely configure the Google AI Studio API key for Aasma Assistant. This key is stored encrypted in the backend database and never exposed to the client browser. You can update it here anytime.</p>
                <div className="max-w-2xl">
                    <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2 flex items-center gap-2"><KeyRound size={14}/> Enter Google AI API Key</label>
                    <div className="flex gap-4">
                        <input
                            type="password" required
                            value={aiKey} onChange={e => setAiKey(e.target.value)}
                            placeholder="AIzaSy..."
                            className="flex-1 bg-black border border-gray-800 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 font-mono tracking-widest"
                        />
                        <button
                            type="submit"
                            disabled={aiSaving || !aiKey}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 px-6 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 min-w-[120px]"
                        >
                            {aiSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                            {aiSaving ? 'Saving...' : 'Update'}
                        </button>
                    </div>
                </div>
            </form>
        </div>

        {/* Dashboard Storage Info */}
        <div className="col-span-1 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div className="bg-[#1a1a1a] rounded-xl border border-gray-800 p-6 flex flex-col justify-center">
                <h3 className="text-sm font-bold flex items-center gap-2 uppercase tracking-widest text-gray-400 mb-6">
                    <Database size={16} className="text-amber-500"/> Firebase Database Storage
                </h3>
                {statsLoading ? <div className="text-xs text-gray-500 animate-pulse">Loading stats...</div> : (
                    <div>
                        <div className="flex justify-between items-end mb-2 text-sm font-bold">
                            <span className="text-white text-2xl">{formatBytes(firebaseUsed)}</span>
                            <span className="text-gray-500 uppercase text-xs">of 1GB Used</span>
                        </div>
                        <div className="w-full bg-black rounded-full h-2 border border-gray-800 overflow-hidden">
                            <div className="bg-amber-500 h-full rounded-full transition-all duration-1000" style={{ width: `${Math.min((firebaseUsed / FIREBASE_LIMIT) * 100, 100)}%` }}></div>
                        </div>
                        <div className="text-right text-xs text-gray-500 font-mono mt-1">{((firebaseUsed / FIREBASE_LIMIT) * 100).toFixed(2)}%</div>
                    </div>
                )}
            </div>

            <div className="bg-[#1a1a1a] rounded-xl border border-gray-800 p-6 flex flex-col justify-center">
                <h3 className="text-sm font-bold flex items-center gap-2 uppercase tracking-widest text-gray-400 mb-6">
                    <Cloud size={16} className="text-blue-500"/> Cloudinary Media Storage
                </h3>
                {statsLoading ? <div className="text-xs text-gray-500 animate-pulse">Loading stats...</div> : (
                    <div>
                        <div className="flex justify-between items-end mb-2 text-sm font-bold">
                            <span className="text-white text-2xl">{formatBytes(cloudinaryUsed)}</span>
                            <span className="text-gray-500 uppercase text-xs">of 25GB Used</span>
                        </div>
                        <div className="w-full bg-black rounded-full h-2 border border-gray-800 overflow-hidden">
                            <div className="bg-blue-500 h-full rounded-full transition-all duration-1000" style={{ width: `${Math.min((cloudinaryUsed / CLOUDINARY_LIMIT) * 100, 100)}%` }}></div>
                        </div>
                        <div className="text-right text-xs text-gray-500 font-mono mt-1">{((cloudinaryUsed / CLOUDINARY_LIMIT) * 100).toFixed(2)}%</div>
                    </div>
                )}
            </div>
        </div>

      </div>
    </div>
  );
}
