import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, where, orderBy, getDocs, updateDoc, doc, onSnapshot, getDoc } from 'firebase/firestore';
import { User, Eye, CheckCircle, XCircle, AlertTriangle, ExternalLink } from 'lucide-react';

export default function AdminComplaints() {
    const [complaints, setComplaints] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedComplaint, setSelectedComplaint] = useState<any>(null);
    const [filterType, setFilterType] = useState('subscription'); // 'subscription' | 'purchase'
    const [adminResponse, setAdminResponse] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'complaints'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            setComplaints(data);
            setLoading(false);
            if (selectedComplaint) {
                const updated = data.find(c => c.id === selectedComplaint.id);
                if (updated) setSelectedComplaint(updated);
            }
        });
        return () => unsub();
    }, []);

    const filtered = complaints.filter(c => c.type === filterType);

    const handleAction = async (status: 'resolved' | 'rejected', originalStatus: string) => {
        if (!adminResponse.trim()) {
            alert('Admin response is required');
            return;
        }
        setSubmitting(true);
        try {
            // Update the actual purchase or subscription based on complain decision
            const finalDocStatus = status === 'resolved' ? 'approved' : 'rejected';
            const col = selectedComplaint.type === 'subscription' ? 'user_subscriptions' : 'purchases';
            
            const updatePayload: any = {
                status: finalDocStatus,
                rejectReason: status === 'rejected' ? adminResponse : null
            };

            if (selectedComplaint.type === 'subscription') {
                if (finalDocStatus === 'approved') {
                    const subRefOrig = doc(db, 'user_subscriptions', selectedComplaint.referenceId);
                    const subSnap = await getDoc(subRefOrig);
                    const subData = subSnap.exists() ? subSnap.data() : { durationDays: 30 };
                    
                    let newStart = Date.now();
                    const userRef = doc(db, 'users', selectedComplaint.userId);
                    const userSnap = await getDoc(userRef);
                    if (userSnap.exists()) {
                         const ud = userSnap.data();
                         if (ud.subscriptionStatus === 'Active' && ud.subscriptionExpiryDate > Date.now()) {
                             newStart = ud.subscriptionExpiryDate;
                         }
                    }

                    updatePayload.startDate = newStart;
                    const newExpiry = newStart + ((subData.durationDays || 30) * 24 * 60 * 60 * 1000);
                    updatePayload.expiryDate = newExpiry;
                    
                    await updateDoc(doc(db, col, selectedComplaint.referenceId), updatePayload);
                    await updateDoc(userRef, { 
                        subscriptionStatus: 'Active',
                        subscriptionExpiryDate: newExpiry 
                    });
                } else {
                    await updateDoc(doc(db, col, selectedComplaint.referenceId), updatePayload);
                    const userRef = doc(db, 'users', selectedComplaint.userId);
                    await updateDoc(userRef, { subscriptionStatus: 'None' });
                }
            } else {
                await updateDoc(doc(db, col, selectedComplaint.referenceId), updatePayload);
            }

            // Update complaint
            await updateDoc(doc(db, 'complaints', selectedComplaint.id), {
                status: status,
                adminResponse: adminResponse,
                resolvedAt: Date.now()
            });
            
            // Trigger Notification
            import('../../lib/notificationEngine').then(module => {
                module.NotificationEngine.sendComplaintResult(
                    selectedComplaint.userId, 
                    selectedComplaint.type === 'subscription' ? 'Subscription Payment' : 'Product Payment', 
                    status === 'resolved' ? 'approved' : 'rejected', 
                    adminResponse
                );
            });
            
            setSelectedComplaint(null);
            setAdminResponse('');
        } catch (err: any) {
            alert(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-6 relative h-full flex flex-col">
            <h2 className="text-2xl font-bold">Complaint Management System</h2>

            <div className="flex gap-4 border-b border-gray-800 pb-2">
                <button 
                  onClick={() => setFilterType('subscription')} 
                  className={`font-semibold pb-2 px-2 transition-colors border-b-2 ${filterType === 'subscription' ? 'border-red-500 text-red-500' : 'border-transparent text-gray-500 hover:text-white'}`}
                >Subscription Complaints</button>
                <button 
                  onClick={() => setFilterType('purchase')} 
                  className={`font-semibold pb-2 px-2 transition-colors border-b-2 ${filterType === 'purchase' ? 'border-red-500 text-red-500' : 'border-transparent text-gray-500 hover:text-white'}`}
                >Product Complaints</button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#111] border border-gray-800 rounded-xl">
                {loading ? (
                    <div className="p-8 text-center text-gray-500">Loading complaints...</div>
                ) : filtered.length === 0 ? (
                    <div className="p-8 text-center text-gray-500 flex flex-col items-center">
                        <CheckCircle size={40} className="mb-2 opacity-50" />
                        <div>No complaints found</div>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-800">
                        {filtered.map(comp => (
                            <div key={comp.id} className="p-4 flex items-center justify-between hover:bg-gray-800/30 transition-colors">
                                <div className="flex items-center gap-4 flex-1">
                                    <div className="w-10 h-10 bg-gray-800 rounded-full flex items-center justify-center shrink-0">
                                        <User size={20} className="text-gray-400" />
                                    </div>
                                    <div>
                                        <div className="font-bold flex items-center gap-2">
                                            {comp.userName || 'Unknown'}
                                            {comp.status === 'pending' ? <span className="bg-yellow-500/10 text-yellow-500 text-[10px] px-2 py-0.5 rounded-full uppercase">Pending</span> : 
                                             <span className={`bg-opacity-10 text-[10px] px-2 py-0.5 rounded-full uppercase ${comp.status === 'resolved' ? 'bg-green-500 text-green-500' : 'bg-red-500 text-red-500'}`}>{comp.status}</span>}
                                        </div>
                                        <div className="text-xs text-gray-500">{comp.userEmail} &bull; {comp.type}</div>
                                    </div>
                                </div>
                                
                                <div className="text-right flex-1 pr-6 hidden sm:block">
                                    <div className="font-mono text-green-400 font-bold">₹{comp.amount}</div>
                                    <div className="text-xs text-gray-500">{new Date(comp.timestamp).toLocaleString()}</div>
                                </div>

                                <button onClick={() => { setSelectedComplaint(comp); setAdminResponse(comp.adminResponse || ''); }} className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg flex items-center gap-2 text-sm transition-colors">
                                    <Eye size={16} /> View
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Modal */}
            {selectedComplaint && (
                <div className="fixed inset-0 z-50 bg-black/80 flex justify-center items-center p-4">
                    <div className="bg-[#111] border border-gray-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl relative flex flex-col">
                        <button onClick={() => setSelectedComplaint(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white p-2 bg-gray-800 rounded-full"><XCircle size={20}/></button>
                        
                        <div className="p-6 border-b border-gray-800 flex items-center gap-3 bg-[#1a1a1a]">
                            <AlertTriangle size={24} className={selectedComplaint.status === 'pending' ? 'text-yellow-500' : (selectedComplaint.status === 'resolved' ? 'text-green-500' : 'text-red-500')} />
                            <h3 className="text-xl font-bold">Complaint Details</h3>
                            <div className="ml-auto mr-12 text-sm text-gray-400 font-mono">ID: {selectedComplaint.id}</div>
                        </div>

                        <div className="p-6 space-y-6 text-sm">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-black border border-gray-800 p-4 rounded-xl">
                                    <div className="text-gray-500 mb-1">User</div>
                                    <div className="font-bold">{selectedComplaint.userName}</div>
                                    <div className="text-gray-400">{selectedComplaint.userEmail}</div>
                                </div>
                                <div className="bg-black border border-gray-800 p-4 rounded-xl">
                                    <div className="text-gray-500 mb-1">Transaction</div>
                                    <div className="font-mono text-green-400 font-bold mb-1">₹{selectedComplaint.amount}</div>
                                    <div className="text-gray-400 font-mono">{selectedComplaint.transactionId}</div>
                                </div>
                            </div>

                            <div className="bg-blue-500/10 border border-blue-500/30 p-4 rounded-xl">
                                <span className="font-bold text-blue-400 mb-2 block">User Description</span>
                                <p className="text-gray-300 whitespace-pre-wrap">{selectedComplaint.description}</p>
                            </div>

                            <div className="space-y-3">
                                <span className="font-bold text-gray-400 block">Screenshots & Evidence</span>
                                <div className="flex gap-4 overflow-x-auto pb-4">
                                    {(selectedComplaint.screenshots || []).map((url: string, i: number) => (
                                        <a href={url} target="_blank" rel="noreferrer" key={i} className="shrink-0 w-48 h-64 border border-gray-800 rounded-lg overflow-hidden group relative">
                                            <img src={url} alt={`Evidence ${i}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><ExternalLink size={24} /></div>
                                        </a>
                                    ))}
                                    {(selectedComplaint.screenshots || []).length === 0 && <div className="text-gray-500">No screenshots provided.</div>}
                                </div>
                            </div>

                        </div>

                        {selectedComplaint.status === 'pending' ? (
                            <div className="p-6 bg-[#1a1a1a] border-t border-gray-800 mt-auto">
                                <label className="block font-bold text-gray-400 mb-2">Admin Response (Mandatory)</label>
                                <textarea 
                                    className="w-full bg-black border border-gray-700 rounded-lg p-3 text-sm focus:outline-none focus:border-red-500 mb-4" 
                                    rows={3} 
                                    placeholder="Explain the resolution or reason for rejection..."
                                    value={adminResponse}
                                    onChange={e => setAdminResponse(e.target.value)}
                                ></textarea>
                                
                                <div className="flex gap-3">
                                    <button onClick={() => handleAction('rejected', selectedComplaint.status)} disabled={submitting} className="flex-1 py-3 bg-red-900/50 hover:bg-red-900 text-red-500 border border-red-500/50 rounded-xl font-bold transition-colors">Reject Complaint</button>
                                    <button onClick={() => handleAction('resolved', selectedComplaint.status)} disabled={submitting} className="flex-[2] py-3 bg-green-600 hover:bg-green-500 text-white rounded-xl font-bold transition-colors">Approve & Unlock</button>
                                </div>
                            </div>
                        ) : (
                            <div className="p-6 bg-[#1a1a1a] border-t border-gray-800 mt-auto">
                                <label className="block font-bold text-gray-400 mb-2">Past Response</label>
                                <div className="bg-black p-4 rounded-xl text-gray-300 border border-gray-800">{selectedComplaint.adminResponse || 'No response recorded.'}</div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
