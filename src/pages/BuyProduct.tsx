import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { doc, getDoc, updateDoc, setDoc, serverTimestamp, collection, addDoc, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { uploadImageToCloudinary } from '../lib/api';
import { ArrowLeft, Loader2, CheckCircle, AlertTriangle, HelpCircle } from 'lucide-react';

export default function BuyProduct() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  
  const [sessionData, setSessionData] = useState<any>(null);
  const [paymentSettings, setPaymentSettings] = useState<any>(null);
  const [productDetails, setProductDetails] = useState<any>(null);
  const [planDetails, setPlanDetails] = useState<any>(null);
  
  // Steps: 0: Init, 1: Payment Instructions, 2: Tracking Anim, 3: Verification Form, 4: Admin Pending, 5: Success
  const [step, setStep] = useState<number>(0);
  const [transactionId, setTransactionId] = useState('');
  const [paymentTime, setPaymentTime] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  
  const [status, setStatus] = useState<'idle' | 'verifying' | 'success' | 'failed' | 'pending'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Auto transition helper
  const [qrCheckboxTicked, setQrCheckboxTicked] = useState(false);
  const [clickedPayManual, setClickedPayManual] = useState(false);

  useEffect(() => {
    const fetchSession = async () => {
      if (!sessionId || !user) return;
      try {
        const snap = await getDoc(doc(db, 'payment_sessions', sessionId));
        if (snap.exists()) {
          const data = snap.data();
          setSessionData(data);
          
          if (data.type === 'subscription' && data.planId) {
             const planSnap = await getDoc(doc(db, 'subscriptions', data.planId));
             if (planSnap.exists()) {
                 setPlanDetails(planSnap.data());
             }
          }
          
          if (data.status === 'initiated') {
            setStep(1);
          } else if (data.status === 'pending') {
            setStep(4);
            setStatus('pending');
          } else if (data.status === 'approved') {
            setStep(5);
            setStatus('success');
          } else {
            setStatus('failed');
            setStep(3); // Maybe back to form to retry
          }
        }
        
        const settingsSnap = await getDoc(doc(db, 'settings', 'payment'));
        if (settingsSnap.exists()) setPaymentSettings(settingsSnap.data());
      } catch (err) {
        console.error(err);
      }
    };
    fetchSession();

    // Listen to session changes in case admin updates it
    if (sessionId) {
      const unsub = onSnapshot(doc(db, 'payment_sessions', sessionId), (docSnap) => {
          if (docSnap.exists()) {
              const data = docSnap.data();
              if (data.status === 'approved') {
                  setStep(5);
                  setStatus('success');
              } else if (data.status === 'rejected') {
                  setStatus('failed');
                  setStep(3);
                  setErrorMessage('Your payment was rejected by the admin. ' + (data.rejectReason ? `Reason: ${data.rejectReason}` : ''));
              }
          }
      });
      return () => unsub();
    }
  }, [sessionId, user]);

  useEffect(() => {
    if (location.state && location.state.link) {
      setProductDetails(location.state.link);
    }
  }, [location.state]);

  // Handle visibility change for Manual Mode Auto Detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && step === 1 && clickedPayManual && sessionData?.mode === 'manual') {
        // Auto transition to verification
        setStep(3);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [step, clickedPayManual, sessionData]);

  // Handle QR Checkbox Tick -> Tracking Anim -> Form
  useEffect(() => {
      if (qrCheckboxTicked && step === 1 && sessionData?.mode === 'qr') {
          if (navigator.vibrate) navigator.vibrate([100, 50, 100]); // Haptic feedback
          setStep(2); // Show Tracking animation
          setTimeout(() => {
              setStep(3); // Move to form
          }, 3000); // 3 seconds tracking UI
      }
  }, [qrCheckboxTicked, step, sessionData]);


  const handlePayManualClick = () => {
    if (navigator.vibrate) navigator.vibrate(50);
    setClickedPayManual(true);
    
    const amount = sessionData?.amount?.toFixed(2);
    const upiId = paymentSettings?.upiId;
    const upiName = paymentSettings?.upiAccountHolderName || '';
    
    if (upiId && amount) {
        window.location.href = `upi://pay?pa=${upiId}&pn=${upiName}&am=${amount}&cu=INR`;
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transactionId || transactionId.length < 12 || transactionId.length > 16) {
        setErrorMessage("Transaction ID must be between 12-16 characters.");
        return;
    }
    if (!paymentTime) {
        setErrorMessage("Please select exact payment time.");
        return;
    }
    if (!confirmed) {
        setErrorMessage("Please check the confirmation box to proceed.");
        return;
    }
    if (!screenshotFile) {
        setErrorMessage("Screenshot is required for AI verification.");
        return;
    }
    if (!user) return;

    setStatus('verifying');
    setErrorMessage('');
    
    try {
        // Anti-duplicate uniqueness check
        const utrDoc = await getDoc(doc(db, 'used_utrs', transactionId));
        if (utrDoc.exists()) {
            setStatus('failed');
            setErrorMessage("Transaction ID belongs to another user or order. Your request has been flagged.");
            return;
        }

        const cloudinaryUrl = await uploadImageToCloudinary(screenshotFile);

        const res = await fetch("/api/verify-payment", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                screenshotUrl: cloudinaryUrl,
                expectedAmount: sessionData.amount.toString(),
                expectedTime: paymentTime,
                transactionId: transactionId
            })
        });
        
        let responseText = "";
        try {
            responseText = await res.clone().text();
        } catch (e) {}

        if (!res.ok) {
            console.error("Server returned NOT ok. Body:", responseText);
            throw new Error(`Verification service failed with status ${res.status}`);
        }
        
        let data;
        try {
            data = await res.json();
        } catch (e) {
            console.error("Failed to parse JSON. Body was:", responseText);
            throw new Error("Server returned an invalid response format.");
        }
        const score = data.score || 0;
        const finalImageUrl = cloudinaryUrl;
        
        let finalStatus = 'pending';
        let verificationStatus = 'pending';
        if (data.approved) {
            verificationStatus = 'system-verified';
            if (sessionData.type === 'subscription') {
                finalStatus = 'pending'; // Always push to Admin Panel
            } else {
                finalStatus = 'approved';
            }
        } else if (score < 30) {
            finalStatus = 'rejected';
            verificationStatus = 'rejected';
        }

        // Save to user_images explicitly for retention policy
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 15);
        await addDoc(collection(db, 'user_images'), {
            userId: user.uid,
            screenshotUrl: finalImageUrl,
            type: sessionData.type,
            createdAt: Date.now(),
            expiryAt: expiryDate.getTime()
        });

        // Submit purchase or subscription to Firestore
        let docRef;
        if (sessionData.type === 'subscription') {
            const subData = {
                userId: user.uid,
                userName: user.name || 'User',
                userEmail: user.email || '',
                amount: sessionData.amount,
                transactionId: transactionId,
                paymentTime: paymentTime,
                screenshotUrl: finalImageUrl,
                score: score,
                status: finalStatus,
                verificationStatus: verificationStatus,
                sessionId: sessionId,
                created_at: Date.now(),
                durationDays: sessionData.durationDays || paymentSettings?.subscriptionDuration || 30,
                planId: sessionData.planId || null
            };
            docRef = await addDoc(collection(db, 'user_subscriptions'), subData);
        } else {
            const purchaseData = {
                userId: user.uid,
                userName: user.name || 'User',
                userEmail: user.email || '',
                videoId: sessionData.videoId,
                linkId: sessionData.linkId,
                linkTitle: productDetails?.title || 'Unknown Product',
                amount: sessionData.amount,
                transactionId: transactionId,
                paymentTime: paymentTime,
                screenshotUrl: finalImageUrl,
                score: score,
                status: finalStatus,
                sessionId: sessionId,
                timestamp: Date.now()
            };
            docRef = await addDoc(collection(db, 'purchases'), purchaseData);
        }

        await updateDoc(doc(db, 'payment_sessions', sessionId!), { 
            status: finalStatus,
            purchaseId: docRef.id,
            verificationStatus: verificationStatus
        });
        await setDoc(doc(db, 'used_utrs', transactionId), {
            userId: user.uid,
            timestamp: Date.now()
        });

        // Trigger Notifications
        import('../lib/notificationEngine').then(module => {
            const engine = module.NotificationEngine;
            const typeVar = sessionData.type === 'subscription' ? 'Subscription' : 'Product';
            const itemName = sessionData.type === 'subscription' ? (sessionData.planName || 'Plan') : (productDetails?.title || 'Unknown Product');

            if (finalStatus === 'pending') {
                engine.sendPurchasePending(user.uid, itemName, sessionData.amount, typeVar);
            } else if (finalStatus === 'approved') {
                engine.sendApproval(user.uid, itemName, typeVar);
            } else if (finalStatus === 'rejected') {
                engine.sendRejection(user.uid, itemName, typeVar, "Auto-verification failed. Duplicate or invalid screenshot detected.");
            }
        });

        if (finalStatus === 'approved') {
            if (navigator.vibrate) navigator.vibrate([100, 100, 100, 100]); // Success pattern
            setStatus('success');
            setStep(5);
        } else if (finalStatus === 'rejected') {
            if (navigator.vibrate) navigator.vibrate(500); // Fail pattern
            setStatus('failed');
            setErrorMessage("Payment verification failed entirely. Duplicate or invalid snapshot detected.");
        } else {
            setStatus('pending');
            setStep(4);
        }
        
    } catch (err: any) {
        console.error("Verification error:", err);
        setStatus('failed');
        setErrorMessage(err.message || "Failed to verify transaction.");
    }
  };

  if (!sessionData) {
      return (
          <div className="flex h-screen items-center justify-center bg-black">
              <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
      );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center pt-8 pb-12 px-4 relative overflow-hidden">
        {/* Background ambient glow */}
       <div className="absolute top-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none mix-blend-screen opacity-50"></div>
       
      <div className="w-full max-w-lg mb-6 flex items-center z-10 relative">
          <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-800 rounded-full transition-colors">
              <ArrowLeft size={24} />
          </button>
          <span className="ml-2 font-bold text-lg tracking-wide">Secure Checkout</span>
      </div>

      <div className="w-full max-w-lg bg-[#0a0a0a] border border-gray-800 rounded-2xl p-6 shadow-[0_0_40px_rgba(0,0,0,0.6)] z-10 relative">
          {/* Header */}
          <div className="text-center mb-8 border-b border-gray-800 pb-6">
              <h1 className="text-2xl font-bold mb-2">{productDetails?.title || "Premium Content Access"}</h1>
              <div className="text-4xl font-mono font-bold text-green-400">
                  ₹{sessionData.amount.toFixed(2)}
              </div>
              <div className="text-xs text-gray-500 uppercase tracking-widest mt-2 font-bold">Exact Amount Required</div>
          </div>

          {/* STEP 1: PAYMENT (QR OR MANUAL) */}
          {step === 1 && (
              <div className="flex flex-col items-center animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {sessionData.mode === 'qr' && (
                      <>
                          {sessionData.type === 'subscription' && planDetails?.qrCodeUrl ? (
                              <div className="bg-white p-3 rounded-xl mb-6 shadow-[0_0_30px_rgba(255,255,255,0.1)] relative">
                                  <div className="absolute inset-0 bg-blue-500/20 blur-xl animate-pulse pointer-events-none rounded-xl"></div>
                                  <img src={planDetails.qrCodeUrl} className="w-56 h-56 object-contain relative z-10" alt="UPI QR" />
                              </div>
                          ) : (
                              <div className="w-56 h-56 bg-gray-900 border border-gray-800 rounded-xl mb-6 flex items-center justify-center text-gray-500 text-sm text-center p-4">
                                  QR not available for this transaction. Please use Manual Mode.
                              </div>
                          )}
                          
                          <div className="bg-gray-900/50 border border-gray-800 px-6 py-4 rounded-xl mb-8 text-center w-full max-w-xs">
                              <div className="text-[10px] uppercase tracking-widest text-gray-500 font-bold mb-1">UPI ID</div>
                              <div className="font-mono text-base font-bold text-gray-200 select-all tracking-wide">{paymentSettings?.upiId || 'Not set'}</div>
                              {paymentSettings?.upiAccountHolderName && <div className="text-xs text-gray-400 mt-1 uppercase">{paymentSettings.upiAccountHolderName}</div>}
                          </div>

                          <div className="w-full bg-red-500/5 border border-red-500/20 rounded-xl p-4 mb-4 transition-colors hover:bg-red-500/10 cursor-pointer" onClick={() => setQrCheckboxTicked(!qrCheckboxTicked)}>
                              <div className="flex items-start gap-4">
                                  <div className={`mt-1 shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all ${qrCheckboxTicked ? 'bg-red-500 border-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'border-gray-600 bg-black/50'}`}>
                                      {qrCheckboxTicked && <CheckCircle size={16} strokeWidth={3} />}
                                  </div>
                                  <div className="flex-1">
                                      <p className="text-sm text-gray-300 font-medium leading-relaxed mb-2">
                                          I confirm I have successfully completed the payment of <span className="font-bold text-white">₹{sessionData.amount.toFixed(2)}</span> to the provided UPI details. I understand false claims will result in immediate ban.
                                      </p>
                                      <p className="text-xs text-gray-400 font-medium leading-relaxed">
                                          मैं पुष्टि करता हूँ कि मैंने ऊपर दिए गए UPI पर <span className="font-bold text-white">₹{sessionData.amount.toFixed(2)}</span> का भुगतान कर दिया है, गलत जानकारी देने पर मेरा अकाउंट ब्लॉक हो सकता है।
                                      </p>
                                  </div>
                              </div>
                          </div>
                      </>
                  )}

                  {sessionData.mode === 'manual' && (
                      <>
                          <div className="bg-gray-900/50 border border-gray-800 px-6 py-4 rounded-xl mb-8 text-center w-full max-w-xs">
                              <div className="text-[10px] uppercase tracking-widest text-gray-500 font-bold mb-1">UPI ID</div>
                              <div className="font-mono text-base font-bold text-gray-200 select-all tracking-wide">{paymentSettings?.upiId || 'Not set'}</div>
                              {paymentSettings?.upiAccountHolderName && <div className="text-xs text-gray-400 mt-1 uppercase">{paymentSettings.upiAccountHolderName}</div>}
                          </div>

                          <button 
                              onClick={handlePayManualClick} 
                              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl shadow-[0_0_20px_rgba(37,99,235,0.4)] transition-all text-lg mb-4 hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                          >
                              {clickedPayManual ? <Loader2 className="animate-spin" size={20} /> : null}
                              Pay ₹{sessionData.amount.toFixed(2)} via UPI App
                          </button>
                      </>
                  )}
                  
                  {/* Instructions */}
                  <div className="mt-8 pt-6 border-t border-gray-800/50 w-full">
                      <div className="flex items-start gap-3 bg-blue-900/10 p-4 rounded-lg border border-blue-500/20">
                          <HelpCircle className="shrink-0 text-blue-400 mt-0.5" size={18} />
                          <div className="space-y-2">
                              <p className="text-sm text-gray-300">
                                  <span className="font-bold text-blue-400">Important:</span> Save a screenshot of your successful payment, note the exact Payment Time and Transaction ID (UTR). You will need these in the next step.
                              </p>
                              <p className="text-xs text-gray-400">
                                  <span className="font-bold text-blue-400">जरूरी:</span> अपने सफल भुगतान का स्क्रीनशॉट लें, सटीक भुगतान का समय और Transaction ID (UTR) लिख लें। अगले स्टेप में इनकी ज़रूरत होगी।
                              </p>
                          </div>
                      </div>
                  </div>
              </div>
          )}

          {/* STEP 2: TRACKING ANIMATION */}
          {step === 2 && (
              <div className="flex flex-col items-center justify-center py-12 animate-in fade-in duration-300">
                  <div className="relative w-32 h-32 flex items-center justify-center mb-8">
                      <div className="absolute inset-0 border-4 border-blue-500/30 rounded-full animate-ping"></div>
                      <div className="absolute inset-2 border-4 border-blue-500/50 rounded-full animate-pulse"></div>
                      <div className="absolute inset-4 bg-blue-600 rounded-full opacity-20 blur-md"></div>
                      <Loader2 className="w-12 h-12 text-blue-400 animate-spin z-10" />
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2 tracking-wide animate-pulse">Live Tracking Started</h2>
                  <p className="text-gray-400 text-sm">Please wait, preparing verification portal...</p>
              </div>
          )}

          {/* STEP 3: VERIFICATION FORM */}
          {step === 3 && (
              <div className="animate-in fade-in slide-in-from-right-8 duration-500">
                  <div className="mb-6">
                      <h2 className="text-lg font-bold">Verify Payment Details</h2>
                      <p className="text-sm text-gray-400 mt-1">Our AI system will instantly verify your payment evidence against session constraints.</p>
                  </div>

                  <form onSubmit={handleVerify} className="space-y-5">
                      <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest">Locked Amount</label>
                          <input type="text" readOnly value={`₹${sessionData.amount.toFixed(2)}`} className="w-full bg-black/50 border border-gray-800 rounded-lg px-4 py-3 text-green-500 font-mono font-bold focus:outline-none cursor-not-allowed"/>
                      </div>
                      
                      <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest">12-16 Digit UTR / Transaction ID</label>
                          <input type="text" required value={transactionId} onChange={e => setTransactionId(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg px-4 py-3 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none font-mono tracking-widest" placeholder="e.g. 123456789012" />
                      </div>

                      <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest">Exact Payment Time</label>
                          <input type="time" required value={paymentTime} onChange={e => setPaymentTime(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg px-4 py-3 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none" />
                          <p className="text-[10px] text-gray-500 mt-1">Enter the exact time shown in your payment app screenshot.</p>
                      </div>

                      <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-widest">Screenshot Evidence</label>
                          <input type="file" accept="image/*" required onChange={e => setScreenshotFile(e.target.files?.[0]||null)} className="w-full text-sm text-gray-400 bg-black border border-gray-700 rounded-lg file:mr-4 file:py-3 file:px-4 file:border-0 file:text-sm file:font-bold file:bg-gray-800 file:text-white hover:file:bg-gray-700 cursor-pointer border-dashed border-2 hover:border-gray-500 transition-colors"/>
                      </div>

                      <div className="flex items-start gap-4 bg-gray-900/50 p-4 rounded-xl border border-gray-800 mt-4 cursor-pointer hover:bg-gray-800/50 transition-colors shrink-0" onClick={() => setConfirmed(!confirmed)}>
                         <div className={`mt-1 shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${confirmed ? 'bg-green-500 border-green-500 text-white' : 'border-gray-600 bg-black/50'}`}>
                              {confirmed && <CheckCircle size={14} strokeWidth={3} />}
                          </div>
                          <label className="text-xs text-gray-300 font-medium leading-relaxed pointer-events-none">
                              I guarantee the details uploaded are 100% correct. I permit automated analysis of this document. Fraudulent uploads will result in an IP ban.
                          </label>
                      </div>

                      {errorMessage && (
                          <div className="bg-red-500/10 border border-red-500/50 text-red-400 text-xs p-3 rounded-lg flex items-start gap-2">
                              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                              <span>{errorMessage}</span>
                          </div>
                      )}

                      <button type="submit" disabled={status === 'verifying' || !confirmed} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl text-lg transition-all flex justify-center items-center gap-2 disabled:opacity-50 mt-4 disabled:cursor-not-allowed disabled:hover:bg-blue-600 shadow-[0_0_20px_rgba(37,99,235,0.3)] select-none">
                          {status === 'verifying' ? <><Loader2 className="animate-spin" size={20} /> AI Analyzing...</> : 'Verify & Unlock'}
                      </button>
                  </form>
              </div>
          )}

          {/* STEP 4: PENDING ADMIN */}
          {step === 4 && (
              <div className="text-center py-10 animate-in fade-in duration-500">
                  <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-yellow-500/10 text-yellow-500 mb-6 border-2 border-yellow-500/30">
                      <Loader2 size={40} className="animate-spin" />
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-3">Under Review</h2>
                  <p className="text-gray-400 mb-2 leading-relaxed px-4">
                      {sessionData.type === 'subscription' && sessionData.verificationStatus === 'system-verified' 
                          ? "Your payment is verified! An admin will briefly review and activate your subscription shortly." 
                          : sessionData.type === 'subscription' 
                          ? "Your subscription payment has been forwarded to our admin team for manual review and activation."
                          : "The automated system couldn't verify your screenshot with enough confidence. Your transaction has been forwarded to our admin team for manual review."}
                  </p>
                  <p className="text-xs font-bold text-yellow-500 mb-8 uppercase tracking-widest">Average Wait: 5-10 Mins</p>
                  
                  <div className="bg-black border border-gray-800 rounded-xl p-4 text-left space-y-2 max-w-sm mx-auto">
                     <div className="flex justify-between items-center bg-gray-900/50 p-2 rounded text-sm">
                         <span className="text-gray-500">Amount Sent</span>
                         <span className="text-white font-mono">₹{sessionData.amount.toFixed(2)}</span>
                     </div>
                     <div className="flex justify-between items-center bg-gray-900/50 p-2 rounded text-sm">
                         <span className="text-gray-500">UTR</span>
                         <span className="text-white font-mono">{transactionId || '[Hidden]'}</span>
                     </div>
                  </div>
              </div>
          )}

          {/* STEP 5: SUCCESS */}
          {step === 5 && (
              <div className="text-center py-12 animate-in zoom-in duration-500 relative">
                  {/* Confetti particles Simulation with CSS */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl flex justify-center">
                      <div className="w-2 h-2 bg-green-500 rounded-full absolute animate-[ping_1s_ease-out_infinite_0s]" style={{top: '20%', left: '30%'}}></div>
                      <div className="w-3 h-3 bg-blue-500 rounded-full absolute animate-[ping_1.5s_ease-out_infinite_0.5s]" style={{top: '40%', right: '20%'}}></div>
                      <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full absolute animate-[ping_1.2s_ease-out_infinite_0.2s]" style={{top: '60%', left: '40%'}}></div>
                  </div>

                  <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-green-500/20 text-green-400 mb-6 border-2 border-green-500/40 shadow-[0_0_40px_rgba(34,197,94,0.3)] relative z-10">
                      <CheckCircle size={48} />
                  </div>
                  <h2 className="text-3xl font-bold text-white mb-3">Payment Verified!</h2>
                  <p className="text-gray-400 mb-8 max-w-xs mx-auto">AI Verification Successful. Access to this item has been instantly unlocked.</p>
                  
                  <button onClick={() => navigate(-1)} className="bg-white hover:bg-gray-100 text-black font-bold py-3 px-10 rounded-full transition-colors relative z-10 shadow-lg">
                      Return to Content
                  </button>
              </div>
          )}
      </div>
    </div>
  );
}

