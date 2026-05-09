import React, { useState, useEffect, useRef } from 'react';
import { Camera, Edit2, Check, X, Link as LinkIcon, Monitor, Smartphone, Youtube } from 'lucide-react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { uploadImageToCloudinary } from '../../lib/api';
import Cropper from 'react-easy-crop';
import { getCroppedImg } from '../../lib/cropImage';
import { useSubscriberCount } from '../../hooks/useSubscriberCount';

export default function AdminChannelModify() {
  const [data, setData] = useState({
    name: 'Aasma 2.0',
    handle: '@Aasma2.0',
    subscribers: 0,
    logo: '',
    banner: '',
    subscribeLink: ''
  });
  
  const [loading, setLoading] = useState(false);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  // Cropper state
  const [cropModal, setCropModal] = useState<{ open: boolean, type: 'banner' | 'logo', imageSrc: string | null } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  // Link Modal
  const [linkModal, setLinkModal] = useState(false);
  const [tempLink, setTempLink] = useState('');

  // Category State
  const [categories, setCategories] = useState<{id: string, name: string}[]>([]);
  const [categoryModal, setCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<any>(null);
  const [categoryName, setCategoryName] = useState('');
  const [contextMenu, setContextMenu] = useState<{x: number, y: number, category: any} | null>(null);

  const dynamicSubscribersCount = useSubscriberCount();

  useEffect(() => {
      setData(prev => ({ ...prev, subscribers: dynamicSubscribersCount }));
  }, [dynamicSubscribersCount]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'channel'), (docSnap) => {
        if (docSnap.exists()) {
            setData(prev => ({ ...prev, ...docSnap.data() }));
        }
    });

    const unsubCat = onSnapshot(doc(db, 'settings', 'categories'), (docSnap) => {
        if (docSnap.exists() && docSnap.data().items) {
             setCategories(docSnap.data().items);
        } else {
             setCategories([
                 { id: 'latest', name: 'Latest' },
                 { id: 'popular', name: 'Popular' },
                 { id: 'viral', name: 'Viral' }
             ]);
        }
    });

    return () => { unsub(); unsubCat(); };
  }, []);

  useEffect(() => {
     const closeMenu = () => setContextMenu(null);
     document.addEventListener('click', closeMenu);
     return () => document.removeEventListener('click', closeMenu);
  }, []);

  const handleCategoryContextMenu = (e: React.MouseEvent, cat: any) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, category: cat });
  };

  const handleSaveCategory = async () => {
       const trimmedName = categoryName.trim();
       if (!trimmedName) return alert("Category name cannot be empty");
       
       // check duplicate
       const isDup = categories.find(c => c.name.toLowerCase() === trimmedName.toLowerCase() && c.id !== editingCategory?.id);
       if (isDup) return alert("Category already exists");
       
       const newItems = [...categories];
       if (editingCategory) {
            const idx = newItems.findIndex(c => c.id === editingCategory.id);
            if (idx > -1) newItems[idx].name = trimmedName;
       } else {
            newItems.push({ id: crypto.randomUUID(), name: trimmedName });
       }
       
       await setDoc(doc(db, 'settings', 'categories'), { items: newItems }, { merge: true });
       setCategoryModal(false);
  };

  const handleDeleteCategory = async (cat: any) => {
       if (!window.confirm(`Are you sure you want to delete the category "${cat.name}"?`)) return;
       const newItems = categories.filter(c => c.id !== cat.id);
       await setDoc(doc(db, 'settings', 'categories'), { items: newItems }, { merge: true });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'banner' | 'logo') => {
      if (e.target.files && e.target.files.length > 0) {
          const reader = new FileReader();
          reader.addEventListener('load', () =>
              setCropModal({ open: true, type, imageSrc: reader.result?.toString() || null })
          );
          reader.readAsDataURL(e.target.files[0]);
      }
      e.target.value = ''; // Reset
  };

  const onCropComplete = (croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  };

  const uploadToCloudinary = async (file: File): Promise<string> => {
    return uploadImageToCloudinary(file);
  };

  const handleCropSave = async () => {
      if (!cropModal || !cropModal.imageSrc || !croppedAreaPixels) return;
      setLoading(true);
      try {
          const croppedImageFile = await getCroppedImg(cropModal.imageSrc, croppedAreaPixels);
          const url = await uploadToCloudinary(croppedImageFile);
          
          await setDoc(doc(db, 'settings', 'channel'), {
              [cropModal.type]: url
          }, { merge: true });
          
          setCropModal(null);
      } catch (e) {
          console.error(e);
          alert('Crop failed');
      }
      setLoading(false);
  };

  const handleTextSave = async (field: string, value: string) => {
      await setDoc(doc(db, 'settings', 'channel'), {
          [field]: value
      }, { merge: true });
  };

  const handleSubscribeSave = async () => {
      await setDoc(doc(db, 'settings', 'channel'), {
          subscribeLink: tempLink
      }, { merge: true });
      setLinkModal(false);
  };

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] pb-20 overflow-y-auto">
        <div className="p-6 border-b border-gray-800 bg-[#0f0f0f]">
            <h2 className="text-2xl font-bold flex items-center gap-2">
                <Youtube className="text-red-500" /> Channel Customization
            </h2>
            <p className="text-sm text-gray-400 mt-1">Design your public channel header and manage interactions.</p>
        </div>

        <div className="p-6 max-w-5xl mx-auto w-full space-y-8">
            
            {/* Editor Section */}
            <div className="bg-[#1a1a1a] rounded-2xl border border-gray-800 overflow-hidden shadow-xl">
                {/* Banner Edit */}
                <div className="relative w-full aspect-[16/5] bg-gray-900 group">
                    {data.banner ? (
                        <img src={data.banner} alt="Banner" className="w-full h-full object-cover" />
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-600">
                             <Monitor size={48} className="mb-2 opacity-50"/>
                             <span className="font-medium">No Banner Image</span>
                        </div>
                    )}
                    
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-start justify-end p-4">
                         <label className="bg-white text-black p-2 rounded-full cursor-pointer hover:bg-gray-200 transition-transform hover:scale-105 shadow-lg">
                             <Camera size={20} />
                             <input type="file" className="hidden" accept="image/*" onChange={e => handleFileSelect(e, 'banner')} />
                         </label>
                    </div>
                    <div className="absolute bottom-2 right-4 text-[10px] text-white/70 bg-black/50 px-2 py-1 rounded backdrop-blur-sm">
                        Recommended: 2560×1440, safe area center (16:5 ratio)
                    </div>
                </div>

                {/* Profile Row */}
                <div className="px-6 py-6 sm:px-8 flex flex-col sm:flex-row items-center sm:items-start gap-6 border-b border-gray-800 relative z-10 -mt-12 sm:-mt-16">
                    {/* Logo Edit */}
                    <div className="relative group shrink-0">
                        <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-[#1a1a1a] bg-gray-800 overflow-hidden shadow-lg">
                            {data.logo ? (
                                <img src={data.logo} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-gray-500 text-3xl font-bold">
                                    {data.name.charAt(0)}
                                </div>
                            )}
                        </div>
                        <label className="absolute inset-0 bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                            <Camera size={24} className="text-white" />
                            <input type="file" className="hidden" accept="image/*" onChange={e => handleFileSelect(e, 'logo')} />
                        </label>
                    </div>

                    {/* Info Edit */}
                    <div className="flex-1 text-center sm:text-left mt-2 sm:mt-16 space-y-3">
                        <div className="flex items-center justify-center sm:justify-start gap-2 group">
                            <input 
                                type="text"
                                value={data.name}
                                onChange={e => setData({...data, name: e.target.value})}
                                onBlur={() => handleTextSave('name', data.name)}
                                className="bg-transparent text-2xl font-bold text-white focus:outline-none focus:border-b border-gray-600 px-1 w-full max-w-[250px]"
                                placeholder="Channel Name"
                            />
                            <Edit2 size={16} className="text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="flex items-center justify-center sm:justify-start gap-2 group">
                            <input 
                                type="text"
                                value={data.handle}
                                onChange={e => setData({...data, handle: e.target.value})}
                                onBlur={() => handleTextSave('handle', data.handle)}
                                className="bg-transparent text-sm text-gray-400 focus:outline-none focus:border-b border-gray-700 px-1 w-full max-w-[200px]"
                                placeholder="@handle"
                            />
                             <Edit2 size={14} className="text-gray-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="text-sm text-gray-500 px-1 font-medium">
                            {data.subscribers.toLocaleString()} subscribers
                        </div>

                        <div className="pt-2">
                             <button 
                                onClick={() => { setTempLink(data.subscribeLink); setLinkModal(true); }}
                                className="bg-white text-black px-6 py-2 rounded-full font-bold text-sm hover:bg-gray-200 transition-colors flex items-center justify-center gap-2 mx-auto sm:mx-0 shadow-md"
                             >
                                 <LinkIcon size={16} /> Configure Subscribe Action
                             </button>
                             {data.subscribeLink && (
                                 <p className="text-xs text-blue-400 mt-2 truncate max-w-xs mx-auto sm:mx-0">
                                     🔗 {data.subscribeLink}
                                 </p>
                             )}
                        </div>
                    </div>
                </div>
                
                {/* Category Management */}
                <div className="px-6 py-6 sm:px-8 border-t border-gray-800 bg-[#151515]">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Manage Categories</h3>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar items-center pb-2">
                        {categories.map((cat, idx) => (
                             <div 
                                key={cat.id || idx}
                                onContextMenu={(e) => handleCategoryContextMenu(e, cat)}
                                className="bg-[#2a2a2a] hover:bg-[#333] text-white px-4 py-2 rounded-full text-sm font-semibold cursor-pointer shrink-0 transition-colors select-none"
                                title="Right-click or Long-press for Options"
                             >
                                 {cat.name}
                             </div>
                        ))}
                        <button 
                             onClick={() => { setEditingCategory(null); setCategoryName(''); setCategoryModal(true); }}
                             className="bg-red-600/20 text-red-500 hover:bg-red-600 hover:text-white px-4 py-2 rounded-full text-sm font-bold shrink-0 transition-colors flex items-center gap-1"
                        >
                             + Add Category
                        </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">Right-click (or long-press on mobile) a category to Edit or Delete.</p>
                </div>
            </div>

            {/* Live Preview Section */}
            <div className="mt-12">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-white">Live Website Preview</h3>
                    <div className="flex bg-gray-900 rounded-lg p-1 border border-gray-800">
                        <button 
                            onClick={() => setPreviewMode('desktop')}
                            className={`p-1.5 rounded-md transition-colors ${previewMode === 'desktop' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                            <Monitor size={18} />
                        </button>
                        <button 
                            onClick={() => setPreviewMode('mobile')}
                            className={`p-1.5 rounded-md transition-colors ${previewMode === 'mobile' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                            <Smartphone size={18} />
                        </button>
                    </div>
                </div>

                <div className={`mx-auto transition-all duration-500 ${previewMode === 'mobile' ? 'max-w-[375px]' : 'max-w-4xl'}`}>
                    <div className={`bg-[#0f0f0f] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col ${previewMode === 'mobile' ? 'h-[600px]' : 'h-auto pb-8'}`}>
                         <div className="w-full aspect-[16/5] bg-gray-800">
                             {data.banner && <img src={data.banner} className="w-full h-full object-cover" />}
                         </div>
                         <div className={`px-4 py-4 flex ${previewMode === 'mobile' ? 'flex-col items-center text-center' : 'items-center justify-between'}`}>
                            <div className={`flex ${previewMode === 'mobile' ? 'flex-col items-center gap-3' : 'items-center gap-4'}`}>
                                <img src={data.logo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.name}`} className={`${previewMode === 'mobile' ? 'w-20 h-20 -mt-10' : 'w-16 h-16'} rounded-full border-2 border-[#0f0f0f] object-cover bg-gray-800`} />
                                <div className={previewMode === 'mobile' ? 'mt-1' : ''}>
                                    <h2 className="text-xl font-bold">{data.name}</h2>
                                    <p className="text-sm text-gray-400">{data.handle || `@${data.name.replace(/\s+/g, '')}`} • {data.subscribers.toLocaleString()} subscribers</p>
                                </div>
                            </div>
                            <button className={`bg-white text-black px-4 py-2 rounded-full font-semibold text-sm ${previewMode === 'mobile' ? 'mt-4 w-full' : ''}`}>
                                Subscribe
                            </button>
                         </div>
                         <div className="flex px-4 gap-3 overflow-x-auto no-scrollbar py-2 mt-2 opacity-50 pointer-events-none">
                            {categories.slice(0, 4).map((cat, idx) => (
                               <span key={cat.id || idx} className={`${idx === 0 ? 'bg-white text-black font-semibold' : 'bg-[#272727] text-white'} px-4 py-1.5 rounded-lg text-sm whitespace-nowrap`}>{cat.name}</span>
                            ))}
                         </div>
                    </div>
                </div>
            </div>
        </div>

        {/* Cropper Modal */}
        {cropModal && cropModal.imageSrc && (
            <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
                 <div className="bg-[#1a1a1a] rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl border border-gray-800 flex flex-col h-[80vh]">
                     <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-[#0f0f0f]">
                         <h3 className="font-bold text-lg">Crop {cropModal.type === 'banner' ? 'Banner Image' : 'Profile Logo'}</h3>
                         <button onClick={() => setCropModal(null)} className="p-1 hover:bg-gray-800 rounded-full transition-colors"><X size={20} /></button>
                     </div>
                     <div className="flex-1 relative bg-black">
                         <Cropper
                            image={cropModal.imageSrc}
                            crop={crop}
                            zoom={zoom}
                            aspect={cropModal.type === 'banner' ? 16 / 5 : 1}
                            cropShape={cropModal.type === 'banner' ? 'rect' : 'round'}
                            showGrid={true}
                            onCropChange={setCrop}
                            onCropComplete={onCropComplete}
                            onZoomChange={setZoom}
                         />
                     </div>
                     <div className="p-4 border-t border-gray-800 bg-[#0f0f0f] flex items-center justify-between">
                         <input
                            type="range"
                            value={zoom}
                            min={1}
                            max={3}
                            step={0.1}
                            aria-labelledby="Zoom"
                            onChange={(e) => setZoom(Number(e.target.value))}
                            className="w-48 appearance-none bg-gray-700 h-1 rounded-full outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full cursor-pointer"
                         />
                         <button 
                            onClick={handleCropSave} 
                            disabled={loading}
                            className="bg-white text-black px-6 py-2 rounded-full font-bold text-sm hover:bg-gray-200 transition-colors flex items-center gap-2"
                         >
                             {loading ? 'Saving...' : <><Check size={16} className="inline mr-1" /> Apply Crop</>}
                         </button>
                     </div>
                 </div>
            </div>
        )}

        {/* Subscribe Link Modal */}
        {linkModal && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-[#1a1a1a] rounded-2xl w-full max-w-md border border-gray-800 shadow-2xl overflow-hidden p-6 relative">
                     <button onClick={() => setLinkModal(false)} className="absolute top-4 right-4 p-1 hover:bg-gray-800 rounded-full transition-colors text-gray-400">
                         <X size={20} />
                     </button>
                     <h3 className="text-xl font-bold mb-2">Subscribe Button Action</h3>
                     <p className="text-sm text-gray-400 mb-6">Enter an external link (like your YouTube channel, Telegram, or payment page) to redirect users when they click Subscribe.</p>
                     
                     <div className="mb-6">
                         <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 mb-2">Redirect URL</label>
                         <input 
                            type="url"
                            value={tempLink}
                            onChange={(e) => setTempLink(e.target.value)}
                            placeholder="https://youtube.com/..."
                            className="w-full bg-black border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 transition-colors"
                         />
                     </div>
                     
                     <button 
                         onClick={handleSubscribeSave}
                         className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-colors shadow-lg"
                     >
                         Save Link
                     </button>
                </div>
            </div>
        )}

        {/* Category Modal */}
        {categoryModal && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-[#1a1a1a] rounded-2xl w-full max-w-sm border border-gray-800 shadow-2xl overflow-hidden p-6 relative">
                     <button onClick={() => setCategoryModal(false)} className="absolute top-4 right-4 p-1 hover:bg-gray-800 rounded-full transition-colors text-gray-400">
                         <X size={20} />
                     </button>
                     <h3 className="text-xl font-bold mb-6">{editingCategory ? 'Edit Category' : 'Add Category'}</h3>
                     
                     <div className="mb-6">
                         <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 mb-2">Category Name</label>
                         <input 
                            type="text"
                            value={categoryName}
                            onChange={(e) => setCategoryName(e.target.value)}
                            placeholder="e.g. Coding, AI, Vlogs"
                            className="w-full bg-black border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 transition-colors"
                         />
                     </div>
                     
                     <button 
                         onClick={handleSaveCategory}
                         className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-colors shadow-lg"
                     >
                         {editingCategory ? 'Save Changes' : 'Create Category'}
                     </button>
                </div>
            </div>
        )}

        {/* Category Context Menu */}
        {contextMenu && (
             <div 
                  className="fixed z-50 bg-[#1a1a1a] border border-gray-700 rounded-lg shadow-2xl py-1 w-32"
                  style={{ top: contextMenu.y, left: contextMenu.x }}
                  onMouseLeave={() => setContextMenu(null)}
             >
                  <button 
                       onClick={() => {
                          setEditingCategory(contextMenu.category);
                          setCategoryName(contextMenu.category.name);
                          setCategoryModal(true);
                       }}
                       className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-800 flex items-center gap-2"
                  >
                       <Edit2 size={14}/> Edit
                  </button>
                  <button 
                       onClick={() => handleDeleteCategory(contextMenu.category)}
                       className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-gray-800 flex items-center gap-2"
                  >
                       <X size={14}/> Delete
                  </button>
             </div>
        )}
    </div>
  );
}
