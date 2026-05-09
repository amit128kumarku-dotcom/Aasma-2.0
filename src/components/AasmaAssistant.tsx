import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Mic, MicOff, Volume2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';

const SpeechRecognition = typeof window !== 'undefined' && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

export default function AasmaAssistant() {
  const [isActive, setIsActive] = useState<boolean>(() => {
      if (typeof window !== 'undefined') {
          return localStorage.getItem('aasma_voice_active') !== 'false';
      }
      return true;
  });
  const [status, setStatus] = useState<'Idle' | 'Listening' | 'Speaking' | 'Connecting' | 'Connected' | 'Error'>('Idle');
  const { user } = useAuth();
  const navigate = useNavigate();
  const recognitionRef = useRef<any>(null);
  const [hasGreeted, setHasGreeted] = useState(false);
  const memoryRef = useRef<any[]>([]);

  // Initialize Speech Recognition
  useEffect(() => {
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false; // We use false to detect pauses and send queries instantly
      recognition.interimResults = false;
      recognition.lang = 'hi-IN'; // Defaults to Hindi/Hinglish

      recognition.onstart = () => {
        setStatus('Listening');
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript.trim().length > 0) {
            handleQuerySubmit(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        if (event.error !== 'aborted' && event.error !== 'not-allowed' && event.error !== 'network' && event.error !== 'no-speech') {
            console.error('Speech recognition error', event.error);
        }
        if (event.error === 'not-allowed') {
           setIsActive(false);
           localStorage.setItem('aasma_voice_active', 'false');
           setStatus('Idle');
        } else if (event.error === 'network' || event.error === 'no-speech') {
           // Silently reconnect
           setTimeout(() => {
               if (isActive && recognitionRef.current && status !== 'Speaking' && status !== 'Connected') {
                   try { recognitionRef.current.start(); } catch(e){}
               }
           }, 500);
        } else if (event.error === 'aborted') {
           if (isActive && status !== 'Speaking') {
               setStatus('Idle');
           }
        } else {
           setStatus('Idle');
        }
      };

      recognition.onend = () => {
        if (isActive && status !== 'Speaking' && status !== 'Error' && status !== 'Connected') {
           setStatus('Idle'); // This will trigger the restart loop
        }
      };

      recognitionRef.current = recognition;
      if (isActive) setStatus('Connected');
    } else {
      setStatus('Error');
    }
    
    return () => {
       if (recognitionRef.current) recognitionRef.current.stop();
       if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
           window.speechSynthesis.cancel();
       }
    };
  }, [isActive]);
  
  // Persistent Always-Alive Microphone Loop
  useEffect(() => {
      let timer: any;
      if (isActive && status === 'Idle') {
          timer = setTimeout(() => {
              try {
                  if (recognitionRef.current && status === 'Idle') {
                      recognitionRef.current.start();
                  }
              } catch(e) {}
          }, 300); // Fast restart
      }
      return () => clearTimeout(timer);
  }, [isActive, status]);

  const loadVoices = () => {
      if ('speechSynthesis' in window) {
          window.speechSynthesis.getVoices();
      }
  };

  useEffect(() => {
      loadVoices();
      if ('speechSynthesis' in window) {
          window.speechSynthesis.onvoiceschanged = loadVoices;
      }
  }, []);

  // Text-to-Speech Helper with Adaptive Streaming logic
  const speakText = (text: string) => {
      if (!('speechSynthesis' in window)) {
          if (status !== 'Error') setStatus('Idle');
          return;
      }
      
      setStatus('Speaking');
      window.speechSynthesis.cancel(); // Cancel any existing speech cleanly
      
      const utterance = new SpeechSynthesisUtterance(text);
      
      const voices = window.speechSynthesis.getVoices();
      // Try to find a smooth Hindi or English female voice
      const hindiVoice = voices.find(v => v.lang === 'hi-IN' && (v.name.includes('Google') || v.name.includes('Female'))) || voices.find(v => v.lang === 'hi-IN');
      const englishVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Female')) && !v.name.includes('Male')) || voices.find(v => v.lang.startsWith('en'));
      
      if (/[\u0900-\u097F]/.test(text)) {
          utterance.lang = 'hi-IN';
          if (hindiVoice) utterance.voice = hindiVoice;
      } else {
          utterance.lang = 'en-US';
          if (englishVoice) utterance.voice = englishVoice;
      }
      
      utterance.rate = 1.05; 
      utterance.pitch = 1.02;
      
      utterance.onend = () => {
          if (isActive) {
              setStatus('Idle');
              // Instantly restart listening
              setTimeout(() => {
                  try { if (recognitionRef.current) recognitionRef.current.start(); } catch(e){}
              }, 100);
          }
      };
      
      utterance.onerror = () => {
          if (isActive) {
              setStatus('Idle');
              setTimeout(() => {
                 try { if (recognitionRef.current) recognitionRef.current.start(); } catch(e){}
              }, 300);
          }
      };
      
      window.speechSynthesis.speak(utterance);
  };

  const toggleAssistant = () => {
      const newState = !isActive;
      setIsActive(newState);
      localStorage.setItem('aasma_voice_active', String(newState));
      
      if (!newState) {
          setStatus('Idle');
          if (recognitionRef.current) {
               try { recognitionRef.current.stop(); } catch(e){}
           }
          if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } else {
          setStatus('Connecting');
          setTimeout(() => {
              setStatus('Connected');
              setTimeout(() => {
                  if (recognitionRef.current) {
                      try { recognitionRef.current.start(); } catch(e){}
                  } else {
                      setStatus('Idle');
                  }
              }, 100);
          }, 200);
      }
  };

  // Auto Greeting
  useEffect(() => {
     if (isActive && !hasGreeted) {
         setHasGreeted(true);
         let greetingText = '';
         if (user) {
             greetingText = `Namaste! Welcome to Aasma 2.0. Hi ${user.name ? user.name.split(' ')[0] : 'there'}, main aapki kaise help kar sakti hoon?`;
         } else {
             greetingText = "Namaste! Welcome to Aasma 2.0. Main aapki intelligent site assistant hoon. Aap mujhse kuchh bhi pooch sakte hain.";
         }
         speakText(greetingText);
     }
  }, [isActive, user, hasGreeted]);

  const handleQuerySubmit = async (userPrompt: string) => {
    setStatus('Connected'); 
    if (recognitionRef.current) {
         try { recognitionRef.current.stop(); } catch(e){}
    }

    if (user) {
        addDoc(collection(db, 'ai_memory', user.uid, 'history'), {
            text: userPrompt, sender: 'user', timestamp: serverTimestamp()
        }).catch(() => {});
    }

    // Keep memory short
    memoryRef.current.push({ role: 'user', text: userPrompt });
    if (memoryRef.current.length > 6) memoryRef.current.shift();

    try {
        const response = await fetch('/api/assistant/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                prompt: userPrompt,
                userContext: {
                    isLoggedIn: !!user,
                    name: user?.name,
                    subscriptionStatus: user?.subscriptionStatus,
                    isAdmin: user?.isAdmin,
                    currentPath: window.location.pathname,
                    pageTitle: document.title
                },
                history: memoryRef.current
            })
        });

        const data = await response.json();
        
        if (!response.ok || data.error) {
            throw new Error(data.error || 'Server error');
        }
        
        let assistantReply = data.text || "Main abhi theek se sun nahi payi, kya aap repeat karenge?";
        memoryRef.current.push({ role: 'model', text: assistantReply });
        
        if (data.action?.type === 'navigate' && data.action.payload) {
             navigate(data.action.payload);
        } else if (data.action?.type === 'search' && data.action.payload) {
             navigate(`/search?q=${encodeURIComponent(data.action.payload)}`);
        } else if (data.action?.type === 'play' && data.action.payload) {
             navigate(`/video/${data.action.payload}`);
        } else if (data.action?.type === 'pause_video') {
             const videoEl = document.querySelector('video');
             if (videoEl) videoEl.pause();
        } else if (data.action?.type === 'play_video') {
             const videoEl = document.querySelector('video');
             if (videoEl) videoEl.play();
        }

        speakText(assistantReply);

        if (user) {
            addDoc(collection(db, 'ai_memory', user.uid, 'history'), {
                text: assistantReply, 
                sender: 'assistant', 
                intent: data.intent || 'unknown', 
                timestamp: serverTimestamp()
            }).catch(()=>{});
        }

    } catch (e) {
        console.error("Assistant Error:", e);
        if (isActive) {
            setStatus('Idle');
        }
    }
  };

  return (
    <button 
      onClick={toggleAssistant}
      className={`relative flex items-center gap-2 px-3 py-1.5 rounded-full cursor-pointer transition-all duration-300 border ${
        isActive 
         ? 'bg-blue-900/40 border-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.3)]' 
         : 'bg-black/20 border-white/10 hover:bg-black/40 hover:border-white/20'
      }`}
      title={isActive ? "Disable Voice Assistant" : "Enable Voice Assistant"}
    >
      <div className={`p-1.5 rounded-full transition-colors ${
          isActive 
            ? status === 'Listening' ? 'bg-red-500/20 text-red-400'
            : status === 'Speaking' ? 'bg-green-500/20 text-green-400'
            : status === 'Error' ? 'bg-orange-500/20 text-orange-400'
            : 'bg-blue-500/20 text-blue-400'
            : 'bg-gray-800 text-gray-400'
      }`}>
         {isActive && status === 'Listening' ? <Mic size={14} className="animate-pulse" /> : 
          isActive && status === 'Speaking' ? <Volume2 size={14} className="animate-pulse" /> : 
          isActive ? <Sparkles size={14} className={status === 'Connecting' ? 'animate-spin' : ''} /> : 
          <MicOff size={14} />}
      </div>
      
      <span className={`text-xs font-bold tracking-widest hidden md:block uppercase ${
          isActive 
            ? status === 'Listening' ? 'text-red-400'
            : status === 'Speaking' ? 'text-green-400'
            : status === 'Error' ? 'text-orange-400'
            : 'text-blue-400'
            : 'text-gray-500'
      }`}>
         {!isActive ? 'Voice Off' : status}
      </span>

      {isActive && (
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                status === 'Listening' ? 'bg-red-400' :
                status === 'Speaking' ? 'bg-green-400' : 
                status === 'Error' ? 'bg-orange-400' : 'bg-blue-400'
            }`}></span>
            <span className={`relative inline-flex rounded-full h-3 w-3 ${
                status === 'Listening' ? 'bg-red-500' :
                status === 'Speaking' ? 'bg-green-500' : 
                status === 'Error' ? 'bg-orange-500' : 'bg-blue-500'
            }`}></span>
          </span>
      )}
    </button>
  );
}


