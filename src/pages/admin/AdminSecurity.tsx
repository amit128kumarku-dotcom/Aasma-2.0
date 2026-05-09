import React from 'react';
import { Shield, AlertTriangle, Lock, EyeOff } from 'lucide-react';

export default function AdminSecurity() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <Shield className="text-red-500" />
          Security & Anti-Spam
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-gray-800 bg-gray-900/50 rounded-xl p-6">
          <h3 className="text-lg font-semibold flex items-center gap-2 mb-4">
            <AlertTriangle className="text-yellow-500" />
            Duplicate Payment Detection
          </h3>
          <p className="text-sm text-gray-400 mb-4">
            Automatically scans for duplicate transaction IDs across subscription requests to prevent reuse.
          </p>
          <div className="bg-gray-800 rounded-lg p-4 flex items-center justify-between">
            <span className="font-medium text-white">Status</span>
            <span className="px-3 py-1 bg-green-500/10 text-green-500 rounded-full text-sm font-medium">Active</span>
          </div>
        </div>

        <div className="border border-gray-800 bg-gray-900/50 rounded-xl p-6">
          <h3 className="text-lg font-semibold flex items-center gap-2 mb-4">
            <Lock className="text-blue-500" />
            Login Security
          </h3>
          <p className="text-sm text-gray-400 mb-4">
            Monitors failed login attempts and temporarily blocks IP addresses exhibiting brute-force behavior.
          </p>
          <div className="bg-gray-800 rounded-lg p-4 flex items-center justify-between">
            <span className="font-medium text-white">Failed Attempts Block</span>
            <select className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm text-white focus:outline-none">
              <option>5 attempts / 15m</option>
              <option>10 attempts / 30m</option>
            </select>
          </div>
        </div>
      </div>
      
      <div className="border border-gray-800 bg-gray-900/50 rounded-xl p-6">
        <h3 className="text-lg font-semibold border-b border-gray-800 pb-4 mb-4">Security Logs</h3>
        <div className="text-center py-8 text-gray-500 flex flex-col items-center justify-center">
           <EyeOff size={32} className="mb-2 opacity-50" />
           <p>No recent security incidents.</p>
        </div>
      </div>
    </div>
  );
}
