import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Copy, Check, Users, Gift, TrendingUp, Info, Share2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, doc, setDoc } from 'firebase/firestore';

export default function Rewards() {
    const { user } = useAuth();
    const [copied, setCopied] = useState(false);
    const [referralId, setReferralId] = useState<string | null>(null);
    const [stats, setStats] = useState({ referred: 0, conversions: 0, rewards: 0, hours: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) return;

        const initReferral = async () => {
            try {
                // Determine or create referral ID
                let refId = user.uid.substring(0, 8); // simple referral ID based on UID
                setReferralId(refId);

                // Make sure referral is registered
                await setDoc(doc(db, 'referral_users', user.uid), {
                    referralId: refId,
                    userId: user.uid,
                    userName: user.name || '',
                    userEmail: user.email || ''
                }, { merge: true });

                // Fetch stats
                const referralsQuery = query(collection(db, 'users'), where('referredBy', '==', refId));
                const referralsSnap = await getDocs(referralsQuery);
                const referredUsersCount = referralsSnap.docs.length;

                const conversionsQuery = query(collection(db, 'reward_logs'), where('referrerId', '==', user.uid));
                const conversionsSnap = await getDocs(conversionsQuery);
                const conversionsCount = conversionsSnap.docs.length;

                setStats({
                    referred: referredUsersCount,
                    conversions: conversionsCount,
                    rewards: conversionsCount,
                    hours: conversionsCount * 24
                });
            } catch (err) {
                console.error("Error fetching referral stats:", err);
            } finally {
                setLoading(false);
            }
        };

        initReferral();
    }, [user]);

    const referralLink = `${window.location.origin}?ref=${referralId || 'loading'}`;
    const shareMessage = `Join Aasma 2.0 using my link and unlock premium content—if you subscribe, I get rewarded and you get access to amazing features!\n\n${referralLink}`;

    const handleCopy = () => {
        if (!referralId) return;
        navigator.clipboard.writeText(referralLink);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleShare = (platform: string) => {
        const text = encodeURIComponent(shareMessage);
        const url = encodeURIComponent(referralLink);
        let shareUrl = '';

        switch (platform) {
            case 'whatsapp':
                shareUrl = `https://wa.me/?text=${text}`;
                break;
            case 'twitter':
                shareUrl = `https://twitter.com/intent/tweet?text=${text}`;
                break;
            case 'facebook':
                shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${url}&quote=${text}`;
                break;
            case 'instagram':
                // Instagram doesn't have a direct share link format like this, fallback to copy
                handleCopy();
                alert("Link copied! You can now paste it in Instagram.");
                return;
        }

        if (shareUrl) {
            window.open(shareUrl, '_blank');
        }
    };

    return (
        <div className="flex flex-col items-center pb-20 w-full min-h-screen">
            {/* Hero Section */}
            <div className="w-full bg-gradient-to-br from-blue-900 via-blue-800 to-[#111] p-8 md:p-12 text-center rounded-b-3xl shadow-2xl relative overflow-hidden pointer-events-none">
                <div className="absolute top-[-50%] left-[-10%] w-64 h-64 bg-blue-500 rounded-full blur-[100px] opacity-20"></div>
                <div className="absolute bottom-[-20%] right-[-10%] w-64 h-64 bg-emerald-500 rounded-full blur-[100px] opacity-20"></div>
                <div className="relative z-10 pointer-events-auto">
                    <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight mb-4 drop-shadow-md">
                        Share & Rewards
                    </h1>
                    <p className="text-lg md:text-xl text-blue-100 font-medium max-w-2xl mx-auto drop-shadow">
                        Invite friends and earn <span className="font-bold text-white bg-blue-500/30 px-2 py-0.5 rounded">24-hour premium access</span> for every successful subscription they purchase.
                    </p>
                </div>
            </div>

            <div className="w-full max-w-5xl px-4 mt-[-2rem] relative z-20 flex flex-col items-center">
                
                {/* Share Link Card */}
                <div className="bg-[#1a1a1a] border border-gray-800 w-full rounded-2xl p-6 md:p-8 shadow-xl flex flex-col items-center">
                    <h3 className="text-gray-400 font-bold mb-4 uppercase tracking-widest text-sm text-center">Your Unique Referral Link</h3>
                    
                    <div className="flex items-center w-full max-w-md bg-black border border-gray-700 rounded-xl overflow-hidden mb-6">
                        <div className="flex-1 px-4 py-3 text-white text-center sm:text-left overflow-x-auto whitespace-nowrap hide-scrollbar font-mono text-sm">
                            {referralId ? referralLink : 'Generating...'}
                        </div>
                        <button 
                            onClick={handleCopy}
                            className={`flex items-center justify-center gap-2 px-6 py-3 font-bold transition-colors ${copied ? 'bg-green-600 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
                        >
                            {copied ? <Check size={18} /> : <Copy size={18} />}
                            {copied ? 'Copied!' : 'Copy'}
                        </button>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap justify-center">
                        <button onClick={() => handleShare('whatsapp')} className="w-12 h-12 flex items-center justify-center rounded-full bg-[#25D366] hover:scale-110 transition-transform shadow-lg shadow-[#25D366]/20">
                            <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
                        </button>
                        <button onClick={() => handleShare('facebook')} className="w-12 h-12 flex items-center justify-center rounded-full bg-[#1877F2] hover:scale-110 transition-transform shadow-lg shadow-[#1877F2]/20">
                            <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                        </button>
                        <button onClick={() => handleShare('twitter')} className="w-12 h-12 flex items-center justify-center rounded-full bg-black border border-gray-800 hover:bg-gray-900 hover:scale-110 transition-transform shadow-lg shadow-white/5">
                            <svg className="w-5 h-5 fill-white" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.008 4.126H5.078z"/></svg>
                        </button>
                        <button onClick={() => handleShare('instagram')} className="w-12 h-12 flex items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] hover:scale-110 transition-transform shadow-lg shadow-[#dc2743]/20">
                            <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                        </button>
                    </div>
                </div>

                {/* 3-Step Process */}
                <div className="w-full mt-12 mb-12">
                    <h3 className="text-xl font-bold text-white mb-8 text-center bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">How it works</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
                        {/* Connecting Line */}
                        <div className="hidden md:block absolute top-[40px] left-[15%] right-[15%] h-[2px] bg-gray-800"></div>

                        <div className="flex flex-col items-center text-center relative z-10 gap-3">
                            <div className="w-20 h-20 bg-[#1a1a1a] border border-gray-800 rounded-full flex items-center justify-center text-blue-500 shadow-xl">
                                <Share2 size={32} />
                            </div>
                            <h4 className="font-bold text-white text-lg">1. Share Your Link</h4>
                            <p className="text-gray-400 text-sm max-w-[250px]">Send your unique link to friends via WhatsApp, social media, or directly.</p>
                        </div>
                        
                        <div className="flex flex-col items-center text-center relative z-10 gap-3">
                            <div className="w-20 h-20 bg-[#1a1a1a] border border-gray-800 rounded-full flex items-center justify-center text-emerald-500 shadow-xl">
                                <Users size={32} />
                            </div>
                            <h4 className="font-bold text-white text-lg">2. They Subscribe</h4>
                            <p className="text-gray-400 text-sm max-w-[250px]">Your friend signs up using your link and purchases a premium subscription.</p>
                        </div>

                        <div className="flex flex-col items-center text-center relative z-10 gap-3">
                            <div className="w-20 h-20 bg-[#1a1a1a] border border-gray-800 rounded-full flex items-center justify-center text-yellow-500 shadow-xl">
                                <Gift size={32} />
                            </div>
                            <h4 className="font-bold text-white text-lg">3. You Get Rewarded</h4>
                            <p className="text-gray-400 text-sm max-w-[250px]">Instantly receive 24-hour full premium access for each successful referral.</p>
                        </div>
                    </div>
                </div>

                {/* Real-time Stats */}
                <div className="w-full mb-12">
                     <h3 className="text-xl font-bold text-white mb-6">Your Performance</h3>
                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="bg-[#111] border border-gray-800 p-6 rounded-2xl flex flex-col items-center justify-center gap-2">
                            <Users className="text-gray-500 mb-2" size={24} />
                            <div className="text-3xl font-extrabold text-white">{loading ? '-' : stats.referred}</div>
                            <div className="text-xs font-bold text-gray-500 uppercase tracking-widest text-center">Registered<br/>Users</div>
                        </div>

                        <div className="bg-[#111] border border-gray-800 p-6 rounded-2xl flex flex-col items-center justify-center gap-2">
                            <TrendingUp className="text-emerald-500 mb-2" size={24} />
                            <div className="text-3xl font-extrabold text-white">{loading ? '-' : stats.conversions}</div>
                            <div className="text-xs font-bold text-gray-500 uppercase tracking-widest text-center">Successful<br/>Conversions</div>
                        </div>

                        <div className="bg-gradient-to-br from-blue-900/40 to-[#111] border border-blue-900/50 p-6 rounded-2xl flex flex-col items-center justify-center gap-2 relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500 opacity-10 rounded-full blur-3xl"></div>
                            <Gift className="text-blue-400 mb-2 z-10" size={24} />
                            <div className="text-3xl font-extrabold text-white z-10 block text-center">
                                {loading ? '-' : stats.rewards} <span className="text-sm font-normal text-blue-200">rewards</span>
                            </div>
                            <div className="text-xs font-bold text-blue-400 uppercase tracking-widest text-center z-10 block">
                                {loading ? '-' : stats.hours} Hours Unlocked
                            </div>
                        </div>
                     </div>
                </div>

                {/* Rules & Info */}
                <div className="w-full bg-[#111] border border-gray-800 rounded-2xl p-6 md:p-8">
                    <div className="flex items-center gap-2 mb-6">
                        <Info className="text-gray-400" size={20} />
                        <h3 className="text-lg font-bold text-white">Program Rules & Instructions</h3>
                    </div>
                    <ul className="space-y-4 text-sm text-gray-400 list-disc pl-5">
                        <li><strong className="text-gray-200">Unlimited Rewards:</strong> There is no cap on how many friends you can refer. 10 friends = 240 hours of premium!</li>
                        <li><strong className="text-gray-200">Valid Purchases Only:</strong> Rewards are only credited when the referred user successfully clears the payment verification for a Premium Subscription.</li>
                        <li><strong className="text-gray-200">Independent Activation:</strong> Referral rewards stack logically. If you already have an active subscription, the 24 hours will act as an extended override or will run redundantly without breaking your existing plan.</li>
                        <li><strong className="text-gray-200">Anti-Abuse System:</strong> Creating fake accounts or self-referring from the same device/IP is strictly monitored. The system verifies device and network behavior. Flagged accounts will be permanently banned from the referral program.</li>
                        <li><strong className="text-gray-200">Performance Bonuses:</strong> We occasionally reward our top referrers with lifetime access or special badges. Keep sharing!</li>
                    </ul>
                </div>

            </div>
        </div>
    );
}
