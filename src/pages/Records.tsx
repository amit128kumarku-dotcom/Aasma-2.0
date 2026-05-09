import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, doc } from 'firebase/firestore';
import { ArrowLeft, Package, CreditCard, ChevronRight, Clock, CheckCircle, AlertTriangle, AlertCircle, X, MessageSquare, Upload, Lock, Unlock, CheckSquare, IndianRupee } from 'lucide-react';
import { uploadImageToCloudinary } from '../lib/api';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';

export default function Records() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'products' | 'subscriptions'>('products');
  const [products, setProducts] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [pastComplaints, setPastComplaints] = useState<any[]>([]);
  
  // Complaint Form state
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [complaintFiles, setComplaintFiles] = useState<File[]>([]);
  const [complaintDesc, setComplaintDesc] = useState('');
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [complaintError, setComplaintError] = useState('');
  const [complaintSuccess, setComplaintSuccess] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const subQuery = query(collection(db, 'user_subscriptions'), where('userId', '==', user.uid), orderBy('created_at', 'desc'));
    const prodQuery = query(collection(db, 'purchases'), where('userId', '==', user.uid), orderBy('created_at', 'desc'));

    const unsubSub = onSnapshot(subQuery, (snap) => {
        setSubscriptions(snap.docs.map(doc => ({ id: doc.id, type: 'subscription', ...doc.data() })));
        setLoading(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'user_subscriptions'));

    const unsubProd = onSnapshot(prodQuery, (snap) => {
        setProducts(snap.docs.map(doc => ({ id: doc.id, type: 'purchase', ...doc.data() })));
        setLoading(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'purchases'));

    return () => {
        unsubSub();
        unsubProd();
    };
  }, [user]);

  // Load complaints for selected item
  useEffect(() => {
      if (!selectedItem || !user) {
          setPastComplaints([]);
          setShowComplaintForm(false);
          setComplaintSuccess(false);
          setComplaintDesc('');
          setComplaintFiles([]);
          return;
      }
      const qComplaints = query(collection(db, 'complaints'), where('referenceId', '==', selectedItem.id), where('userId', '==', user.uid));
      const unsub = onSnapshot(qComplaints, (snap) => {
          setPastComplaints(snap.docs.map(d => ({id: d.id, ...d.data()})));
      }, (error) => handleFirestoreError(error, OperationType.LIST, 'complaints'));
      return () => unsub();
  }, [selectedItem, user]);

  useEffect(() => {
     if (selectedItem) {
        document.body.style.overflow = 'hidden';
     } else {
        document.body.style.overflow = 'auto';
     }
  }, [selectedItem]);

  const viewDetails = (item: any) => {
     setSelectedItem(item);
  };

  const closeDetails = () => {
     setSelectedItem(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
          setComplaintFiles(Array.from(e.target.files));
      }
  };

  const submitComplaint = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!complaintDesc.trim() || !user || !selectedItem) return;
      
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

          let existingScreenshots = [];
          if (selectedItem.screenshotUrl) {
              existingScreenshots = typeof selectedItem.screenshotUrl === 'string' ? [selectedItem.screenshotUrl] : selectedItem.screenshotUrl;
          }

          await addDoc(collection(db, 'complaints'), {
              userId: user!.uid,
              userName: user!.name,
              userEmail: user!.email,
              type: selectedItem.type,
              referenceId: selectedItem.id,
              transactionId: selectedItem.transactionId || '',
              amount: selectedItem.amount || 0,
              screenshots: [...uploadedUrls, ...existingScreenshots].filter(Boolean),
              description: complaintDesc,
              status: 'pending',
              timestamp: Date.now(),
              adminResponse: ''
          });

          import('../lib/notificationEngine').then(module => {
              module.NotificationEngine.sendComplaintConfirmation(user!.uid, selectedItem.type === 'subscription' ? 'Subscription Payment' : 'Product Payment', selectedItem.id);
          });

          setComplaintSuccess(true);
          setShowComplaintForm(false);
      } catch (error: any) {
          handleFirestoreError(error, OperationType.CREATE, 'complaints');
      } finally {
          setSubmittingComplaint(false);
      }
  };

  const getStatusBadge = (status: string) => {
      switch(status) {
          case 'pending':
              return <span className="bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold flex items-center gap-1 shadow-sm"><Clock size={10} /> Pending</span>;
          case 'approved':
              return <span className="bg-green-500/10 text-green-500 border border-green-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold flex items-center gap-1 shadow-sm"><CheckCircle size={10} /> Approved</span>;
          case 'rejected':
              return <span className="bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold flex items-center gap-1 shadow-sm"><AlertTriangle size={10} /> Rejected</span>;
          default:
              return <span className="bg-gray-800 text-gray-400 px-2 py-0.5 rounded text-[10px] uppercase font-bold">{status}</span>;
      }
  };

  const renderList = (items: any[]) => {
      if (loading) {
          return <div className="p-8 text-center text-gray-500 animate-pulse font-medium">Loading records...</div>;
      }

      if (items.length === 0) {
          return (
              <div className="flex flex-col items-center justify-center p-12 text-center border border-white/5 rounded-2xl bg-[#0a0a0a]/50 backdrop-blur-sm mt-4 shadow-xl">
                  <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4 shadow-inner">
                      <AlertCircle className="text-gray-500" size={32} />
                  </div>
                  <h3 className="text-lg font-bold text-gray-300">No Records Found</h3>
                  <p className="text-gray-500 text-sm mt-2">You haven't made any purchases in this category.</p>
              </div>
          );
      }

      return (
          <div className="space-y-4 mt-4">
              {items.map(item => (
                  <div key={item.id} onClick={() => viewDetails(item)} className="bg-[#0a0a0a] border border-white/5 hover:border-white/10 rounded-xl p-4 sm:p-5 flex items-center justify-between cursor-pointer transition-all hover:bg-[#111] group shadow-[0_4px_20px_-5px_rgba(0,0,0,0.5)] hover:-translate-y-0.5 relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1 h-full opacity-50 group-hover:opacity-100 transition-opacity" style={{
                          backgroundColor: item.status === 'approved' ? '#22c55e' : item.status === 'rejected' ? '#ef4444' : '#eab308'
                      }} />
                      
                      <div className="flex items-center gap-3 sm:gap-4 flex-[2] min-w-0 pl-2">
                          <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${activeTab === 'products' ? 'bg-blue-500/10 text-blue-400' : 'bg-purple-500/10 text-purple-400'}`}>
                             {activeTab === 'products' ? <Package size={20} className="sm:w-6 sm:h-6" /> : <CreditCard size={20} className="sm:w-6 sm:h-6" />}
                          </div>
                          <div className="min-w-0 pr-2">
                              <h4 className="font-bold text-white text-sm sm:text-base truncate">{item.planName || item.productName || 'Purchase'}</h4>
                              <div className="mt-1 flex items-center gap-2 sm:hidden">
                                 <span className="font-mono text-xs font-bold text-gray-300 flex items-center"><IndianRupee size={10} className="mr-0.5 text-gray-500" />{item.amount}</span>
                              </div>
                          </div>
                      </div>

                      <div className="hidden sm:flex flex-1 justify-center items-center">
                          <span className="font-mono text-base font-bold text-gray-200 flex items-center bg-white/5 px-3 py-1 rounded-lg border border-white/5">
                              <IndianRupee size={14} className="mr-0.5 text-gray-500" />{item.amount}
                          </span>
                      </div>

                      <div className="flex flex-[1.5] flex-col items-end gap-1.5 shrink-0 ml-2 text-right">
                          <div className="flex items-center gap-2">
                              {item.durationDays && <span className="text-[10px] bg-white/5 text-gray-400 px-2 py-0.5 rounded-md hidden sm:inline-block border border-white/5 font-medium">{item.durationDays} Days</span>}
                              <span className="text-xs text-gray-400 font-medium hidden sm:inline-block">{new Date(item.created_at || item.timestamp).toLocaleDateString()}</span>
                              {getStatusBadge(item.status)}
                          </div>
                          <div className="text-[10px] text-gray-500 sm:hidden">{new Date(item.created_at || item.timestamp).toLocaleDateString()}</div>
                      </div>
                      
                      <div className="text-gray-600 group-hover:text-white/60 transition-colors ml-2 hidden sm:block">
                          <ChevronRight size={20} />
                      </div>
                  </div>
              ))}
          </div>
      );
  };

  const hasPendingComplaint = pastComplaints.some(c => c.status === 'pending');
  const complainAttempts = pastComplaints.length;
  // Let them complain if rejected, OR if pending for over 24h
  const timeSincePurchase = selectedItem ? Date.now() - (selectedItem.timestamp || selectedItem.created_at || Date.now()) : 0;
  const isOver24Hours = timeSincePurchase > 24 * 60 * 60 * 1000;
  const canComplain = selectedItem && (selectedItem.status === 'rejected' || (selectedItem.status === 'pending' && isOver24Hours)) && !hasPendingComplaint && complainAttempts < 3;

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 pb-20 max-w-2xl mx-auto w-full pt-6 sm:pt-16">
        <div className="flex items-center gap-3 mb-8 relative z-10">
            <button onClick={() => navigate('/profile')} className="p-2 hover:bg-white/10 rounded-full transition-colors bg-white/5 border border-white/5">
                <ArrowLeft size={20}/>
            </button>
            <h1 className="text-2xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-gray-100 to-gray-400">My Records</h1>
        </div>

        {/* Tabs */}
        <div className="flex bg-[#0a0a0a] p-1.5 rounded-xl border border-white/5 mb-8 shadow-[0_10px_30px_-5px_rgba(0,0,0,0.8)] relative z-10 w-full overflow-hidden">
            <button 
                onClick={() => setActiveTab('products')}
                className={`flex-1 py-3.5 text-sm font-bold rounded-lg transition-all flex items-center justify-center gap-2 relative ${activeTab === 'products' ? 'text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'}`}
            >
                {activeTab === 'products' && <div className="absolute inset-0 bg-blue-600 rounded-lg -z-10 shadow-[0_0_20px_rgba(37,99,235,0.4)]"></div>}
                <Package size={18} /> Products
            </button>
            <button 
                onClick={() => setActiveTab('subscriptions')}
                className={`flex-1 py-3.5 text-sm font-bold rounded-lg transition-all flex items-center justify-center gap-2 relative ${activeTab === 'subscriptions' ? 'text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'}`}
            >
                {activeTab === 'subscriptions' && <div className="absolute inset-0 bg-purple-600 rounded-lg -z-10 shadow-[0_0_20px_rgba(147,51,234,0.4)]"></div>}
                <CreditCard size={18} /> Subscriptions
            </button>
        </div>

        {/* List */}
        <div className="relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {activeTab === 'products' ? renderList(products) : renderList(subscriptions)}
        </div>

        {/* Detailed Modal Popup */}
        {selectedItem && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
                <div className="bg-[#0a0a0a] border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-[0_0_50px_rgba(0,0,0,0.8)] flex flex-col relative animate-in zoom-in-95 duration-200">
                    <div className="sticky top-0 bg-[#0a0a0a]/90 backdrop-blur-md border-b border-white/5 p-4 flex justify-between items-center z-20">
                        <h2 className="text-lg font-bold tracking-tight">Record Details</h2>
                        <button onClick={closeDetails} className="p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-white">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 flex flex-col gap-6">
                        {/* Status Header */}
                        <div className={`p-5 rounded-2xl border flex flex-col items-center justify-center text-center relative overflow-hidden ${
                            selectedItem.status === 'approved' ? 'bg-green-500/5 border-green-500/20' :
                            selectedItem.status === 'rejected' ? 'bg-red-500/5 border-red-500/20' :
                            'bg-yellow-500/5 border-yellow-500/20'
                        }`}>
                            <div className="relative z-10">
                                {selectedItem.status === 'approved' && <CheckCircle size={40} className="text-green-500 mb-3 mx-auto shadow-sm" />}
                                {selectedItem.status === 'rejected' && <AlertTriangle size={40} className="text-red-500 mb-3 mx-auto shadow-sm" />}
                                {selectedItem.status === 'pending' && <Clock size={40} className="text-yellow-500 mb-3 mx-auto animate-pulse" />}
                                
                                <h3 className="text-xl font-bold mb-1 text-white capitalize">{selectedItem.status}</h3>
                                {selectedItem.status === 'approved' && <p className="text-sm text-green-400 font-medium">Verified and Unlocked</p>}
                                {selectedItem.status === 'rejected' && <p className="text-sm text-red-400 font-medium">{selectedItem.rejectReason || "Verification Failed"}</p>}
                                {selectedItem.status === 'pending' && <p className="text-sm text-yellow-400 font-medium">Under Review by Admin</p>}
                            </div>
                            <div className={`absolute -top-10 -right-10 w-32 h-32 rounded-full blur-3xl opacity-20 ${
                                selectedItem.status === 'approved' ? 'bg-green-500' : selectedItem.status === 'rejected' ? 'bg-red-500' : 'bg-yellow-500'
                            }`} />
                        </div>

                        {/* Details */}
                        <div className="space-y-4 bg-[#111] p-5 rounded-2xl border border-white/5">
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 border-b border-white/5 pb-2">Information</h4>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-400 text-sm">{selectedItem.type === 'subscription' ? 'Plan Name' : 'Product'}</span>
                                <span className="text-white font-bold text-right max-w-[200px] truncate">{selectedItem.planName || selectedItem.productName || 'Purchase'}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-400 text-sm">Amount Paid</span>
                                <span className="text-white font-mono font-bold flex items-center"><IndianRupee size={12} className="mr-0.5 text-gray-400"/>{selectedItem.amount}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-400 text-sm">Transaction ID</span>
                                <span className="text-white font-mono text-sm tracking-wider">{selectedItem.transactionId || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-400 text-sm">Date</span>
                                <span className="text-white text-sm">{new Date(selectedItem.created_at || selectedItem.timestamp).toLocaleString()}</span>
                            </div>
                            {selectedItem.durationDays && (
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-400 text-sm">Validity</span>
                                    <span className="text-white text-sm bg-white/5 px-2 py-0.5 rounded font-medium">{selectedItem.durationDays} Days</span>
                                </div>
                            )}
                        </div>

                        {/* Approved Link Info for Products */}
                        {selectedItem.type === 'purchase' && selectedItem.status === 'approved' && selectedItem.linkUrl && (
                            <div className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border border-green-500/30 p-5 rounded-2xl shadow-inner">
                                <div className="flex items-center justify-between mb-3 border-b border-green-500/20 pb-3">
                                    <h4 className="text-sm font-bold text-green-400 flex items-center gap-2"><Unlock size={16} /> Link Unlocked</h4>
                                    <CheckSquare size={16} className="text-green-500 opacity-50" />
                                </div>
                                <div className="text-sm font-bold text-white mb-2 line-clamp-2">{selectedItem.linkTitle}</div>
                                <button
                                    onClick={() => window.open(selectedItem.linkUrl, '_blank')}
                                    className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-green-900/20 text-sm mt-2"
                                >
                                    Access Product
                                </button>
                            </div>
                        )}

                        {/* Screenshots */}
                        {selectedItem.screenshotUrl && (
                            <div className="bg-[#111] p-5 rounded-2xl border border-white/5">
                                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 border-b border-white/5 pb-2 relative z-10 flex items-center justify-between">
                                    <span>Payment Proof</span>
                                    {Array.isArray(selectedItem.screenshotUrl) && <span className="bg-white/10 px-1.5 py-0.5 rounded text-[9px]">{selectedItem.screenshotUrl.length}</span>}
                                </h4>
                                <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                                    {Array.isArray(selectedItem.screenshotUrl) ? selectedItem.screenshotUrl.map((url: string, i: number) => (
                                        <a key={i} href={url} target="_blank" rel="noreferrer" className="shrink-0 snap-start">
                                            <img src={url} alt={`Proof ${i+1}`} className="w-24 h-32 object-cover rounded-xl border border-gray-800 hover:border-gray-600 transition-colors cursor-zoom-in" />
                                        </a>
                                    )) : (
                                        <a href={selectedItem.screenshotUrl} target="_blank" rel="noreferrer" className="shrink-0">
                                            <img src={selectedItem.screenshotUrl} alt="Proof" className="w-32 h-40 object-cover rounded-xl border border-gray-800 hover:border-gray-600 transition-colors cursor-zoom-in" />
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Complaints System */}
                        {(selectedItem.status === 'rejected' || canComplain || pastComplaints.length > 0) && (
                            <div className="space-y-4 pt-2 border-t border-white/5">
                                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-2"><MessageSquare size={14}/> Support & Appeals</h4>

                                {pastComplaints.length > 0 && (
                                    <div className="space-y-3">
                                        {pastComplaints.map(comp => (
                                            <div key={comp.id} className="bg-white/5 border border-white/10 rounded-xl p-4 shadow-inner">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-xs text-gray-400 font-medium">{new Date(comp.timestamp).toLocaleString()}</span>
                                                    <span className={`text-[9px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wider ${comp.status === 'pending' ? 'bg-yellow-500/20 text-yellow-500' : (comp.status === 'resolved' ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500')}`}>
                                                        {comp.status}
                                                    </span>
                                                </div>
                                                <p className="text-gray-300 text-sm mb-3">{comp.description}</p>
                                                {comp.adminResponse && (
                                                    <div className="bg-[#050505] border border-white/5 p-3 rounded-lg text-sm relative">
                                                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 rounded-l-lg"></div>
                                                        <span className="text-blue-400 font-bold block mb-1 text-xs">Admin Response</span>
                                                        <span className="text-gray-300 font-medium">{comp.adminResponse}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {complaintSuccess && !pastComplaints.find(c => c.status === 'pending') && (
                                    <div className="bg-green-500/10 border border-green-500/20 text-green-400 p-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2">
                                        <CheckCircle size={16} /> Appeal Submitted Successfully
                                    </div>
                                )}

                                {!showComplaintForm && canComplain && (
                                    <button 
                                        onClick={() => setShowComplaintForm(true)}
                                        className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-500 border border-red-500/20 p-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-sm"
                                    >
                                        <AlertTriangle size={16} />
                                        Raise Complaint / Provide More Proof
                                    </button>
                                )}

                                {showComplaintForm && (
                                    <form onSubmit={submitComplaint} className="bg-[#111] border border-red-500/30 rounded-xl p-5 shadow-lg animate-in slide-in-from-top-4 duration-300">
                                        <h5 className="font-bold text-sm mb-4 text-red-400">Submit Verification Appeal</h5>
                                        
                                        <div className="space-y-4 text-left">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Upload Clear Screenshots</label>
                                                <label className="flex flex-col items-center justify-center w-full min-h-[90px] bg-black border border-dashed border-gray-700 hover:border-red-500/50 rounded-xl cursor-pointer transition-colors p-3">
                                                    <Upload size={16} className="text-gray-400 mb-1" />
                                                    <span className="text-xs text-gray-500">{complaintFiles.length > 0 ? `${complaintFiles.length} files selected` : 'Tap to select multiple images'}</span>
                                                    <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileChange} />
                                                </label>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Explanation</label>
                                                <textarea 
                                                    required 
                                                    rows={3}
                                                    placeholder="Provide exact UTR/Txn ID and details..."
                                                    value={complaintDesc}
                                                    onChange={e => setComplaintDesc(e.target.value)}
                                                    className="w-full bg-black border border-gray-800 rounded-xl p-3 text-sm focus:outline-none focus:border-red-500/50 resize-none text-gray-200"
                                                />
                                            </div>
                                            {complaintError && <div className="text-red-500 text-xs text-center">{complaintError}</div>}
                                            <div className="flex gap-2.5">
                                                <button type="button" onClick={() => setShowComplaintForm(false)} className="flex-1 p-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-bold transition-colors">Cancel</button>
                                                <button type="submit" disabled={submittingComplaint} className="flex-[2] p-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white disabled:opacity-50 text-sm font-bold transition-colors flex items-center justify-center gap-2">
                                                    {submittingComplaint ? 'Submitting...' : 'Send Appeal'}
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}
    </div>
  );
}
