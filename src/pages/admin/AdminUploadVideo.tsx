import React, { useState, useEffect } from 'react';
import { Upload, Youtube, Image as ImageIcon, Link2, CheckCircle2, AlertCircle, PlayCircle, ExternalLink, HardDrive, Cloud, FileVideo } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../lib/firebase';
import { doc, setDoc, serverTimestamp, collection } from 'firebase/firestore';
import { uploadImageToCloudinary } from '../../lib/api';

type VideoSourceType = 'youtube' | 'other';

export default function AdminUploadVideo() {
  const [sourceType, setSourceType] = useState<VideoSourceType | null>(null);
  const [videoLink, setVideoLink] = useState('');
  
  const [videoId, setVideoId] = useState<string | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>('');
  
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Latest');
  const [categories, setCategories] = useState<{id: string, name: string}[]>([]);

  useEffect(() => {
    import('firebase/firestore').then(({ onSnapshot, doc }) => {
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
    });
  }, []);
  
  interface VideoLink {
      id: string;
      title: string;
      url: string;
      accessType: 'free' | 'subscription' | 'paid_only';
      price?: number;
      upiId?: string;
      upiName?: string;
      qrFile?: File | null;
  }
  const [links, setLinks] = useState<VideoLink[]>([]);
  
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'detecting' | 'success' | 'error'>('idle');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Reset link and detection when source type changes
  useEffect(() => {
     setVideoLink('');
     setVideoId(null);
     setThumbUrl(null);
     setEmbedUrl(null);
     setUploadStatus('idle');
     setUploadProgress(0);
  }, [sourceType]);

  // Parse link
  useEffect(() => {
    if (!videoLink || !sourceType) {
      setVideoId(null);
      setThumbUrl(null);
      setEmbedUrl(null);
      setUploadStatus('idle');
      setUploadProgress(0);
      return;
    }
    
    setUploadStatus('detecting');
    setUploadProgress(0);
    
    const simulateDetection = (id: string, thumb: string, embed: string, detectedPlatform: string = '') => {
        setVideoId(id);
        setThumbUrl(thumb);
        setEmbedUrl(embed);
        setPlatform(detectedPlatform);
        
        let progress = 0;
        const interval = setInterval(() => {
          progress += Math.floor(Math.random() * 20) + 10;
          if (progress >= 100) {
            setUploadProgress(100);
            setUploadStatus('success');
            clearInterval(interval);
          } else {
            setUploadProgress(progress);
          }
        }, 150);
        return () => clearInterval(interval);
    };

    if (sourceType === 'youtube') {
      const match = videoLink.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
      if (match && match[1]) {
        const id = match[1];
        return simulateDetection(
            id, 
            `https://img.youtube.com/vi/${id}/maxresdefault.jpg`,
            `https://www.youtube.com/embed/${id}?modestbranding=1&controls=1&rel=0`,
            'youtube'
        );
      }
    } else if (sourceType === 'other' && videoLink.length > 5) {
      let embed = videoLink;
      let detectedPlatform = 'other';
      let thumb = `https://ui-avatars.com/api/?name=Video+Link&background=random&size=800&font-size=0.1&length=10&bold=true`;
      const id = btoa(videoLink).substring(0, 16).replace(/[^a-zA-Z0-9]/g, '');

      if (videoLink.match(/vimeo\.com\/(\d+)/)) {
          const match = videoLink.match(/vimeo\.com\/(\d+)/);
          embed = `https://player.vimeo.com/video/${match![1]}`;
          detectedPlatform = 'vimeo';
          thumb = `https://ui-avatars.com/api/?name=Vimeo+Video&background=random&size=800&font-size=0.1&length=10&bold=true`;
      } else if (videoLink.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/)) {
          const match = videoLink.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/);
          embed = `https://www.dailymotion.com/embed/video/${match![1]}`;
          detectedPlatform = 'dailymotion';
          thumb = `https://ui-avatars.com/api/?name=Dailymotion&background=random&size=800&font-size=0.1&length=10&bold=true`;
      } else if (videoLink.match(/facebook\.com.*\/videos\/(\d+)/) || videoLink.match(/fb\.watch\/([a-zA-Z0-9_-]+)/)) {
          embed = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(videoLink)}&show_text=false&width=auto`;
          detectedPlatform = 'facebook';
          thumb = `https://ui-avatars.com/api/?name=Facebook+Video&background=random&size=800&font-size=0.1&length=10&bold=true`;
      } else if (videoLink.match(/\.(mp4|m3u8|webm)(\?.*)?$/i) || videoLink.match(/res\.cloudinary\.com/i)) {
          detectedPlatform = 'direct';
          thumb = `https://ui-avatars.com/api/?name=Direct+Video&background=random&size=800&font-size=0.1&length=10&bold=true`;
      } else {
          detectedPlatform = 'generic';
      }

      return simulateDetection(id, thumb, embed, detectedPlatform);
    }

    setUploadStatus('error');
    setUploadProgress(0);
    setVideoId(null);
  }, [videoLink, sourceType]);

  const uploadToCloudinaryFallback = async (file: File): Promise<string> => {
    return uploadImageToCloudinary(file);
  };

  const handleFinalize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoId || uploadStatus !== 'success') return setError('Please enter a valid video link based on selected source');
    if (!title) return setError('Missing required title');
    
    setLoading(true);
    setError('');

    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Operation timed out (15s). Please check your connection and try again.')), 15000)
    );

    const publishPromise = async () => {
      let finalThumbUrl = thumbUrl || '';
      
      if (thumbFile) finalThumbUrl = await uploadToCloudinaryFallback(thumbFile);
      
      const processedLinks = await Promise.all(links.map(async (link) => {
          let finalQrUrl = null;
          if (link.accessType === 'paid_only' && link.qrFile) {
              finalQrUrl = await uploadToCloudinaryFallback(link.qrFile);
          }
          return {
              id: link.id,
              title: link.title,
              url: link.url,
              accessType: link.accessType,
              price: link.price || 0,
              upiId: link.upiId || '',
              upiName: link.upiName || '',
              qrCodeUrl: finalQrUrl
          };
      }));

      const generatedId = crypto.randomUUID();
      const newVideo = {
        id: generatedId,
        youtube_id: sourceType === 'youtube' ? videoId : null,
        sourceType,
        originalUrl: videoLink,
        videoUrl: videoLink,
        video_url: videoLink,
        embedUrl,
        platform: sourceType === 'youtube' ? 'youtube' : platform,
        videoId,
        title,
        description,
        category,
        thumbnail_url: finalThumbUrl,
        links: processedLinks,
        status: 'published',
        views: 0,
        priority: 'normal',
        created_at: new Date().toISOString(),
        published_at: serverTimestamp()
      };

      await setDoc(doc(collection(db, 'videos'), generatedId), newVideo);

      // Trigger Notification
      import('../../lib/notificationEngine').then(module => {
          module.NotificationEngine.sendVideoBroadcast(title, `${window.location.origin}/video/${generatedId}`);
      });
    };

    try {
      await Promise.race([publishPromise(), timeoutPromise]);
      navigate('/admin/videos');
    } catch (err: any) {
      console.error("Publish finalize error:", err);
      setError(err.message || 'Publish failed due to an unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold tracking-tight">Post Video</h2>
        {uploadStatus === 'detecting' && (
          <div className="flex items-center gap-3">
             <span className="text-sm font-medium text-blue-400">Detecting... {uploadProgress}%</span>
          </div>
        )}
        {uploadStatus === 'success' && (
          <div className="flex items-center gap-2 text-green-500 bg-green-500/10 px-3 py-1.5 rounded-full text-sm font-bold">
             <CheckCircle2 size={18} /> Ready to Publish
          </div>
        )}
      </div>
      
      {uploadStatus === 'detecting' && (
        <div className="w-full bg-gray-800 rounded-full h-1.5 mb-8 overflow-hidden">
          <div className="bg-blue-500 h-1.5 transition-all duration-300 ease-out" style={{ width: `${uploadProgress}%` }}></div>
        </div>
      )}
      
      {error && <div className="bg-red-500/10 border border-red-500 text-red-500 p-4 rounded-lg text-sm mb-6 font-medium flex items-center gap-2"><AlertCircle size={18}/> {error}</div>}
      
      <form onSubmit={handleFinalize} className="bg-[#1a1a1a] border border-gray-800 rounded-xl p-8 shadow-sm">
        
        {/* Source Selection Area */}
        <div className="mb-8 border-b border-gray-800 pb-8">
            <h3 className="text-lg font-semibold text-white mb-4">Select Video Source</h3>
            <div className="grid grid-cols-2 gap-4">
                <button 
                   type="button"
                   onClick={() => setSourceType('youtube')}
                   className={`p-4 rounded-xl border flex flex-col items-center justify-center gap-3 transition-all ${sourceType === 'youtube' ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500 text-white' : 'border-gray-800 bg-[#0f0f0f] text-gray-400 hover:border-gray-600 hover:bg-gray-900'}`}
                >
                    <Youtube size={28} className={sourceType === 'youtube' ? "text-red-500" : ""} />
                    <span className="font-bold text-sm">YouTube</span>
                </button>
                <button 
                   type="button"
                   onClick={() => setSourceType('other')}
                   className={`p-4 rounded-xl border flex flex-col items-center justify-center gap-3 transition-all ${sourceType === 'other' ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500 text-white' : 'border-gray-800 bg-[#0f0f0f] text-gray-400 hover:border-gray-600 hover:bg-gray-900'}`}
                >
                    <Link2 className={sourceType === 'other' ? "text-blue-500" : ""} size={28} />
                    <span className="font-bold text-sm">Other (Auto-Detect)</span>
                </button>
            </div>
        </div>

        {/* Dynamic Link Input and Preview */}
        <div className={`transition-opacity duration-300 ${!sourceType ? 'opacity-30 pointer-events-none grayscale' : 'opacity-100'}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 border-b border-gray-800 pb-8">
              <div className="md:col-span-2">
                 <label className="block text-sm font-medium text-gray-400 mb-2 flex items-center gap-2">
                     <Link2 size={18} className={sourceType === 'youtube' ? 'text-red-500' : 'text-blue-500'}/> 
                     Paste Video Link
                 </label>
                 <input 
                     type="url" required disabled={!sourceType}
                     value={videoLink} onChange={e => setVideoLink(e.target.value)}
                     className={`w-full bg-[#0f0f0f] border rounded-lg px-4 py-3 text-white focus:outline-none transition-colors ${uploadStatus === 'error' ? 'border-red-500' : uploadStatus === 'success' ? 'border-green-500 focus:border-green-500' : 'border-gray-700 focus:border-blue-500'}`}
                     placeholder={
                         sourceType === 'youtube' ? "https://www.youtube.com/watch?v=..." :
                         sourceType === 'other' ? "https://... (Facebook, Twitter/X, Dailymotion, direct .mp4...)" :
                         "Select a source first"
                     }
                 />
                 {uploadStatus === 'error' && videoLink.length > 0 && <p className="text-red-500 text-xs mt-2">Invalid URL format for selected source</p>}
              </div>
              
              {/* Real-time Preview Area */}
              {videoId && thumbUrl && uploadStatus === 'success' && (
                <div className="md:col-span-2 mb-2 rounded-xl overflow-hidden border border-gray-800 bg-black relative max-w-2xl mx-auto shadow-2xl">
                   {sourceType === 'youtube' ? (
                       <img src={thumbUrl} className="w-full h-auto aspect-video object-cover opacity-80" alt="Video thumbnail" />
                   ) : platform === 'direct' ? (
                       <video src={embedUrl!} className="w-full h-auto aspect-video object-contain" controls />
                   ) : platform === 'generic' ? (
                       <div className="relative w-full aspect-video flex items-center justify-center bg-gray-900 flex-col gap-4">
                           <PlayCircle className="text-gray-500 w-16 h-16" />
                           <span className="text-gray-400 font-medium">External Video Detected</span>
                       </div>
                   ) : (
                       <div className="relative w-full aspect-video">
                           <iframe src={embedUrl!} title="Video Preview" className="absolute top-0 left-0 w-full h-full border-0" allowFullScreen></iframe>
                           <div className="absolute inset-x-0 bottom-0 top-0 pointer-events-none border-[3px] border-green-500/50 rounded-xl" />
                       </div>
                   )}
                   <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-6 pointer-events-none">
                       <h3 className="text-xl font-bold text-white line-clamp-2">{title || 'Video Title Preview'}</h3>
                       <span className={`text-xs font-bold px-2 py-1 rounded mt-2 inline-block ${
                           sourceType === 'youtube' ? 'bg-red-600' : 'bg-blue-600'
                       } text-white`}>{sourceType === 'youtube' ? 'YOUTUBE' : platform?.toUpperCase()} DETECTED</span>
                   </div>
                </div>
              )}

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-400 mb-2">Custom Thumbnail (Optional)</label>
                <div className="relative">
                  <input 
                      type="file" accept="image/*" disabled={!sourceType}
                      onChange={e => setThumbFile(e.target.files?.[0] || null)}
                      className="hidden" id="thumb-upload"
                  />
                  <label htmlFor="thumb-upload" className={`flex flex-col items-center justify-center h-48 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${thumbFile ? 'border-red-500 bg-red-500/5 text-red-500' : 'border-gray-700 hover:bg-gray-800 hover:border-gray-500 text-gray-500'}`}>
                      {thumbFile ? (
                          <img src={URL.createObjectURL(thumbFile)} className="w-full h-full object-cover rounded-xl" />
                      ) : (
                          <>
                            <ImageIcon size={40} className="mb-3 opacity-80" />
                            <span className="font-medium text-center text-sm px-4">Upload Custom Thumbnail<br/><span className="text-xs text-gray-500">(Overrides Default Preview Image)</span></span>
                          </>
                      )}
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 pb-8 border-b border-gray-800">
               <div className="space-y-5">
                 <h3 className="text-lg font-semibold text-white mb-2">Basic Details</h3>
                  <div>
                      <label className="block text-sm font-medium text-gray-400 mb-1">Title</label>
                      <input 
                          type="text" required disabled={!sourceType}
                          value={title} onChange={e => setTitle(e.target.value)}
                          className="w-full bg-[#0f0f0f] border border-gray-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-red-500"
                          placeholder="Enter video title"
                      />
                  </div>
                  <div>
                      <label className="block text-sm font-medium text-gray-400 mb-1">Description</label>
                      <textarea 
                          rows={4} disabled={!sourceType}
                          value={description} onChange={e => setDescription(e.target.value)}
                          className="w-full bg-[#0f0f0f] border border-gray-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-red-500"
                          placeholder="Enter video description"
                      />
                  </div>
                  <div>
                      <label className="block text-sm font-medium text-gray-400 mb-1">Category</label>
                      <select 
                          value={category} onChange={e => setCategory(e.target.value)} disabled={!sourceType}
                          className="w-full bg-[#0f0f0f] border border-gray-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-red-500 uppercase text-sm tracking-wider font-semibold"
                      >
                          {categories.map((cat, idx) => (
                              <option key={cat.id || idx} value={cat.name}>{cat.name}</option>
                          ))}
                      </select>
                  </div>
               </div>

               <div className="space-y-5">
                 <div className="flex items-center justify-between mb-2">
                     <h3 className="text-lg font-semibold text-white">Resources & Links</h3>
                     <button type="button" disabled={!sourceType} onClick={() => setLinks([...links, {id: crypto.randomUUID(), title: '', url: '', accessType: 'free'}])} className="text-xs bg-gray-800 hover:bg-gray-700 px-2 py-1 rounded">Add Link</button>
                 </div>
                 
                 {links.map((link, idx) => (
                    <div key={link.id} className="bg-gray-900/50 block p-3 rounded-xl border border-gray-800 space-y-3 relative">
                        <button type="button" onClick={() => setLinks(links.filter(l => l.id !== link.id))} className="absolute top-2 right-2 text-red-500 text-xs">Remove</button>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Title</label>
                                <input type="text" disabled={!sourceType} value={link.title} onChange={e => {
                                    const newLinks = [...links]; newLinks[idx].title = e.target.value; setLinks(newLinks);
                                }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white" />
                            </div>
                            <div>
                                 <label className="block text-xs text-gray-500 mb-1">Link URL</label>
                                 <input type="url" disabled={!sourceType} value={link.url} onChange={e => {
                                    const newLinks = [...links]; newLinks[idx].url = e.target.value; setLinks(newLinks);
                                }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white" />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs text-gray-500 mb-1">Access Level</label>
                            <select disabled={!sourceType} value={link.accessType} onChange={e => {
                                const newLinks = [...links]; newLinks[idx].accessType = e.target.value as 'free'|'subscription'|'paid_only'; setLinks(newLinks);
                            }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white">
                                <option value="free">Free</option>
                                <option value="subscription">Subscription Required</option>
                                <option value="paid_only">Paid Only (Individual Purchase)</option>
                            </select>
                        </div>
                        {link.accessType === 'paid_only' && (
                            <div className="grid grid-cols-2 gap-3 p-3 bg-red-500/5 border border-red-500/20 rounded mt-2">
                                 <div>
                                    <label className="block text-xs text-gray-400 mb-1">Price (₹)</label>
                                    <input type="number" required disabled={!sourceType} value={link.price || ''} onChange={e => {
                                        const newLinks = [...links]; newLinks[idx].price = Number(e.target.value); setLinks(newLinks);
                                    }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white" />
                                 </div>
                                 <div>
                                    <label className="block text-xs text-gray-400 mb-1">UPI ID</label>
                                    <input type="text" required disabled={!sourceType} value={link.upiId || ''} onChange={e => {
                                        const newLinks = [...links]; newLinks[idx].upiId = e.target.value; setLinks(newLinks);
                                    }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white" placeholder="you@upi" />
                                 </div>
                                 <div className="col-span-2">
                                    <label className="block text-xs text-gray-400 mb-1">UPI Name</label>
                                    <input type="text" required disabled={!sourceType} value={link.upiName || ''} onChange={e => {
                                        const newLinks = [...links]; newLinks[idx].upiName = e.target.value; setLinks(newLinks);
                                    }} className="w-full bg-[#0f0f0f] border border-gray-700 rounded px-2 py-1.5 text-sm text-white" />
                                 </div>
                                 <div className="col-span-2">
                                    <label className="block text-xs text-gray-400 mb-1">QR Code Image</label>
                                    <input type="file" disabled={!sourceType} accept="image/*" onChange={e => {
                                        const newLinks = [...links]; newLinks[idx].qrFile = e.target.files?.[0] || null; setLinks(newLinks);
                                    }} className="w-full text-xs text-gray-400 bg-[#0f0f0f] border border-gray-700 rounded file:mr-4 file:py-1 file:px-2 file:border-0 file:text-xs file:bg-gray-800 file:text-white" />
                                 </div>
                            </div>
                        )}
                    </div>
                 ))}
               </div>
            </div>

            <div>
                <button 
                  type="submit" 
                  disabled={loading || !videoId || uploadStatus !== 'success' || !sourceType} 
                  className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Upload size={20} />
                    {loading ? 'Publishing...' : 'Publish Video'}
                </button>
            </div>
        </div>
      </form>
    </div>
  );
}

