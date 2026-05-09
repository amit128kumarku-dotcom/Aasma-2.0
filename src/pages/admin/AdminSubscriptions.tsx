import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../lib/firebase';
import { doc, updateDoc, collection, onSnapshot, query, orderBy, setDoc, writeBatch, getDoc, getDocs, where } from 'firebase/firestore';
import { Check, X, Search, FileText, Copy, CheckCircle, AlertCircle, XCircle, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function AdminSubscriptions() {
  const [subs, setSubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending'|'approved'|'rejected'|'expired'>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  // Selection state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Modals
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingIds, setRejectingIds] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'user_subscriptions'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
        setSubs(snap.docs.map(d => ({id: d.id, ...d.data()})));
        setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleStatus = async (ids: string[], newStatus: 'approved' | 'rejected', reason?: string) => {
    setProcessing(true);
    try {
        const batch = writeBatch(db);
        const rewardPromises: Promise<void>[] = [];
        
        for (const id of ids) {
            const sub = subs.find(s => s.id === id);
            if (!sub) continue;
            
            const subRef = doc(db, 'user_subscriptions', id);
            const updateData: any = { status: newStatus };
            
            if (newStatus === 'approved') {
                const userId = sub.userId || sub.user_id;
                let newStart = Date.now();
                
                if (userId) {
                    let userRef = doc(db, 'users', userId);
                    try {
                        const userSnap = await getDoc(userRef);
                        if (userSnap.exists()) {
                            const userData = userSnap.data();
                            if (userData.subscriptionStatus === 'Active' && userData.subscriptionExpiryDate > Date.now()) {
                                newStart = userData.subscriptionExpiryDate; // stack it
                            }
                        }
                    } catch(e) {}
                    
                    updateData.startDate = newStart;
                    const newExpiry = newStart + ((sub.durationDays || 30) * 24 * 60 * 60 * 1000);
                    updateData.expiryDate = newExpiry;
                    
                    batch.update(subRef, updateData);
                    batch.set(userRef, { 
                        subscriptionStatus: 'Active',
                        subscriptionExpiryDate: newExpiry 
                    }, { merge: true });
                    
                    // Trigger reward logic
                    rewardPromises.push((async () => {
                            try {
                                const userSnap = await getDoc(userRef);
                                if (userSnap.exists()) {
                                    const userData = userSnap.data();
                                    const referredBy = userData.referredBy;
                                    if (referredBy) {
                                        // Make sure we haven't given a reward for this subscription id
                                        const logQuery = query(collection(db, 'reward_logs'), where('subscriptionId', '==', id));
                                        const logSnap = await getDocs(logQuery);
                                        if (logSnap.empty) {
                                            // Find referrer user ID
                                            const refUsersQuery = query(collection(db, 'referral_users'), where('referralId', '==', referredBy));
                                            const refUsersSnap = await getDocs(refUsersQuery);
                                            if (!refUsersSnap.empty) {
                                                const referrerId = refUsersSnap.docs[0].id;
                                                const referrerRef = doc(db, 'users', referrerId);
                                                const referrerSnap = await getDoc(referrerRef);
                                                if (referrerSnap.exists()) {
                                                    const rData = referrerSnap.data();
                                                    const now = Date.now();
                                                    const currentEnd = rData.rewardSubscriptionEnd || 0;
                                                    const newStart = Math.max(now, currentEnd);
                                                    const newEnd = newStart + (24 * 60 * 60 * 1000); // 24 hours

                                                    await updateDoc(referrerRef, {
                                                        rewardSubscriptionStart: newStart,
                                                        rewardSubscriptionEnd: newEnd
                                                    });

                                                    await setDoc(doc(collection(db, 'reward_logs')), {
                                                        referrerId,
                                                        referredUserId: userId,
                                                        subscriptionId: id,
                                                        rewardStart: newStart,
                                                        rewardEnd: newEnd,
                                                        timestamp: now
                                                    });
                                                }
                                            }
                                        }
                                    }
                                }
                            } catch (e) {
                                console.error("Error processing reward:", e);
                            }
                    })());
                } else {
                     // No userId, just approve
                     updateData.startDate = newStart;
                     updateData.expiryDate = newStart + ((sub.durationDays || 30) * 24 * 60 * 60 * 1000);
                     batch.update(subRef, updateData);
                }
            } else {
                if (newStatus === 'rejected' && reason) {
                    updateData.rejectReason = reason;
                }
                batch.update(subRef, updateData);
                
                const userId = sub.userId || sub.user_id;
                if (userId) {
                    const userRef = doc(db, 'users', userId);
                    const fireStatus = newStatus === 'rejected' ? 'None' : 'Pending';
                    batch.set(userRef, { subscriptionStatus: fireStatus }, { merge: true });
                }
            }
        }
        
        await batch.commit();
        await Promise.all(rewardPromises);
        
        // Trigger Notifications
        import('../../lib/notificationEngine').then(module => {
            const engine = module.NotificationEngine;
            ids.forEach(id => {
                const sub = subs.find(s => s.id === id);
                if (!sub) return;
                const userId = sub.userId || sub.user_id;
                if (!userId) return;

                if (newStatus === 'approved') {
                    engine.sendApproval(userId, sub.planName || 'Subscription Plan', 'Subscription');
                } else if (newStatus === 'rejected') {
                    engine.sendRejection(userId, sub.planName || 'Subscription Plan', 'Subscription', reason || 'Payment verification failed.');
                }
            });
        });
        
        // Reset selection if batch applied
        if (selectionMode) {
             setSelectionMode(false);
             setSelectedIds(new Set());
        }
        
    } catch (err) {
        console.error(err);
        alert('Failed to update status');
    } finally {
        setProcessing(false);
    }
  };

  const toggleSelection = (id: string) => {
      const newSet = new Set(selectedIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      setSelectedIds(newSet);
      if (newSet.size === 0) setSelectionMode(false);
  };

  const handleCardClick = (id: string, e: React.MouseEvent) => {
      if (selectionMode) {
          e.preventDefault();
          toggleSelection(id);
      }
  };

  const pressTimer = useRef<NodeJS.Timeout | null>(null);
  
  const handlePointerDown = (id: string) => {
      if (selectionMode) return;
      pressTimer.current = setTimeout(() => {
          setSelectionMode(true);
          setSelectedIds(new Set([id]));
      }, 500); // 500ms for long press
  };

  const handlePointerUpOrCancel = () => {
      if (pressTimer.current) {
          clearTimeout(pressTimer.current);
          pressTimer.current = null;
      }
  };

  const handleApproveSelected = () => {
      handleStatus(Array.from(selectedIds), 'approved');
  };

  const handleRejectSelected = () => {
      setRejectingIds(Array.from(selectedIds));
      setRejectReason('');
      setRejectModalOpen(true);
  };

  const confirmReject = async () => {
      await handleStatus(rejectingIds, 'rejected', rejectReason);
      setRejectModalOpen(false);
  };

  const copyToClipboard = (text: string, e: React.MouseEvent) => {
      e.stopPropagation();
      navigator.clipboard.writeText(text);
      // Could show a brief toast here
  };

  const filtered = subs.filter((s:any) => {
      if (s.status !== tab) return false;
      if (searchQuery) {
          const q = searchQuery.toLowerCase();
          return (s.userName?.toLowerCase().includes(q) || s.userEmail?.toLowerCase().includes(q) || s.transactionId?.toLowerCase().includes(q));
      }
      return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] relative pb-20 md:pb-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
            <h2 className="text-2xl font-bold tracking-tight">Subscription Requests</h2>
            <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                    type="text" 
                    placeholder="Search users, txn ID..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-[#1a1a1a] border border-gray-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                />
            </div>
        </div>
        
        {/* Tabs */}
        <div className="flex gap-2 border-b border-gray-800 pb-4 mb-6 overflow-x-auto no-scrollbar">
            {(['pending', 'approved', 'rejected', 'expired'] as const).map(t => (
                <button 
                  key={t} onClick={() => { setTab(t); setSelectionMode(false); setSelectedIds(new Set()); }}
                  className={`px-5 py-2 text-sm font-semibold capitalize rounded-full transition-colors shrink-0 ${tab === t ? 
                      (t === 'pending' ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20' : 
                       t === 'approved' ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 
                       t === 'rejected' ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 
                       'bg-gray-500/10 text-gray-400 border border-gray-500/20') 
                      : 'bg-[#1a1a1a] border border-gray-800 text-gray-500 hover:text-gray-300'}`}
                >
                    {t}
                </button>
            ))}
        </div>

        <div className="flex-1 overflow-y-auto w-full no-scrollbar">
            {loading ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-24">
                    {[1,2,3,4].map(i => (
                        <div key={i} className="bg-[#1a1a1a] border border-gray-800 rounded-2xl h-80 animate-pulse"></div>
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-gray-500">
                    <Clock size={48} className="mb-4 opacity-20" />
                    <p className="text-lg">No {tab} requests found.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-24">
                    <AnimatePresence>
                        {filtered.map((s: any) => {
                            const isSelected = selectedIds.has(s.id);
                            const amount = s.amount ? `₹${s.amount}` : 'Plan Specific';
                            const pTime = s.created_at ? new Date(s.created_at).toLocaleString() : 'N/A';
                            const expDate = s.expiryDate ? new Date(s.expiryDate).toLocaleDateString() : 'Pending Auth';

                            return (
                                <motion.div 
                                    layout
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    key={s.id} 
                                    onPointerDown={() => handlePointerDown(s.id)}
                                    onPointerUp={handlePointerUpOrCancel}
                                    onPointerCancel={handlePointerUpOrCancel}
                                    onClick={(e) => handleCardClick(s.id, e)}
                                    className={`relative bg-[#111111] border rounded-2xl overflow-hidden shadow-lg transition-all duration-200 select-none ${isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-800/80 hover:border-gray-700'}`}
                                >
                                    {/* Selection Overlay */}
                                    {selectionMode && (
                                        <div className="absolute top-4 right-4 z-20 pointer-events-none">
                                            <div className={`w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors ${isSelected ? 'bg-blue-500 border-blue-500' : 'border-gray-600 bg-black/50'}`}>
                                                {isSelected && <Check size={16} className="text-white" strokeWidth={3} />}
                                            </div>
                                        </div>
                                    )}

                                    {/* Top Header: User Profile */}
                                    <div className="p-4 border-b border-gray-800/60 flex items-center gap-4 bg-[#161616]">
                                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-xl text-white shadow-inner flex-shrink-0">
                                            {(s.userName || s.userEmail || '?').charAt(0).toUpperCase()}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold text-white truncate text-base">{s.userName || 'Unknown User'}</h4>
                                            <p className="text-xs text-gray-400 truncate">{s.userEmail || 'No Email'}</p>
                                        </div>
                                        {/* Status Badge */}
                                        {!selectionMode && (
                                            <div className="flex-shrink-0 ml-2 flex gap-1">
                                                {s.verificationStatus === 'system-verified' && s.status === 'pending' && (
                                                    <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1">
                                                        <CheckCircle size={10} /> AI Verified
                                                    </span>
                                                )}
                                                <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest ${
                                                    s.status === 'approved' ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 
                                                    s.status === 'rejected' ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 
                                                    s.status === 'expired' ? 'bg-gray-500/10 text-gray-500 border border-gray-500/20' :
                                                    'bg-yellow-500/10 text-yellow-500 border border-yellow-500/20'}`}>
                                                    {s.status}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="p-5 flex flex-col md:flex-row gap-6">
                                        {/* Left Side: Screenshot */}
                                        <div className="w-full md:w-2/5 flex flex-col gap-2">
                                            <div 
                                                className="relative aspect-[9/16] max-h-[300px] w-full bg-black/50 rounded-xl border border-gray-800 overflow-hidden cursor-pointer group"
                                                onClick={(e) => { e.stopPropagation(); setPreviewImage(s.screenshotUrl || null); }}
                                            >
                                                {s.screenshotUrl ? (
                                                    <img src={s.screenshotUrl} className="w-full h-full object-contain" alt="Payment Proof" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">No Image</div>
                                                )}
                                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none backdrop-blur-sm">
                                                    <span className="text-xs font-bold bg-white text-black px-3 py-1.5 rounded-full flex gap-1 items-center"><FileText size={14}/> Enlarge</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right Side: Details */}
                                        <div className="w-full md:w-3/5 flex flex-col">
                                            <div className="grid grid-cols-2 gap-4 mb-4">
                                                <div className="bg-gray-900/50 p-3 rounded-xl border border-gray-800/60">
                                                    <div className="text-[10px] uppercase text-gray-500 font-bold mb-1 tracking-widest">Expected Amount</div>
                                                    <div className="text-xl font-bold text-emerald-400">{amount}</div>
                                                </div>
                                                <div className="bg-gray-900/50 p-3 rounded-xl border border-gray-800/60">
                                                    <div className="text-[10px] uppercase text-gray-500 font-bold mb-1 tracking-widest">Duration</div>
                                                    <div className="text-xl font-bold text-white">{s.durationDays ? `${s.durationDays} Days` : 'N/A'}</div>
                                                </div>
                                            </div>

                                            <div className="space-y-3 mb-6">
                                                <div>
                                                    <div className="text-[10px] uppercase text-gray-500 font-bold mb-1 tracking-widest">Payment Time</div>
                                                    <div className="text-sm text-gray-300 font-medium">{pTime}</div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] uppercase text-gray-500 font-bold mb-1 tracking-widest">Valid Until</div>
                                                    <div className="text-sm text-gray-300 font-medium">{expDate}</div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] uppercase text-gray-500 font-bold mb-1 tracking-widest">Transaction ID</div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-mono bg-blue-900/20 text-blue-400 px-2.5 py-1 rounded-md border border-blue-500/20 break-all">
                                                            {s.transactionId || 'Unknown'}
                                                        </span>
                                                        {s.transactionId && (
                                                            <button 
                                                                onClick={(e) => copyToClipboard(s.transactionId, e)}
                                                                className="p-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-md transition-colors"
                                                                title="Copy ID"
                                                            >
                                                                <Copy size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                {s.rejectReason && (
                                                    <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-xl mt-2">
                                                        <div className="text-[10px] uppercase text-red-500 font-bold mb-1 tracking-widest">Rejection Reason</div>
                                                        <div className="text-xs text-red-200">{s.rejectReason}</div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Action Buttons (Individual) */}
                                            {tab === 'pending' && !selectionMode && (
                                                <div className="mt-auto grid grid-cols-2 gap-3">
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); setRejectingIds([s.id]); setRejectReason(''); setRejectModalOpen(true); }}
                                                        disabled={processing}
                                                        className="py-2.5 rounded-xl border border-red-500/30 text-red-400 font-bold text-sm hover:bg-red-500/10 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                                                    >
                                                        <XCircle size={16} /> Reject
                                                    </button>
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); handleStatus([s.id], 'approved'); }}
                                                        disabled={processing}
                                                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-900/20 transition-all active:scale-95 flex justify-center items-center gap-2 disabled:opacity-50"
                                                    >
                                                        <CheckCircle size={16} /> Approve
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </div>
            )}
        </div>

        {/* Bottom Action Bar for Multi-select */}
        <AnimatePresence>
            {selectionMode && selectedIds.size > 0 && (
                <motion.div 
                    initial={{ y: 100 }}
                    animate={{ y: 0 }}
                    exit={{ y: 100 }}
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-700 shadow-2xl rounded-2xl p-4 flex items-center gap-6 z-40 w-[90%] md:w-auto"
                >
                    <div className="text-white font-bold whitespace-nowrap">
                        <span className="text-blue-400">{selectedIds.size}</span> selected
                    </div>
                    <div className="flex items-center gap-3 w-full md:w-auto">
                        <button 
                            onClick={handleRejectSelected}
                            className="flex-1 md:flex-none px-6 py-2.5 rounded-xl border border-red-500/30 text-red-400 font-bold text-sm hover:bg-red-500/10 transition-colors"
                        >
                            Reject
                        </button>
                        <button 
                            onClick={handleApproveSelected}
                            className="flex-1 md:flex-none px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-900/20 transition-all"
                        >
                            Approve
                        </button>
                    </div>
                    <button onClick={() => { setSelectionMode(false); setSelectedIds(new Set()); }} className="p-2 bg-gray-800 hover:bg-gray-700 rounded-full text-gray-400 transition-colors ml-auto md:ml-0">
                        <X size={20} />
                    </button>
                </motion.div>
            )}
        </AnimatePresence>

        {/* Image Preview Modal */}
        <AnimatePresence>
            {previewImage && (
                <motion.div 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out"
                    onClick={() => setPreviewImage(null)}
                >
                    <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col items-center justify-center">
                        <img src={previewImage} alt="Preview" className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl" />
                        <button className="absolute top-4 right-4 bg-black/50 text-white p-2 rounded-full hover:bg-black/80 transition-colors backdrop-blur-sm">
                            <X size={24} />
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>

        {/* Reject Reason Modal */}
        <AnimatePresence>
            {rejectModalOpen && (
                <motion.div 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <motion.div 
                        initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
                        className="bg-[#161616] border border-gray-800 rounded-2xl p-6 w-full max-w-md shadow-2xl"
                    >
                        <div className="flex items-center gap-3 text-red-500 mb-4">
                            <AlertCircle size={24} />
                            <h3 className="text-lg font-bold text-white">Provide Rejection Reason</h3>
                        </div>
                        <p className="text-gray-400 text-sm mb-4 leading-relaxed">
                            Please explain why you are rejecting {rejectingIds.length > 1 ? `these ${rejectingIds.length} requests` : 'this request'}. This reason will be recorded and visible.
                        </p>
                        
                        <textarea 
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="E.g., Transaction ID does not match, blurry screenshot..."
                            className="w-full bg-[#0a0a0a] border border-gray-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 min-h-[120px] mb-6 resize-none placeholder-gray-600 transition-all font-medium"
                            autoFocus
                        />
                        
                        <div className="flex gap-3">
                            <button 
                                onClick={() => setRejectModalOpen(false)}
                                className="flex-1 py-3 text-sm text-gray-400 font-bold hover:text-white bg-gray-900 hover:bg-gray-800 rounded-xl transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={confirmReject}
                                disabled={!rejectReason.trim() || processing}
                                className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-red-900/20"
                            >
                                {processing ? 'Processing...' : 'Confirm Reject'}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    </div>
  );
}

