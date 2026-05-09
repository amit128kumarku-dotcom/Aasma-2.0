import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, deleteDoc, writeBatch } from 'firebase/firestore';
import { Bot, Trash2, Shield, Activity, BrainCircuit } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firestoreErrorHandler';

export default function AdminAssistantControl() {
    const [events, setEvents] = useState<any[]>([]);
    const [corrections, setCorrections] = useState<any[]>([]);
    const [selectedEvents, setSelectedEvents] = useState<Set<string>>(new Set());
    
    // System stats based on available data
    const [stats, setStats] = useState({
        totalEvents: 0,
        pendingCorrections: 0
    });
    
    const [apiKeyInput, setApiKeyInput] = useState('');
    const [apiKeyStatus, setApiKeyStatus] = useState('Checking...');
    const [maskedKey, setMaskedKey] = useState<string | null>(null);
    const [apiKeyUpdating, setApiKeyUpdating] = useState(false);
    const [systemLogs, setSystemLogs] = useState<any[]>([]);

    useEffect(() => {
        fetchApiKeyStatus();
        fetchSystemLogs();
        // We might not be able to query across all users via collectionGroup without an index,
        // but let's query the top-level 'ai_corrections/logs' and some global stats if they existed.
        const unsubCorrections = onSnapshot(query(collection(db, 'ai_corrections')), (snap) => {
            const list = snap.docs.map(d => ({id: d.id, ...d.data()}));
            setCorrections(list);
            setStats(prev => ({...prev, pendingCorrections: list.length}));
        }, (err) => handleFirestoreError(err, OperationType.LIST, 'ai_corrections'));

        // For user events, listening to a top-level collection or assuming a global log collection
        // In this architecture, it's user_events/{uid}/events. A collection group query requires an index.
        // Instead, we will simulate or just show limited recent data if possible, or we could fetch users then fetch their events.
        
        return () => {
            unsubCorrections();
        };
    }, []);

    const fetchSystemLogs = async () => {
        try {
            const res = await fetch('/api/logs');
            const data = await res.json();
            setSystemLogs(data.filter((l: any) => l.action.includes('ai') || l.action.includes('system')));
        } catch(e) {}
    };

    const fetchApiKeyStatus = async () => {
        try {
            const res = await fetch('/api/settings/aikey/status');
            const data = await res.json();
            setApiKeyStatus(data.status || 'UNKNOWN');
            setMaskedKey(data.maskedKey || null);
        } catch (e) {
            setApiKeyStatus('ERROR');
        }
    };

    const handleUpdateApiKey = async () => {
        if (!apiKeyInput.trim()) return;
        setApiKeyUpdating(true);
        try {
            const res = await fetch('/api/settings/aikey', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ apiKey: apiKeyInput.trim() })
            });
            if (res.ok) {
                setApiKeyInput('');
                fetchApiKeyStatus();
            }
        } catch (e) {
            console.error(e);
        } finally {
            setApiKeyUpdating(false);
        }
    };

    const handleDeleteCorrections = async () => {
        if (!selectedEvents.size) return;
        const batch = writeBatch(db);
        selectedEvents.forEach(id => {
            batch.delete(doc(db, 'ai_corrections', id));
        });
        await batch.commit();
        setSelectedEvents(new Set());
    };
    
    const toggleSelect = (id: string) => {
        const newSet = new Set(selectedEvents);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedEvents(newSet);
    };

    return (
        <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-8">
                <div>
                   <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                       <Bot className="text-blue-500" /> Assistant Control
                   </h2>
                   <p className="text-gray-400 mt-1">Manage AI Memory, Corrections, and System Logs strictly controlled by Firebase.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="bg-[#1a1a1a] p-6 rounded-xl border border-gray-800 md:col-span-2">
                    <h3 className="font-bold text-white flex items-center gap-2 mb-4"><BrainCircuit size={20}/> AI Connection Status</h3>
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <span className="text-gray-400">Current Status:</span>
                            <span className={`px-3 py-1 rounded-full text-xs font-bold ${apiKeyStatus === 'CONNECTED' ? 'bg-green-500/20 text-green-400' : (apiKeyStatus === 'HIGH_DEMAND' || apiKeyStatus === 'QUOTA_EXCEEDED') ? 'bg-orange-500/20 text-orange-400' : 'bg-red-500/20 text-red-500'}`}>
                                {apiKeyStatus}
                            </span>
                            {maskedKey && (
                                <span className="text-gray-500 text-xs ml-2 font-mono" title="Active Key">
                                    Key: {maskedKey}
                                </span>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <input 
                                type="password" 
                                value={apiKeyInput}
                                onChange={(e) => setApiKeyInput(e.target.value)}
                                placeholder="Paste Google AI Studio API Key here (AIzaSy...)" 
                                className="flex-1 bg-[#111] border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors text-sm"
                            />
                            <button 
                                onClick={handleUpdateApiKey}
                                disabled={apiKeyUpdating || !apiKeyInput.trim()}
                                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap"
                            >
                                {apiKeyUpdating ? 'Saving...' : 'Update Key'}
                            </button>
                        </div>
                        <p className="text-xs text-gray-500">
                           Manually entered keys are encrypted securely in the backend and prioritized over environment variables. 
                           This securely restores the AI assistant connection without exposing the key in page source.
                        </p>
                    </div>
                </div>
                <div className="bg-[#1a1a1a] p-6 rounded-xl border border-gray-800">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-blue-500/10 rounded-xl text-blue-500"><Activity size={24}/></div>
                        <div>
                            <p className="text-sm text-gray-400 font-medium tracking-wide">TOTAL INTERACTIONS</p>
                            <h3 className="text-3xl font-bold text-white mt-1">Realtime</h3>
                        </div>
                    </div>
                </div>
                <div className="bg-[#1a1a1a] p-6 rounded-xl border border-gray-800">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-purple-500/10 rounded-xl text-purple-500"><BrainCircuit size={24}/></div>
                        <div>
                            <p className="text-sm text-gray-400 font-medium tracking-wide">LEARNING CORRECTIONS</p>
                            <h3 className="text-3xl font-bold text-white mt-1">{stats.pendingCorrections}</h3>
                        </div>
                    </div>
                </div>
                <div className="bg-[#1a1a1a] p-6 rounded-xl border border-gray-800">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-green-500/10 rounded-xl text-green-500"><Shield size={24}/></div>
                        <div>
                            <p className="text-sm text-gray-400 font-medium tracking-wide">SYSTEM STATUS</p>
                            <h3 className="text-xl font-bold text-white mt-1">Boundaries Active</h3>
                        </div>
                    </div>
                </div>
            </div>

            {/* Corrections Section */}
            <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl overflow-hidden">
                <div className="p-6 border-b border-gray-800 flex justify-between items-center bg-[#222]">
                    <h3 className="font-bold text-white flex gap-2 items-center"><BrainCircuit size={18}/> Learning Corrections (Review Required)</h3>
                    {selectedEvents.size > 0 && (
                        <button onClick={handleDeleteCorrections} className="bg-red-500/20 text-red-500 hover:bg-red-500/30 px-3 py-1.5 rounded-lg text-sm flex gap-2 items-center transition-colors">
                            <Trash2 size={14}/> Delete Selected ({selectedEvents.size})
                        </button>
                    )}
                </div>
                {corrections.length === 0 ? (
                    <div className="p-8 text-center text-gray-500 text-sm">No pending corrections.</div>
                ) : (
                    <div className="divide-y divide-gray-800">
                        {corrections.map(c => (
                            <div key={c.id} className="p-4 hover:bg-[#222] transition-colors flex gap-4">
                                <input 
                                    type="checkbox" 
                                    checked={selectedEvents.has(c.id)}
                                    onChange={() => toggleSelect(c.id)}
                                    className="mt-1"
                                />
                                <div className="flex-1 text-sm">
                                    <div className="mb-2"><span className="text-gray-500">User ID:</span> <span className="font-mono text-xs">{c.userId}</span></div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-[#111] p-3 rounded border border-gray-800">
                                            <p className="text-gray-500 text-xs mb-1">User Correction Input</p>
                                            <p className="text-white">{c.userCorrection}</p>
                                        </div>
                                        <div className="bg-[#111] p-3 rounded border border-gray-800">
                                            <p className="text-gray-500 text-xs mb-1">AI Response</p>
                                            <p className="text-white">{c.aiResponse}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            
            {/* Connection Logs Section */}
            <div className="bg-[#1a1a1a] border border-gray-800 rounded-xl overflow-hidden mt-8">
                <div className="p-6 border-b border-gray-800 bg-[#222]">
                    <h3 className="font-bold text-white flex gap-2 items-center"><Activity size={18}/> Integration Logs</h3>
                    <p className="text-gray-400 text-xs mt-1">Real-time breakdown of API connections and errors.</p>
                </div>
                <div className="max-h-96 overflow-y-auto p-0">
                    {systemLogs.length === 0 ? (
                        <div className="p-8 text-center text-gray-500 text-sm">No recent AI connection logs found.</div>
                    ) : (
                        <div className="divide-y divide-gray-800">
                            {systemLogs.map((log: any) => (
                                <div key={log.id} className="p-4 hover:bg-[#222] transition-colors flex gap-4 text-sm mix-blend-lighten">
                                    <div className="w-1/4 shrink-0 text-gray-500">
                                        {new Date(log.created_at).toLocaleString()}
                                    </div>
                                    <div className="flex-1">
                                        <div className="font-mono text-xs text-blue-400 mb-1">{log.action || 'ai_log'}</div>
                                        <div className={`text-xs ${log.details?.includes('error') || log.details?.includes('Error') ? 'text-red-400' : 'text-gray-300'}`}>
                                            {log.details || 'No details recorded.'}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-6 text-sm text-gray-500">
                <p><strong>Note:</strong> Memory auto-deletes via backend rules/client logic after TTL limits to prevent DB bloat. Assistant logic is strictly validated server-side.</p>
            </div>
        </div>
    );
}
