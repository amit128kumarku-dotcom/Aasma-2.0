import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
    doc, getDoc, updateDoc, deleteDoc, collection, query, where, onSnapshot, orderBy 
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Edit, Trash2, ArrowLeft, Loader2, Play, Eye, ThumbsUp, Star, MessageSquare } from 'lucide-react';

export default function AdminVideoDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [video, setVideo] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Stats
  const [views, setViews] = useState(0);
  const [likes, setLikes] = useState(0);
  const [comments, setComments] = useState(0);
  const [rating, setRating] = useState(0);
  
  const [transactions, setTransactions] = useState<any[]>([]);
  const [purchasesAgg, setPurchasesAgg] = useState<any>({});

  const [showEdit, setShowEdit] = useState(false);
  const [editData, setEditData] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeError, setIframeError] = useState(false);
  const [categories, setCategories] = useState<{id: string, name: string}[]>([]);

  useEffect(() => {
     let timer: ReturnType<typeof setTimeout>;
     if (video && !iframeLoaded) {
         timer = setTimeout(() => {
             setIframeError(true);
         }, 5000);
     }
     return () => clearTimeout(timer);
  }, [video, iframeLoaded]);

  useEffect(() => {
    const unsubCat = onSnapshot(doc(db, 'settings', 'categories'), (docSnap) => {
        if (docSnap.exists() && docSnap.data().items) {
             setCategories(docSnap.data().items);
        } else {
             setCategories([
                 { id: 'latest', name: 'Latest' },
                 { id: 'popular', name: 'Popular' },
                 { id: 'viral', name: 'Viral' },
                 { id: 'oldest', name: 'Oldest' },
                 { id: 'community', name: 'Community' }
             ]);
        }
    });
    return () => unsubCat();
  }, []);

  useEffect(() => {
    if (!id) return;
    const unsub = onSnapshot(doc(db, 'videos', id), (docSnap) => {
        if (docSnap.exists()) {
            setVideo({ id: docSnap.id, ...docSnap.data() });
            setViews(docSnap.data().views || 0);
            setLoading(false);
        } else {
            navigate('/admin/videos');
        }
    });

    const unsubLikes = onSnapshot(collection(db, 'likes', id, 'userLikes'), (snap) => setLikes(snap.size));
    const unsubComments = onSnapshot(collection(db, 'comments', id, 'videoComments'), (snap) => setComments(snap.size));
    const unsubRatings = onSnapshot(collection(db, 'ratings', id, 'userRatings'), (snap) => {
        if (snap.size === 0) setRating(0);
        else {
            let sum = 0;
            snap.docs.forEach(d => sum += d.data().rating);
            setRating(sum / snap.size);
        }
    });

    return () => { unsub(); unsubLikes(); unsubComments(); unsubRatings(); };
  }, [id, navigate]);

  useEffect(() => {
    if (!id) return;
    const qPurchases = query(collection(db, 'purchases'), where('videoId', '==', id), orderBy('timestamp', 'desc'));
    const unsubPurchases = onSnapshot(qPurchases, (snap) => {
        const p = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
        setTransactions(p);
        
        const agg: any = {};
        p.forEach(purchase => {
            if (!agg[purchase.linkId]) {
                agg[purchase.linkId] = { buyers: 0, revenue: 0 };
            }
            if (purchase.status === 'approved') {
                agg[purchase.linkId].buyers += 1;
                agg[purchase.linkId].revenue += Number(purchase.amount || 0);
            }
        });
        setPurchasesAgg(agg);
    });
    return () => unsubPurchases();
  }, [id]);

  const handleDelete = async () => {
      if (!confirm('Are you sure you want to delete this video and all related data?')) return;
      try {
          // Cloudinary deletion would happen via cloud function or server
          await deleteDoc(doc(db, 'videos', id!));
          navigate('/admin/videos');
      } catch (err) {
          console.error(err);
          alert('Failed to delete');
      }
  };

  const handleEditSave = async (e: React.FormEvent) => {
      e.preventDefault();
      setSaving(true);
      try {
          await updateDoc(doc(db, 'videos', id!), {
              title: editData.title,
              description: editData.description,
              youtube_id: editData.youtube_id,
              category: editData.category,
              links: editData.links || [],
          });
          setShowEdit(false);
      } catch (err) {
          console.error(err);
          alert('Failed to update');
      }
      setSaving(false);
  };

  const openEdit = () => {
      setEditData(JSON.parse(JSON.stringify(video)));
      setShowEdit(true);
  };

  const updateLink = (index: number, field: string, value: any) => {
      const newLinks = [...(editData.links || [])];
      newLinks[index] = { ...newLinks[index], [field]: value };
      setEditData({ ...editData, links: newLinks });
  };
  
  const addLink = () => {
      setEditData({ ...editData, links: [...(editData.links || []), { id: Date.now().toString(), title: '', url: '', type: 'free', price: 0 }] });
  };

  const removeLink = (index: number) => {
      const newLinks = [...(editData.links || [])];
      newLinks.splice(index, 1);
      setEditData({ ...editData, links: newLinks });
  };

  if (loading || !video) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-blue-500" /></div>;

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] overflow-y-auto pb-20">
        <div className="flex items-center gap-4 mb-6">
            <button onClick={() => navigate('/admin/videos')} className="p-2 hover:bg-gray-800 rounded-full transition-colors">
                <ArrowLeft size={20} />
            </button>
            <h2 className="text-2xl font-bold tracking-tight">Post Detail</h2>
        </div>

        <div className="bg-[#1a1a1a] rounded-xl overflow-hidden border border-gray-800 shadow-sm mb-6 relative">
            <div className="absolute top-4 right-4 z-10 flex gap-2">
                <button onClick={openEdit} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium shadow-lg transition-colors">
                    <Edit size={16} /> Edit
                </button>
                <button onClick={handleDelete} className="flex items-center gap-2 bg-red-600/90 hover:bg-red-600 text-white px-4 py-2 rounded-lg font-medium shadow-lg transition-colors">
                    <Trash2 size={16} /> Delete
                </button>
            </div>
            <div className="w-full aspect-video bg-black relative">
                {!iframeLoaded && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-10 bg-black/80 backdrop-blur-md">
                       {video.thumbnail_url && <img src={video.thumbnail_url} className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm" alt="Loading..." />}
                       <Loader2 className="w-8 h-8 text-blue-500 animate-spin z-20 mb-4" />
                       <span className="text-white z-20 text-sm font-medium mb-4">Loading player...</span>
                       {iframeError && video.originalUrl && (
                           <a 
                              href={video.originalUrl} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="z-20 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-full text-sm font-bold shadow-lg flex items-center gap-2"
                           >
                              <Play size={16} /> Open External Video
                           </a>
                       )}
                    </div>
                )}
                {video.youtube_id || video.sourceType === 'youtube' ? (
                    <iframe 
                        src={`https://www.youtube.com/embed/${video.youtube_id || video.videoId}?modestbranding=1&rel=0`}
                        title={video.title} frameBorder="0" allowFullScreen className="w-full h-full bg-black relative z-0"
                        onLoad={() => setIframeLoaded(true)}
                    ></iframe>
                ) : video.platform === 'direct' ? (
                    <video src={video.videoUrl || video.video_url || video.embedUrl} controls className="w-full h-full object-contain bg-black relative z-0" onLoadedData={() => setIframeLoaded(true)} controlsList="nodownload" />
                ) : video.embedUrl && video.platform !== 'generic' ? (
                    <iframe 
                        src={video.embedUrl} 
                        title={video.title} frameBorder="0" allowFullScreen className="w-full h-full bg-black relative z-0"
                        onLoad={() => setIframeLoaded(true)}
                    ></iframe>
                ) : video.platform === 'generic' ? (
                    <div className="flex flex-col items-center justify-center w-full h-full relative z-0">
                        <img src={video.thumbnail_url} className="absolute inset-0 w-full h-full object-cover opacity-30 blur-sm" alt="Thumbnail" />
                        <a href={video.originalUrl} target="_blank" rel="noreferrer" className="relative z-10 bg-white/20 hover:bg-white/30 backdrop-blur border border-white/30 transition-all rounded-full p-4 flex flex-col items-center gap-2 text-white">
                            <Play size={32} />
                            <span className="text-sm font-semibold">Play on {video.originalUrl ? new URL(video.originalUrl).hostname : 'External Site'}</span>
                        </a>
                        {(() => { setTimeout(() => setIframeLoaded(true), 100); return null; })()}
                    </div>
                ) : (
                    <video src={video.videoUrl || video.video_url} controls className="w-full h-full object-contain bg-black relative z-0" onLoadedData={() => setIframeLoaded(true)} controlsList="nodownload" />
                )}
            </div>
            
            <div className="p-6 border-b border-gray-800">
                <h1 className="text-2xl font-bold mb-4">{video.title}</h1>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-t border-gray-800">
                    <div className="flex flex-col gap-1 items-center justify-center p-3 bg-gray-900 rounded-xl">
                        <Eye className="text-blue-400" size={20} />
                        <span className="font-bold text-xl">{views}</span>
                        <span className="text-xs text-gray-500 uppercase tracking-widest font-semibold">Views</span>
                    </div>
                    <div className="flex flex-col gap-1 items-center justify-center p-3 bg-gray-900 rounded-xl">
                        <ThumbsUp className="text-blue-400" size={20} />
                        <span className="font-bold text-xl">{likes}</span>
                        <span className="text-xs text-gray-500 uppercase tracking-widest font-semibold">Likes</span>
                    </div>
                    <div className="flex flex-col gap-1 items-center justify-center p-3 bg-gray-900 rounded-xl">
                        <Star className="text-blue-400" size={20} />
                        <span className="font-bold text-xl">{rating.toFixed(1)}</span>
                        <span className="text-xs text-gray-500 uppercase tracking-widest font-semibold">Rating</span>
                    </div>
                    <div className="flex flex-col gap-1 items-center justify-center p-3 bg-gray-900 rounded-xl">
                        <MessageSquare className="text-blue-400" size={20} />
                        <span className="font-bold text-xl">{comments}</span>
                        <span className="text-xs text-gray-500 uppercase tracking-widest font-semibold">Comments</span>
                    </div>
                </div>
            </div>

            <div className="p-6 border-b border-gray-800">
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3">Description</h3>
                <div className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">
                    {video.description || 'No description provided.'}
                </div>
            </div>

            <div className="p-6">
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-4">Smart Links & Analytics</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {video.links?.map((link: any, i: number) => {
                        const agg = purchasesAgg[link.id] || { buyers: 0, revenue: 0 };
                        return (
                            <div key={link.id || i} className="p-4 bg-gray-900 rounded-xl border border-gray-800 flex justify-between items-center">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-semibold">{link.title}</span>
                                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${link.type === 'paid' ? 'bg-amber-500/10 text-amber-500' : 'bg-blue-500/10 text-blue-400'}`}>
                                            {link.type}
                                        </span>
                                    </div>
                                    <div className="text-xs text-gray-400 truncate max-w-xs">{link.url}</div>
                                </div>
                                {link.type === 'paid' && (
                                    <div className="text-right">
                                        <div className="font-bold text-emerald-400">₹{agg.revenue}</div>
                                        <div className="text-xs text-gray-500">{agg.buyers} buyers (₹{link.price})</div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {(!video.links || video.links.length === 0) && <div className="text-gray-500 text-sm">No links added.</div>}
                </div>
            </div>
        </div>

        <div className="bg-[#1a1a1a] rounded-xl overflow-hidden border border-gray-800 shadow-sm">
            <div className="p-6 border-b border-gray-800 flex justify-between items-center">
                <h3 className="text-lg font-bold">Buyers & Transactions</h3>
                <div className="text-sm text-gray-400">{transactions.length} total transactions</div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs text-gray-400 uppercase bg-gray-900/50">
                        <tr>
                            <th className="px-6 py-4 font-semibold">User</th>
                            <th className="px-6 py-4 font-semibold">Link Name</th>
                            <th className="px-6 py-4 font-semibold">Amount</th>
                            <th className="px-6 py-4 font-semibold">Txn ID</th>
                            <th className="px-6 py-4 font-semibold">Screenshot</th>
                            <th className="px-6 py-4 font-semibold">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {transactions.map(t => (
                            <tr key={t.id} className="hover:bg-gray-800/30 transition-colors">
                                <td className="px-6 py-4">
                                    <div className="font-medium text-white">{t.userName}</div>
                                    <div className="text-gray-500 text-xs">{t.userEmail}</div>
                                </td>
                                <td className="px-6 py-4 text-gray-300">{t.linkTitle}</td>
                                <td className="px-6 py-4 font-medium text-emerald-400">₹{t.amount}</td>
                                <td className="px-6 py-4 text-gray-300 font-mono text-xs">{t.transactionId}</td>
                                <td className="px-6 py-4">
                                    <a href={t.screenshotUrl} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline flex items-center gap-1">
                                        <Eye size={14}/> View
                                    </a>
                                </td>
                                <td className="px-6 py-4">
                                    <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                                        t.status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' :
                                        t.status === 'rejected' ? 'bg-red-500/10 text-red-500' :
                                        'bg-yellow-500/10 text-yellow-500'
                                    }`}>
                                        {t.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {transactions.length === 0 && <div className="text-center p-8 text-gray-500">No transactions for this video.</div>}
            </div>
        </div>

        {/* Edit Modal */}
        {showEdit && (
            <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                <div className="bg-[#1a1a1a] rounded-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-700 shadow-2xl">
                    <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-900">
                        <h3 className="font-bold text-lg">Edit Video</h3>
                        <button onClick={() => setShowEdit(false)} className="text-gray-400 hover:text-white">&times;</button>
                    </div>
                    <div className="p-6 overflow-y-auto space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Title</label>
                            <input value={editData.title || ''} onChange={e => setEditData({...editData, title: e.target.value})} className="w-full bg-black border border-gray-800 rounded p-2 text-white text-sm" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">YouTube ID</label>
                            <input value={editData.youtube_id || ''} onChange={e => setEditData({...editData, youtube_id: e.target.value})} className="w-full bg-black border border-gray-800 rounded p-2 text-white text-sm" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Category</label>
                            <select value={editData.category || ''} onChange={e => setEditData({...editData, category: e.target.value})} className="w-full bg-black border border-gray-800 rounded p-2 text-white text-sm uppercase">
                                {categories.map((cat, idx) => (
                                    <option key={cat.id || idx} value={cat.name}>{cat.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Description</label>
                            <textarea value={editData.description || ''} onChange={e => setEditData({...editData, description: e.target.value})} className="w-full bg-black border border-gray-800 rounded p-2 text-white text-sm min-h-[100px]" />
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="block text-xs font-bold text-gray-400 uppercase">Smart Links</label>
                                <button onClick={addLink} className="text-blue-400 text-xs font-bold uppercase hover:bg-blue-400/10 px-2 py-1 rounded transition-colors">+ Add Link</button>
                            </div>
                            <div className="space-y-3">
                                {editData.links?.map((link: any, i: number) => (
                                    <div key={i} className="flex gap-2 items-start bg-black/50 p-3 rounded border border-gray-800">
                                        <div className="flex-1 space-y-2">
                                            <input placeholder="Title" value={link.title} onChange={e => updateLink(i, 'title', e.target.value)} className="w-full bg-black border border-gray-800 rounded p-1.5 text-xs" />
                                            <input placeholder="URL" value={link.url} onChange={e => updateLink(i, 'url', e.target.value)} className="w-full bg-black border border-gray-800 rounded p-1.5 text-xs" />
                                            <div className="flex gap-2">
                                                <select value={link.type} onChange={e => updateLink(i, 'type', e.target.value)} className="bg-black border border-gray-800 rounded p-1.5 text-xs w-24">
                                                    <option value="free">Free</option>
                                                    <option value="paid">Paid</option>
                                                </select>
                                                {link.type === 'paid' && (
                                                    <>
                                                        <input type="number" placeholder="Price (₹)" value={link.price} onChange={e => updateLink(i, 'price', e.target.value)} className="bg-black border border-gray-800 rounded p-1.5 text-xs w-24" />
                                                        <input placeholder="UPI ID" value={link.upiId || ''} onChange={e => updateLink(i, 'upiId', e.target.value)} className="flex-1 bg-black border border-gray-800 rounded p-1.5 text-xs" />
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        <button onClick={() => removeLink(i)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded"><Trash2 size={14}/></button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="p-4 border-t border-gray-800 flex justify-end gap-2 bg-gray-900">
                        <button onClick={() => setShowEdit(false)} className="px-4 py-2 rounded text-sm text-gray-400 hover:text-white">Cancel</button>
                        <button onClick={handleEditSave} disabled={saving} className="px-4 py-2 rounded bg-blue-600 text-white font-medium text-sm disabled:opacity-50 flex items-center gap-2">
                            {saving ? <Loader2 size={16} className="animate-spin"/> : null} 
                            Save Changes
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
}
