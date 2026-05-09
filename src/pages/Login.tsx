import React from 'react';
import { useState, useEffect } from 'react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Play, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showModalType, setShowModalType] = useState<'none' | 'terms' | 'privacy'>('none');
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && user) {
      if (user.isAdmin || user.email === 'arun2kumarkushwaha@gmail.com') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    }
  }, [user, authLoading, navigate]);

  const handleGoogle = async () => {
    if (!acceptedTerms) {
        setError("Please accept the Terms & Conditions to continue.");
        return;
    }
    
    setLoading(true);
    setError('');
    const provider = new GoogleAuthProvider();
    
    try {
        const res = await signInWithPopup(auth, provider);
        const userRef = doc(db, 'users', res.user.uid);
        const userDoc = await getDoc(userRef);
        
        if (!userDoc.exists()) {
            const isAmit = res.user.email === 'arun2kumarkushwaha@gmail.com';
            const refId = localStorage.getItem('referralId');
            
            await setDoc(userRef, {
                name: res.user.displayName || 'User',
                email: res.user.email,
                profileImage: res.user.photoURL || '',
                subscriptionStatus: isAmit ? 'Active' : 'None',
                isAdmin: isAmit,
                isBlocked: false,
                referredBy: refId || null
            });
            
            // Send Welcome Notification
            import('../lib/notificationEngine').then(module => {
                module.NotificationEngine.sendWelcome(res.user.uid, res.user.displayName || 'User');
            });
            
            if (refId) {
                localStorage.removeItem('referralId');
            }
        }

        if (res.user.email === 'arun2kumarkushwaha@gmail.com') {
            navigate('/admin');
        } else {
            navigate('/');
        }
    } catch (err: any) {
        setError(err.message || "Failed to authenticate.");
    } finally {
        setLoading(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-black text-white">
          <div className="w-10 h-10 border-4 border-white/10 border-t-white rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-black text-white p-6 relative overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-blue-600/10 blur-[140px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] bg-purple-600/10 blur-[140px] rounded-full pointer-events-none" />

      {/* Main Content - No Card, Full Page */}
      <div className="w-full max-w-lg flex flex-col items-center text-center relative z-10 animate-in fade-in slide-in-from-bottom-8 duration-700 delay-100 fill-mode-both">
        <div className="relative w-40 h-40 bg-gradient-to-br from-indigo-700 via-purple-600 to-blue-600 rounded-[2.5rem] flex items-center justify-center mb-10 shadow-[0_0_60px_rgba(79,70,229,0.5)] border border-white/10 overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-white/20 via-transparent to-transparent opacity-50" />
            <Play size={72} className="text-white/20 fill-white/20 absolute -right-4 -bottom-4 transform -rotate-12" />
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
               <span className="text-4xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">Aasma</span>
            </div>
            <div className="absolute top-4 right-4 bg-gradient-to-br from-red-500 to-red-700 text-white text-[12px] font-black px-2 py-0.5 rounded-lg shadow-lg border border-red-400/50 z-20">
                2.0
            </div>
        </div>
        
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tighter mb-4 flex flex-wrap justify-center gap-2">
          {"Welcome to".split(" ").map((word, wordIndex) => (
            <span key={`w1-${wordIndex}`} className="inline-block text-transparent bg-clip-text bg-gradient-to-r from-purple-200 to-pink-300">
              {word.split("").map((char, charIndex) => (
                <span
                  key={charIndex}
                  className="inline-block animate-text-loop"
                  style={{ animationDelay: `${(wordIndex * 5 + charIndex) * 0.1}s` }}
                >
                  {char}
                </span>
              ))}
            </span>
          ))}
          <span className="inline-block mx-1" />
          {"Aasma".split(" ").map((word, wordIndex) => (
            <span key={`w2-${wordIndex}`} className="inline-block text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-cyan-300 to-teal-300 drop-shadow-sm">
              {word.split("").map((char, charIndex) => (
                <span
                  key={charIndex}
                  className="inline-block animate-text-loop"
                  style={{ animationDelay: `${(2 * 5 + charIndex) * 0.1}s` }}
                >
                  {char}
                </span>
              ))}
            </span>
          ))}
          <span className="inline-block mx-1" />
          {"2.0".split(" ").map((word, wordIndex) => (
            <span key={`w3-${wordIndex}`} className="inline-block text-red-500 drop-shadow-[0_0_10px_rgba(239,68,68,0.5)]">
              {word.split("").map((char, charIndex) => (
                <span
                  key={charIndex}
                  className="inline-block animate-text-loop"
                  style={{ animationDelay: `${(3 * 5 + charIndex) * 0.1}s` }}
                >
                  {char}
                </span>
              ))}
            </span>
          ))}
        </h1>
        <p className="text-lg mb-10 max-w-sm font-medium leading-relaxed">
          <span className="text-gray-300">Experience </span>
          <span className="text-indigo-300 font-semibold">premium content </span>
          <span className="text-gray-300">seamlessly. </span>
          <span className="text-blue-300">Secure</span>
          <span className="text-gray-400">, </span>
          <span className="text-purple-300">fast</span>
          <span className="text-gray-400">, and </span>
          <span className="text-pink-300">exclusive</span>
          <span className="text-gray-300">.</span>
        </p>
        
        {error && (
            <div className="w-full bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-2xl text-sm mb-8 animate-in slide-in-from-top-2">
                {error}
            </div>
        )}
        
        <div className="w-full max-w-[400px] space-y-6">
          <label className="flex items-start sm:items-center gap-3 cursor-pointer group text-left w-full bg-white/5 hover:bg-white/10 p-4 rounded-xl border border-white/5 transition-colors">
            <div className="relative flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                <input 
                    type="checkbox" 
                    checked={acceptedTerms}
                    onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (e.target.checked) setError('');
                    }}
                    className="peer sr-only" 
                />
                <div className="w-6 h-6 rounded-md border-2 border-gray-600 bg-black/50 peer-checked:bg-green-500 peer-checked:border-green-500 peer-checked:shadow-[0_0_15px_rgba(34,197,94,0.6)] transition-all flex items-center justify-center group-hover:border-gray-400">
                    <svg className="w-4 h-4 text-black opacity-0 peer-checked:opacity-100 transition-opacity drop-shadow-md" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                </div>
            </div>
            <span className="text-[14px] text-gray-300 font-medium select-none flex-1 leading-snug">
                I agree to <button type="button" onClick={(e) => { e.preventDefault(); setShowModalType('terms'); }} className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors focus:outline-none">Terms & Conditions</button> and <button type="button" onClick={(e) => { e.preventDefault(); setShowModalType('privacy'); }} className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors focus:outline-none">Privacy Policy</button>
            </span>
          </label>

          <button 
              onClick={handleGoogle} 
              disabled={loading || !acceptedTerms}
              className={`w-full font-bold py-3.5 rounded-xl flex items-center justify-center gap-3 transition-all duration-300 transform ${acceptedTerms && !loading ? 'bg-white text-black hover:bg-gray-100 shadow-[0_0_20px_rgba(255,255,255,0.2)] hover:scale-[1.02] active:scale-95' : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'}`}
          >
              <svg viewBox="0 0 24 24" className="w-6 h-6"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill={acceptedTerms ? "#34A853" : "currentColor"} d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill={acceptedTerms ? "#FBBC05" : "currentColor"} d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill={acceptedTerms ? "#EA4335" : "currentColor"} d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
              {loading ? 'Authenticating...' : 'Continue with Google'}
          </button>
        </div>
      </div>

      {/* Full Screen Terms Modal */}
      {showModalType !== 'none' && (
          <div className="fixed inset-0 z-50 bg-[#050505] flex flex-col animate-in fade-in zoom-in-95 duration-500">
             <div className="flex items-center justify-between p-6 border-b border-white/5 bg-[#0a0a0a]/80 backdrop-blur-xl">
                 <h2 className="text-2xl font-bold bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
                     {showModalType === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'}
                 </h2>
                 <button onClick={() => setShowModalType('none')} className="w-10 h-10 bg-white/5 rounded-full flex items-center justify-center hover:bg-red-500/20 hover:text-red-500 transition-all text-white">
                     <X size={24} />
                 </button>
             </div>
             <div className="flex-1 overflow-y-auto p-6 md:p-12 space-y-12 no-scrollbar">
                 <div className="max-w-3xl mx-auto space-y-10 text-gray-300 leading-relaxed font-medium">
                     
                     {showModalType === 'privacy' ? (
                       <section className="space-y-4">
                           <h3 className="text-xl font-bold text-white uppercase tracking-wider mb-6 flex items-center gap-3">
                              <span className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-500 flex items-center justify-center">1</span> 
                              Data Usage & Privacy (डेटा उपयोग और गोपनीयता)
                           </h3>
                           <ul className="list-disc leading-relaxed pl-5 space-y-3">
                               <li><strong className="text-white">Account Data:</strong> We securely store your login details and authentication status using Google secure authentication.</li>
                               <li><strong className="text-white">Transaction Data:</strong> Payment history, logs, and screenshots are securely stored for strict verification.</li>
                               <li><strong className="text-white">Third-Party Privacy:</strong> We strictly do not sell your personal data to anyone.</li>
                               <li><strong className="text-white">Verification Purpose:</strong> Uploaded screenshots are only used to verify your subscription manually.</li>
                           </ul>
                           <ul className="list-disc leading-relaxed pl-5 space-y-3 mt-4 text-gray-400 text-sm">
                               <li><strong className="text-gray-300">डेटा गोपनीयता:</strong> हम Google प्रमाणीकरण का उपयोग करके आपके लॉगिन विवरण और सुरक्षा स्थिति को सुरक्षित रखते हैं।</li>
                               <li><strong className="text-gray-300">लेन-देन डेटा:</strong> सत्यापन के लिए भुगतान इतिहास, लॉग और स्क्रीनशॉट कड़ाई से सुरक्षित रखे जाते हैं।</li>
                               <li><strong className="text-gray-300">तीसरे पक्ष की गोपनीयता:</strong> हम आपका व्यक्तिगत डेटा किसी को नहीं बेचते हैं।</li>
                           </ul>
                       </section>
                     ) : (
                       <>
                         <section className="space-y-4">
                             <h3 className="text-xl font-bold text-white uppercase tracking-wider mb-6 flex items-center gap-3">
                                <span className="w-8 h-8 rounded-full bg-indigo-600/20 text-indigo-500 flex items-center justify-center">1</span> 
                                Payments, Subscriptions & Refunds
                             </h3>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3">
                                 <li><strong className="text-white">Non-Refundable:</strong> All subscriptions and single purchases are entirely final, binding, and non-refundable under any circumstances.</li>
                                 <li><strong className="text-white">Valid Proof:</strong> You are completely responsible for ensuring that transaction screenshots uploaded are original, clear, and legitimate.</li>
                                 <li><strong className="text-white">Discrepancies:</strong> In case of mismatched IDs or unclear screenshots, your approval might be delayed or permanently rejected without prior notice.</li>
                             </ul>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3 mt-4 text-gray-400 text-sm">
                                 <li><strong className="text-gray-300">गैर-वापसी योग्य:</strong> सभी सदस्यताएं और एकल खरीदारी किसी भी परिस्थिति में गैर-रिफंडेबल (non-refundable) हैं।</li>
                                 <li><strong className="text-gray-300">वैध प्रमाण:</strong> अपलोड किए गए स्क्रीनशॉट असली और स्पष्ट होने चाहिए, यह आपकी जिम्मेदारी है।</li>
                                 <li><strong className="text-gray-300">विसंगतियां:</strong> बेमेल आईडी या अस्पष्ट स्क्रीनशॉट के कारण आपकी सहमति रद्द की जा सकती है।</li>
                             </ul>
                         </section>
    
                         <section className="space-y-4">
                             <h3 className="text-xl font-bold text-red-500 uppercase tracking-wider mb-6 flex items-center gap-3">
                                <span className="w-8 h-8 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center">2</span> 
                                Fraud Policy & Permanent Ban Conditions
                             </h3>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3">
                                 <li><strong className="text-red-400">Strict Moderation:</strong> Aasma 2.0 employs robust verification. Submitting fraudulent evidence or claiming false transactions is completely forbidden.</li>
                                 <li><strong className="text-red-400">Immediate Ban:</strong> Attempting to use forged or duplicate Transaction IDs (UTR/UPI Ref) will result in an immediate and permanent IP Ban and Account Suspension.</li>
                                 <li><strong className="text-red-400">No Appeals:</strong> Actions taken against fraudulent accounts are final and un-appealable. Known fraudulent accounts will be permanently blacklisted.</li>
                             </ul>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3 mt-4 text-gray-400 text-sm">
                                 <li><strong className="text-red-300/80">सख्त मॉडरेटर:</strong> Aasma 2.0 मजबूत सत्यापन का उपयोग करता है। धोखाधड़ी वाले सबूत जमा करना पूरी तरह प्रतिबंधित है।</li>
                                 <li><strong className="text-red-300/80">तुरंत प्रतिबंध:</strong> जाली या डुप्लिकेट यूटीआर (UTR) आईडी का उपयोग करने का प्रयास करने पर तुरंत अकाउंट और IP बैन (BAN) लगेगा।</li>
                                 <li><strong className="text-red-300/80">खाता ब्लैकलिस्ट:</strong> धोखाधड़ी वाले खातों को हमारे नेटवर्क पर स्थायी रूप से ब्लैकलिस्ट कर दिया जाएगा, और कोई अपील नहीं सुनी जाएगी।</li>
                             </ul>
                         </section>
    
                         <section className="space-y-4">
                             <h3 className="text-xl font-bold text-white uppercase tracking-wider mb-6 flex items-center gap-3">
                                <span className="w-8 h-8 rounded-full bg-purple-600/20 text-purple-500 flex items-center justify-center">3</span> 
                                Premium Content Usage & Sharing Rules
                             </h3>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3">
                                 <li><strong className="text-white">Intellectual Property:</strong> All premium videos and links provided remain the intellectual property of Aasma. You are only purchasing limited access, not ownership.</li>
                                 <li><strong className="text-white">Strictly No Piracy:</strong> Unauthorized distribution, downloading via external tools, or sharing of premium content is a strict violation that will result in legal actions and account termination.</li>
                             </ul>
                             <ul className="list-disc leading-relaxed pl-5 space-y-3 mt-4 text-gray-400 text-sm">
                                 <li><strong className="text-gray-300">बौद्धिक संपदा:</strong> प्रदान किए गए सभी प्रीमियम वीडियो Aasma की बौद्धिक संपदा बने हुए हैं। आपने केवल देखने की पहुंच खरीदी है।</li>
                                 <li><strong className="text-gray-300">पायरेसी न करें:</strong> प्रीमियम सामग्री का अनधिकृत वितरण या तृतीय-पक्ष टूल के माध्यम से चुराना सख्त उल्लंघन है और ऐसा करने पर खाता समाप्त कर दिया जाएगा।</li>
                             </ul>
                         </section>
                       </>
                     )}
                 </div>
             </div>
             <div className="p-6 border-t border-white/5 bg-[#0a0a0a]/80 backdrop-blur-xl flex justify-center">
                 <button 
                    onClick={() => {
                        setAcceptedTerms(true);
                        setShowModalType('none');
                        setError('');
                    }} 
                    className="w-full max-w-sm bg-gradient-to-r from-green-500 to-emerald-600 text-white font-extrabold text-lg py-4 rounded-2xl hover:from-green-400 hover:to-emerald-500 transition-all hover:scale-[1.02] shadow-[0_0_30px_rgba(34,197,94,0.3)] flex items-center justify-center gap-2"
                 >
                     <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                     </svg>
                     I Agree & Accept
                 </button>
             </div>
          </div>
      )}
    </div>
  );
}
