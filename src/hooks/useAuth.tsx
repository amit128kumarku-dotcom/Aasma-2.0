import React, { useState, useEffect, createContext, useContext } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';

interface AppUser {
  uid: string;
  name: string;
  email: string;
  profileImage: string;
  subscriptionStatus: 'None' | 'Pending' | 'Active' | 'Expired' | 'Blocked' | 'approved';
  isAdmin: boolean;
  isBlocked: boolean;
  referredBy?: string;
  rewardSubscriptionStart?: number;
  rewardSubscriptionEnd?: number;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  hasActiveSubscription: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true, hasActiveSubscription: false });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleDomReady = () => setTimeout(() => setLoading(false), 1000); 

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      handleDomReady();
    } else {
      window.addEventListener('DOMContentLoaded', handleDomReady);
      window.addEventListener('load', handleDomReady);
    }
    const fallbackTimer = setTimeout(() => { setLoading(false); }, 3000);

    if (!auth || !auth.onAuthStateChanged) {
        setLoading(false);
        return;
    }

    let unsubscribeSnapshot: (() => void) | null = null;
    let subscriptionInterval: ReturnType<typeof setInterval> | null = null;

    const cleanupInner = () => {
        if (unsubscribeSnapshot) unsubscribeSnapshot();
        if (subscriptionInterval) clearInterval(subscriptionInterval);
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      cleanupInner();
      
      if (firebaseUser && db && db.type) {
        try {
            const userDocRef = doc(db, 'users', firebaseUser.uid);
            
            // Function to check and auto-expire subscription
            const checkSubscription = async () => {
                 const q = query(collection(db, 'user_subscriptions'), where('userId', '==', firebaseUser.uid), where('status', '==', 'approved'));
                 const snaps = await getDocs(q);
                 let isActive = false;
                 const now = Date.now();
                 
                 snaps.docs.forEach(d => {
                     const sub = d.data();
                     // Check if expired
                     if (sub.expiryDate && now > sub.expiryDate) {
                         // Expire it
                         updateDoc(doc(db, 'user_subscriptions', d.id), { status: 'expired' }).catch(console.error);
                     } else {
                         isActive = true; // At least one active
                     }
                 });
                 
                 const userSnap = await getDoc(userDocRef);
                 if (userSnap.exists()) {
                     const uStatus = userSnap.data().subscriptionStatus;
                     const isAmit = firebaseUser.email === 'arun2kumarkushwaha@gmail.com';
                     if (isAmit) return; // Admin bypass

                     if (isActive && uStatus !== 'Active') {
                         await updateDoc(userDocRef, { subscriptionStatus: 'Active' });
                     } else if (!isActive && uStatus === 'Active') {
                         await updateDoc(userDocRef, { subscriptionStatus: 'Expired' });
                     }
                 }
            };
            
            checkSubscription();
            // Periodically check every 5 minutes in background
            subscriptionInterval = setInterval(checkSubscription, 5 * 60 * 1000);

            unsubscribeSnapshot = onSnapshot(userDocRef, (docSnap) => {
                if (docSnap.exists()) {
                    setUser({ uid: firebaseUser.uid, ...docSnap.data() } as AppUser);
                    setLoading(false);
                } else {
                    const isAmit = firebaseUser.email === 'arun2kumarkushwaha@gmail.com';
                    const refId = localStorage.getItem('referralId');
                    const newUser = {
                        name: firebaseUser.displayName || 'User',
                        email: firebaseUser.email || '',
                        profileImage: firebaseUser.photoURL || '',
                        subscriptionStatus: isAmit ? 'Active' : 'None',
                        isAdmin: isAmit,
                        isBlocked: false,
                        referredBy: refId || null
                    };
                    setDoc(userDocRef, newUser, { merge: true }).then(() => {
                       if (refId) localStorage.removeItem('referralId');
                       setUser({ uid: firebaseUser.uid, ...newUser } as AppUser);
                       setLoading(false);
                    }).catch(err => {
                       console.error("Failed to set user doc:", err);
                       setLoading(false);
                    });
                }
            }, (error) => {
                if (error.code !== 'permission-denied') {
                    console.error("Firestore user snapshot listener error:", error);
                }
                setLoading(false);
            });
        } catch (e) {
            console.error("Failed setting up user listener:", e);
            setLoading(false);
        }
      } else {
        setUser(null);
        setLoading(false);
      }
    }, (error) => {
        console.error("Auth state change error:", error);
        setLoading(false);
    });

    return () => {
        clearTimeout(fallbackTimer);
        window.removeEventListener('DOMContentLoaded', handleDomReady);
        window.removeEventListener('load', handleDomReady);
        unsubscribeAuth();
        cleanupInner();
    };
  }, []);

  const [now, setNow] = useState(Date.now());

  useEffect(() => {
     const interval = setInterval(() => setNow(Date.now()), 10000); // Check every 10 seconds
     return () => clearInterval(interval);
  }, []);

  const hasActiveSubscription = React.useMemo(() => {
     if (!user) return false;
     return user.subscriptionStatus === 'Active' || 
            user.subscriptionStatus === 'approved' || 
            (!!user.rewardSubscriptionEnd && user.rewardSubscriptionEnd > now) || 
            user.isAdmin || 
            user.email === 'arun2kumarkushwaha@gmail.com';
  }, [user, now]);

  return <AuthContext.Provider value={{ user, loading, hasActiveSubscription }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
