import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { CheckCircle2, Check, ShieldCheck, Zap, Infinity as InfinityIcon, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { doc, onSnapshot, addDoc, collection, query, getDocs, where, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function Subscription() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasPurchasedBefore, setHasPurchasedBefore] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  
  useEffect(() => {
    if (!user) return;
    const fetchPlansAndHistory = async () => {
        try {
            // Check past subscriptions
            const qSubs = query(collection(db, 'user_subscriptions'), where('userId', '==', user.uid));
            const subSnap = await getDocs(qSubs);
            setHasPurchasedBefore(!subSnap.empty);

            // Listen to plans
            const qPlans = query(collection(db, 'subscriptions'), orderBy('price', 'asc'));
            const unsub = onSnapshot(qPlans, (snap) => {
                setPlans(snap.docs.map(d => ({ id: d.id, ...d.data() })));
                setLoading(false);
            });
            return unsub;
        } catch (e) {
            console.error(e);
            setLoading(false);
        }
    };
    fetchPlansAndHistory();
  }, [user]);

  if (user?.subscriptionStatus === 'Active' || user?.subscriptionStatus === 'approved' || (user?.rewardSubscriptionEnd && user.rewardSubscriptionEnd > Date.now())) {
      const isRewardOnly = user?.subscriptionStatus !== 'Active' && user?.subscriptionStatus !== 'approved' && user?.rewardSubscriptionEnd && user.rewardSubscriptionEnd > Date.now();
      return (
          <div className="flex flex-col flex-1 items-center justify-center p-6 text-center">
              <CheckCircle2 size={64} className="text-green-500 mb-4" />
              <h2 className="text-2xl font-bold mb-2">{isRewardOnly ? 'Reward Active' : 'Subscription Active'}</h2>
              <p className="text-gray-400 mb-4">You have full access to all premium videos and content.</p>
              {isRewardOnly && (
                  <div className="bg-blue-500/10 border border-blue-500/30 text-blue-400 p-3 rounded-xl text-sm font-medium">
                      Your 24-hour reward access is currently active.
                  </div>
              )}
              <button onClick={() => navigate('/')} className="mt-8 bg-red-600 hover:bg-red-700 px-6 py-2 rounded-lg font-medium">Browse Videos</button>
          </div>
      )
  }

  if (loading) {
      return <div className="flex flex-col flex-1 items-center justify-center p-8 text-center text-gray-500">Loading premium plans...</div>;
  }

  const handleModeSelect = async (mode: 'qr' | 'manual') => {
      if (!user || !selectedPlanId) return;
      const plan = plans.find(p => p.id === selectedPlanId);
      if (!plan) return;

      setLoading(true);
      try {
          const finalPayable = computeFinalPrice(plan);
          const decimals = Math.floor(Math.random() * 99) + 1;
          const uniqueAmount = finalPayable + (decimals / 100);

          const sessionRef = await addDoc(collection(db, 'payment_sessions'), {
              userId: user.uid,
              userEmail: user.email || '',
              amount: uniqueAmount,
              createdAt: Date.now(),
              expiresAt: Date.now() + 180000,
              status: 'initiated',
              mode: mode,
              type: 'subscription',
              planName: `Aasma Premium - ${plan.durationDays} Days`,
              durationDays: plan.durationDays,
              planId: plan.id
          });
          
          navigate(`/buy-product/${sessionRef.id}`, { state: { link: { title: `Aasma Premium - ${plan.durationDays} Days` } } });
      } catch(e) {
          console.error(e);
          alert("Failed to initiate payment session. Please try again.");
          setLoading(false);
      }
  };

  const getFirstTimeDiscount = (durationDays: number) => {
      if (hasPurchasedBefore) return 0;
      if (durationDays > 31) return 20; // yearly-type
      return 10; // monthly-type
  };

  const computeFinalPrice = (plan: any) => {
      const adminFinal = plan.finalPrice; // Base price - admin discount
      const firstTimeDiscount = getFirstTimeDiscount(plan.durationDays);
      return Math.round(adminFinal * (1 - firstTimeDiscount / 100));
  };

  const featuresList = [
      "Unlimited Access to all content",
      "Unlock Premium & Gated Links",
      "100% Ad-Free Experience",
      "High-Quality HD Streaming",
      "All Series Completely Unlocked"
  ];

  const selectedPlan = plans.find(p => p.id === selectedPlanId);

  return (
    <div className="flex flex-col items-center p-4 max-w-2xl mx-auto w-full pt-8 pb-20">
        <div className="text-center mb-8">
            <h2 className="text-3xl font-extrabold mb-2 text-white bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-500">
                Choose Your Plan
            </h2>
            <p className="text-gray-400 text-sm">Select a premium plan that fits your needs.</p>
        </div>

        {plans.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No subscription plans available right now.</div>
        ) : (
            <div className="w-full flex flex-col gap-4 mb-8">
                {plans.map(plan => {
                    const firstTimeDiscount = getFirstTimeDiscount(plan.durationDays);
                    const isSelected = selectedPlanId === plan.id;
                    const finalPrice = computeFinalPrice(plan);
                    const hasDiscount = plan.discount > 0 || firstTimeDiscount > 0;
                    
                    // Popular logic: Best value is assumed as highest duration
                    const isLongest = Math.max(...plans.map(p => p.durationDays)) === plan.durationDays && plans.length > 1;
                    let displayBadge = plan.offerLabel;
                    if (displayBadge && /^\d+$/.test(displayBadge)) displayBadge = `${displayBadge}% OFF`;
                    if (!displayBadge && isLongest) displayBadge = "Most Popular";
                    if (!displayBadge && firstTimeDiscount > 0) displayBadge = `${firstTimeDiscount}% OFF First Time`;
                    
                    return (
                        <div 
                            key={plan.id}
                            onClick={() => setSelectedPlanId(plan.id)}
                            className={`relative rounded-2xl border-2 p-5 cursor-pointer transition-all overflow-hidden bg-[#111] group
                                ${isSelected ? 'border-blue-500 shadow-lg shadow-blue-900/20' : 'border-gray-800 hover:border-gray-600'}
                            `}
                        >
                            {isSelected && <div className="absolute inset-0 bg-blue-500/5 pointer-events-none"></div>}
                            
                            {displayBadge && (
                                <div className={`absolute top-0 right-0 text-[10px] uppercase font-bold px-3 py-1 rounded-bl-xl z-10
                                    ${displayBadge === 'Most Popular' ? 'bg-amber-500 text-black' : (plan.offerLabel ? 'bg-red-600 text-white' : 'bg-green-600 text-white')}
                                `}>
                                    {displayBadge}
                                </div>
                            )}

                            <div className="flex justify-between items-start mb-4 relative z-10">
                                <div>
                                    <h4 className="text-blue-400 font-bold uppercase tracking-wider text-xs mb-2">{plan.name || 'Premium Plan'}</h4>
                                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                                        <span className="text-3xl font-extrabold text-white tracking-tight">₹{finalPrice}</span>
                                        {hasDiscount && <span className="text-sm text-gray-500 line-through">₹{plan.price}</span>}
                                        {plan.discount > 0 && <span className="text-sm font-bold text-green-400 ml-1 bg-green-500/10 px-2 py-0.5 rounded-md">{plan.discount}% OFF</span>}
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-400 text-sm font-medium mt-1">
                                        <Clock size={16} className={isSelected ? 'text-blue-400' : ''} /> {plan.durationDays} Days Access
                                    </div>
                                    {hasDiscount && (
                                        <div className="text-xs font-bold text-green-400 mt-1">
                                            You save ₹{plan.price - finalPrice}!
                                        </div>
                                    )}
                                </div>
                                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-1
                                    ${isSelected ? 'border-blue-500 bg-blue-500' : 'border-gray-600'}
                                `}>
                                    {isSelected && <Check size={14} className="text-white" />}
                                </div>
                            </div>
                            
                            <div className="space-y-2 mt-6 border-t border-gray-800 pt-4 relative z-10">
                                {(plan.features?.length > 0 ? plan.features : featuresList).map((feat: string, i: number) => (
                                    <div key={i} className="flex items-center gap-2 text-sm text-gray-300">
                                        <CheckCircle2 size={16} className={isSelected ? 'text-blue-400' : 'text-gray-600'} />
                                        {feat}
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        )}

        {/* Payment Section */}
        {selectedPlan && (
            <div className="bg-gradient-to-b from-[#111] to-[#0a0a0a] rounded-3xl border border-gray-800 p-8 w-full flex flex-col items-center text-center shadow-2xl relative overflow-hidden animate-in slide-in-from-bottom-8 duration-300">
                <div className="absolute top-0 right-0 p-4 mix-blend-screen opacity-20 pointer-events-none">
                    <div className="w-32 h-32 bg-blue-500 rounded-full blur-[80px]"></div>
                </div>
                
                <div className="text-sm font-bold text-blue-400 tracking-widest uppercase mb-2">Complete Payment</div>
                <div className="text-5xl font-extrabold text-white mb-2 tracking-tight">₹{computeFinalPrice(selectedPlan)}</div>
                <div className="text-sm text-gray-500 mb-8">For {selectedPlan.durationDays} Days Premium Access</div>
                
                <div className="w-full flex justify-center mb-6">
                    <h3 className="text-white font-bold text-lg">Select Payment Mode</h3>
                </div>

                <div className="w-full flex flex-col gap-4 relative z-10">
                    <button 
                        disabled={loading}
                        onClick={() => handleModeSelect('qr')}
                        className="w-full flex flex-col items-center justify-center gap-1 p-5 rounded-2xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 hover:border-blue-500/50 transition-all text-white group disabled:opacity-50"
                    >
                        <div className="font-bold text-lg group-hover:text-blue-300 transition-colors">Pay via QR (Recommended)</div>
                        <div className="text-xs text-center text-gray-400 font-medium">Fastest checkout with auto-verification & UPI intent</div>
                    </button>
                    
                    <div className="flex items-center gap-4 py-2">
                        <div className="h-px bg-gray-800 flex-1"></div>
                        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">or</div>
                        <div className="h-px bg-gray-800 flex-1"></div>
                    </div>
                    
                    <button 
                        disabled={loading}
                        onClick={() => handleModeSelect('manual')}
                        className="w-full flex flex-col items-center justify-center gap-1 p-5 rounded-2xl border border-gray-700 bg-gray-900 shadow-inner hover:bg-gray-800 transition-all text-white disabled:opacity-50"
                    >
                        <div className="font-bold text-lg text-gray-200">Manual UPI Payment</div>
                        <div className="text-xs text-center text-gray-400 font-medium">Copy our UPI ID into your payment app</div>
                    </button>
                </div>
            </div>
        )}
    </div>
  );
}


