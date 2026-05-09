import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { db } from '../lib/firebase';
import { doc, onSnapshot, collection, addDoc, query, where } from 'firebase/firestore';
import { useAuth } from '../hooks/useAuth';
import { ArrowLeft, Clock, CheckCircle, XCircle, AlertTriangle, MessageSquare, Image, Upload } from 'lucide-react';
import { uploadImageToCloudinary } from '../lib/api';

export default function TransactionStatus() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    
    const type = searchParams.get('type') || 'purchase'; // 'subscription' | 'purchase'
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    
    const [showComplaintForm, setShowComplaintForm] = useState(false);
    const [complaintFiles, setComplaintFiles] = useState<File[]>([]);
    const [complaintDesc, setComplaintDesc] = useState('');
    const [submittingComplaint, setSubmittingComplaint] = useState(false);
    const [complaintError, setComplaintError] = useState('');
    const [complaintSuccess, setComplaintSuccess] = useState(false);

    const [pastComplaints, setPastComplaints] = useState<any[]>([]);

    useEffect(() => {
        if (!id || !user) return;
        const col = type === 'subscription' ? 'user_subscriptions' : 'purchases';
        const unsub = onSnapshot(doc(db, col, id), (snap) => {
            if (snap.exists() && snap.data().userId === user.uid) {
                setData({ id: snap.id, ...snap.data() });
            } else {
                setData(null);
            }
            setLoading(false);
        });

        // Fetch past complaints
        const qComplaints = query(collection(db, 'complaints'), where('referenceId', '==', id), where('userId', '==', user.uid));
        const unsubC = onSnapshot(qComplaints, (snap) => {
            setPastComplaints(snap.docs.map(d => ({id: d.id, ...d.data()})));
        });

        return () => { unsub(); unsubC(); };
    }, [id, type, user]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setComplaintFiles(Array.from(e.target.files));
        }
    };

    const submitComplaint = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!complaintDesc.trim()) return setComplaintError('Description is required');
        
        setSubmittingComplaint(true);
        setComplaintError('');
        
        try {
            const uploadedUrls = [];
            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + 15);
            for (const file of complaintFiles) {
                try {
                    const url = await uploadImageToCloudinary(file);
                    uploadedUrls.push(url);
                    await addDoc(collection(db, 'user_images'), {
                        userId: user!.uid,
                        screenshotUrl: url,
                        type: 'complaint',
                        createdAt: Date.now(),
                        expiryAt: expiryDate.getTime()
                    });
                } catch(e) {
                    console.error("Failed to upload complaint image", e);
                }
            }

            await addDoc(collection(db, 'complaints'), {
                userId: user!.uid,
                userName: user!.name,
                userEmail: user!.email,
                type: type,
                referenceId: id,
                transactionId: data.transactionId,
                amount: data.amount,
                screenshots: [...uploadedUrls, data.screenshotUrl].filter(Boolean),
                description: complaintDesc,
                status: 'pending',
                timestamp: Date.now(),
                adminResponse: ''
            });

            setComplaintSuccess(true);
            setShowComplaintForm(false);
        } catch (err: any) {
            setComplaintError(err.message || 'Failed to submit complaint');
        } finally {
            setSubmittingComplaint(false);
        }
    };

    if (loading) return <div className="h-screen flex items-center justify-center">Loading...</div>;
    if (!data) return <div className="h-screen flex items-center justify-center">Transaction not found</div>;

    const timeSincePurchase = Date.now() - (data.timestamp || data.created_at || Date.now());
    const isOver24Hours = timeSincePurchase > 24 * 60 * 60 * 1000;
    
    // Limits
    const hasPendingComplaint = pastComplaints.some(c => c.status === 'pending');
    const complainAttempts = pastComplaints.length;
    const canComplain = data.status === 'pending' && isOver24Hours && !hasPendingComplaint && complainAttempts < 3;

    return (
        <div className="min-h-screen bg-[#050505] text-white p-4 pb-20 max-w-2xl mx-auto w-full pt-16">
            <div className="flex items-center gap-3 mb-6">
                <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><ArrowLeft size={24}/></button>
                <h1 className="text-xl font-bold tracking-tight">Transaction Status</h1>
            </div>

            <div className={`bg-[#0a0a0a]/80 backdrop-blur-xl border rounded-2xl p-6 shadow-xl relative overflow-hidden mb-8 ${data.status === 'rejected' ? 'border-red-500/20' : (data.status === 'approved' ? 'border-green-500/20' : 'border-yellow-500/20')}`}>
                {data.status === 'pending' && <div className="absolute top-0 right-0 p-4 mix-blend-screen opacity-10 pointer-events-none"><div className="w-32 h-32 bg-yellow-500 rounded-full blur-[60px]"></div></div>}
                {data.status === 'rejected' && <div className="absolute top-0 right-0 p-4 mix-blend-screen opacity-10 pointer-events-none"><div className="w-32 h-32 bg-red-500 rounded-full blur-[60px]"></div></div>}
                {data.status === 'approved' && <div className="absolute top-0 right-0 p-4 mix-blend-screen opacity-10 pointer-events-none"><div className="w-32 h-32 bg-green-500 rounded-full blur-[60px]"></div></div>}

                <div className="flex flex-col items-center justify-center text-center mb-8 relative z-10">
                    {data.status === 'pending' && <Clock size={48} className="text-yellow-500 mb-4 animate-pulse" />}
                    {data.status === 'rejected' && <XCircle size={48} className="text-red-500 mb-4" />}
                    {data.status === 'approved' && <CheckCircle size={48} className="text-green-500 mb-4" />}
                    
                    <h2 className="text-2xl font-bold mb-2">
                        {data.status === 'pending' ? (isOver24Hours ? 'Verification Delayed' : 'Pending - Under Review') : 
                         data.status === 'rejected' ? 'Payment Rejected' : 'Payment Approved'}
                    </h2>
                    
                    <p className="text-gray-400 text-sm max-w-sm">
                        {data.status === 'pending' && !isOver24Hours && "Your payment is currently being reviewed by our admin team."}
                        {data.status === 'pending' && isOver24Hours && "Your payment review is taking longer than expected. You can raise a complaint."}
                        {data.status === 'rejected' && "Your payment could not be verified."}
                        {data.status === 'approved' && "Your payment has been successfully verified."}
                    </p>
                </div>

                <div className="space-y-4 relative z-10">
                    <div className="flex justify-between items-center py-2 border-b border-gray-800">
                        <span className="text-gray-500 text-sm">Amount Paid</span>
                        <span className="text-white font-mono font-bold">₹{data.amount}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-800">
                        <span className="text-gray-500 text-sm">Transaction ID</span>
                        <span className="text-white font-mono">{data.transactionId}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-800">
                        <span className="text-gray-500 text-sm">Type</span>
                        <span className="text-white capitalize font-medium">{type}</span>
                    </div>
                    {type === 'purchase' && (
                        <div className="flex justify-between items-center py-2 border-b border-gray-800">
                            <span className="text-gray-500 text-sm">Product</span>
                            <span className="text-white text-right max-w-[200px] truncate">{data.linkTitle}</span>
                        </div>
                    )}
                    {data.rejectReason && data.status === 'rejected' && (
                        <div className="flex flex-col py-3 border-b border-gray-800 gap-1">
                            <span className="text-red-400 text-sm font-bold flex items-center gap-1"><AlertTriangle size={14}/> Admin Reason</span>
                            <span className="text-gray-300 text-sm bg-red-500/10 p-2 rounded">{data.rejectReason}</span>
                        </div>
                    )}
                </div>
                
                {data.screenshotUrl && (
                    <div className="mt-6 relative z-10">
                        <span className="text-gray-500 text-sm block mb-2">Uploaded Proof</span>
                        <img src={data.screenshotUrl} alt="Payment Proof" className="w-full h-48 object-cover rounded-xl border border-gray-800" />
                    </div>
                )}
            </div>

            {data.status === 'rejected' && (
                <div className="mt-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-red-500/5 flex flex-col p-6 rounded-2xl border border-red-500/20 text-center gap-4">
                       <h3 className="text-xl font-bold text-white tracking-tight">Need to try again?</h3>
                       <p className="text-gray-400 text-sm max-w-sm mx-auto">Your previous payment was rejected. Start a new payment process to gain access.</p>
                       <button
                          onClick={() => type === 'subscription' ? navigate('/subscription') : navigate(-1)}
                          className="bg-gradient-to-r w-full mt-2 from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-extrabold text-lg py-4 rounded-xl transition-all shadow-[0_0_20px_rgba(220,38,38,0.3)] hover:scale-[1.02]"
                       >
                          Retry Payment
                       </button>
                    </div>
                </div>
            )}

            {data.status !== 'rejected' && complaintSuccess && (
                <div className="bg-green-500/10 border border-green-500/30 text-green-400 p-4 rounded-xl flex items-start gap-2 mb-6">
                    <CheckCircle size={20} className="shrink-0 mt-0.5" />
                    <div>
                        <div className="font-bold">Complaint Submitted Successfully</div>
                        <div className="text-sm mt-1">Our support team has been notified and will review your detailed evidence shortly.</div>
                    </div>
                </div>
            )}

            {data.status !== 'rejected' && !complaintSuccess && canComplain && !showComplaintForm && (
                <button 
                    onClick={() => setShowComplaintForm(true)}
                    className="w-full bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-500 border border-yellow-500/30 p-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all transform hover:scale-[1.01]"
                >
                    <MessageSquare size={20} />
                    Raise Complaint
                </button>
            )}

            {data.status !== 'rejected' && showComplaintForm && (
                <form onSubmit={submitComplaint} className="bg-[#0a0a0a]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-6 shadow-2xl animate-in slide-in-from-bottom-8 duration-300 mb-6">
                    <h3 className="font-bold text-lg mb-6 flex items-center gap-2"><AlertTriangle size={20} className="text-yellow-500"/> Submit Complaint</h3>
                    
                    <div className="space-y-6">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">Additional Screenshots (Optional)</label>
                            <label className="flex flex-col items-center justify-center w-full min-h-[100px] bg-black border border-dashed border-gray-700 hover:border-gray-500 rounded-xl cursor-pointer transition-colors p-4">
                                <Upload size={20} className="text-gray-500 mb-2" />
                                <span className="text-sm text-gray-400">{complaintFiles.length > 0 ? `${complaintFiles.length} files selected` : 'Select images showing payment success'}</span>
                                <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileChange} />
                            </label>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">Detailed Description</label>
                            <textarea 
                                required 
                                rows={4}
                                placeholder="Explain why this payment should be approved..."
                                value={complaintDesc}
                                onChange={e => setComplaintDesc(e.target.value)}
                                className="w-full bg-black border border-gray-800 rounded-xl p-3 text-sm focus:outline-none focus:border-blue-500"
                            />
                        </div>

                        {complaintError && <div className="text-red-500 text-sm bg-red-500/10 p-2 rounded">{complaintError}</div>}

                        <div className="flex gap-3">
                            <button type="button" onClick={() => setShowComplaintForm(false)} className="flex-1 p-3 rounded-xl bg-gray-800 hover:bg-gray-700 font-bold transition-colors">Cancel</button>
                            <button type="submit" disabled={submittingComplaint} className="flex-[2] p-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-bold transition-colors flex items-center justify-center gap-2">
                                {submittingComplaint ? 'Submitting...' : 'Submit Complaint'}
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {data.status !== 'rejected' && pastComplaints.length > 0 && (
                <div className="mt-8 animate-in fade-in duration-500">
                    <h3 className="font-bold text-lg mb-4 text-white">Past Complaints</h3>
                    <div className="space-y-4">
                        {pastComplaints.map(comp => (
                            <div key={comp.id} className="bg-[#0a0a0a]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-5 shadow-lg">
                                <div className="flex justify-between items-center mb-3">
                                    <span className="text-sm text-gray-400 font-medium">{new Date(comp.timestamp).toLocaleString()}</span>
                                    <span className={`text-[10px] px-2.5 py-1 rounded-full uppercase font-bold tracking-wider ${comp.status === 'pending' ? 'bg-yellow-500/10 text-yellow-500 border border-yellow-500/20' : (comp.status === 'resolved' ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20')}`}>
                                        {comp.status}
                                    </span>
                                </div>
                                <p className="text-gray-300 text-sm mb-4 leading-relaxed">{comp.description}</p>
                                {comp.adminResponse && (
                                    <div className="bg-[#111] border border-white/10 p-4 rounded-xl text-sm relative">
                                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 rounded-l-xl"></div>
                                        <span className="text-blue-400 font-bold block mb-1.5 flex items-center gap-1">
                                            <MessageSquare size={14} /> Admin Response
                                        </span>
                                        <span className="text-gray-300 leading-relaxed font-medium">{comp.adminResponse}</span>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

        </div>
    );
}
