import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, orderBy, onSnapshot, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { MessageSquare, Trash2, Send, Search, Filter, CheckSquare, Square, X } from 'lucide-react';

interface Comment {
  id: string;
  videoId: string;
  videoTitle: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
}

export default function AdminComments() {
  const [comments, setComments] = useState<Comment[]>([]);
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [selectedComments, setSelectedComments] = useState<Set<string>>(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  
  const [notifyModal, setNotifyModal] = useState<{ open: boolean, userId: string, userName: string, commentId: string } | null>(null);
  const [notifyText, setNotifyText] = useState('');
  const [notifySending, setNotifySending] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterVideo, setFilterVideo] = useState('');

  // 1. Fetch videos
  useEffect(() => {
    const unsubVideos = onSnapshot(query(collection(db, 'videos')), (snap) => {
      const vids = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setVideos(vids);
    });
    return () => unsubVideos();
  }, []);

  // 2. Fetch comments for all videos
  useEffect(() => {
    if (!videos.length) {
      setLoading(false);
      return;
    }

    const unsubs: (() => void)[] = [];
    const allCommentsMap = new Map<string, Comment[]>();
    let loadedCount = 0;

    videos.forEach(video => {
      const q = query(collection(db, 'comments', video.id, 'videoComments'), orderBy('timestamp', 'desc'));
      const unsub = onSnapshot(q, (snap) => {
        const vidComments = snap.docs.map(d => {
          const data = d.data();
          const commentId = d.id;
          const timestamp = data.timestamp;

          // Backend scheduled function simulation: Auto-expire comments older than 30 days
          if (Date.now() - timestamp > 30 * 24 * 60 * 60 * 1000) {
             deleteDoc(doc(db, 'comments', video.id, 'videoComments', commentId)).catch(console.error);
             return null;
          }

          return {
            id: commentId,
            videoId: video.id,
            videoTitle: video.title,
            userId: data.userId,
            userName: data.userName,
            text: data.text,
            timestamp: timestamp
          } as Comment;
        }).filter(Boolean) as Comment[];
        
        allCommentsMap.set(video.id, vidComments);
        const combined = Array.from(allCommentsMap.values()).flat().sort((a, b) => b.timestamp - a.timestamp);
        setComments(combined);
        
        loadedCount++;
        if (loadedCount === videos.length) {
          setLoading(false);
        }
      });
      unsubs.push(unsub);
    });

    return () => unsubs.forEach(fn => fn());
  }, [videos]);

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedComments);
    if (newSet.has(id)) {
      newSet.delete(id);
      if (newSet.size === 0) setIsSelectionMode(false);
    } else {
      newSet.add(id);
      setIsSelectionMode(true);
    }
    setSelectedComments(newSet);
  };

  const handleLongPress = (id: string) => {
    if (!isSelectionMode) {
      setIsSelectionMode(true);
      toggleSelect(id);
    }
  };

  const deleteSelected = async () => {
    if (!window.confirm(`Delete ${selectedComments.size} selected comments?`)) return;
    
    for (const id of selectedComments) {
      const comment = comments.find(c => c.id === id);
      if (comment) {
        await deleteDoc(doc(db, 'comments', comment.videoId, 'videoComments', id));
      }
    }
    setSelectedComments(new Set());
    setIsSelectionMode(false);
  };

  const sendNotification = async () => {
    if (!notifyModal || !notifyText.trim()) return;
    setNotifySending(true);
    try {
      const newNotifRef = doc(collection(db, 'notifications', notifyModal.userId, 'userNotifications'));
      await setDoc(newNotifRef, {
        title: 'Admin Notice Regarding Your Comment',
        message: notifyText.trim(),
        read: false,
        timestamp: Date.now()
      });
      setNotifyModal(null);
      setNotifyText('');
      alert('Notification sent instantly.');
    } catch (e) {
      console.error(e);
      alert('Failed to send notification');
    }
    setNotifySending(false);
  };

  const filteredComments = comments.filter(c => {
    if (filterVideo && c.videoId !== filterVideo) return false;
    if (searchQuery && !c.userName.toLowerCase().includes(searchQuery.toLowerCase()) && !c.text.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-gray-900/50 p-4 rounded-xl border border-gray-800">
        <h2 className="text-2xl font-bold flex items-center gap-2 text-white">
          <MessageSquare className="text-blue-500" />
          Comments Moderation
        </h2>
        {isSelectionMode && (
          <div className="flex items-center gap-4 bg-red-500/10 px-4 py-2 rounded-lg border border-red-500/20">
            <span className="text-red-400 font-medium">{selectedComments.size} selected</span>
            <button onClick={deleteSelected} className="flex items-center gap-2 text-red-500 hover:text-red-400 font-bold transition-colors">
              <Trash2 size={18} /> Delete All
            </button>
            <button onClick={() => { setIsSelectionMode(false); setSelectedComments(new Set()); }} className="text-gray-400 hover:text-white">
               Cancel
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
          <input
            type="text"
            placeholder="Search by username or comment text..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#1a1a1a] border border-gray-800 rounded-lg pl-10 pr-4 py-2.5 text-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={filterVideo}
          onChange={(e) => setFilterVideo(e.target.value)}
          className="bg-[#1a1a1a] border border-gray-800 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 min-w-[200px]"
        >
          <option value="">All Videos</option>
          {videos.map(v => <option key={v.id} value={v.id}>{v.title}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center p-12 text-gray-400 animate-pulse">Loading comments...</div>
      ) : filteredComments.length === 0 ? (
        <div className="text-center p-12 text-gray-500 bg-gray-900/20 border border-gray-800 rounded-xl">
          <MessageSquare size={48} className="mx-auto mb-4 opacity-20" />
          <p>No comments found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredComments.map(comment => {
            const isSelected = selectedComments.has(comment.id);
            return (
              <div 
                key={comment.id}
                className={`bg-[#0f0f0f] border ${isSelected ? 'border-red-500/50' : 'border-gray-800'} rounded-xl overflow-hidden transition-all duration-200 hover:border-gray-700`}
              >
                {/* Top Bar */}
                <div className="flex items-center justify-between p-3 border-b border-gray-800/50 bg-gray-900/30">
                  <div className="flex items-center gap-3">
                    {isSelectionMode && (
                      <button onClick={() => toggleSelect(comment.id)} className="text-gray-400 hover:text-white">
                        {isSelected ? <CheckSquare size={18} className="text-red-500" /> : <Square size={18} />}
                      </button>
                    )}
                    <a href={`/admin/videos/${comment.videoId}`} className="text-sm font-semibold text-blue-400 hover:text-blue-300 hover:underline line-clamp-1">
                      {comment.videoTitle}
                    </a>
                  </div>
                  <button 
                    onClick={() => setNotifyModal({ open: true, userId: comment.userId, userName: comment.userName, commentId: comment.id })}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors"
                  >
                    <Send size={14} /> Send Notification
                  </button>
                </div>

                {/* Comment Content */}
                <div 
                   className="p-4 flex gap-4 cursor-pointer"
                   onClick={() => isSelectionMode && toggleSelect(comment.id)}
                   onContextMenu={(e) => { e.preventDefault(); handleLongPress(comment.id); }}
                   onTouchStart={() => {
                     // long press simulation could go here for true mobile
                   }}
                >
                  <div className="w-10 h-10 shrink-0 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-lg">
                    {comment.userName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 mb-1">
                      <span className="font-bold text-white">@{comment.userName}</span>
                      <span className="text-xs text-gray-500">{new Date(comment.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-gray-300 text-sm whitespace-pre-wrap break-words leading-relaxed">{comment.text}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Notify Modal */}
      {notifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl">
             <div className="flex items-center justify-between p-4 border-b border-gray-800">
                <h3 className="text-lg font-bold">Notify {notifyModal.userName}</h3>
                <button onClick={() => setNotifyModal(null)} className="text-gray-400 hover:text-white">
                  <X size={20} />
                </button>
             </div>
             <div className="p-4">
                <p className="text-sm text-gray-400 mb-4">Send a direct notification regarding their comment. This will sync securely in real-time.</p>
                <textarea 
                   className="w-full bg-[#0f0f0f] border border-gray-800 rounded-lg p-3 text-white h-32 focus:outline-none focus:border-blue-500 resize-none"
                   placeholder="Enter your notification message here..."
                   value={notifyText}
                   onChange={(e) => setNotifyText(e.target.value)}
                />
             </div>
             <div className="flex justify-end gap-3 p-4 border-t border-gray-800 bg-gray-900/30">
                <button onClick={() => setNotifyModal(null)} className="px-4 py-2 border border-gray-700 text-gray-300 rounded-lg hover:bg-gray-800">
                  Cancel
                </button>
                <button 
                  onClick={sendNotification} 
                  disabled={notifySending || !notifyText.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  {notifySending ? 'Sending...' : <><Send size={16} /> Send Instantly</>}
                </button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
}

