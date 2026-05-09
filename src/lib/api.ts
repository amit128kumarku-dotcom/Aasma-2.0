export const API_URL = '/api';

export async function fetchVideos(category?: string, search?: string) {
  let url = `${API_URL}/videos?`;
  if (category) url += `category=${encodeURIComponent(category)}&`;
  if (search) url += `search=${encodeURIComponent(search)}`;
  const res = await fetch(url);
  return res.json();
}

export async function fetchVideo(id: string) {
  const res = await fetch(`${API_URL}/videos/${id}`);
  if (!res.ok) throw new Error('Video not found');
  return res.json();
}

import { addDoc, collection, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export async function submitSubscription(formData: FormData) {
  const transactionId = formData.get('transactionId') as string;
  const userId = formData.get('userId') as string;
  const userName = formData.get('userName') as string;
  const userEmail = formData.get('userEmail') as string;
  const file = formData.get('screenshot') as File;
  const duration = parseInt(formData.get('subscriptionDuration') as string) || 30;

  // Since we're going fully firebase, upload screenshot to cloudinary
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
  
  let screenshotUrl = '';
  if (file && cloudName && uploadPreset) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", uploadPreset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: "POST", body: fd
      });
      const data = await res.json();
      screenshotUrl = data.secure_url;
      
      // Update cloudinary stats in firestore
      const size = data.bytes || 0;
      updateCloudinaryStats(size).catch(console.error);
  } else if (file) {
      screenshotUrl = URL.createObjectURL(file); // fallback
  }

  // Calculate expiry date
  const startDate = Date.now();
  const expiryDate = startDate + (duration * 24 * 60 * 60 * 1000);

  // Store in firestore
  await addDoc(collection(db, 'user_subscriptions'), {
      userId,
      userName,
      userEmail,
      transactionId,
      screenshotUrl,
      status: 'pending',
      startDate,
      expiryDate,
      durationDays: duration,
      created_at: startDate,
  });

  return { success: true };
}

// Ensure the helper is available to api.ts
import { getDoc } from 'firebase/firestore';
async function updateCloudinaryStats(bytes: number) {
    try {
        const statsRef = doc(db, 'system', 'storageStats');
        const snap = await getDoc(statsRef);
        if(snap.exists()) {
            await setDoc(statsRef, { cloudinaryBytes: (snap.data().cloudinaryBytes || 0) + bytes }, { merge: true });
        } else {
            await setDoc(statsRef, { cloudinaryBytes: bytes, firebaseBytes: 0 });
        }
    } catch (e) {
        console.error(e);
    }
}

export async function uploadImageToCloudinary(file: File): Promise<string> {
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
    
    if (!cloudName || !uploadPreset) {
        console.error("Cloudinary config missing.");
        return URL.createObjectURL(file); // fallback
    }

    const fd = new FormData();
    fd.append("file", file);
    fd.append("upload_preset", uploadPreset);
    
    // Auto determines if resource is image or video
    const resourceType = file.type.startsWith('video/') ? 'video' : 'image';
    
    try {
        const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
            method: "POST",
            body: fd
        });
        
        if (!res.ok) throw new Error("Upload failed");
        
        const data = await res.json();
        
        const size = data.bytes || 0;
        updateCloudinaryStats(size).catch(console.error);
        
        return data.secure_url;
    } catch (err) {
        console.error("Cloudinary upload error:", err);
        return URL.createObjectURL(file); // fallback
    }
}

export async function incrementViews(id: string) {
  await fetch(`${API_URL}/videos/${id}/views`, { method: 'POST' });
}

// Admin APIs

export async function uploadVideo(formData: FormData) {
  const res = await fetch(`${API_URL}/videos`, {
    method: 'POST',
    body: formData
  });
  return res.json();
}

export async function deleteVideo(id: string) {
  const res = await fetch(`${API_URL}/videos/${id}`, { method: 'DELETE' });
  return res.json();
}

export async function fetchSubscriptions() {
  const res = await fetch(`${API_URL}/subscriptions`);
  return res.json();
}

export async function updateSubscriptionStatus(id: string, status: string) {
  const res = await fetch(`${API_URL}/subscriptions/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  return res.json();
}

export async function fetchStats() {
  const res = await fetch(`${API_URL}/stats`);
  return res.json();
}

export async function fetchLogs() {
  const res = await fetch(`${API_URL}/logs`);
  return res.json();
}
