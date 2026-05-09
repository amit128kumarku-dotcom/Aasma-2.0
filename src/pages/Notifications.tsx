import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, setDoc, where } from 'firebase/firestore';
import { Bell, Clock, ChevronRight, Share2, ExternalLink, Copy, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';

// Helper to convert URLs to clickable link cards
const LinkCard: React.FC<{ url: string }> = ({ url }) => {
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(url);
    alert('Link copied to clipboard!');
  };

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank');
  };

  return (
    <div className="bg-[#1a1a1a] border border-white/10 rounded-xl p-3 flex sm:flex-row flex-col sm:items-center justify-between gap-3 my-3">
      <div className="flex items-center gap-2 overflow-hidden">
        <ExternalLink size={16} className="text-blue-400 shrink-0" />
        <span className="text-sm text-blue-400 truncate">{url}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button onClick={handleCopy} className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-gray-300 transition-colors">
          <Copy size={12} /> Copy
        </button>
        <button onClick={handleOpen} className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 text-xs font-medium transition-colors">
          Open
        </button>
      </div>
    </div>
  );
};

const FormattedMessage = ({ message }: { message: string }) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = message.split(urlRegex);

  return (
    <div className="space-y-2 text-gray-300 leading-relaxed text-[15px]">
      {parts.map((part, i) => {
        if (part.match(urlRegex)) {
          return <LinkCard key={i} url={part} />;
        }
        return part.split('\n').map((line, j) => (
          <p key={`${i}-${j}`} className="min-h-[1em]">{line}</p>
        ));
      })}
    </div>
  );
};

export default function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [readNotifs, setReadNotifs] = useState<Set<string>>(new Set());
  const [selectedNotif, setSelectedNotif] = useState<any | null>(null);

  useEffect(() => {
    if (!user) return;
    
    // Fetch notifications (targetType == 'all' OR targetUsers contains user.uid)
    // Firestore OR queries are limited, but since targetType is either 'all' or 'specific',
    // We can fetch both or just fetch all and filter client side.
    const q1 = query(collection(db, 'global_notifications'), where('targetType', '==', 'all'));
    const q2 = query(collection(db, 'global_notifications'), where('targetUsers', 'array-contains', user.uid));
    
    let allNotifs: Record<string, any> = {};

    const updateNotifs = () => {
       const sorted = Object.values(allNotifs).sort((a: any, b: any) => b.createdAt - a.createdAt);
       setNotifications(sorted);
    };

    const unsub1 = onSnapshot(q1, (snap) => {
       snap.docChanges().forEach(change => {
          if (change.type === 'removed') delete allNotifs[change.doc.id];
          else allNotifs[change.doc.id] = { id: change.doc.id, ...change.doc.data() };
       });
       updateNotifs();
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'global_notifications'));

    const unsub2 = onSnapshot(q2, (snap) => {
       snap.docChanges().forEach(change => {
           if (change.type === 'removed') delete allNotifs[change.doc.id];
          else allNotifs[change.doc.id] = { id: change.doc.id, ...change.doc.data() };
       });
       updateNotifs();
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'global_notifications'));

    // Fetch reads
    const qReads = query(collection(db, 'notification_reads'), where('userId', '==', user.uid));
    const unsubReads = onSnapshot(qReads, (snap) => {
        const reads = new Set<string>();
        snap.docs.forEach(doc => reads.add(doc.data().notificationId));
        setReadNotifs(reads);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'notification_reads'));

    return () => {
        unsub1();
        unsub2();
        unsubReads();
    };
  }, [user]);

  const handleOpenNotification = async (notif: any) => {
    setSelectedNotif(notif);
    if (user && !readNotifs.has(notif.id)) {
        try {
            await setDoc(doc(db, 'notification_reads', `${notif.id}_${user.uid}`), {
                userId: user.uid,
                notificationId: notif.id,
                readAt: Date.now()
            });
        } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, 'notification_reads');
        }
    }
  };

  const handleShare = async () => {
      if (!selectedNotif) return;
      if (navigator.share) {
          try {
              await navigator.share({
                  title: selectedNotif.title,
                  text: selectedNotif.message
              });
          } catch (e) {
              console.log('Share failed or was canceled');
          }
      } else {
          try {
             await navigator.clipboard.writeText(`${selectedNotif.title}\n\n${selectedNotif.message}`);
             alert('Notification content copied to clipboard.');
          } catch (e) {
             alert('Failed to copy.');
          }
      }
  };

  return (
    <div className="flex flex-col h-full bg-black">
      <div className="px-4 py-4 border-b border-white/10 bg-black/80 backdrop-blur-md sticky top-14 z-20 flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2 font-sans tracking-tight">
          <Bell className="text-red-500" /> Notifications
        </h2>
        {notifications.length > 0 && (
            <div className="text-xs font-medium px-2.5 py-1 rounded-full bg-white/5 text-gray-400">
                {notifications.filter(n => !readNotifs.has(n.id)).length} Unread
            </div>
        )}
      </div>
      
      <div className="flex-1 overflow-y-auto pb-20 sm:pb-0 relative">
          {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-500 min-h-[50vh]">
                <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-4">
                  <Bell size={32} className="opacity-20" />
                </div>
                <p>You're all caught up!</p>
              </div>
          ) : (
             <div className="p-3 sm:p-4 space-y-3">
                 {notifications.map((n, i) => {
                     const isRead = readNotifs.has(n.id);
                     return (
                         <motion.div 
                             initial={{ opacity: 0, y: 10 }}
                             animate={{ opacity: 1, y: 0 }}
                             transition={{ delay: Math.min(i * 0.05, 0.3) }}
                             key={n.id} 
                             onClick={() => handleOpenNotification(n)}
                             className={`bg-[#0a0a0a] border ${isRead ? 'border-white/5' : 'border-red-500/20'} rounded-2xl p-4 cursor-pointer transition-all hover:bg-[#111] group relative overflow-hidden`}
                         >
                             <div className={`absolute top-0 left-0 w-1.5 h-full ${isRead ? 'bg-transparent' : 'bg-red-500'} transition-all`} />
                             
                             <div className="flex gap-4 items-start pl-2">
                                <div className="w-12 h-12 bg-[#111] border border-white/10 rounded-full flex items-center justify-center shrink-0 overflow-hidden relative">
                                    <h1 className="text-red-500 font-bold font-serif italic text-2xl pr-1">A</h1>
                                </div>
                                <div className="flex-1 min-w-0 pt-0.5">
                                    <h4 className={`font-bold text-sm sm:text-base line-clamp-1 pr-4 ${isRead ? 'text-gray-300' : 'text-white'}`}>{n.title}</h4>
                                    <div className="flex items-center gap-2 mt-1.5">
                                        <Clock size={12} className="text-gray-500" />
                                        <span className="text-[11px] font-mono text-gray-500">{new Date(n.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                </div>
                                <div className="shrink-0 flex flex-col items-end gap-2">
                                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${isRead ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                                        {isRead ? 'Seen' : 'Unread'}
                                    </span>
                                    <ChevronRight size={16} className="text-gray-600 transition-transform group-hover:translate-x-1" />
                                </div>
                             </div>
                         </motion.div>
                     );
                 })}
             </div>
          )}
      </div>

      <AnimatePresence>
        {selectedNotif && (
            <motion.div
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex justify-center items-end sm:items-center sm:p-4"
               onClick={() => setSelectedNotif(null)}
            >
               <motion.div
                  initial={{ y: '100%', scale: 1 }}
                  animate={{ y: 0, scale: 1 }}
                  exit={{ y: '100%', scale: 1 }}
                  transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                  onClick={e => e.stopPropagation()}
                  className="bg-[#0f0f0f] w-full sm:max-w-2xl sm:rounded-3xl rounded-t-3xl h-[85vh] sm:h-auto sm:max-h-[85vh] flex flex-col shadow-2xl border border-white/10"
               >
                   <div className="flex items-start justify-between p-5 border-b border-white/5 bg-[#141414] rounded-t-3xl sm:rounded-t-3xl sticky top-0 z-10 shrink-0">
                       <div className="flex gap-4 items-center">
                            <div className="w-12 h-12 bg-black border border-white/10 rounded-full flex items-center justify-center shrink-0">
                                <h1 className="text-red-500 font-bold font-serif italic text-2xl pr-1">A</h1>
                            </div>
                            <div>
                                <h3 className="font-bold text-white leading-tight pr-4">{selectedNotif.title}</h3>
                                <div className="text-[11px] text-gray-500 font-mono mt-0.5">{new Date(selectedNotif.createdAt).toLocaleString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                            </div>
                       </div>
                       <div className="flex items-center gap-2 shrink-0">
                           <button onClick={handleShare} className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
                               <Share2 size={18} />
                           </button>
                           <button onClick={() => setSelectedNotif(null)} className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
                               <X size={18} />
                           </button>
                       </div>
                   </div>
                   
                   <div className="p-6 overflow-y-auto overscroll-contain flex-1">
                        <FormattedMessage message={selectedNotif.message} />
                   </div>
               </motion.div>
            </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
