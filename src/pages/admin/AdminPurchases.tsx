import { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { CheckCircle, XCircle, Search, Eye, X, Loader2 } from 'lucide-react';

export default function AdminPurchases() {
    const [purchases, setPurchases] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');

    // Modal state
    const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [showRejectInput, setShowRejectInput] = useState(false);
    const [processing, setProcessing] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'purchases'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snap) => {
            setPurchases(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        return () => unsub();
    }, []);

    const handleUpdateStatus = async (status: 'approved' | 'rejected') => {
        if (!selectedPurchase) return;
        setProcessing(true);
        try {
            await updateDoc(doc(db, 'purchases', selectedPurchase.id), { 
                status,
                ...(status === 'rejected' ? { rejectReason } : {})
            });
            if (selectedPurchase.sessionId) {
                 await updateDoc(doc(db, 'payment_sessions', selectedPurchase.sessionId), {
                     status
                 });
            }
            
            // Trigger Notification
            import('../../lib/notificationEngine').then(module => {
                const engine = module.NotificationEngine;
                if (status === 'approved') {
                    engine.sendApproval(selectedPurchase.userId, selectedPurchase.linkTitle || 'Product', 'Product');
                } else {
                    engine.sendRejection(selectedPurchase.userId, selectedPurchase.linkTitle || 'Product', 'Product', rejectReason || 'Payment verification failed.');
                }
            });

            setSelectedPurchase(null);
            setShowRejectInput(false);
            setRejectReason('');
        } catch (error) {
            console.error("Failed to update status", error);
            alert("Failed to update status");
        }
        setProcessing(false);
    };

    const filteredPurchases = purchases.filter(p => 
        p.userEmail?.toLowerCase().includes(searchQuery.toLowerCase()) || 
        p.transactionId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.linkTitle?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="flex flex-col h-full bg-[#0a0a0a]">
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold tracking-tight text-white">Purchase Approvals</h2>
                <div className="relative w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input 
                        type="text" 
                        placeholder="Search email, txn ID, link..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-[#1a1a1a] border border-gray-800 rounded-full pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                    />
                </div>
            </div>

            <div className="bg-[#1a1a1a] rounded-xl border border-gray-800 overflow-hidden flex-1 overflow-x-auto overflow-y-auto">
                <table className="w-full text-left text-sm relative">
                    <thead className="bg-[#272727] text-gray-400 font-medium sticky top-0 z-10 shadow-sm">
                        <tr>
                            <th className="px-6 py-4">User</th>
                            <th className="px-6 py-4">Link (Item)</th>
                            <th className="px-6 py-4">Amount</th>
                            <th className="px-6 py-4">Transaction ID</th>
                            <th className="px-6 py-4">Status</th>
                            <th className="px-6 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {filteredPurchases.map(purchase => (
                            <tr key={purchase.id} className="hover:bg-gray-800/50 transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="text-white font-medium">{purchase.userName}</div>
                                    <div className="text-gray-400 text-xs">{purchase.userEmail}</div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="text-white font-medium line-clamp-1">{purchase.linkTitle}</div>
                                    <div className="text-gray-500 text-[10px] mt-0.5">{new Date(purchase.timestamp).toLocaleString()}</div>
                                </td>
                                    <td className="px-6 py-4 font-mono text-emerald-400 font-bold">
                                        ₹{purchase.amount}
                                    </td>
                                    <td className="px-6 py-4 font-mono text-gray-300 text-xs">
                                        {purchase.transactionId}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1 items-start">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest ${
                                                purchase.status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' :
                                                purchase.status === 'rejected' ? 'bg-red-500/10 text-red-500' :
                                                'bg-yellow-500/10 text-yellow-500'
                                            }`}>
                                                {purchase.status}
                                            </span>
                                            {purchase.score !== undefined && (
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest ${
                                                    purchase.score >= 90 ? 'bg-blue-500/10 text-blue-400' : 
                                                    purchase.score >= 70 ? 'bg-yellow-500/10 text-yellow-400' : 
                                                    'bg-red-500/10 text-red-400'
                                                }`}>
                                                    Score: {purchase.score}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                <td className="px-6 py-4 text-right">
                                    {purchase.status === 'pending' ? (
                                        <button 
                                            onClick={() => setSelectedPurchase(purchase)} 
                                            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-md transition-all active:scale-95"
                                        >
                                            Review
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={() => setSelectedPurchase(purchase)} 
                                            className="px-3 py-1.5 text-gray-400 hover:bg-gray-800 text-xs font-bold rounded-lg transition-all active:scale-95 flex items-center gap-1 ml-auto"
                                        >
                                            <Eye size={14}/> View
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {filteredPurchases.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                                    No purchases found matching your search.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Approval Modal */}
            {selectedPurchase && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 py-8">
                    <div className="bg-[#1a1a1a] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col border border-gray-800 shadow-2xl overflow-hidden">
                        
                        <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-900 sticky top-0 z-10 transition-colors">
                            <div>
                                <h3 className="font-bold text-lg leading-tight">Review Transaction</h3>
                                <div className="text-xs text-gray-400">Request from <span className="text-white">{selectedPurchase.userName}</span></div>
                            </div>
                            <button onClick={() => { setSelectedPurchase(null); setShowRejectInput(false); }} className="p-2 bg-gray-800 hover:bg-red-500/20 hover:text-red-500 rounded-full transition-colors"><X size={20}/></button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {/* Screenshot Viewer */}
                                <div className="flex flex-col gap-2">
                                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">User Uploaded Screenshot</label>
                                    <div className="relative aspect-[3/4] bg-black rounded-xl border border-gray-800 overflow-hidden group">
                                        <img src={selectedPurchase.screenshotUrl} alt="Transaction Screenshot" className="w-full h-full object-contain" />
                                        <a href={selectedPurchase.screenshotUrl} target="_blank" rel="noreferrer" className="absolute top-4 right-4 bg-black/80 backdrop-blur text-white p-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Eye size={18}/>
                                        </a>
                                    </div>
                                </div>
                                
                                {/* Transaction Details */}
                                <div className="flex flex-col gap-6">
                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block">Transaction Info</label>
                                        <div className="bg-gray-900 rounded-xl p-4 space-y-4 border border-gray-800">
                                            <div>
                                                <div className="text-[10px] text-gray-500 uppercase font-bold">Transaction ID</div>
                                                <div className="font-mono text-lg text-white break-all bg-black/50 p-2 rounded border border-gray-800 mt-1">{selectedPurchase.transactionId}</div>
                                            </div>
                                            <div className="flex justify-between items-end border-t border-gray-800 pt-4">
                                                <div>
                                                    <div className="text-[10px] text-gray-500 uppercase font-bold">Amount Paid (Expected)</div>
                                                    <div className="text-2xl font-bold text-emerald-400 mt-1">₹{selectedPurchase.amount}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[10px] text-gray-500 uppercase font-bold mb-1">Status</div>
                                                    <div className="flex flex-col items-end gap-1">
                                                        <span className={`px-2 py-1 rounded text-xs font-bold uppercase tracking-widest ${
                                                            selectedPurchase.status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' :
                                                            selectedPurchase.status === 'rejected' ? 'bg-red-500/10 text-red-500' :
                                                            'bg-yellow-500/10 text-yellow-500'
                                                        }`}>
                                                            {selectedPurchase.status}
                                                        </span>
                                                        {selectedPurchase.score !== undefined && (
                                                            <div className="text-[10px] text-gray-400 mt-1 font-mono">
                                                                AI Score: <span className={selectedPurchase.score >= 90 ? 'text-blue-400 font-bold' : selectedPurchase.score >= 70 ? 'text-yellow-400 font-bold' : 'text-red-400 font-bold'}>{selectedPurchase.score}</span> / 100
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block">Access Granted To</label>
                                        <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
                                            <div className="text-white font-medium">{selectedPurchase.linkTitle}</div>
                                            <div className="text-xs text-blue-400 mt-1">Video ID: {selectedPurchase.videoId}</div>
                                        </div>
                                    </div>

                                    {/* Action Box */}
                                    {selectedPurchase.status === 'pending' && (
                                        <div className="mt-auto border-t border-gray-800 pt-6">
                                            {!showRejectInput ? (
                                                <div className="grid grid-cols-2 gap-4">
                                                    <button 
                                                        onClick={() => setShowRejectInput(true)} 
                                                        className="py-3 rounded-xl border border-red-500/30 text-red-500 font-bold hover:bg-red-500/10 transition-colors flex items-center justify-center gap-2"
                                                    >
                                                        <XCircle size={18}/> Reject
                                                    </button>
                                                    <button 
                                                        onClick={() => handleUpdateStatus('approved')}
                                                        disabled={processing}
                                                        className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2 disabled:opacity-50"
                                                    >
                                                        {processing ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle size={18}/>}
                                                        Approve Access
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl">
                                                    <h4 className="text-sm font-bold text-red-400 mb-2 flex items-center gap-2">
                                                        <XCircle size={16}/> Provide Rejection Reason
                                                    </h4>
                                                    <textarea 
                                                        value={rejectReason}
                                                        onChange={e => setRejectReason(e.target.value)}
                                                        placeholder="E.g., Transaction ID does not match the screenshot, invalid amount, screenshot is blurry..."
                                                        className="w-full bg-black/50 border border-red-500/30 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-red-500 min-h-[100px] mb-3 placeholder-gray-600"
                                                    />
                                                    <div className="flex gap-2">
                                                        <button 
                                                            onClick={() => setShowRejectInput(false)}
                                                            className="flex-1 py-2 text-sm text-gray-400 hover:text-white transition-colors"
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button 
                                                            onClick={() => handleUpdateStatus('rejected')}
                                                            disabled={!rejectReason.trim() || processing}
                                                            className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                                        >
                                                            {processing ? <Loader2 size={16} className="animate-spin" /> : null}
                                                            Confirm Reject
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {selectedPurchase.status === 'rejected' && selectedPurchase.rejectReason && (
                                        <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl mt-4">
                                            <h4 className="text-[10px] uppercase tracking-widest font-bold text-red-500 mb-1">Rejection Reason</h4>
                                            <p className="text-sm text-red-200">{selectedPurchase.rejectReason}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
