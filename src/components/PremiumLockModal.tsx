import React from 'react';
import { Lock, CheckCircle, Play, Link as LinkIcon, Star, Tv, Shield, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface PremiumLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: string;
}

export default function PremiumLockModal({ isOpen, onClose, videoId }: PremiumLockModalProps) {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const benefits = [
    { icon: Play, text: "Unlimited video access" },
    { icon: Tv, text: "High-quality fast streaming" },
    { icon: LinkIcon, text: "Premium links & resources access" },
    { icon: Shield, text: "Ad-free uninterrupted experience" },
    { icon: Star, text: "Full series & exclusives unlocked" }
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Background Blur Overlay */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-2xl animate-in fade-in duration-500"
        onClick={onClose}
      />
      
      {/* Ambient gradient glows */}
      <div className="absolute top-1/4 left-1/4 w-[50vh] h-[50vh] bg-blue-600/30 blur-[120px] rounded-full pointer-events-none animate-pulse" style={{ animationDuration: '4s' }} />
      <div className="absolute bottom-1/4 right-1/4 w-[50vh] h-[50vh] bg-purple-600/30 blur-[120px] rounded-full pointer-events-none animate-pulse" style={{ animationDuration: '5s' }} />

      {/* Modal Container */}
      <div className="relative w-full max-w-lg bg-[#0f0f0f]/90 backdrop-blur-3xl border border-white/10 rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in-95 fade-in duration-500 flex flex-col items-center p-8 sm:p-10 text-center">
        
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 bg-white/5 hover:bg-white/10 rounded-full flex items-center justify-center text-gray-400 hover:text-white transition-colors z-20"
        >
          <X size={20} />
        </button>

        {/* Lock Icon */}
        <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 rounded-2xl flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(168,85,247,0.4)] transform rotate-3">
          <Lock size={36} className="text-white" />
        </div>

        {/* Title & Subtitle */}
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">
          <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent animate-gradient-x text-shadow-sm">
            Premium Content Locked 🔒
          </span>
        </h2>
        <p className="text-gray-300 text-lg mb-8 font-medium">
          You can't watch this video yet
        </p>

        {/* Benefits List */}
        <div className="w-full space-y-4 mb-10 text-left">
          {benefits.map((benefit, idx) => (
            <div 
              key={idx} 
              className="flex items-center gap-4 animate-in slide-in-from-left-4 fade-in fill-mode-both"
              style={{ animationDelay: `${idx * 150}ms`, animationDuration: '600ms' }}
            >
              <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                <benefit.icon size={14} className="text-blue-400" />
              </div>
              <span className="text-gray-200 font-medium">{benefit.text}</span>
            </div>
          ))}
        </div>

        {/* CTA Buttons */}
        <div className="w-full space-y-4">
          <button 
            onClick={() => navigate('/subscription')}
            className="w-full py-4 rounded-xl font-bold text-lg text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:via-indigo-500 hover:to-purple-500 shadow-[0_0_20px_rgba(79,70,229,0.3)] transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
          >
            <Lock size={20} className="opacity-80" />
            Unlock with Subscription
          </button>
          
          <button 
            onClick={() => {
              onClose();
              navigate(`/video/${videoId}?linksOnly=true`);
            }}
            className="w-full py-4 rounded-xl font-bold text-gray-300 border-2 border-white/10 hover:border-white/20 hover:bg-white/5 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
          >
            <LinkIcon size={18} className="opacity-70" />
            Buy Links Only
          </button>
        </div>

      </div>
    </div>
  );
}
