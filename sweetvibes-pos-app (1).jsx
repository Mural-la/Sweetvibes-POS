import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  ArrowLeft, Plus, Minus, X, Receipt, Beer, UtensilsCrossed, GlassWater,
  CupSoda, LayoutGrid, BarChart3, Package, AlertTriangle, TrendingUp,
  Wallet, Clock, UserPlus, Trash2,
} from "lucide-react";

const BRAND = {
  plum: "#2B1B2F",
  plumDeep: "#1D1220",
  cream: "#FAF3E7",
  amber: "#E8A33D",
  coral: "#FF6F59",
  sage: "#8FA998",
  ink: "#241C24",
  paper: "#FFFDF8",
};

const CATEGORIES = [
  { id: "beers", label: "Beers", icon: Beer, unit: "bottles" },
  { id: "cocktails", label: "Cocktails", icon: GlassWater, unit: "servings" },
  { id: "food", label: "Food", icon: UtensilsCrossed, unit: "servings" },
  { id: "nonalc", label: "Non-Alcoholic", icon: CupSoda, unit: "servings" },
];

const MENU = [
  { id: "b1", name: "San Mig Light", price: 80, category: "beers" },
  { id: "b2", name: "San Mig Pale Pilsen", price: 85, category: "beers" },
  { id: "b3", name: "Red Horse", price: 90, category: "beers" },
  { id: "b4", name: "Corona", price: 120, category: "beers" },
  { id: "c1", name: "Mojito", price: 180, category: "cocktails" },
  { id: "c2", name: "Margarita", price: 190, category: "cocktails" },
  { id: "c3", name: "Long Island", price: 220, category: "cocktails" },
  { id: "c4", name: "Whiskey Sour", price: 200, category: "cocktails" },
  { id: "f1", name: "Sisig, sizzling", price: 220, category: "food" },
  { id: "f2", name: "Pork BBQ (3pc)", price: 150, category: "food" },
  { id: "f3", name: "Sizzling Wings", price: 190, category: "food" },
  { id: "f4", name: "Calamares", price: 180, category: "food" },
  { id: "f5", name: "Fries", price: 90, category: "food" },
  { id: "n1", name: "Iced Tea Pitcher", price: 120, category: "nonalc" },
  { id: "n2", name: "Softdrinks", price: 60, category: "nonalc" },
  { id: "n3", name: "Bottled Water", price: 40, category: "nonalc" },
];

const DEFAULT_STOCK = {
  b1: 24, b2: 24, b3: 30, b4: 18,
  c1: 15, c2: 15, c3: 10, c4: 12,
  f1: 20, f2: 20, f3: 18, f4: 16, f5: 25,
  n1: 12, n2: 30, n3: 30,
};
const LOW_STOCK_THRESHOLD = 6;

const DEFAULT_TABLES = [
  "Table 1", "Table 2", "Table 3", "Table 4",
  "Table 5", "Table 6", "Bar 1", "Bar 2",
].map((name, i) => ({ id: `t${i + 1}`, name, items: [] }));

const DEFAULT_STAFF = [
  { id: "st1", name: "Migs", role: "Bartender", rate: 65, active: true },
  { id: "st2", name: "Ana", role: "Server", rate: 60, active: true },
  { id: "st3", name: "Jhun", role: "Kitchen", rate: 60, active: true },
];

const FLOOR_KEY = "sweetvibes:floor";
const SALES_KEY = "sweetvibes:sales";
const PAYROLL_KEY = "sweetvibes:payroll";

function money(n) {
  return `₱${Math.round(n).toLocaleString("en-PH")}`;
}
function tableTotal(table) {
  return table.items.reduce((sum, it) => sum + it.price * it.qty, 0);
}
function isToday(iso) {
  const d = new Date(iso);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}
function todayKey() {
  return new Date().toDateString();
}
function fmtHours(h) {
  return `${h.toFixed(1)}h`;
}
function fmtElapsed(startIso, nowMs) {
  const mins = Math.max(0, Math.round((nowMs - new Date(startIso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const NAV = [
  { id: "floor", label: "Floor", icon: LayoutGrid },
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "payroll", label: "Payroll", icon: Wallet },
];

export default function SweetVibesApp() {
  const [view, setView] = useState("floor");
  const [tables, setTables] = useState(DEFAULT_TABLES);
  const [inventory, setInventory] = useState(DEFAULT_STOCK);
  const [sales, setSales] = useState([]);

  const [staff, setStaff] = useState(DEFAULT_STAFF);
  const [shifts, setShifts] = useState([]);
  const [deductions, setDeductions] = useState([]);
  const [tipPoolByDate, setTipPoolByDate] = useState({});

  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);

  const [selectedId, setSelectedId] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("beers");
  const [confirmClose, setConfirmClose] = useState(false);
  const [toast, setToast] = useState(null);

  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [staffDraft, setStaffDraft] = useState({ name: "", role: "", rate: "" });
  const [deductionDraft, setDeductionDraft] = useState({});
  const [tipInput, setTipInput] = useState("");

  // live-updating clock for elapsed shift display
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // Load
  useEffect(() => {
    (async () => {
      try {
        const floor = await window.storage.get(FLOOR_KEY, true);
        if (floor && floor.value) {
          const parsed = JSON.parse(floor.value);
          if (parsed.tables) setTables(parsed.tables);
          if (parsed.inventory) setInventory(parsed.inventory);
        }
      } catch (e) {}
      try {
        const salesRes = await window.storage.get(SALES_KEY, true);
        if (salesRes && salesRes.value) setSales(JSON.parse(salesRes.value));
      } catch (e) {}
      try {
        const payrollRes = await window.storage.get(PAYROLL_KEY, true);
        if (payrollRes && payrollRes.value) {
          const parsed = JSON.parse(payrollRes.value);
          if (parsed.staff) setStaff(parsed.staff);
          if (parsed.shifts) setShifts(parsed.shifts);
          if (parsed.deductions) setDeductions(parsed.deductions);
          if (parsed.tipPoolByDate) setTipPoolByDate(parsed.tipPoolByDate);
        }
      } catch (e) {}
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await window.storage.set(FLOOR_KEY, JSON.stringify({ tables, inventory }), true);
      } catch (e) { console.error("Storage error:", e); }
    })();
  }, [tables, inventory, loaded]);

  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await window.storage.set(SALES_KEY, JSON.stringify(sales), true);
      } catch (e) { console.error("Storage error:", e); }
    })();
  }, [sales, loaded]);

  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await window.storage.set(
          PAYROLL_KEY,
          JSON.stringify({ staff, shifts, deductions, tipPoolByDate }),
          true
        );
      } catch (e) { console.error("Storage error:", e); }
    })();
  }, [staff, shifts, deductions, tipPoolByDate, loaded]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1400);
  }, []);

  const selectedTable = tables.find((t) => t.id === selectedId) || null;

  function addItem(menuItem) {
    const stock = inventory[menuItem.id] ?? 0;
    if (stock <= 0) {
      showToast(`${menuItem.name} is out of stock`);
      return;
    }
    setTables((prev) =>
      prev.map((t) => {
        if (t.id !== selectedId) return t;
        const existing = t.items.find((i) => i.id === menuItem.id);
        if (existing) {
          return { ...t, items: t.items.map((i) => (i.id === menuItem.id ? { ...i, qty: i.qty + 1 } : i)) };
        }
        return { ...t, items: [...t.items, { ...menuItem, qty: 1 }] };
      })
    );
    setInventory((prev) => ({ ...prev, [menuItem.id]: (prev[menuItem.id] ?? 0) - 1 }));
    showToast(`+1 ${menuItem.name}`);
  }

  function changeQty(itemId, delta) {
    if (delta > 0) {
      const stock = inventory[itemId] ?? 0;
      if (stock <= 0) { showToast("Out of stock"); return; }
    }
    setTables((prev) =>
      prev.map((t) => {
        if (t.id !== selectedId) return t;
        const items = t.items.map((i) => (i.id === itemId ? { ...i, qty: i.qty + delta } : i)).filter((i) => i.qty > 0);
        return { ...t, items };
      })
    );
    setInventory((prev) => ({ ...prev, [itemId]: (prev[itemId] ?? 0) - delta }));
  }

  function closeTab() {
    if (!selectedTable) return;
    const record = {
      id: `s${Date.now()}`,
      tableName: selectedTable.name,
      items: selectedTable.items,
      total: tableTotal(selectedTable),
      closedAt: new Date().toISOString(),
    };
    setSales((prev) => [record, ...prev]);
    setTables((prev) => prev.map((t) => (t.id === selectedId ? { ...t, items: [] } : t)));
    setConfirmClose(false);
    setSelectedId(null);
    showToast(`Tab closed · ${money(record.total)}`);
  }

  function adjustStock(itemId, delta) {
    setInventory((prev) => ({ ...prev, [itemId]: Math.max(0, (prev[itemId] ?? 0) + delta) }));
  }

  // ---- Payroll helpers ----
  function isClockedIn(staffId) {
    return shifts.some((s) => s.staffId === staffId && !s.clockOut);
  }
  function openShiftFor(staffId) {
    return shifts.find((s) => s.staffId === staffId && !s.clockOut);
  }
  function clockIn(staffId) {
    if (isClockedIn(staffId)) return;
    setShifts((prev) => [...prev, { id: `sh${Date.now()}`, staffId, clockIn: new Date().toISOString(), clockOut: null }]);
    showToast("Clocked in");
  }
  function clockOut(staffId) {
    setShifts((prev) =>
      prev.map((s) => (s.staffId === staffId && !s.clockOut ? { ...s, clockOut: new Date().toISOString() } : s))
    );
    showToast("Clocked out");
  }
  function hoursToday(staffId) {
    const nowMs = Date.now();
    return shifts
      .filter((s) => s.staffId === staffId && isToday(s.clockIn))
      .reduce((sum, s) => {
        const end = s.clockOut ? new Date(s.clockOut).getTime() : nowMs;
        return sum + (end - new Date(s.clockIn).getTime()) / 3600000;
      }, 0);
  }
  function deductionsFor(staffId) {
    return deductions.filter((d) => d.staffId === staffId);
  }
  function deductionsTotalFor(staffId) {
    return deductionsFor(staffId).reduce((sum, d) => sum + d.amount, 0);
  }
  function addStaffMember() {
    const rate = parseFloat(staffDraft.rate);
    if (!staffDraft.name.trim() || !rate || rate <= 0) {
      showToast("Enter a name and hourly rate");
      return;
    }
    setStaff((prev) => [
      ...prev,
      { id: `st${Date.now()}`, name: staffDraft.name.trim(), role: staffDraft.role.trim() || "Staff", rate, active: true },
    ]);
    setStaffDraft({ name: "", role: "", rate: "" });
    setAddStaffOpen(false);
  }
  function addDeduction(staffId) {
    const draft = deductionDraft[staffId] || {};
    const amount = parseFloat(draft.amount);
    if (!draft.label?.trim() || !amount || amount <= 0) {
      showToast("Enter a label and amount");
      return;
    }
    setDeductions((prev) => [...prev, { id: `d${Date.now()}`, staffId, label: draft.label.trim(), amount }]);
    setDeductionDraft((prev) => ({ ...prev, [staffId]: { label: "", amount: "", open: false } }));
  }
  function removeDeduction(id) {
    setDeductions((prev) => prev.filter((d) => d.id !== id));
  }
  function saveTipPool() {
    const amount = parseFloat(tipInput);
    if (isNaN(amount) || amount < 0) { showToast("Enter a valid amount"); return; }
    setTipPoolByDate((prev) => ({ ...prev, [todayKey()]: amount }));
    showToast("Tip pool saved");
  }

  const openTabCount = tables.filter((t) => t.items.length > 0).length;
  const floorTotal = tables.reduce((sum, t) => sum + tableTotal(t), 0);

  const todaysSales = useMemo(() => sales.filter((s) => isToday(s.closedAt)), [sales]);
  const todaysRevenue = useMemo(() => todaysSales.reduce((sum, s) => sum + s.total, 0), [todaysSales]);
  const avgPerTab = todaysSales.length ? todaysRevenue / todaysSales.length : 0;
  const topSellers = useMemo(() => {
    const tally = {};
    todaysSales.forEach((s) => s.items.forEach((it) => { tally[it.name] = (tally[it.name] || 0) + it.qty; }));
    return Object.entries(tally).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [todaysSales]);
  const maxSellerQty = topSellers[0]?.qty || 1;

  const lowStockItems = useMemo(() => MENU.filter((m) => (inventory[m.id] ?? 0) <= LOW_STOCK_THRESHOLD), [inventory]);

  // payroll derived (recomputed on tick for live clock display)
  const tipPoolToday = tipPoolByDate[todayKey()] || 0;
  const payrollRows = useMemo(() => {
    return staff.map((p) => {
      const hrs = hoursToday(p.id);
      const wage = hrs * p.rate;
      return { staff: p, hours: hrs, wage };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, shifts, tick]);
  const totalHoursToday = payrollRows.reduce((sum, r) => sum + r.hours, 0);

  const inDetail = view === "floor" && selectedTable;

  return (
    <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", background: BRAND.cream, color: BRAND.ink, minHeight: "100vh" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap');
        .swv-display { font-family: 'Fraunces', serif; }
        .swv-mono { font-family: 'JetBrains Mono', monospace; }
        .swv-fade-in { animation: swvFadeIn .25s ease both; }
        @keyframes swvFadeIn { from { opacity:0; transform: translateY(6px);} to { opacity:1; transform:translateY(0);} }
        .swv-tap { transition: transform .12s ease; }
        .swv-tap:active { transform: scale(0.96); }
        .swv-scroll::-webkit-scrollbar { display:none; }
        .swv-input { font-family: 'Plus Jakarta Sans', sans-serif; border: 1px solid rgba(36,28,36,0.2); border-radius: 8px; padding: 8px 10px; font-size: 13px; background: #fff; }
        .swv-input:focus { outline: none; border-color: ${BRAND.sage}; }
      `}</style>

      <div style={{ background: BRAND.plum, color: BRAND.cream, padding: "16px 20px 0", position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {inDetail ? (
              <button onClick={() => setSelectedId(null)} className="swv-tap"
                style={{ background: "rgba(250,243,231,0.1)", border: "none", borderRadius: 100, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", color: BRAND.cream, cursor: "pointer" }}
                aria-label="Back to floor">
                <ArrowLeft size={18} />
              </button>
            ) : (
              <span style={{ width: 10, height: 10, borderRadius: 999, background: BRAND.coral, boxShadow: "0 0 0 4px rgba(255,111,89,0.18)" }} />
            )}
            <span className="swv-display" style={{ fontWeight: 700, fontSize: 20 }}>SweetVibes</span>
            <span className="swv-mono" style={{ fontSize: 11, opacity: 0.6, marginLeft: 4 }}>
              {inDetail ? selectedTable.name.toUpperCase() : NAV.find((n) => n.id === view)?.label.toUpperCase()}
            </span>
          </div>
          {view === "floor" && !inDetail && (
            <div className="swv-mono" style={{ fontSize: 12, opacity: 0.75, textAlign: "right" }}>
              <div>{openTabCount} open tab{openTabCount !== 1 ? "s" : ""}</div>
              <div style={{ color: BRAND.amber, fontWeight: 700 }}>{money(floorTotal)}</div>
            </div>
          )}
        </div>

        {!inDetail && (
          <div className="swv-scroll" style={{ display: "flex", gap: 4, overflowX: "auto" }}>
            {NAV.map((n) => {
              const Icon = n.icon;
              const active = n.id === view;
              return (
                <button key={n.id} onClick={() => setView(n.id)} className="swv-tap"
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", border: "none", cursor: "pointer", background: "transparent", color: active ? BRAND.amber : "rgba(250,243,231,0.55)", fontSize: 13, fontWeight: 700, borderBottom: active ? `2px solid ${BRAND.amber}` : "2px solid transparent", whiteSpace: "nowrap" }}>
                  <Icon size={14} />
                  {n.label}
                  {n.id === "inventory" && lowStockItems.length > 0 && (
                    <span className="swv-mono" style={{ background: BRAND.coral, color: BRAND.plumDeep, borderRadius: 999, fontSize: 10, fontWeight: 700, padding: "1px 6px" }}>
                      {lowStockItems.length}
                    </span>
                  )}
                  {n.id === "payroll" && shifts.some((s) => !s.clockOut) && (
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: BRAND.sage }} />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {view === "floor" && !inDetail && (
        <div style={{ padding: "24px 24px 60px", maxWidth: 900, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
            {tables.map((t) => {
              const total = tableTotal(t);
              const occupied = t.items.length > 0;
              return (
                <button key={t.id} onClick={() => setSelectedId(t.id)} className="swv-tap"
                  style={{ textAlign: "left", cursor: "pointer", border: occupied ? "none" : "1px solid rgba(36,28,36,0.14)", background: occupied ? BRAND.plum : BRAND.paper, color: occupied ? BRAND.cream : BRAND.ink, borderRadius: 10, padding: "18px 16px", boxShadow: occupied ? "0 14px 30px -16px rgba(43,27,47,0.55)" : "0 8px 18px -14px rgba(36,28,36,0.3)", minHeight: 92, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                  <span className="swv-display" style={{ fontWeight: 600, fontSize: 17 }}>{t.name}</span>
                  {occupied ? (
                    <span className="swv-mono" style={{ fontSize: 13, color: BRAND.amber, fontWeight: 700 }}>{money(total)}</span>
                  ) : (
                    <span className="swv-mono" style={{ fontSize: 11, opacity: 0.45 }}>open</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {inDetail && (
        <div style={{ padding: "24px 20px 120px", maxWidth: 560, margin: "0 auto" }}>
          {selectedTable.items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 20px", color: "rgba(36,28,36,0.5)" }}>
              <Receipt size={28} style={{ marginBottom: 10, opacity: 0.5 }} />
              <p className="swv-display" style={{ fontSize: 18, marginBottom: 4 }}>No rounds yet</p>
              <p style={{ fontSize: 14 }}>Tap "Add items" to open this tab.</p>
            </div>
          ) : (
            <div style={{ background: BRAND.paper, borderRadius: 10, overflow: "hidden", boxShadow: "0 16px 34px -22px rgba(36,28,36,0.35)" }}>
              {selectedTable.items.map((item, idx) => (
                <div key={item.id} className="swv-fade-in" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", borderBottom: idx < selectedTable.items.length - 1 ? "1px dashed rgba(36,28,36,0.14)" : "none" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14.5, fontWeight: 600 }}>{item.name}</div>
                    <div className="swv-mono" style={{ fontSize: 11.5, opacity: 0.5 }}>{money(item.price)} each</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <button onClick={() => changeQty(item.id, -1)} className="swv-tap" aria-label={`Remove one ${item.name}`}
                      style={{ width: 28, height: 28, borderRadius: 999, border: "1px solid rgba(36,28,36,0.2)", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Minus size={13} />
                    </button>
                    <span className="swv-mono" style={{ minWidth: 18, textAlign: "center", fontWeight: 700 }}>{item.qty}</span>
                    <button onClick={() => changeQty(item.id, 1)} className="swv-tap" aria-label={`Add one ${item.name}`}
                      style={{ width: 28, height: 28, borderRadius: 999, border: "none", background: BRAND.sage, color: BRAND.paper, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Plus size={13} />
                    </button>
                    <span className="swv-mono" style={{ minWidth: 56, textAlign: "right", fontWeight: 700, fontSize: 13.5 }}>{money(item.price * item.qty)}</span>
                  </div>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", padding: "16px 18px", background: BRAND.plum, color: BRAND.cream }}>
                <span className="swv-display" style={{ fontWeight: 600, fontSize: 16 }}>Total</span>
                <span className="swv-mono" style={{ fontWeight: 700, fontSize: 17, color: BRAND.amber }}>{money(tableTotal(selectedTable))}</span>
              </div>
            </div>
          )}
          <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: BRAND.cream, borderTop: "1px solid rgba(36,28,36,0.1)", padding: "14px 20px calc(14px + env(safe-area-inset-bottom))", display: "flex", gap: 12, maxWidth: 560, margin: "0 auto" }}>
            <button onClick={() => setPickerOpen(true)} className="swv-tap" style={{ flex: 1, background: BRAND.coral, color: BRAND.plumDeep, border: "none", borderRadius: 100, padding: "13px 0", fontWeight: 700, fontSize: 14.5, cursor: "pointer", boxShadow: "0 8px 20px -8px rgba(255,111,89,0.55)" }}>
              + Add items
            </button>
            <button onClick={() => setConfirmClose(true)} disabled={selectedTable.items.length === 0} className="swv-tap"
              style={{ flex: 1, background: selectedTable.items.length === 0 ? "rgba(36,28,36,0.08)" : BRAND.ink, color: selectedTable.items.length === 0 ? "rgba(36,28,36,0.35)" : BRAND.cream, border: "none", borderRadius: 100, padding: "13px 0", fontWeight: 700, fontSize: 14.5, cursor: selectedTable.items.length === 0 ? "default" : "pointer" }}>
              Close tab
            </button>
          </div>
        </div>
      )}

      {view === "dashboard" && (
        <div style={{ padding: "24px 24px 60px", maxWidth: 900, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 32 }}>
            {[
              { label: "Today's sales", value: money(todaysRevenue), accent: BRAND.amber },
              { label: "Tabs closed", value: todaysSales.length, accent: BRAND.coral },
              { label: "Avg per tab", value: money(avgPerTab), accent: BRAND.sage },
              { label: "Open on floor", value: money(floorTotal), accent: BRAND.plum },
            ].map((stat) => (
              <div key={stat.label} style={{ background: BRAND.paper, borderRadius: 10, padding: "18px 18px", borderTop: `3px solid ${stat.accent}`, boxShadow: "0 12px 26px -20px rgba(36,28,36,0.35)" }}>
                <div className="swv-mono" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.5, marginBottom: 8 }}>{stat.label}</div>
                <div className="swv-display" style={{ fontSize: 24, fontWeight: 700 }}>{stat.value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 20 }}>
            <div style={{ background: BRAND.paper, borderRadius: 10, padding: "22px 22px", boxShadow: "0 12px 26px -20px rgba(36,28,36,0.35)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <TrendingUp size={16} color={BRAND.coral} />
                <span className="swv-display" style={{ fontWeight: 600, fontSize: 16 }}>Top sellers today</span>
              </div>
              {topSellers.length === 0 ? (
                <p style={{ fontSize: 13.5, opacity: 0.5 }}>No tabs closed yet today.</p>
              ) : (
                topSellers.map((s) => (
                  <div key={s.name} style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, marginBottom: 4 }}>
                      <span style={{ fontWeight: 600 }}>{s.name}</span>
                      <span className="swv-mono" style={{ fontWeight: 700, color: BRAND.sage }}>{s.qty}×</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 4, background: "rgba(36,28,36,0.08)" }}>
                      <div style={{ height: "100%", borderRadius: 4, width: `${(s.qty / maxSellerQty) * 100}%`, background: BRAND.amber }} />
                    </div>
                  </div>
                ))
              )}
            </div>
            <div style={{ background: BRAND.paper, borderRadius: 10, padding: "22px 22px", boxShadow: "0 12px 26px -20px rgba(36,28,36,0.35)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <Receipt size={16} color={BRAND.coral} />
                <span className="swv-display" style={{ fontWeight: 600, fontSize: 16 }}>Recently closed</span>
              </div>
              {todaysSales.length === 0 ? (
                <p style={{ fontSize: 13.5, opacity: 0.5 }}>Nothing closed out yet today.</p>
              ) : (
                todaysSales.slice(0, 6).map((s) => (
                  <div key={s.id} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px dashed rgba(36,28,36,0.14)", fontSize: 13 }}>
                    <span>{s.tableName}</span>
                    <span className="swv-mono" style={{ fontWeight: 700 }}>{money(s.total)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {view === "inventory" && (
        <div style={{ padding: "24px 24px 60px", maxWidth: 700, margin: "0 auto" }}>
          {lowStockItems.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(255,111,89,0.12)", color: BRAND.coral, padding: "10px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 20 }}>
              <AlertTriangle size={15} />
              {lowStockItems.length} item{lowStockItems.length !== 1 ? "s" : ""} running low
            </div>
          )}
          {CATEGORIES.map((cat) => (
            <div key={cat.id} style={{ marginBottom: 26 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <cat.icon size={15} color={BRAND.plum} />
                <span className="swv-display" style={{ fontWeight: 600, fontSize: 15 }}>{cat.label}</span>
              </div>
              <div style={{ background: BRAND.paper, borderRadius: 10, overflow: "hidden", boxShadow: "0 12px 26px -20px rgba(36,28,36,0.3)" }}>
                {MENU.filter((m) => m.category === cat.id).map((item, idx, arr) => {
                  const stock = inventory[item.id] ?? 0;
                  const low = stock <= LOW_STOCK_THRESHOLD;
                  return (
                    <div key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 16px", borderBottom: idx < arr.length - 1 ? "1px dashed rgba(36,28,36,0.14)" : "none" }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                        <div className="swv-mono" style={{ fontSize: 11, opacity: 0.5 }}>{cat.unit}</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        {low && (
                          <span className="swv-mono" style={{ fontSize: 10.5, fontWeight: 700, color: BRAND.coral, background: "rgba(255,111,89,0.12)", padding: "3px 8px", borderRadius: 100 }}>LOW</span>
                        )}
                        <button onClick={() => adjustStock(item.id, -1)} className="swv-tap" aria-label={`Decrease ${item.name} stock`}
                          style={{ width: 26, height: 26, borderRadius: 999, border: "1px solid rgba(36,28,36,0.2)", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Minus size={12} />
                        </button>
                        <span className="swv-mono" style={{ minWidth: 26, textAlign: "center", fontWeight: 700, color: low ? BRAND.coral : BRAND.ink }}>{stock}</span>
                        <button onClick={() => adjustStock(item.id, 1)} className="swv-tap" aria-label={`Increase ${item.name} stock`}
                          style={{ width: 26, height: 26, borderRadius: 999, border: "none", background: BRAND.sage, color: BRAND.paper, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === "payroll" && (
        <div style={{ padding: "24px 24px 60px", maxWidth: 760, margin: "0 auto" }}>
          {/* Tip pool */}
          <div style={{ background: BRAND.paper, borderRadius: 10, padding: "18px 20px", marginBottom: 22, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", boxShadow: "0 12px 26px -20px rgba(36,28,36,0.3)" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div className="swv-mono" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.5, marginBottom: 6 }}>Tips collected today</div>
              <input
                type="number"
                className="swv-input"
                placeholder={tipPoolToday ? String(tipPoolToday) : "0"}
                value={tipInput}
                onChange={(e) => setTipInput(e.target.value)}
                style={{ width: "100%" }}
              />
            </div>
            <button onClick={saveTipPool} className="swv-tap" style={{ background: BRAND.sage, color: BRAND.paper, border: "none", borderRadius: 100, padding: "10px 20px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
              Save
            </button>
            <div className="swv-mono" style={{ fontSize: 12, opacity: 0.6, marginLeft: "auto" }}>
              Pool today: <b style={{ color: BRAND.ink }}>{money(tipPoolToday)}</b> · split by hours worked
            </div>
          </div>

          {/* Staff cards */}
          {payrollRows.map(({ staff: p, hours, wage }) => {
            const tipShare = totalHoursToday > 0 ? (hours / totalHoursToday) * tipPoolToday : 0;
            const deds = deductionsFor(p.id);
            const dedTotal = deductionsTotalFor(p.id);
            const net = wage + tipShare - dedTotal;
            const clockedIn = isClockedIn(p.id);
            const openShift = openShiftFor(p.id);
            const draft = deductionDraft[p.id] || { label: "", amount: "", open: false };

            return (
              <div key={p.id} style={{ background: BRAND.paper, borderRadius: 10, marginBottom: 16, overflow: "hidden", boxShadow: "0 14px 30px -22px rgba(36,28,36,0.35)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", borderBottom: "1px dashed rgba(36,28,36,0.14)" }}>
                  <div>
                    <div className="swv-display" style={{ fontWeight: 600, fontSize: 16 }}>{p.name}</div>
                    <div className="swv-mono" style={{ fontSize: 11, opacity: 0.55 }}>{p.role} · {money(p.rate)}/hr</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {clockedIn && (
                      <div className="swv-mono" style={{ fontSize: 11, color: BRAND.sage, marginBottom: 6, display: "flex", alignItems: "center", gap: 5, justifyContent: "flex-end" }}>
                        <Clock size={11} /> {fmtElapsed(openShift.clockIn, Date.now())}
                      </div>
                    )}
                    <button
                      onClick={() => (clockedIn ? clockOut(p.id) : clockIn(p.id))}
                      className="swv-tap"
                      style={{
                        border: "none", borderRadius: 100, padding: "8px 16px", fontWeight: 700, fontSize: 12.5, cursor: "pointer",
                        background: clockedIn ? BRAND.coral : BRAND.plum,
                        color: clockedIn ? BRAND.plumDeep : BRAND.cream,
                      }}
                    >
                      {clockedIn ? "Clock out" : "Clock in"}
                    </button>
                  </div>
                </div>

                <div style={{ padding: "14px 18px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 12 }}>
                    <div>
                      <div className="swv-mono" style={{ fontSize: 10, opacity: 0.5, textTransform: "uppercase" }}>Hours</div>
                      <div className="swv-mono" style={{ fontSize: 14, fontWeight: 700 }}>{fmtHours(hours)}</div>
                    </div>
                    <div>
                      <div className="swv-mono" style={{ fontSize: 10, opacity: 0.5, textTransform: "uppercase" }}>Wage</div>
                      <div className="swv-mono" style={{ fontSize: 14, fontWeight: 700 }}>{money(wage)}</div>
                    </div>
                    <div>
                      <div className="swv-mono" style={{ fontSize: 10, opacity: 0.5, textTransform: "uppercase" }}>Tip share</div>
                      <div className="swv-mono" style={{ fontSize: 14, fontWeight: 700, color: BRAND.sage }}>{money(tipShare)}</div>
                    </div>
                    <div>
                      <div className="swv-mono" style={{ fontSize: 10, opacity: 0.5, textTransform: "uppercase" }}>Deductions</div>
                      <div className="swv-mono" style={{ fontSize: 14, fontWeight: 700, color: dedTotal > 0 ? BRAND.coral : BRAND.ink }}>-{money(dedTotal)}</div>
                    </div>
                  </div>

                  {deds.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      {deds.map((d) => (
                        <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, padding: "5px 0" }}>
                          <span style={{ opacity: 0.7 }}>{d.label}</span>
                          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="swv-mono" style={{ color: BRAND.coral, fontWeight: 700 }}>-{money(d.amount)}</span>
                            <button onClick={() => removeDeduction(d.id)} aria-label="Remove deduction" style={{ background: "none", border: "none", cursor: "pointer", color: "rgba(36,28,36,0.4)" }}>
                              <Trash2 size={12} />
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {draft.open ? (
                    <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                      <input className="swv-input" placeholder="Label (e.g. cash advance)" value={draft.label}
                        onChange={(e) => setDeductionDraft((prev) => ({ ...prev, [p.id]: { ...draft, label: e.target.value } }))}
                        style={{ flex: 2, minWidth: 120 }} />
                      <input className="swv-input" type="number" placeholder="Amount" value={draft.amount}
                        onChange={(e) => setDeductionDraft((prev) => ({ ...prev, [p.id]: { ...draft, amount: e.target.value } }))}
                        style={{ flex: 1, minWidth: 80 }} />
                      <button onClick={() => addDeduction(p.id)} className="swv-tap" style={{ background: BRAND.ink, color: BRAND.cream, border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Add</button>
                    </div>
                  ) : (
                    <button onClick={() => setDeductionDraft((prev) => ({ ...prev, [p.id]: { label: "", amount: "", open: true } }))} className="swv-tap"
                      style={{ background: "none", border: "none", color: BRAND.coral, fontSize: 12.5, fontWeight: 700, cursor: "pointer", padding: 0, marginBottom: 10 }}>
                      + Add deduction
                    </button>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 10, borderTop: "1px dashed rgba(36,28,36,0.14)" }}>
                    <span className="swv-display" style={{ fontWeight: 600, fontSize: 14 }}>Net pay</span>
                    <span className="swv-mono" style={{ fontWeight: 700, fontSize: 16, color: BRAND.amber }}>{money(net)}</span>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add staff */}
          {addStaffOpen ? (
            <div style={{ background: BRAND.paper, borderRadius: 10, padding: "16px 18px", boxShadow: "0 12px 26px -20px rgba(36,28,36,0.3)" }}>
              <div className="swv-display" style={{ fontWeight: 600, fontSize: 15, marginBottom: 10 }}>New staff member</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                <input className="swv-input" placeholder="Name" value={staffDraft.name} onChange={(e) => setStaffDraft((p) => ({ ...p, name: e.target.value }))} style={{ flex: 2, minWidth: 120 }} />
                <input className="swv-input" placeholder="Role" value={staffDraft.role} onChange={(e) => setStaffDraft((p) => ({ ...p, role: e.target.value }))} style={{ flex: 1, minWidth: 100 }} />
                <input className="swv-input" type="number" placeholder="₱/hr" value={staffDraft.rate} onChange={(e) => setStaffDraft((p) => ({ ...p, rate: e.target.value }))} style={{ flex: 1, minWidth: 80 }} />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={addStaffMember} className="swv-tap" style={{ background: BRAND.ink, color: BRAND.cream, border: "none", borderRadius: 100, padding: "9px 18px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Add staff</button>
                <button onClick={() => setAddStaffOpen(false)} className="swv-tap" style={{ background: "transparent", border: "1px solid rgba(36,28,36,0.2)", borderRadius: 100, padding: "9px 18px", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setAddStaffOpen(true)} className="swv-tap"
              style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "1px dashed rgba(36,28,36,0.3)", borderRadius: 10, padding: "14px 18px", width: "100%", justifyContent: "center", color: BRAND.ink, fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
              <UserPlus size={15} /> Add staff member
            </button>
          )}
        </div>
      )}

      {pickerOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(29,18,32,0.55)", zIndex: 40, display: "flex", alignItems: "flex-end" }} onClick={() => setPickerOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: BRAND.paper, width: "100%", maxWidth: 560, margin: "0 auto", borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: "78vh", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 10px" }}>
              <span className="swv-display" style={{ fontWeight: 600, fontSize: 18 }}>Add to {selectedTable?.name}</span>
              <button onClick={() => setPickerOpen(false)} aria-label="Close" style={{ background: "none", border: "none", cursor: "pointer", color: BRAND.ink }}>
                <X size={20} />
              </button>
            </div>
            <div className="swv-scroll" style={{ display: "flex", gap: 8, padding: "4px 20px 14px", overflowX: "auto" }}>
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = cat.id === activeCategory;
                return (
                  <button key={cat.id} onClick={() => setActiveCategory(cat.id)} className="swv-tap"
                    style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", padding: "8px 14px", borderRadius: 100, border: active ? "none" : "1px solid rgba(36,28,36,0.15)", background: active ? BRAND.plum : "transparent", color: active ? BRAND.cream : BRAND.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                    <Icon size={14} />
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <div style={{ overflowY: "auto", padding: "0 20px 24px" }}>
              {MENU.filter((m) => m.category === activeCategory).map((item) => {
                const stock = inventory[item.id] ?? 0;
                const out = stock <= 0;
                return (
                  <button key={item.id} onClick={() => addItem(item)} disabled={out} className="swv-tap"
                    style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "13px 4px", borderBottom: "1px dashed rgba(36,28,36,0.14)", background: "none", border: "none", borderBottomStyle: "dashed", cursor: out ? "default" : "pointer", textAlign: "left", opacity: out ? 0.4 : 1 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 600 }}>{item.name}{out ? " · out of stock" : ""}</span>
                    <span className="swv-mono" style={{ fontSize: 13, fontWeight: 700, color: BRAND.sage, display: "flex", alignItems: "center", gap: 8 }}>
                      {money(item.price)}
                      {!out && <Plus size={14} color={BRAND.coral} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {confirmClose && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(29,18,32,0.55)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }} onClick={() => setConfirmClose(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: BRAND.paper, borderRadius: 14, padding: "26px 24px", maxWidth: 320, textAlign: "center" }}>
            <p className="swv-display" style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Close {selectedTable?.name}?</p>
            <p style={{ fontSize: 13.5, color: "rgba(36,28,36,0.6)", marginBottom: 20 }}>
              This settles {money(tableTotal(selectedTable || { items: [] }))} and logs it to today's sales.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => setConfirmClose(false)} className="swv-tap" style={{ flex: 1, padding: "11px 0", borderRadius: 100, border: "1px solid rgba(36,28,36,0.2)", background: "transparent", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>Cancel</button>
              <button onClick={closeTab} className="swv-tap" style={{ flex: 1, padding: "11px 0", borderRadius: 100, border: "none", background: BRAND.ink, color: BRAND.cream, fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}>Close tab</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="swv-fade-in" style={{ position: "fixed", bottom: inDetail ? 90 : 24, left: "50%", transform: "translateX(-50%)", background: BRAND.ink, color: BRAND.cream, padding: "9px 18px", borderRadius: 100, fontSize: 13, fontWeight: 600, zIndex: 60 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
