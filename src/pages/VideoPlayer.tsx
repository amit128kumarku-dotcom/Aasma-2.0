import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { db } from '../lib/firebase';
import { doc, getDoc, updateDoc, increment, onSnapshot, setDoc, deleteDoc, collection, addDoc, query, orderBy, where, limit, getDocs, writeBatch } from 'firebase/firestore';
import { useAuth } from '../hooks/useAuth';
import { usePlayer } from '../contexts/PlayerContext';
import { ThumbsUp, ThumbsDown, Share2, MessageSquare, ChevronDown, X, Copy, ExternalLink, Star, ArrowLeft, Loader2, Lock, Unlock } from 'lucide-react';

export default function VideoPlayer() {
  const { id } = useParams();
  const { user, hasActiveSubscription } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const linksOnly = searchParams.get('linksOnly') === 'true';

  const [video, setVideo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorNotFound, setErrorNotFound] = useState(false);
  const [related, setRelated] = useState<any[]>([]);

  const isSubscriberOrFree = hasActiveSubscription || video?.visibility === 'free';
  
  useEffect(() => {
    if (video && !isSubscriberOrFree && !linksOnly) {
       navigate('/', { replace: true });
    }
  }, [video, isSubscriberOrFree, linksOnly, navigate]);
  
  // Engagement state
  const [likes, setLikes] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [dislikes, setDislikes] = useState(0);
  const [hasDisliked, setHasDisliked] = useState(false);
  const [averageRating, setAverageRating] = useState(0);
  const [userRating, setUserRating] = useState(0);

  const [showDesc, setShowDesc] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeError, setIframeError] = useState(false);
  const playerRef = React.useRef<HTMLDivElement>(null);
  const [playerHeight, setPlayerHeight] = useState('56.25vw');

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
     if (!playerRef.current) return;
     const ro = new ResizeObserver(() => {
        if (playerRef.current) {
           setPlayerHeight(`${playerRef.current.offsetHeight}px`);
        }
     });
     ro.observe(playerRef.current);
     return () => ro.disconnect();
  }, []);

  const [myPurchases, setMyPurchases] = useState<any[]>([]);
  const [paymentModeSelect, setPaymentModeSelect] = useState<any>(null); // holds link object
  
  const startPaymentFlow = (link: any) => {
      if (!user) {
          alert("Please login to verify purchase");
          return;
      }
      setPaymentModeSelect(link);
  };
  
  const handleModeSelect = async (mode: 'qr' | 'manual') => {
      const link = paymentModeSelect;
      if (!user || !link) return;
      
      try {
          const decimals = Math.floor(Math.random() * 99) + 1;
          const uniqueAmount = Number(link.price) + (decimals / 100);
          const sessionRef = await addDoc(collection(db, 'payment_sessions'), {
              userId: user.uid,
              email: user.email || '',
              amount: uniqueAmount,
              createdAt: Date.now(),
              expiresAt: Date.now() + 180000,
              status: 'initiated',
              mode: mode,
              linkId: link.id,
              videoId: activeVideo?.id
          });
          
          setPaymentModeSelect(null);
          navigate(`/buy-product/${sessionRef.id}`, { state: { link } });
      } catch(e) {
          console.error(e);
          alert("Failed to initiate payment session. Please try again.");
      }
  };


  const { activeVideo, setActiveVideo } = usePlayer();
  
  useEffect(() => {
    if (!id) return;
    
    // Eagerly clear video only if it's a DIFFERENT video
    if (!activeVideo || activeVideo.id !== id) {
       setVideo(null);
       if (activeVideo) {
          setActiveVideo(null);
       }
    } else {
       // If returning to the same video, use existing data momentarily to avoid loading flashes
       setVideo(activeVideo);
    }
    
    // Fetch from Firestore (we still fetch to update views/data)
    const fetchVideoData = async () => {
        setLoading(true);
        setErrorNotFound(false);
        try {
            const docRef = doc(db, 'videos', id);
            const docSnap = await getDoc(docRef).catch(e => {
                 console.error("Error getDoc docSnap:", e);
                 throw e;
            });
            if (docSnap.exists()) {
                const data = docSnap.data();
                setVideo({ id: docSnap.id, ...data });
                setActiveVideo({ id: docSnap.id, ...data }); // Set global player
                
                // Increment views
                if (user) {
                   const viewRef = doc(db, 'views', id, 'userViews', user.uid);
                   const viewSnap = await getDoc(viewRef).catch(e => {
                        console.error("Error getDoc viewSnap:", e);
                        return null;
                   });
                   if (viewSnap && !viewSnap.exists()) {
                       const batch = writeBatch(db);
                       batch.set(viewRef, { timestamp: Date.now() });
                       batch.update(docRef, { views: increment(1) });
                       await batch.commit().catch(e => {
                            console.error("Error batch commit views:", e);
                            // We do NOT throw here. A failure to increment views should not break video playback.
                       });
                       setVideo((prev: any) => ({ ...prev, views: (prev.views || 0) + 1 }));
                   }
                } else {
                   // Optional: unauthenticated views could be handled if needed, for now skip.
                }

                // Fetch related
                const relatedQuery = query(
                    collection(db, 'videos'),
                    where('status', '==', 'published'),
                    where('category', '==', data.category),
                    orderBy('created_at', 'desc'),
                    limit(10)
                );
                const relatedSnap = await getDocs(relatedQuery).catch(e => {
                     console.error("Error getDocs relatedQuery:", e);
                     return null;
                });
                
                if (relatedSnap) {
                    const relatedVideos = relatedSnap.docs
                        .map(d => ({ id: d.id, ...d.data() }))
                        .filter((v: any) => v.id !== id);
                    setRelated(relatedVideos);
                } else {
                    setRelated([]);
                }
            } else {
                setErrorNotFound(true);
            }
        } catch (error) {
            console.error("Error fetching video data:", error);
            if (error instanceof Error) {
                console.error("Error stack:", error.stack);
            }
            setErrorNotFound(true);
        } finally {
            setLoading(false);
        }
    };
    
    fetchVideoData();
    
    // Subscriptions to collections
    const unsubLikes = onSnapshot(collection(db, 'likes', id, 'userLikes'), (snap) => {
      setLikes(snap.size);
      setHasLiked(snap.docs.some(d => d.id === user?.uid));
    }, (error) => console.error("onSnapshot likes error:", error));
    
    const unsubDislikes = onSnapshot(collection(db, 'dislikes', id, 'userDislikes'), (snap) => {
      setDislikes(snap.size);
      setHasDisliked(snap.docs.some(d => d.id === user?.uid));
    }, (error) => console.error("onSnapshot dislikes error:", error));

    const unsubRatings = onSnapshot(collection(db, 'ratings', id, 'userRatings'), (snap) => {
      let sum = 0;
      snap.docs.forEach(d => {
         sum += d.data().rating;
         if (d.id === user?.uid) setUserRating(d.data().rating);
      });
      setAverageRating(snap.size > 0 ? (sum / snap.size) : 0);
    }, (error) => console.error("onSnapshot ratings error:", error));

    const unsubComments = onSnapshot(
        query(collection(db, 'comments', id, 'videoComments'), orderBy('timestamp', 'desc')),
        (snap) => setComments(snap.docs.map(d => ({id: d.id, ...d.data()}))),
        (error) => console.error("onSnapshot comments error:", error)
    );

    return () => { unsubLikes(); unsubDislikes(); unsubRatings(); unsubComments(); };
  }, [id, user, navigate]);

  useEffect(() => {
     if(!user || !id) return;
     const q = query(collection(db, 'purchases'), where('userId', '==', user.uid), where('videoId', '==', id));
     const unsub = onSnapshot(q, (snap) => {
         setMyPurchases(snap.docs.map(d => ({id: d.id, ...d.data()})));
     }, (error) => console.error("onSnapshot purchases error:", error));
     return () => unsub();
  }, [user, id]);

  const handleLike = async () => {
    if (!user) { alert("Please login to like"); return; }
    const ref = doc(db, 'likes', id!, 'userLikes', user.uid);
    if (hasLiked) await deleteDoc(ref);
    else await setDoc(ref, { timestamp: Date.now() });
    
    if (!hasLiked && hasDisliked) {
      await deleteDoc(doc(db, 'dislikes', id!, 'userDislikes', user.uid));
    }
  };

  const handleDislike = async () => {
    if (!user) { alert("Please login to dislike"); return; }
    const ref = doc(db, 'dislikes', id!, 'userDislikes', user.uid);
    if (hasDisliked) await deleteDoc(ref);
    else await setDoc(ref, { timestamp: Date.now() });

    if (!hasDisliked && hasLiked) {
      await deleteDoc(doc(db, 'likes', id!, 'userLikes', user.uid));
    }
  };

  const handleRate = async (rate: number) => {
     if (!user) { alert("Please login to rate"); return; }
     await setDoc(doc(db, 'ratings', id!, 'userRatings', user.uid), { rating: rate, timestamp: Date.now() });
  };
  
  const handleComment = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user) { alert("Please login to comment"); return; }
      if (!newComment.trim()) return;
      await addDoc(collection(db, 'comments', id!, 'videoComments'), {
          userId: user.uid,
          userName: user.name || 'User',
          text: newComment.trim(),
          timestamp: Date.now()
      });
      setNewComment('');
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: video?.title || 'Watch this video', url: url }); } catch (err) {}
    } else {
      navigator.clipboard.writeText(url);
      alert('Link copied to clipboard');
    }
  };

  if (loading && !video) return <div className="h-full flex flex-col items-center justify-center min-h-[50vh]"><Loader2 className="animate-spin text-red-500 mb-4" size={32} /><h2 className="text-white font-bold">Loading Video...</h2></div>;

  if (errorNotFound) return <div className="h-full flex flex-col items-center justify-center min-h-[50vh]"><h2 className="text-white text-xl font-bold mb-2">Video Not Found</h2><p className="text-gray-400 mb-4">The video you are looking for does not exist or has been removed.</p><button onClick={() => navigate('/')} className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-lg font-medium">Go Home</button></div>;

  if (!video) return <div className="h-full flex items-center justify-center min-h-[50vh]"><Loader2 className="animate-spin text-red-500" size={32} /></div>;

  return (
    <div className="w-full bg-[#0f0f0f] pb-6 min-h-screen">
      <div className="w-full max-w-4xl mx-auto flex flex-col relative">
          <div className="absolute z-[1010]" style={{ top: 'calc(1rem + env(safe-area-inset-top))', left: '1rem' }}>
              <button 
                  onClick={() => { setActiveVideo(null); navigate(-1); }} 
                  className="p-2 bg-black/50 hover:bg-black/80 rounded-full text-white backdrop-blur-sm transition-all"
              >
                  <ArrowLeft size={24} />
              </button>
          </div>

          {!isSubscriberOrFree && linksOnly ? (
              <div className="pt-20 px-4">
                  <div className="text-center py-10 bg-gray-900/50 rounded-2xl border border-gray-800 mb-8 mt-10">
                     <Lock className="mx-auto text-gray-500 mb-4" size={40} />
                     <h2 className="text-2xl font-bold text-white mb-2">Video Locked</h2>
                     <p className="text-gray-400 mb-6 max-w-md mx-auto">This video is available only to Premium subscribers. However, you can still access the related premium resources below.</p>
                     <button onClick={() => navigate('/subscription')} className="bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-2.5 rounded-full font-bold shadow-lg hover:shadow-blue-500/20 transition-all text-white">
                        Unlock Full Access
                     </button>
                  </div>
              </div>
          ) : (
            <>
              {/* Video Player - Sticky Top */}
              <div ref={playerRef} className="sticky top-0 z-[1000] w-full bg-black shadow-lg" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
                 <div className="relative w-full pb-[56.25%] bg-zinc-900 border-b border-white/10">
                  {!iframeLoaded && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center z-10 bg-black/80 backdrop-blur-md">
                         {video.thumbnail_url && <img src={video.thumbnail_url} className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm" alt="Loading..." />}
                         <Loader2 className="w-10 h-10 text-red-500 animate-spin z-20 mb-4" />
                         <span className="text-white z-20 text-sm font-medium mb-4">Loading player...</span>
                         {iframeError && video.originalUrl && (
                             <a 
                                href={video.originalUrl} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="z-20 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-full text-sm font-bold shadow-lg flex items-center gap-2"
                             >
                                <ExternalLink size={16} /> Open Video
                             </a>
                         )}
                      </div>
                  )}
                  <div className="absolute top-0 left-0 w-full h-full pointer-events-auto">
                      {!hasActiveSubscription ? (
                          <div className="flex flex-col items-center justify-center w-full h-full bg-black relative z-20 overflow-hidden">
                              {video.thumbnail_url && (
                                  <>
                                      <img src={video.thumbnail_url} className="absolute inset-0 w-full h-full object-cover opacity-40 blur-xl scale-110 transition-transform duration-1000" alt="Video Thumbnail" />
                                      <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f0f] via-[#0f0f0f]/80 to-transparent" />
                                  </>
                              )}
                              <div className="relative z-30 flex flex-col items-center p-8 bg-black/40 backdrop-blur-2xl border border-white/10 rounded-3xl shadow-2xl animate-in zoom-in-95 fade-in duration-500 max-w-sm mx-4 text-center">
                                  <div className="bg-white/10 p-4 rounded-full mb-5 shadow-[0_0_30px_rgba(255,255,255,0.1)] backdrop-blur-md border border-white/20">
                                     <Lock className="text-white" size={28} />
                                  </div>
                                  <h2 className="text-2xl font-extrabold text-white mb-2 tracking-tight">Premium Content Locked</h2>
                                  <p className="text-gray-300 text-sm mb-8">
                                     This exclusive series is available for Premium members.
                                  </p>
                                  <button onClick={() => navigate('/subscription')} className="w-full bg-white text-black hover:bg-gray-200 px-6 py-3.5 rounded-full font-bold shadow-lg transition-transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 mb-4">
                                      <Unlock size={18} /> Unlock with Subscription
                                  </button>
                                  <button onClick={() => {
                                      document.getElementById('resources-section')?.scrollIntoView({ behavior: 'smooth' });
                                  }} className="text-sm font-semibold text-gray-400 hover:text-white transition-colors">
                                      Continue Free (Links Only)
                                  </button>
                              </div>
                              {(() => { setTimeout(() => setIframeLoaded(true), 100); return null; })()}
                          </div>
                      ) : video.youtube_id || video.sourceType === 'youtube' ? (
                          <iframe 
                             src={`https://www.youtube.com/embed/${video.youtube_id || video.videoId}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0&playsinline=1`} 
                             title={video.title}
                             frameBorder="0"
                             allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                             allowFullScreen
                             className="w-full h-full bg-black outline-none"
                             onLoad={() => setIframeLoaded(true)}
                          ></iframe>
                      ) : video.platform === 'direct' ? (
                          <video 
                             src={video.videoUrl || video.video_url || video.embedUrl} 
                             controls 
                             autoPlay 
                             playsInline 
                             controlsList="nodownload"
                             className="w-full h-full object-contain bg-black outline-none" 
                             onLoadedData={() => setIframeLoaded(true)} 
                          />
                      ) : video.embedUrl && video.platform !== 'generic' ? (
                          <iframe 
                             src={video.embedUrl} 
                             title={video.title}
                             frameBorder="0"
                             allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                             allowFullScreen
                             className="w-full h-full bg-black outline-none"
                             onLoad={() => setIframeLoaded(true)}
                          ></iframe>
                      ) : video.platform === 'generic' ? (
                          <div className="flex flex-col items-center justify-center w-full h-full bg-black relative z-0">
                               <img src={video.thumbnail_url} className="absolute inset-0 w-full h-full object-cover opacity-20 blur" alt="Video Thumbnail" />
                               <a 
                                  href={video.originalUrl} 
                                  target="_blank" 
                                  rel="noreferrer" 
                                  className="relative z-10 flex flex-col items-center gap-3 bg-blue-600/90 hover:bg-blue-500 text-white p-6 rounded-3xl transition-transform hover:scale-105 shadow-xl backdrop-blur-md"
                               >
                                  <ExternalLink size={32} />
                                  <span className="font-bold">Play on {video.originalUrl ? new URL(video.originalUrl).hostname : 'External Platform'}</span>
                               </a>
                               {(() => { setTimeout(() => setIframeLoaded(true), 100); return null; })()}
                          </div>
                      ) : (
                          <video src={video.videoUrl || video.video_url} controls autoPlay playsInline controlsList="nodownload" className="w-full h-full object-contain bg-black outline-none" onLoadedData={() => setIframeLoaded(true)} />
                      )}
                  </div>
              </div>
          </div>

          {/* Details (Under player) */}
          <div className="px-4 pt-4 pb-2 bg-[#0f0f0f]">
            <h1 className="text-lg font-bold leading-tight mb-1 text-white line-clamp-1 overflow-hidden" style={{ textOverflow: 'ellipsis' }}>{video.title}</h1>
            <div className="text-sm text-gray-400">
              <span>{video.views} views • {new Date(video.created_at).toLocaleDateString()}</span>
            </div>
          </div>

          {/* Sticky Engagement Bar under player */}
          <div 
             className="sticky z-[999] bg-[#0f0f0f]/95 backdrop-blur-md flex flex-nowrap items-center gap-2 px-4 py-3 border-b border-gray-800 shadow-sm overflow-x-auto no-scrollbar"
             style={{ top: playerHeight }}
          >
              <div className="flex items-center bg-[#272727] rounded-full overflow-hidden shrink-0">
                  <button onClick={handleLike} className={`flex items-center gap-2 px-4 py-1.5 text-sm font-medium transition-colors ${hasLiked ? 'bg-white text-black' : 'text-white hover:bg-[#3f3f3f]'}`}>
                      <ThumbsUp size={16} className={hasLiked ? 'fill-black' : ''} /> {likes}
                  </button>
                  <div className="w-px h-5 bg-gray-600"></div>
                  <button onClick={handleDislike} className={`flex items-center gap-2 px-4 py-1.5 text-sm font-medium transition-colors ${hasDisliked ? 'bg-white text-black' : 'text-white hover:bg-[#3f3f3f]'}`}>
                      <ThumbsDown size={16} className={hasDisliked ? 'fill-black' : ''} /> {dislikes || ''}
                  </button>
              </div>

              <button onClick={handleShare} className="flex items-center gap-2 bg-[#272727] px-4 py-1.5 rounded-full font-medium text-sm text-white hover:bg-[#3f3f3f] transition-colors shrink-0">
                  <Share2 size={16} /> Share
              </button>

              <button onClick={() => setShowComments(true)} className="flex items-center gap-2 bg-[#272727] px-4 py-1.5 rounded-full font-medium text-sm text-white hover:bg-[#3f3f3f] transition-colors shrink-0">
                  <MessageSquare size={16} /> {comments.length}
              </button>

              <div className="flex items-center bg-[#272727] px-3 py-1.5 rounded-full shrink-0">
                  <span className="text-xs text-amber-400 font-bold mr-1">{averageRating.toFixed(1)}</span>
                  <div className="flex">
                    {[1,2,3,4,5].map(star => (
                        <button key={star} onClick={() => handleRate(star)} className="p-0.5 group focus:outline-none">
                            <Star size={14} className={`${userRating >= star ? 'text-amber-400 fill-amber-400' : 'text-gray-500 group-hover:text-amber-400/50'} transition-colors`} />
                        </button>
                    ))}
                  </div>
              </div>
          </div>

          {/* Description fully expanded */}
          {hasActiveSubscription && (
              <div className="block w-full p-4 bg-transparent border-none shadow-none">
                 <h3 className="font-bold mb-3 text-white">Description</h3>
                 <div className="text-sm text-gray-300 whitespace-pre-wrap break-words">
                     {video.description || 'No description provided.'}
                 </div>
              </div>
          )}
            </>
          )}
             
          <div id="resources-section" className="w-full p-4">
             {video.links && video.links.length > 0 && (
                 <div className="space-y-3">
                     <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Resources & Links</h4>
                     {video.links.map((link: any) => {
                         const actType = link.accessType || link.type;
                         const purchaseInfo = myPurchases.find(p => p.linkId === link.id);
                         const isPaidLink = link.premiumPaid === 'true' || actType === 'paid_only' || actType === 'paid';
                         
                         const isUnlocked = actType === 'free' || 
                             purchaseInfo?.status === 'approved' || 
                             (hasActiveSubscription && !isPaidLink && actType !== 'paid_only');
                         
                         return (
                           <div key={link.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 bg-[#0f0f0f] border border-gray-800 rounded-lg gap-3">
                               <div className="flex-1">
                                   <div className="font-medium text-sm text-white flex items-center gap-2">
                                       {link.title}
                                       {!isUnlocked && actType === 'subscription' && <span className="bg-blue-500/10 text-blue-400 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">Sub Required</span>}
                                       {!isUnlocked && actType === 'paid_only' && <span className="bg-red-500/10 text-red-400 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">Paid Only</span>}
                                       {!isUnlocked && actType === 'paid' && <span className="bg-purple-500/10 text-purple-400 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">Premium</span>}
                                       {purchaseInfo?.status === 'pending' && <span className="bg-yellow-500/10 text-yellow-400 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">Pending</span>}
                                   </div>
                                   {!isUnlocked && (actType === 'paid_only' || actType === 'paid') && <div className="text-xs text-gray-500 mt-0.5">Price: ₹{link.price}</div>}
                               </div>
                               <div className="flex items-center gap-2">
                                   {isUnlocked ? (
                                       <>
                                          <button onClick={() => {navigator.clipboard.writeText(link.url); alert("Copied!")}} className="text-xs bg-gray-800 hover:bg-gray-700 text-white px-3 py-1.5 rounded-full flex items-center gap-1 font-medium"><Copy size={12}/> Copy</button>
                                          <a href={link.url} target="_blank" rel="noreferrer" className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-full flex items-center gap-1 font-bold shadow-md"><ExternalLink size={12}/> Open!</a>
                                       </>
                                   ) : (
                                       actType === 'subscription' ? (
                                           <button onClick={() => navigate('/subscription')} className="text-xs bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-1.5 rounded-full flex items-center gap-1 font-bold shadow-md">
                                               Subscribe to Unlock
                                           </button>
                                       ) : purchaseInfo && (purchaseInfo.status === 'pending' || purchaseInfo.status === 'rejected') ? (
                                           <button onClick={() => navigate(`/transaction/${purchaseInfo.id}?type=purchase`)} className={`text-xs ${purchaseInfo.status === 'pending' ? 'bg-yellow-600 hover:bg-yellow-500' : 'bg-red-600 hover:bg-red-500'} text-white px-4 py-1.5 rounded-full flex items-center gap-1 font-bold shadow-md`}>
                                               View Status
                                           </button>
                                       ) : (
                                           <button onClick={() => startPaymentFlow(link)} className="text-xs bg-green-600 hover:bg-green-500 text-white px-5 py-1.5 rounded-full flex items-center gap-1 font-bold shadow-md disabled:bg-gray-700">
                                               Buy for ₹{link.price}
                                           </button>
                                       )
                                   )}
                               </div>
                           </div>
                         );
                     })}
                 </div>
             )}
          </div>

          {/* Comments section preview */}
          <div className="p-4 border-b border-gray-800">
             <h3 className="font-bold mb-4 flex items-center gap-2 text-white">Comments <span className="text-gray-400 font-normal">{comments.length}</span></h3>
             
             {comments.length > 0 ? (
                 <div className="flex gap-3 mb-4">
                     <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-xs font-bold shrink-0">
                         {comments[0].userName.charAt(0).toUpperCase()}
                     </div>
                     <div>
                         <div className="flex items-baseline gap-2 mb-0.5">
                             <span className="text-[13px] font-bold text-gray-300">@{comments[0].userName.replace(/\s+/g,'')}</span>
                             <span className="text-[10px] text-gray-500">{new Date(comments[0].timestamp).toLocaleDateString()}</span>
                         </div>
                         <p className="text-sm text-gray-100 line-clamp-2">{comments[0].text}</p>
                     </div>
                 </div>
             ) : (
                 <p className="text-sm text-gray-400 mb-4">No comments yet. Be the first to comment!</p>
             )}
             
             <button onClick={() => setShowComments(true)} className="text-sm text-blue-400 hover:bg-blue-400/10 transition-colors w-full py-2 rounded-full font-medium">
                 {comments.length > 0 ? `View all ${comments.length} comments` : 'Add a comment'}
             </button>
          </div>
          
          {/* Related Videos */}
          <div className="p-4">
             <h3 className="font-bold mb-4 text-white">Related Videos</h3>
             <div className="flex flex-col gap-4">
                 {related.map(r => (
                     <div key={r.id} onClick={() => navigate(`/video/${r.id}`)} className="flex gap-3 cursor-pointer group">
                         <div className="relative w-40 aspect-video bg-gray-800 rounded-lg overflow-hidden shrink-0 shadow-md">
                             {r.thumbnail_url && <img src={r.thumbnail_url} className="w-full h-full object-cover group-hover:scale-105 transition-transform" alt="thumbnail" />}
                         </div>
                         <div className="flex-1 py-1">
                             <h4 className="font-medium text-sm line-clamp-2 leading-tight mb-1 group-hover:text-blue-400 transition-colors text-gray-200">{r.title}</h4>
                             <div className="text-xs text-gray-400">{r.views} views • {new Date(r.created_at).toLocaleDateString()}</div>
                         </div>
                     </div>
                 ))}
             </div>
          </div>
      </div>

      {/* Full Comments Sheet */}
      {showComments && (
          <div className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur flex justify-center items-end sm:items-center">
             <div className="bg-[#1a1a1a] w-full max-w-lg h-[80vh] sm:h-[600px] sm:rounded-2xl flex flex-col shadow-2xl overflow-hidden rounded-t-2xl">
                 <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-[#202020] sticky top-0">
                     <h3 className="font-bold">Comments ({comments.length})</h3>
                     <button onClick={() => setShowComments(false)} className="p-1 hover:bg-gray-700 rounded-full"><X size={20}/></button>
                 </div>
                 
                 <div className="flex-1 overflow-y-auto p-4 space-y-5">
                     {comments.map(c => (
                         <div key={c.id} className="flex gap-3">
                             <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-xs font-bold shrink-0">
                                 {c.userName.charAt(0).toUpperCase()}
                             </div>
                             <div>
                                 <div className="flex items-baseline gap-2 mb-0.5">
                                     <span className="text-[13px] font-bold text-gray-300">@{c.userName.replace(/\s+/g,'')}</span>
                                     <span className="text-[10px] text-gray-500">{new Date(c.timestamp).toLocaleDateString()}</span>
                                 </div>
                                 <p className="text-sm text-gray-100">{c.text}</p>
                             </div>
                         </div>
                     ))}
                     {comments.length === 0 && <p className="text-gray-400 text-center mt-10">No comments yet.</p>}
                 </div>

                 <div className="p-4 border-t border-gray-800 bg-[#202020]">
                     <form onSubmit={handleComment} className="flex gap-3">
                         <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold shrink-0">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</div>
                         <div className="flex-1 relative">
                             <input 
                                 type="text" required
                                 value={newComment} onChange={e => setNewComment(e.target.value)}
                                 placeholder="Add a comment..."
                                 className="w-full bg-[#111] border border-gray-700 rounded-full px-4 py-2 text-sm transition-colors focus:border-blue-500 focus:outline-none pr-16"
                             />
                             <button type="submit" disabled={!newComment.trim()} className="absolute right-1 top-1 text-blue-400 hover:bg-blue-500/10 px-3 py-1 rounded-full font-bold text-sm disabled:opacity-50">Post</button>
                         </div>
                     </form>
                 </div>
             </div>
          </div>
      )}

      {/* Payment Modal */}
      {paymentModeSelect && (
          <div className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-[#1a1a1a] w-full max-w-sm rounded-2xl border border-gray-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                  <div className="p-4 flex items-center justify-between border-b border-gray-800 bg-gray-900/50">
                      <h3 className="font-bold text-gray-200">Select Payment Mode</h3>
                      <button onClick={() => setPaymentModeSelect(null)} className="p-1 hover:bg-gray-800 rounded-full transition-colors text-gray-400 hover:text-white">
                          <X size={20}/>
                      </button>
                  </div>
                  
                  <div className="p-6 flex flex-col gap-4">
                      <button 
                          onClick={() => handleModeSelect('qr')}
                          className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 transition-colors text-white group"
                      >
                          <div className="font-bold text-lg group-hover:text-blue-400 transition-colors">Pay via QR (Recommended)</div>
                          <div className="text-xs text-center text-gray-400 font-medium">Fastest checkout with auto-verification & UPI intent</div>
                      </button>
                      
                      <div className="flex items-center gap-4">
                          <div className="h-px bg-gray-800 flex-1"></div>
                          <div className="text-xs text-gray-600 font-bold uppercase tracking-widest">or</div>
                          <div className="h-px bg-gray-800 flex-1"></div>
                      </div>
                      
                      <button 
                          onClick={() => handleModeSelect('manual')}
                          className="flex flex-col items-center justify-center gap-1 p-4 rounded-xl border border-gray-700 bg-gray-800/50 hover:bg-gray-800 transition-colors text-white group"
                      >
                          <div className="font-bold text-sm tracking-wide group-hover:text-gray-300 transition-colors">Manual Payment</div>
                          <div className="text-[10px] text-center text-gray-500 font-medium tracking-wide w-full">Upload screenshot directly</div>
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}
