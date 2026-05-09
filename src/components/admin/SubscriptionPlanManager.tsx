import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { Plus, Edit2, Trash2, Loader2, Clock, Check, QrCode, Upload } from 'lucide-react';
import { uploadImageToCloudinary } from '../../lib/api';

export default function SubscriptionPlanManager() {
    const [plans, setPlans] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingPlan, setEditingPlan] = useState<any>(null);
    const [submitting, setSubmitting] = useState(false);

    // Form states
    const [name, setName] = useState('');
    const [price, setPrice] = useState(0);
    const [durationDays, setDurationDays] = useState(30);
    const [discountActive, setDiscountActive] = useState(0);
    const [offerLabel, setOfferLabel] = useState('');
    const [features, setFeatures] = useState('');
    const [qrFile, setQrFile] = useState<File | null>(null);
    const [qrCodeUrl, setQrCodeUrl] = useState('');

    useEffect(() => {
        const q = query(collection(db, 'subscriptions'), orderBy('price', 'asc'));
        const unsub = onSnapshot(q, (snap) => {
            setPlans(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            let finalQrUrl = qrCodeUrl;
            if (qrFile) {
                finalQrUrl = await uploadImageToCloudinary(qrFile);
            }

            if (!finalQrUrl && !editingPlan) {
                alert("Please upload a QR/Barcode image for this subscription plan.");
                setSubmitting(false);
                return;
            }

            const planData = {
                name: name.trim() || `${durationDays} Days Plan`,
                price: Number(price),
                durationDays: Number(durationDays),
                discount: Number(discountActive),
                offerLabel: offerLabel || null,
                features: features.split('\n').map(f => f.trim()).filter(f => f),
                finalPrice: Math.round(Number(price) * (1 - Number(discountActive) / 100)),
                qrCodeUrl: finalQrUrl,
                active: true,
                updatedAt: Date.now()
            };

            if (editingPlan) {
                await updateDoc(doc(db, 'subscriptions', editingPlan.id), planData);
            } else {
                await addDoc(collection(db, 'subscriptions'), {
                    ...planData,
                    createdAt: Date.now()
                });
            }

            setShowForm(false);
            setEditingPlan(null);
            resetForm();
        } catch (err: any) {
            alert('Failed: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm('Delete this plan?')) return;
        await deleteDoc(doc(db, 'subscriptions', id));
    };

    const resetForm = () => {
        setName('');
        setPrice(0);
        setDurationDays(30);
        setDiscountActive(0);
        setOfferLabel('');
        setFeatures('');
        setQrFile(null);
        setQrCodeUrl('');
    };

    const openEdit = (plan: any) => {
        setEditingPlan(plan);
        setName(plan.name || '');
        setPrice(plan.price);
        setDurationDays(plan.durationDays);
        setDiscountActive(plan.discount || 0);
        setOfferLabel(plan.offerLabel || '');
        setFeatures(plan.features?.join('\n') || '');
        setQrCodeUrl(plan.qrCodeUrl || '');
        setQrFile(null);
        setShowForm(true);
    };

    return (
        <div className="px-6 py-6 border-b border-gray-800 bg-gray-900/10">
            <div className="flex justify-between items-center">
                 <h4 className="text-gray-400 font-bold uppercase text-xs tracking-widest leading-none">Subscription Plans</h4>
                 {!showForm && (
                     <button 
                         onClick={() => { resetForm(); setEditingPlan(null); setShowForm(true); }}
                         className="w-56 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 px-8 rounded-lg flex items-center justify-center gap-2 transition-colors border border-gray-700"
                     >
                         <Plus size={18} /> Add Subscription
                     </button>
                 )}
            </div>

            {showForm && (
                <form onSubmit={handleSave} className="bg-[#111] p-6 rounded-xl space-y-4 border border-gray-800 mb-8 mt-6 shadow-inner">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Plan Name</label>
                            <input type="text" required placeholder="e.g. VIP Subscription" value={name} onChange={e => setName(e.target.value)} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Base Price (₹)</label>
                            <input type="number" required min="1" value={price} onChange={e => setPrice(Number(e.target.value))} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Duration (Days)</label>
                            <input type="number" required min="1" value={durationDays} onChange={e => setDurationDays(Number(e.target.value))} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Admin Discount (%)</label>
                            <input type="number" min="0" max="100" value={discountActive} onChange={e => setDiscountActive(Number(e.target.value))} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Offer Label/Tag (Optional)</label>
                            <input type="text" placeholder="e.g. Best Value, 10% OFF" value={offerLabel} onChange={e => setOfferLabel(e.target.value)} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Included Features (One per line)</label>
                            <textarea placeholder="All VIP Videos unlocked&#10;Ad-free viewing&#10;Early access" value={features} onChange={e => setFeatures(e.target.value)} rows={4} className="w-full bg-black border border-gray-800 rounded-lg px-4 py-2 text-white focus:border-blue-500 outline-none resize-none" />
                        </div>
                        <div className="md:col-span-2">
                             <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Barcode/QR Code Upload</label>
                             <div className="flex gap-4 items-center bg-black/40 p-4 border border-gray-800 rounded-xl">
                               <div className="w-24 h-24 bg-white rounded-lg p-1 shrink-0 grid place-items-center">
                                 {qrFile ? (
                                    <img src={URL.createObjectURL(qrFile)} alt="QR" className="w-full h-full object-contain" />
                                 ) : qrCodeUrl ? (
                                     <img src={qrCodeUrl} alt="QR" className="w-full h-full object-contain" />
                                 ) : (
                                    <QrCode size={40} className="text-black" />
                                 )}
                               </div>
                               <div className="flex-1 w-full relative">
                                    <input 
                                        type="file" accept="image/*" id="planQrFile"
                                        onChange={e => setQrFile(e.target.files?.[0] || null)}
                                        className="hidden" 
                                    />
                                    <label htmlFor="planQrFile" className="flex flex-col items-center justify-center gap-2 w-full border border-dashed border-gray-600 rounded-lg py-4 text-sm text-gray-400 hover:bg-gray-800 cursor-pointer transition-colors hover:text-white">
                                        <Upload size={18} />
                                        {qrFile ? qrFile.name : 'Upload QR/Barcode for this plan'}
                                    </label>
                               </div>
                             </div>
                        </div>
                    </div>
                    
                    <div className="bg-blue-900/20 text-blue-400 p-3 rounded-lg text-sm flex justify-between items-center">
                        <span className="font-bold">Computed Final Price (Before User Auto-Discount)</span>
                        <span className="font-mono text-xl font-bold">₹{Math.round(price * (1 - discountActive / 100))}</span>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2 rounded-lg bg-gray-800 text-white font-bold hover:bg-gray-700">Cancel</button>
                        <button type="submit" disabled={submitting} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-500 flex items-center gap-2">
                            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                            {editingPlan ? 'Update Plan' : 'Save Plan'}
                        </button>
                    </div>
                </form>
            )}

            <div className="p-6">
                {loading ? (
                    <div className="text-gray-500">Loading plans...</div>
                ) : plans.length === 0 ? (
                    <div className="text-gray-500 text-center py-8">No subscription plans created yet.</div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {plans.map(plan => (
                            <div key={plan.id} className="border border-gray-800 bg-black rounded-xl p-5 flex flex-col relative overflow-hidden group hover:border-gray-700 transition-colors">
                                {plan.offerLabel && (
                                    <div className="absolute top-0 right-0 bg-red-600 text-white text-[10px] uppercase font-bold px-3 py-1 rounded-bl-lg z-10">
                                        {(/^\d+$/.test(plan.offerLabel) ? `${plan.offerLabel}% OFF` : plan.offerLabel)}
                                    </div>
                                )}
                                <div className="flex justify-between items-start mb-4 relative z-10">
                                    <div>
                                        <h4 className="text-sm font-bold text-blue-400 mb-1 uppercase tracking-wider">{plan.name}</h4>
                                        <div className="text-3xl font-bold text-white mb-1 flex items-baseline gap-2">
                                            ₹{plan.finalPrice}
                                            {plan.discount > 0 && <span className="text-sm text-gray-500 line-through">₹{plan.price}</span>}
                                            {plan.discount > 0 && <span className="text-sm font-bold text-green-400 ml-2 bg-green-500/10 px-2 py-0.5 rounded-md">{plan.discount}% OFF</span>}
                                        </div>
                                        <div className="flex items-center gap-2 text-gray-400 text-sm font-medium">
                                            <Clock size={14} /> {plan.durationDays} Days Duration
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-2 mt-auto relative z-10">
                                    <button onClick={() => openEdit(plan)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                                        <Edit2 size={14} /> Edit
                                    </button>
                                    <button onClick={() => handleDelete(plan.id)} className="flex-1 bg-red-900/30 hover:bg-red-900/50 text-red-500 border border-red-900/50 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                                        <Trash2 size={14} /> Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
