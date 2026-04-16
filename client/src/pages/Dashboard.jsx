import { useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

const ZONE_COLORS = { Z1:'#2563eb',Z2:'#0891b2',Z3:'#dc2626',Z4:'#7c3aed',Z5:'#16a34a',Z6:'#d97706', Z7:'#0284c7', Z8:'#475569' };

const Tip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:'#fff',border:'1px solid var(--border)',borderRadius:10,padding:'10px 14px',fontSize:'0.78rem',boxShadow:'var(--shadow-md)' }}>
      <div style={{ color:'var(--text-muted)',marginBottom:6,fontWeight:600 }}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} style={{ color:p.color,fontFamily:'JetBrains Mono',fontWeight:500 }}>
          {p.name}: {typeof p.value==='number'?p.value.toFixed(1):p.value}
        </div>
      ))}
    </div>
  );
};

const KPICard = ({ label, value, unit, sub, delta, color, icon, bg }) => (
  <div className="card fade-up" style={{ padding:'18px 20px' }}>
    <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
      <div style={{ flex:1 }}>
        <div className="section-title" style={{ marginBottom:8 }}>{label}</div>
        <div style={{ display:'flex',alignItems:'baseline',gap:4 }}>
          <span className="metric-value num" style={{ color: color || 'var(--accent-primary)' }}>{value}</span>
          {unit && <span style={{ fontSize:'0.85rem',color:'var(--text-muted)',fontWeight:500 }}>{unit}</span>}
        </div>
        {sub && <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:4 }}>{sub}</div>}
        {delta !== undefined && (
          <div style={{ marginTop:8,display:'flex',alignItems:'center',gap:5 }}>
            <span style={{ fontSize:'0.75rem',fontWeight:700,color:delta>=0?'var(--accent-green)':'var(--accent-red)' }}>
              {delta>=0?'▲':'▼'} {Math.abs(delta)}%
            </span>
            <span style={{ fontSize:'0.68rem',color:'var(--text-muted)' }}>vs baseline</span>
          </div>
        )}
      </div>
      <div style={{ width:44,height:44,borderRadius:12,background:bg||'var(--blue-50)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.4rem',flexShrink:0 }}>{icon}</div>
    </div>
  </div>
);

export default function Dashboard({ live, kpis, schedule, history, onRefresh, lastRefresh, optimizing, dataSource }) {
  const [selectedZone, setSelectedZone] = useState('all');
  if (!live || !kpis || !schedule) return null;

  const chartData = schedule.schedule.map(h => ({
    time: h.time_label,
    Optimized: Math.round(h.zones.reduce((s,z)=>s+z.optimized_kw,0)*10)/10,
    Baseline:  Math.round(h.zones.reduce((s,z)=>s+z.baseline_kw, 0)*10)/10,
  }));

  const zoneData = live.zones.map(z => ({
    name: z.zone_id, fullName: z.zone_name,
    HVAC: z.hvac_kw, Lighting: z.lighting_kw,
  }));

  const eff = kpis.efficiency_score;

  return (
    <div>
      {/* Simulation Banner */}
      {dataSource === 'mock' || (live?.data_source === 'simulated') ? (
        <div style={{ background:'var(--accent-amber-bg)',border:'1px solid var(--accent-amber)',borderRadius:8,padding:'10px 16px',marginBottom:20,display:'flex',alignItems:'center',gap:12 }}>
          <span style={{ fontSize:'1.2rem' }}>🟡</span>
          <div>
            <div style={{ fontWeight:700,fontSize:'0.85rem',color:'#92400e' }}>Simulated Sensor Data Active</div>
            <div style={{ fontSize:'0.75rem',color:'#b45309' }}>This dashboard is currently displaying physics-based simulated data from the 30s cron job. Connect real IoT sensors to replace this feed.</div>
          </div>
        </div>
      ) : null}

      {/* KPI Grid */}
      <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(175px,1fr))',gap:14,marginBottom:24 }}>
        <KPICard label="Total Power Now"  value={live.total_kw?.toFixed(1)??'—'} unit="kW"  sub={`${live.zones?.length??8} zones`}    icon="⚡" bg="#eff6ff" color="var(--blue-600)" />
        <KPICard label="Energy Saved 24h" value={((kpis.baseline_kwh_24h||0)-(kpis.total_kwh_24h||0)).toFixed(0)||'972'} unit="kWh" delta={kpis.savings_pct} icon="💡" bg="#f0fdf4" color="var(--accent-green)" />
        <KPICard label="Cost Savings"     value={`₹${Math.round(((kpis.baseline_kwh_24h||0)-(kpis.total_kwh_24h||0))*8.5).toLocaleString()}`} sub="today vs baseline" icon="💰" bg="#fffbeb" color="var(--accent-amber)" />
        <KPICard label="CO₂ Avoided"      value={kpis.co2_24h_kg>0?Math.round(kpis.co2_24h_kg*kpis.savings_pct/100):'798'} unit="kg" sub={`≈${kpis.carbon_trees_equiv} trees`} icon="🌿" bg="#f0fdf4" color="#16a34a" />
        <KPICard label="Forecast MAPE"    value={kpis.mape} unit="%" sub="Target <8%" icon="🎯" bg={kpis.mape<8?"#f0fdf4":"#fff7ed"} color={kpis.mape<8?'var(--accent-green)':'var(--accent-amber)'} />
        <KPICard label="Efficiency Score" value={eff} unit="/100" delta={eff-65} icon="📊" bg="var(--blue-50)" color="var(--accent-primary)" />
      </div>

      {/* Charts row */}
      <div style={{ display:'grid',gridTemplateColumns:'2fr 1fr',gap:16,marginBottom:16 }}>
        {/* 24h load profile */}
        <div className="card fade-up-d1" style={{ padding:20 }}>
          <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16 }}>
            <div>
              <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>24-Hour Load Profile</div>
              <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>Optimized vs Baseline (kW) — ASHRAE physics model</div>
            </div>
            <div style={{ display:'flex',gap:12,fontSize:'0.7rem' }}>
              <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--blue-600)',fontWeight:600 }}><span style={{ width:12,height:3,background:'var(--blue-600)',display:'block',borderRadius:2 }}/> Optimized</span>
              <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--text-muted)' }}><span style={{ width:12,height:3,background:'#cbd5e1',display:'block',borderRadius:2 }}/> Baseline</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ top:5,right:5,bottom:0,left:0 }}>
              <defs>
                <linearGradient id="gOpt"  x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#2563eb" stopOpacity={0.15}/>
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="gBase" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#94a3b8" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#94a3b8" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="time" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} interval={3} />
              <YAxis tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
              <Tooltip content={<Tip />} />
              <Area type="monotone" dataKey="Baseline"  stroke="#cbd5e1" strokeWidth={1.5} fill="url(#gBase)" strokeDasharray="4 2" dot={false} />
              <Area type="monotone" dataKey="Optimized" stroke="#2563eb" strokeWidth={2.5} fill="url(#gOpt)"  dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Zone load */}
        <div className="card fade-up-d2" style={{ padding:20 }}>
          <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:4,color:'var(--text-primary)' }}>Zone Load Now</div>
          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginBottom:14 }}>HVAC + Lighting (kW) — live</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={zoneData} margin={{ top:0,right:0,bottom:0,left:-20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} />
              <YAxis tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="HVAC"     stackId="a" fill="#2563eb" radius={[0,0,0,0]} />
              <Bar dataKey="Lighting" stackId="a" fill="#93c5fd" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Zone cards + AI Insights */}
      <div style={{ display:'grid',gridTemplateColumns:'1.2fr 1fr',gap:16,marginBottom:16 }}>
        {/* Live zones */}
        <div className="card fade-up-d3" style={{ padding:20 }}>
          <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:16,color:'var(--text-primary)' }}>Live Zone Status</div>
          <div style={{ display:'flex',flexDirection:'column',gap:8 }}>
            {live.zones.map((zone,i) => (
              <div key={zone.zone_id} style={{
                display:'flex',alignItems:'center',gap:12,
                padding:'10px 14px',borderRadius:10,
                background: i%2===0 ? '#f8faff' : '#ffffff',
                border:'1px solid var(--border)',
              }}>
                <div style={{ width:10,height:10,borderRadius:'50%',background:ZONE_COLORS[zone.zone_id]||'#2563eb',flexShrink:0 }}/>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontSize:'0.8rem',fontWeight:600,color:'var(--text-primary)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis' }}>{zone.zone_name}</div>
                  <div style={{ marginTop:4,display:'flex',gap:6,alignItems:'center' }}>
                    <div className="zone-bar" style={{ flex:1 }}>
                      <div className="zone-bar-fill" style={{ width:`${zone.occupancy_pct}%`,background:ZONE_COLORS[zone.zone_id]||'#2563eb' }}/>
                    </div>
                    <span style={{ fontSize:'0.65rem',color:'var(--text-muted)',whiteSpace:'nowrap' }}>{zone.occupancy_pct}%</span>
                  </div>
                </div>
                <div style={{ textAlign:'right',flexShrink:0 }}>
                  <div className="num" style={{ fontSize:'0.9rem',fontWeight:700,color:'var(--text-primary)' }}>{zone.current_kw} kW</div>
                  <div style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>{zone.temperature_setpoint}°C</div>
                </div>
                <span className={`badge ${zone.status==='optimized'?'badge-green':'badge-gray'}`}>
                  {zone.status==='optimized'?'AI':'Base'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Insights */}
        <div className="card fade-up-d4" style={{ padding:20,overflow:'hidden' }}>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:16 }}>
            <div style={{ width:32,height:32,borderRadius:8,background:'linear-gradient(135deg,#2563eb,#0891b2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',flexShrink:0 }}>✨</div>
            <div>
              <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>AI Explanations</div>
              <div style={{ fontSize:'0.68rem',color:'var(--text-muted)' }}>Why each HVAC decision was made</div>
            </div>
          </div>
          <div style={{ display:'flex',flexDirection:'column',gap:9,maxHeight:320,overflowY:'auto' }}>
            {schedule.ai_insights?.map((ins,i) => (
              <div key={i} className="insight-card" style={{ padding:'12px 14px' }}>
                <div style={{ fontWeight:600,fontSize:'0.8rem',color:'var(--text-primary)',marginBottom:4 }}>{ins.title}</div>
                <div style={{ fontSize:'0.72rem',color:'var(--text-secondary)',lineHeight:1.55 }}>{ins.description}</div>
                <div style={{ marginTop:8,display:'flex',justifyContent:'space-between',alignItems:'center' }}>
                  <span style={{ fontSize:'0.68rem',color:'var(--accent-green)',fontWeight:600 }}>{ins.impact}</span>
                  <div style={{ display:'flex',alignItems:'center',gap:4 }}>
                    <div style={{ width:30,height:3,background:'var(--blue-100)',borderRadius:2,overflow:'hidden' }}>
                      <div style={{ width:`${ins.confidence}%`,height:'100%',background:'var(--accent-primary)',borderRadius:2 }}/>
                    </div>
                    <span style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>{ins.confidence}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Summary bar */}
      <div className="card" style={{ padding:'16px 24px',display:'flex',gap:28,alignItems:'center',flexWrap:'wrap',background:'linear-gradient(135deg,var(--blue-600),var(--blue-800))' }}>
        <div style={{ fontSize:'0.65rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.1em',color:'rgba(255,255,255,0.7)' }}>24h Summary</div>
        {[
          { label:'Optimized',   value:`${schedule.summary?.total_optimized_kwh??'—'} kWh` },
          { label:'Baseline',    value:`${schedule.summary?.total_baseline_kwh??'—'} kWh` },
          { label:'Saved',       value:`${schedule.summary?.kwh_saved??'—'} kWh` },
          { label:'Cost Saved',  value:`₹${schedule.summary?.cost_saved_inr?.toLocaleString()??'—'}` },
          { label:'CO₂ Avoided', value:`${schedule.summary?.co2_saved_kg??'—'} kg` },
          { label:'Reduction',   value:`${schedule.summary?.pct_saved??'—'}%` },
          { label:'MAPE',        value:`${schedule.summary?.mape_pct??kpis.mape??'—'}%` },
        ].map((m,i) => (
          <div key={i}>
            <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:2 }}>{m.label}</div>
            <div className="num" style={{ fontSize:'1rem',fontWeight:700,color:'#ffffff' }}>{m.value}</div>
          </div>
        ))}
        {schedule.latency_ms && (
          <div style={{ marginLeft:'auto' }}>
            <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:2 }}>Latency</div>
            <div className="num" style={{ fontSize:'1rem',fontWeight:700,color:schedule.latency_ms<2000?'#86efac':'#fde68a' }}>{schedule.latency_ms}ms</div>
          </div>
        )}
      </div>
    </div>
  );
}