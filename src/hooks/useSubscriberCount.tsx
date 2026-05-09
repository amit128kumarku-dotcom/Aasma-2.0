import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

export function useSubscriberCount() {
    const [subscribers, setSubscribers] = useState(0);

    useEffect(() => {
        const q = query(
            collection(db, 'user_subscriptions'), 
            where('status', '==', 'approved')
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const now = Date.now();
            const activeUserIds = new Set<string>();

            snapshot.forEach(doc => {
                const data = doc.data();
                // Check if the subscription is still active.
                // If it doesn't have an expiryDate, consider it active (e.g. lifetime), otherwise check if it's in the future.
                if (!data.expiryDate || data.expiryDate > now) {
                    const userId = data.userId || data.user_id;
                    if (userId) {
                        activeUserIds.add(userId);
                    }
                }
            });

            setSubscribers(activeUserIds.size);
        }, (error) => {
            console.error("Error fetching subscriber count:", error);
        });

        return () => unsubscribe();
    }, []);

    return subscribers;
}
