import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Activity, FileText, Settings, Bell, Plus,
  Search, CalendarDays, TrendingUp, TrendingDown, Droplets,
  Menu, X, MoreHorizontal, CheckCircle2, LogOut, Pencil
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from "recharts";
import { api } from "./api";
import "./App.css";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

const slots = [
  { value: "Morning", label: "Morning (Fasting)" },
  { value: "After breakfast", label: "After breakfast" },
  { value: "After lunch", label: "After lunch" },
  { value: "After dinner", label: "After dinner" }
];

const emptyForm = () => ({
  date: today(),
  time: new Date().toTimeString().slice(0,5),
  slot: "Morning",
  value: ""
});

function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sweety_user")); }
    catch { return null; }
  });
  const [token, setToken] = useState(() => localStorage.getItem("sweety_token"));
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [page, setPage] = useState("Overview");
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm());
  const [error, setError] = useState("");
  const [reportType, setReportType] = useState("daily");
  const [reportDate, setReportDate] = useState(today());
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");

  const loadReadings = async () => {
    setLoading(true);
    try {
      const data = await api("/readings");
      setReadings(data.map(r => ({
        id: r.id,
        date: r.reading_date,
        time: r.reading_time,
        slot: r.time_slot,
        value: Number(r.value)
      })));
    } catch (err) {
      if (err.message.toLowerCase().includes("session") || err.message.toLowerCase().includes("login")) {
        logout();
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token && user) loadReadings();
  }, [token]);

  useEffect(() => {
    if (page !== "Reports" || !token) return;
    let active = true;
    setReportLoading(true);
    setReportError("");
    api(`/reports?type=${reportType}&date=${reportDate}`)
      .then(data => { if (active) setReport(data); })
      .catch(err => { if (active) setReportError(err.message); })
      .finally(() => { if (active) setReportLoading(false); });
    return () => { active = false; };
  }, [page, reportType, reportDate, token]);

  const logout = () => {
    localStorage.removeItem("sweety_token");
    localStorage.removeItem("sweety_user");
    setToken(null);
    setUser(null);
    setReadings([]);
    setReport(null);
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const path = authMode === "signup" ? "/auth/signup" : "/auth/login";
      const data = await api(path, {
        method: "POST",
        body: JSON.stringify(authForm)
      });
      localStorage.setItem("sweety_token", data.token);
      localStorage.setItem("sweety_user", JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setAuthForm({ name: "", email: "", password: "" });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const average = readings.length
    ? (readings.reduce((sum, r) => sum + r.value, 0) / readings.length).toFixed(1)
    : "—";
  const highest = readings.length ? Math.max(...readings.map(r => r.value)) : "—";
  const lowest = readings.length ? Math.min(...readings.map(r => r.value)) : "—";
  const todayCount = readings.filter(r => r.date === today()).length;

  const chartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      const dayReadings = readings.filter(r => r.date === key);
      const avg = dayReadings.length
        ? Number((dayReadings.reduce((s,r) => s+r.value,0)/dayReadings.length).toFixed(1))
        : null;
      return {
        day: d.toLocaleDateString("en-IN", { weekday: "short" }),
        value: avg
      };
    });
  }, [readings]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setShowForm(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      date: r.date,
      time: r.time,
      slot: r.slot,
      value: String(r.value)
    });
    setError("");
    setShowForm(true);
  };

  const saveReading = async (e) => {
    e.preventDefault();
    setError("");

    const value = Number(form.value);
    if (!Number.isInteger(value) || value < 40 || value > 600) {
      setError("Enter a whole number between 40 and 600 mg/dL.");
      return;
    }
    if (!form.date || !form.time) {
      setError("Please select date and time.");
      return;
    }

    const payload = {
      reading_date: form.date,
      reading_time: form.time,
      time_slot: form.slot,
      value
    };

    try {
      if (editingId) {
        await api(`/readings/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
      } else {
        await api("/readings", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      await loadReadings();
      setPage("Readings");
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteReading = async (id) => {
    if (!window.confirm("Are you sure you want to delete this reading?")) return;
    try {
      await api(`/readings/${id}`, { method: "DELETE" });
      await loadReadings();
    } catch (err) {
      alert(err.message);
    }
  };

  const filtered = readings.filter(r =>
    (r.slot + r.date + r.value + r.time).toLowerCase().includes(search.toLowerCase())
  );

  const navItems = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Readings", icon: Activity },
    { name: "Reports", icon: FileText }
  ];

  if (!token || !user) {
    return (
      <div style={{
        minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",
        background:"#f4f8f8",padding:20,fontFamily:"inherit"
      }}>
        <form onSubmit={handleAuth} style={{
          width:"100%",maxWidth:420,background:"#fff",padding:36,borderRadius:20,
          boxShadow:"0 12px 40px rgba(20,60,60,.09)"
        }}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:28}}>
            <div style={{background:"#e4f8f3",padding:12,borderRadius:12,color:"#18b89a"}}>
              <Droplets size={26}/>
            </div>
            <strong style={{fontSize:27,color:"#183b3b"}}>sweety<span style={{color:"#18b89a"}}>.</span></strong>
          </div>
          <h1 style={{fontSize:25,marginBottom:8,color:"#203b3b"}}>
            {authMode === "login" ? "Welcome back!" : "Create your account"}
          </h1>
          <p style={{color:"#829090",marginBottom:25}}>
            {authMode === "login" ? "Login to track your glucose readings." : "Start tracking your health journey."}
          </p>
          {authMode === "signup" && (
            <label style={authLabel}>Full name
              <input style={authInput} required value={authForm.name}
                onChange={e=>setAuthForm({...authForm,name:e.target.value})} placeholder="Your name"/>
            </label>
          )}
          <label style={authLabel}>Email address
            <input style={authInput} type="email" required value={authForm.email}
              onChange={e=>setAuthForm({...authForm,email:e.target.value})} placeholder="you@example.com"/>
          </label>
          <label style={authLabel}>Password
            <input style={authInput} type="password" required minLength={6} value={authForm.password}
              onChange={e=>setAuthForm({...authForm,password:e.target.value})} placeholder="At least 6 characters"/>
          </label>
          {authError && <div className="form-error" style={{marginBottom:16}}>{authError}</div>}
          <button className="primary-button" type="submit" disabled={authLoading}
            style={{width:"100%",justifyContent:"center",marginTop:8}}>
            {authLoading ? "Please wait..." : authMode === "login" ? "Login" : "Create account"}
          </button>
          <p style={{textAlign:"center",marginTop:22,color:"#829090",fontSize:14}}>
            {authMode === "login" ? "Don't have an account? " : "Already registered? "}
            <button type="button" onClick={() => {
              setAuthMode(authMode === "login" ? "signup" : "login");
              setAuthError("");
            }} style={{border:0,background:"none",color:"#13a88c",fontWeight:700,cursor:"pointer"}}>
              {authMode === "login" ? "Sign up" : "Login"}
            </button>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><Droplets size={23}/></div>
          <span>sweety<span className="brand-dot">.</span></span>
          <button className="mobile-close" onClick={() => setMobileMenu(false)}><X/></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {navItems.map(item => (
            <button key={item.name}
              className={`nav-item ${page === item.name ? "active" : ""}`}
              onClick={() => { setPage(item.name); setMobileMenu(false); }}>
              <item.icon size={19}/><span>{item.name}</span>
              {item.name === "Readings" && <span className="nav-count">{readings.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><Activity size={18}/></div>
            <strong>Your health matters</strong>
            <p>Small steps every day make a big difference.</p>
          </div>
          <button className="nav-item" onClick={logout}><LogOut size={19}/><span>Logout</span></button>
          <div className="profile">
            <div className="avatar">{user.name?.[0]?.toUpperCase() || "U"}</div>
            <div className="profile-info"><strong>{user.name}</strong><span>Personal account</span></div>
            <MoreHorizontal size={19}/>
          </div>
        </div>
      </aside>

      {mobileMenu && <div className="overlay" onClick={() => setMobileMenu(false)}/>}

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileMenu(true)}><Menu/></button>
          <div className="breadcrumb">Workspace <span>/</span> <strong>{page}</strong></div>
          <div className="top-actions">
            <div className="top-avatar">{user.name?.[0]?.toUpperCase() || "U"}</div>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="live-dot"/> YOUR HEALTH OVERVIEW</div>
              <h1>{page === "Overview" ? `Good day, ${user.name}!` : page}</h1>
              <p className="subtitle">
                {page === "Overview" ? "Here's what's happening with your glucose levels." :
                 page === "Readings" ? "Track and manage your blood glucose readings." :
                 "Understand your glucose trends and progress."}
              </p>
            </div>
            <button className="primary-button" onClick={openAdd}><Plus size={18}/> Add reading</button>
          </section>

          {error && !showForm && <div className="form-error">{error}</div>}

          {page === "Overview" && <>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-top"><span>Average glucose</span><div className="stat-icon purple"><Activity size={19}/></div></div>
                <div className="stat-value">{average}<small> mg/dL</small></div>
                <div className="stat-foot">Across all your readings</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Highest reading</span><div className="stat-icon orange"><TrendingUp size={19}/></div></div>
                <div className="stat-value">{highest}<small> mg/dL</small></div>
                <div className="stat-foot">Your highest recorded value</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Lowest reading</span><div className="stat-icon green"><TrendingDown size={19}/></div></div>
                <div className="stat-value">{lowest}<small> mg/dL</small></div>
                <div className="stat-foot">Your lowest recorded value</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Total readings</span><div className="stat-icon blue"><Droplets size={19}/></div></div>
                <div className="stat-value">{readings.length}<small> readings</small></div>
                <div className="stat-foot">All recorded entries</div>
              </div>
            </div>

            <div className="content-grid">
              <section className="panel chart-panel">
                <div className="panel-heading">
                  <div><h2>Glucose trends</h2><p>Your weekly glucose overview</p></div>
                  <span className="select-button">Last 7 days</span>
                </div>
                <div className="chart-legend"><span className="legend-dot"/> Glucose level <span className="unit-label">mg/dL</span></div>
                <div className="chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{top:10,right:8,left:-20,bottom:0}}>
                      <defs><linearGradient id="glucoseFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#18b89a" stopOpacity={0.22}/>
                        <stop offset="100%" stopColor="#18b89a" stopOpacity={0.01}/>
                      </linearGradient></defs>
                      <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f2"/>
                      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:"#929da4",fontSize:12}} dy={10}/>
                      <YAxis axisLine={false} tickLine={false} tick={{fill:"#929da4",fontSize:12}}/>
                      <Tooltip contentStyle={{borderRadius:12,border:"1px solid #edf1f2",fontSize:12}}/>
                      <Area type="monotone" dataKey="value" connectNulls={false}
                        stroke="#18b89a" strokeWidth={3} fill="url(#glucoseFill)"
                        dot={{r:4,fill:"#fff",stroke:"#18b89a",strokeWidth:2}} activeDot={{r:6}}/>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="chart-note"><CheckCircle2 size={16}/> Chart uses your actual saved readings.</div>
              </section>

              <section className="panel goal-panel">
                <div className="panel-heading"><div><h2>Daily check-in</h2><p>Stay consistent with tracking</p></div><CalendarDays size={19} color="#84939a"/></div>
                <div className="goal-circle"><div><Droplets size={23}/><strong>{todayCount}<small>/ 4</small></strong><span>readings today</span></div></div>
                <p className="goal-message">You're building a healthy habit. Keep it up!</p>
                <button className="secondary-button" onClick={() => setPage("Readings")}>View all readings</button>
              </section>
            </div>

            <section className="panel recent-panel">
              <div className="panel-heading">
                <div><h2>Recent readings</h2><p>Your latest glucose measurements</p></div>
                <button className="text-button" onClick={() => setPage("Readings")}>View all <span>→</span></button>
              </div>
              {loading ? <p>Loading readings...</p> :
                <ReadingTable readings={readings.slice(0,4)} onDelete={deleteReading} onEdit={openEdit}/>}
            </section>
          </>}

          {page === "Readings" && <section className="panel recent-panel">
            <div className="panel-heading">
              <div><h2>All readings</h2><p>{readings.length} measurements recorded</p></div>
              <div className="search-box"><Search size={16}/><input placeholder="Search readings..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
            </div>
            {loading ? <p>Loading readings...</p> :
              <ReadingTable readings={filtered} onDelete={deleteReading} onEdit={openEdit}/>}
          </section>}

          {page === "Reports" && <section className="panel recent-panel">
            <div className="panel-heading">
              <div><h2>Glucose reports</h2><p>Choose a reporting period and date</p></div>
            </div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap",marginBottom:24}}>
              <select className="select-button" value={reportType} onChange={e=>setReportType(e.target.value)}>
                <option value="daily">Daily</option>
                <option value="mtd">Month to date</option>
                <option value="monthly">Previous full month</option>
              </select>
              <input className="select-button" type="date" max={today()} value={reportDate}
                onChange={e=>setReportDate(e.target.value)}/>
            </div>
            {reportError && <div className="form-error">{reportError}</div>}
            {reportLoading ? <p>Generating report...</p> : report && <>
              <div className="report-grid">
                <div className="report-box"><span>Average</span><strong>{report.average ?? "—"} <small>mg/dL</small></strong></div>
                <div className="report-box"><span>Highest</span><strong>{report.highest ?? "—"} <small>mg/dL</small></strong></div>
                <div className="report-box"><span>Lowest</span><strong>{report.lowest ?? "—"} <small>mg/dL</small></strong></div>
                <div className="report-box"><span>Total readings</span><strong>{report.count}</strong></div>
              </div>
              <h3 className="report-title">Reading history</h3>
              <ReadingTable readings={(report.readings || []).map(r=>({
                id:r.id,date:r.reading_date,time:r.reading_time,slot:r.time_slot,value:Number(r.value)
              }))} onDelete={deleteReading} onEdit={openEdit}/>
            </>}
          </section>}

          <footer className="footer">© 2026 Sweety Health Tracker <span>Made with care for your health ♡</span></footer>
        </div>
      </main>

      {showForm && <div className="modal-backdrop" onClick={() => setShowForm(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div className="modal-heading">
            <div><h2>{editingId ? "Edit glucose reading" : "Add glucose reading"}</h2><p>Enter your blood glucose measurement.</p></div>
            <button className="icon-button" onClick={()=>setShowForm(false)}><X size={20}/></button>
          </div>
          <form onSubmit={saveReading}>
            <label>Date<input type="date" max={today()} required value={form.date}
              onChange={e=>setForm({...form,date:e.target.value})}/></label>
            <label>Time<input type="time" required value={form.time}
              onChange={e=>setForm({...form,time:e.target.value})}/></label>
            <label>Time slot<select value={form.slot} onChange={e=>setForm({...form,slot:e.target.value})}>
              {slots.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}
            </select></label>
            <label>Glucose value (mg/dL)<input type="number" min="40" max="600" step="1"
              required placeholder="e.g. 110" value={form.value}
              onChange={e=>setForm({...form,value:e.target.value})}/></label>
            {error && <div className="form-error">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button>
              <button className="primary-button" type="submit">{editingId ? "Update reading" : "Save reading"}</button>
            </div>
          </form>
        </div>
      </div>}
    </div>
  );
}

const authLabel = {
  display:"block",fontSize:13,fontWeight:600,color:"#526767",marginBottom:16
};
const authInput = {
  display:"block",width:"100%",boxSizing:"border-box",padding:"13px 14px",
  marginTop:8,border:"1px solid #dce7e5",borderRadius:10,fontSize:15,
  outlineColor:"#18b89a",background:"#fff"
};

function ReadingTable({ readings, onDelete, onEdit }) {
  if (!readings.length) return (
    <div className="empty-state"><Droplets size={30}/><strong>No readings found</strong>
      <span>Add a glucose reading to get started.</span></div>
  );

  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>DATE</th><th>TIME</th><th>TIME SLOT</th><th>GLUCOSE LEVEL</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
        <tbody>{readings.map(r=><tr key={r.id}>
          <td>{new Date(r.date+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</td>
          <td>{new Date(`2000-01-01T${r.time}:00`).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</td>
          <td><span className="slot-pill">{r.slot === "Morning" ? "Morning (Fasting)" : r.slot}</span></td>
          <td><strong className="reading-value">{r.value} <small>mg/dL</small></strong></td>
          <td><span className={`status-pill ${r.value>180?"status-high":r.value<70?"status-low":"status-normal"}`}><i/>{r.value>180?"High":r.value<70?"Low":"Recorded"}</span></td>
          <td style={{whiteSpace:"nowrap"}}>
            <button className="delete-button" title="Edit reading" onClick={()=>onEdit(r)} style={{marginRight:8}}>
              <Pencil size={13}/> Edit
            </button>
            <button className="delete-button" title="Delete reading" onClick={()=>onDelete(r.id)}>Delete</button>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}

export default App;
