import { useState, useEffect, useMemo } from 'react';
import { BarChart as BarChartIcon, TrendingUp, Users, DollarSign, Activity, FileText } from 'lucide-react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

export default function AdminAnalytics() {
  const [purchases, setPurchases] = useState<any[]>([]);
  const [videos, setVideos] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [timeRange, setTimeRange] = useState(30); // days
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Listen to purchases for revenue
    const qPurchases = query(collection(db, 'purchases'), orderBy('timestamp', 'desc'));
    const unsubPurchases = onSnapshot(qPurchases, (snap) => {
      setPurchases(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    const qSubs = query(collection(db, 'user_subscriptions'), orderBy('created_at', 'desc'));
    const unsubSubs = onSnapshot(qSubs, (snap) => {
      setSubs(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    const qVideos = query(collection(db, 'videos'), orderBy('created_at', 'desc'));
    const unsubVideos = onSnapshot(qVideos, (snap) => {
      setVideos(snap.docs.map(d => ({id: d.id, ...d.data()})));
      setLoading(false);
    });

    return () => {
      unsubPurchases();
      unsubSubs();
      unsubVideos();
    };
  }, []);

  // Compute metrics based on timeRange
  const metrics = useMemo(() => {
    const now = Date.now();
    const rangeMs = timeRange * 24 * 60 * 60 * 1000;
    const cutoff = now - rangeMs;
    const prevCutoff = cutoff - rangeMs;

    let revenue = 0, prevRevenue = 0;
    let newSubs = 0, prevNewSubs = 0;

    const chartDataMap: Record<string, any> = {};
    for (let i = 0; i < timeRange; i++) {
        const d = new Date(now - i * 24 * 60 * 60 * 1000);
        const dateStr = d.toISOString().split('T')[0];
        chartDataMap[dateStr] = { date: dateStr, revenue: 0, subs: 0 };
    }

    purchases.forEach(p => {
        if (p.status !== 'approved') return;
        const ts = p.timestamp || Date.now();
        if (ts >= cutoff) {
            revenue += Number(p.amount || 0);
            const dateStr = new Date(ts).toISOString().split('T')[0];
            if (chartDataMap[dateStr]) chartDataMap[dateStr].revenue += Number(p.amount || 0);
        } else if (ts >= prevCutoff) {
            prevRevenue += Number(p.amount || 0);
        }
    });

    subs.forEach(s => {
        const ts = s.created_at || Date.now();
        if (ts >= cutoff) {
            newSubs++;
            const dateStr = new Date(ts).toISOString().split('T')[0];
            if (chartDataMap[dateStr]) chartDataMap[dateStr].subs++;
        } else if (ts >= prevCutoff) {
            prevNewSubs++;
        }
    });

    const totalViews = videos.reduce((acc, v) => acc + (v.views || 0), 0);

    const revTrend = prevRevenue === 0 ? 100 : ((revenue - prevRevenue) / prevRevenue) * 100;
    const subTrend = prevNewSubs === 0 ? 100 : ((newSubs - prevNewSubs) / prevNewSubs) * 100;

    const chartData = Object.values(chartDataMap).sort((a: any, b: any) => a.date.localeCompare(b.date));

    return { totalViews, revenue, revTrend, newSubs, subTrend, chartData };
  }, [purchases, subs, videos, timeRange]);

  if (loading) {
    return <div className="p-8 text-gray-500 animate-pulse text-center">Loading live analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <BarChartIcon className="text-blue-500" />
          Analytics & Reports
        </h2>
        <select 
            value={timeRange} 
            onChange={e => setTimeRange(Number(e.target.value))}
            className="bg-[#1a1a1a] border border-gray-800 rounded-lg px-4 py-2 font-medium focus:outline-none focus:border-blue-500 text-sm"
        >
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
        </select>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Views (All Time)', value: metrics.totalViews, icon: Activity, trend: '+ Live' },
          { label: `Avg. Watch Time`, value: 'Data building...', icon: TrendingUp, trend: 'N/A' },
          { label: `New Subs (${timeRange}d)`, value: metrics.newSubs, icon: Users, trend: `${metrics.subTrend > 0 ? '+' : ''}${metrics.subTrend.toFixed(1)}%` },
          { label: `Revenue (${timeRange}d)`, value: `₹${metrics.revenue}`, icon: DollarSign, trend: `${metrics.revTrend > 0 ? '+' : ''}${metrics.revTrend.toFixed(1)}%` },
        ].map(stat => (
          <div key={stat.label} className="bg-[#1a1a1a] border border-gray-800 p-6 rounded-xl hover:border-gray-700 transition-colors">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-gray-900 rounded-lg border border-gray-800">
                <stat.icon size={20} className="text-blue-500" />
              </div>
              <span className={`text-xs font-bold px-2 py-1 rounded ${
                  stat.trend.includes('-') ? 'text-red-400 bg-red-400/10' : 
                  stat.trend === 'N/A' ? 'text-gray-500 bg-gray-800' : 
                  'text-emerald-400 bg-emerald-400/10'
              }`}>{stat.trend}</span>
            </div>
            <p className="text-gray-400 text-xs uppercase tracking-widest font-bold">{stat.label}</p>
            <p className="text-2xl font-bold text-white mt-1">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="border border-gray-800 bg-[#1a1a1a] rounded-xl overflow-hidden p-6 shadow-sm">
            <h3 className="text-lg font-bold text-white mb-6">Revenue Trend</h3>
            <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={metrics.chartData}>
                        <defs>
                            <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                        <XAxis dataKey="date" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => val.split('-').slice(1).join('/')} />
                        <YAxis stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={val => `₹${val}`} />
                        <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px' }} />
                        <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
          </div>

          <div className="border border-gray-800 bg-[#1a1a1a] rounded-xl overflow-hidden p-6 shadow-sm">
            <h3 className="text-lg font-bold text-white mb-6">New Subscribers Trend</h3>
            <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                        <XAxis dataKey="date" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => val.split('-').slice(1).join('/')} />
                        <YAxis stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip cursor={{ fill: '#27272a' }} contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px' }} />
                        <Bar dataKey="subs" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
          </div>
      </div>

      <div className="bg-[#1a1a1a] rounded-xl border border-gray-800">
         <div className="p-5 border-b border-gray-800 flex justify-between items-center bg-gray-900/50">
             <h3 className="text-lg font-bold text-white flex items-center gap-2"><FileText size={18}/> Per-Video Purchase Logs (Live)</h3>
             <span className="text-xs text-gray-500 font-bold uppercase">{purchases.length} total logs</span>
         </div>
         <div className="overflow-x-auto max-h-[400px]">
             <table className="w-full text-left text-sm text-gray-300 relative">
                 <thead className="bg-[#272727] text-gray-400 font-medium sticky top-0 z-10 shadow-sm border-b border-gray-800">
                     <tr>
                         <th className="px-6 py-4">User</th>
                         <th className="px-6 py-4">Link ID</th>
                         <th className="px-6 py-4 text-right">Amount</th>
                         <th className="px-6 py-4 text-center">Status</th>
                         <th className="px-6 py-4 text-right">Time</th>
                     </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-800">
                     {purchases.map(p => (
                         <tr key={p.id} className="hover:bg-gray-800/30 transition-colors">
                             <td className="px-6 py-3">
                                <div className="font-medium text-white">{p.userName || 'Unknown'}</div>
                                <div className="text-xs text-gray-500">{p.userEmail || p.userId}</div>
                             </td>
                             <td className="px-6 py-3">{p.linkTitle}</td>
                             <td className="px-6 py-3 text-emerald-400 font-mono font-bold text-right">₹{p.amount}</td>
                             <td className="px-6 py-3 text-center">
                                 <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-widest ${
                                     p.status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' :
                                     p.status === 'rejected' ? 'bg-red-500/10 text-red-500' :
                                     'bg-yellow-500/10 text-yellow-500'
                                 }`}>{p.status}</span>
                             </td>
                             <td className="px-6 py-3 text-xs text-gray-500 text-right">{p.timestamp ? new Date(p.timestamp).toLocaleString() : 'N/A'}</td>
                         </tr>
                     ))}
                     {purchases.length === 0 && <tr><td colSpan={5} className="text-center p-8 text-gray-500">No purchases found</td></tr>}
                 </tbody>
             </table>
         </div>
      </div>
    </div>
  );
}
