"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type Session = { id: number; email: string; name: string; role: "admin" | "staff" };

type Item = {
  id: number;
  name: string;
  category: string;
  price: number;
  station: string;
  stock: number;
  emoji: string;
  imageUrl?: string | null;
};
type CartLine = Item & { qty: number };

type SaleRow = {
  id: number;
  receiptNo: string;
  tableName: string;
  total: number;
  method: string;
  cashierName: string;
  createdAt: string | Date;
};

type SaleItem = {
  id: number;
  saleId: number;
  name: string;
  price: number;
  qty: number;
  emoji: string;
};

type OrderItemRow = {
  id: number;
  orderId: number;
  name: string;
  price: number;
  qty: number;
  station: string;
  emoji: string;
  imageUrl?: string | null;
};

type OrderRow = {
  id: number;
  tableName: string;
  status: "New" | "Preparing" | "Ready" | "Served";
  notes: string | null;
  createdAt: string | Date;
  items: OrderItemRow[];
};

type Employee = {
  id: number;
  name: string;
  role: string;
  hours: number;
  rate: number;
  tips: number;
  allowance: number;
  deductions: number;
  active: boolean;
};

type PayrollSettings = { id: number; period: string; status: string };

type UserRow = {
  id: number;
  email: string;
  name: string;
  role: "admin" | "staff";
  createdAt: string | Date;
};

const tables = [
  { id: "T08", status: "Available", guests: 0 }, { id: "T09", status: "Dining", guests: 2 },
  { id: "T10", status: "Reserved", guests: 4 }, { id: "T11", status: "Dining", guests: 3 },
  { id: "T12", status: "Active", guests: 4 }, { id: "T14", status: "Available", guests: 0 },
];

const money = (n: number) => `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

function formatTime(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleString("en-PH", { hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });
}

export default function PosApp({
  session,
  initialMenu,
  initialSales,
  initialEmployees,
  initialPayrollSettings,
}: {
  session: Session;
  initialMenu: Item[];
  initialSales: SaleRow[];
  initialEmployees: Employee[];
  initialPayrollSettings: PayrollSettings;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<Item[]>(initialMenu);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [table, setTable] = useState("T12");
  const [customTableInput, setCustomTableInput] = useState("");
  const [carts, setCarts] = useState<Record<string, { items: CartLine[]; note: string }>>({});
  const cart = carts[table]?.items || [];
  function updateCart(updater: (items: CartLine[]) => CartLine[]) {
    setCarts((prev) => ({
      ...prev,
      [table]: { items: updater(prev[table]?.items || []), note: prev[table]?.note || "" },
    }));
  }
  const [view, setView] = useState<"pos" | "orders" | "inventory" | "reports" | "payroll" | "admin">("pos");
  const [notice, setNotice] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [sales, setSales] = useState<SaleRow[]>(initialSales);
  const orderNote = carts[table]?.note || "";
  function setOrderNote(note: string) {
    setCarts((prev) => ({ ...prev, [table]: { items: prev[table]?.items || [], note } }));
  }
  const [sendingOrder, setSendingOrder] = useState(false);

  const navItems: Array<"pos" | "orders" | "inventory" | "reports" | "payroll" | "admin"> =
    session.role === "admin"
      ? ["pos", "orders", "inventory", "reports", "payroll", "admin"]
      : ["pos", "orders", "inventory", "reports", "payroll"];

  const categories = ["All", ...Array.from(new Set(menu.map((i) => i.category)))];
  const filtered = menu.filter((i) => (category === "All" || i.category === category) && i.name.toLowerCase().includes(search.toLowerCase()));
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const vat = subtotal ? subtotal - subtotal / 1.12 : 0;

  function flash(text: string) { setNotice(text); window.setTimeout(() => setNotice(""), 2200); }

  function add(item: Item) {
    if (!item.stock) return;
    updateCart((c) => c.some((x) => x.id === item.id) ? c.map((x) => x.id === item.id ? { ...x, qty: Math.min(x.qty + 1, item.stock) } : x) : [...c, { ...item, qty: 1 }]);
    flash(`${item.name} added`);
  }
  function qty(id: number, delta: number) { updateCart((c) => c.map((x) => x.id === id ? { ...x, qty: x.qty + delta } : x).filter((x) => x.qty > 0)); }

  async function completePayment(method: string) {
    if (paying || !cart.length) return;
    setPaying(true);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table,
          method,
          items: cart.map((c) => ({ id: c.id, qty: c.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash(data.error || "Payment failed");
        setPaying(false);
        return;
      }
      setSales((s) => [data.sale, ...s]);
      setMenu(data.menu);
      updateCart(() => []);
      setPayOpen(false);
      flash(`Payment complete · ${data.sale.receiptNo}`);
    } catch {
      flash("Could not reach the server");
    } finally {
      setPaying(false);
    }
  }

  async function sendOrder() {
    if (!cart.length || sendingOrder) return;
    setSendingOrder(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table,
          notes: orderNote,
          items: cart.map((c) => ({ name: c.name, price: c.price, qty: c.qty, emoji: c.emoji, station: c.station })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash(data.error || "Could not send order");
        return;
      }
      updateCart(() => []);
      setOrderNote("");
      flash("Sent to Kitchen & Bar");
    } catch {
      flash("Could not reach the server");
    } finally {
      setSendingOrder(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("pos")}><img src="/sweetvibes-logo.webp" alt="Sweetvibes Restobar" className="brand-mark" /><span>Sweetvibes Restobar<small>RESTAURANT · BAR</small></span></button>
        <nav>
          {navItems.map((v) => <button key={v} className={view === v ? "active" : ""} onClick={() => setView(v)}>{v === "pos" ? "Point of Sale" : v[0].toUpperCase() + v.slice(1)}</button>)}
        </nav>
        <div className="shift">
          <span>● Live</span>
          <strong>{session.name}</strong>
          <small>{session.role === "admin" ? "Admin" : "Cashier"} · <button className="logout-link" onClick={logout}>Log out</button></small>
        </div>
      </header>

      {view === "pos" && <>
        <section className="table-strip">
          {tables.map((t) => <button key={t.id} className={`${table === t.id ? "selected" : ""} ${t.status.toLowerCase()}`} onClick={() => setTable(t.id)}><strong>{t.id}</strong><span>{t.status}</span><small>{t.guests ? `${t.guests} guests` : "Open table"}</small></button>)}
          <div className="table-custom">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Table #"
              value={customTableInput}
              onChange={(e) => setCustomTableInput(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && customTableInput.trim()) {
                  setTable(`T${customTableInput.trim()}`);
                  setCustomTableInput("");
                }
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (customTableInput.trim()) {
                  setTable(`T${customTableInput.trim()}`);
                  setCustomTableInput("");
                }
              }}
            >
              Go
            </button>
          </div>
        </section>
        <section className="workspace">
          <aside className="categories">
            <p>MENU</p>
            {categories.map((c) => <button className={category === c ? "active" : ""} key={c} onClick={() => setCategory(c)}><span>{({ All: "▦", Starters: "◒", Mains: "◉", Cocktails: "▽", Beer: "▥", Wine: "♢", Desserts: "◇", Drinks: "◌" } as Record<string, string>)[c] ?? "●"}</span>{c}</button>)}
            <button className="quick" onClick={() => flash("Quick actions ready")}>⚡ Quick actions</button>
          </aside>
          <section className="catalog">
            <div className="search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu or scan item" /><button onClick={() => setSearch("")}>Clear</button></div>
            <div className="catalog-meta"><div><strong>{category}</strong><span>{filtered.length} menu items</span></div><button onClick={() => flash("Availability filter applied")}>☷ Availability</button></div>
            <div className="product-grid">
              {filtered.map((item) => <button key={item.id} className={`product ${!item.stock ? "soldout" : ""}`} onClick={() => add(item)} disabled={!item.stock}>
                <div className="food-art">{item.imageUrl ? <img src={item.imageUrl} alt={item.name} /> : <span>{item.emoji}</span>}<small>{item.station}</small></div>
                <div className="product-info"><strong>{item.name}</strong><b>{money(item.price)}</b><span className={item.stock > 3 ? "available" : item.stock ? "low" : "none"}>● {item.stock > 3 ? "Available" : item.stock ? `Only ${item.stock} left` : "Sold out"}</span></div>
              </button>)}
            </div>
          </section>
          <aside className="order-panel">
            <div className="order-head"><div><h1>Table {/^T\d+$/.test(table) ? table.replace("T", "") : table}</h1><span>{tables.find((t) => t.id === table)?.guests || 1} Guests · Dine-in</span></div><div className="server">♙<strong>{session.name.split(" ")[0]}</strong><small>{session.role === "admin" ? "Admin" : "Server"}</small></div></div>
            <div className="order-lines">
              {!cart.length && <div className="empty"><span>＋</span><strong>Start an order</strong><p>Select an item from the menu</p></div>}
              {cart.map((line) => <div className="order-line" key={line.id}><span className="line-emoji">{line.imageUrl ? <img src={line.imageUrl} alt={line.name} /> : line.emoji}</span><div><strong>{line.name}</strong><small>{line.station} · {money(line.price)}</small></div><div className="stepper"><button onClick={() => qty(line.id, -1)}>−</button><span>{line.qty}</span><button onClick={() => qty(line.id, 1)}>+</button></div><b>{money(line.price * line.qty)}</b><button className="remove" onClick={() => updateCart((c) => c.filter((x) => x.id !== line.id))}>×</button></div>)}
            </div>
            <div className="totals"><p><span>Subtotal</span><b>{money(subtotal)}</b></p><p><span>Discount</span><b>₱0</b></p><p><span>VAT included</span><b>{money(vat)}</b></p><hr /><p className="grand"><strong>Total</strong><b>{money(subtotal)}</b></p><textarea placeholder="Add order note (optional)" value={orderNote} onChange={(e) => setOrderNote(e.target.value)} /></div>
            <div className="actions"><button onClick={() => flash("Order held")}>Ⅱ Hold</button><button className="send" disabled={!cart.length || sendingOrder} onClick={sendOrder}>{sendingOrder ? "Sending…" : "➤ Send Order"}</button><button className="pay" disabled={!cart.length} onClick={() => setPayOpen(true)}>▣ Pay {money(subtotal)}</button></div>
          </aside>
        </section>
      </>}

      {view !== "pos" && (
        <BackOffice
          view={view}
          menu={menu}
          sales={sales}
          employees={initialEmployees}
          payrollSettings={initialPayrollSettings}
          isAdmin={session.role === "admin"}
          onMenuChanged={setMenu}
        />
      )}
      {notice && <div className="toast">✓ {notice}</div>}
      {payOpen && <div className="modal-backdrop" onClick={() => setPayOpen(false)}><div className="payment" onClick={(e) => e.stopPropagation()}><button className="modal-close" onClick={() => setPayOpen(false)}>×</button><p>CHECKOUT · {table}</p><h2>{money(subtotal)}</h2><span>Select payment method</span><div className="payment-grid"><button disabled={paying} onClick={() => completePayment("Cash")}>💵<strong>Cash</strong></button><button disabled={paying} onClick={() => completePayment("Card")}>💳<strong>Card</strong></button><button disabled={paying} onClick={() => completePayment("GCash")}>◉<strong>GCash</strong></button><button disabled={paying} onClick={() => completePayment("Split")}>◫<strong>Split Bill</strong></button></div><small>Payment creates a receipt and updates inventory.</small></div></div>}
    </main>
  );
}

function BackOffice({
  view, menu, sales, employees, payrollSettings, isAdmin, onMenuChanged,
}: {
  view: "orders" | "inventory" | "reports" | "payroll" | "admin";
  menu: Item[];
  sales: SaleRow[];
  employees: Employee[];
  payrollSettings: PayrollSettings;
  isAdmin: boolean;
  onMenuChanged: (items: Item[]) => void;
}) {
  const total = sales.reduce((s, x) => s + x.total, 0);
  return <section className="backoffice"><div className="page-title"><p>SWEETVIBES RESTOBAR · OPERATIONS</p><h1>{view[0].toUpperCase() + view.slice(1)}</h1><span>Live view for the current shift</span></div>
    {view === "inventory" && <InventoryView menu={menu} isAdmin={isAdmin} onMenuChanged={onMenuChanged} />}
    {view === "orders" && <OrdersView isAdmin={isAdmin} />}
    {view === "reports" && <ReportsView sales={sales} total={total} />}
    {view === "payroll" && <Payroll initialEmployees={employees} initialSettings={payrollSettings} isAdmin={isAdmin} />}
    {view === "admin" && <AdminPanel />}
  </section>;
}

function OrdersView({ isAdmin }: { isAdmin: boolean }) {
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [openOrder, setOpenOrder] = useState<OrderRow | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetch("/api/orders").then((r) => r.json()).then((data) => setOrders(data.orders || []));
  }, []);

  const columns: { key: "New" | "Preparing" | "Ready"; label: string }[] = [
    { key: "New", label: "New" },
    { key: "Preparing", label: "Preparing" },
    { key: "Ready", label: "Ready" },
  ];

  async function advance(order: OrderRow) {
    const next = order.status === "New" ? "Preparing" : order.status === "Preparing" ? "Ready" : "Served";
    setUpdating(true);
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    setUpdating(false);
    if (res.ok) {
      const data = await res.json();
      setOrders((list) => (list || [])
        .map((o) => (o.id === order.id ? { ...o, status: data.order.status } : o))
        .filter((o) => o.status !== "Served"));
      setOpenOrder(null);
    }
  }

  if (!orders) return <div className="report-empty">Loading orders…</div>;

  return <>
    <div className="board">
      {columns.map((col) => {
        const inCol = orders.filter((o) => o.status === col.key);
        return (
          <div key={col.key}>
            <h3>{col.label} · {inCol.length}</h3>
            {inCol.map((o) => (
              <article key={o.id} className="clickable-row" onClick={() => setOpenOrder(o)}>
                <b>{o.tableName}</b>
                <span>{o.items.length} item{o.items.length === 1 ? "" : "s"} · {formatTime(o.createdAt)}</span>
                <em className={col.key === "Ready" ? "green" : ""}>
                  {col.key === "Ready" ? "Ready to serve" : Array.from(new Set(o.items.map((i) => i.station))).join(" + ")}
                </em>
              </article>
            ))}
            {!inCol.length && <div className="report-empty" style={{ padding: 24, minHeight: "auto" }}>No orders</div>}
          </div>
        );
      })}
    </div>
    {openOrder && <div className="modal-backdrop" onClick={() => setOpenOrder(null)}>
      <div className="payment" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setOpenOrder(null)}>×</button>
        <p>ORDER · {openOrder.tableName}</p>
        <h2>{openOrder.status}</h2>
        <span>{formatTime(openOrder.createdAt)}</span>
        <div className="order-lines" style={{ marginTop: 16 }}>
          {openOrder.items.map((line) => (
            <div className="order-line" key={line.id}>
              <span className="line-emoji">{line.imageUrl ? <img src={line.imageUrl} alt={line.name} /> : line.emoji}</span>
              <div><strong>{line.name}</strong><small>{line.station}</small></div>
              <b>×{line.qty}</b>
            </div>
          ))}
        </div>
        {openOrder.notes && <p style={{ marginTop: 12, color: "var(--muted)" }}>Note: {openOrder.notes}</p>}
        {isAdmin && openOrder.status !== "Served" && (
          <button className="primary-btn" style={{ marginTop: 16 }} disabled={updating} onClick={() => advance(openOrder)}>
            {updating ? "Updating…" : openOrder.status === "New" ? "Mark Preparing" : openOrder.status === "Preparing" ? "Mark Ready" : "Mark Served"}
          </button>
        )}
      </div>
    </div>}
  </>;
}

function InventoryView({ menu, isAdmin, onMenuChanged }: { menu: Item[]; isAdmin: boolean; onMenuChanged: (items: Item[]) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", price: "", station: "Kitchen", stock: "0" });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  function onPhotoSelected(file: File | null) {
    setPhotoFile(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    let imageUrl: string | null = null;
    if (photoFile) {
      setUploadingPhoto(true);
      const uploadForm = new FormData();
      uploadForm.append("file", photoFile);
      const uploadRes = await fetch("/api/upload", { method: "POST", body: uploadForm });
      const uploadData = await uploadRes.json();
      setUploadingPhoto(false);
      if (!uploadRes.ok) {
        setError(uploadData.error || "Could not upload photo");
        setSaving(false);
        return;
      }
      imageUrl = uploadData.url;
    }

    const res = await fetch("/api/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        category: form.category,
        price: Number(form.price),
        station: form.station,
        stock: Number(form.stock),
        imageUrl,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Could not add item");
      return;
    }
    onMenuChanged([...menu, data.item]);
    setForm({ name: "", category: "", price: "", station: "Kitchen", stock: "0" });
    onPhotoSelected(null);
    setOpen(false);
  }

  return <div className="data-card">
    <div className="data-head"><strong>Menu inventory</strong>{isAdmin && <button onClick={() => setOpen((v) => !v)}>{open ? "× Cancel" : "＋ Add item"}</button>}</div>
    {open && isAdmin && <form className="admin-form" onSubmit={addItem}>
      <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
      <label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required /></label>
      <label>Price (₱)<input type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></label>
      <label>Station
        <select value={form.station} onChange={(e) => setForm({ ...form, station: e.target.value })}>
          <option value="Kitchen">Kitchen</option>
          <option value="Bar">Bar</option>
        </select>
      </label>
      <label>Stock<input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} required /></label>
      <label>Photo
        <input type="file" accept="image/*" onChange={(e) => onPhotoSelected(e.target.files?.[0] || null)} />
      </label>
      {photoPreview && <div style={{ gridColumn: "1/3" }}><img src={photoPreview} alt="Preview" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} /></div>}
      {error && <p className="auth-error">{error}</p>}
      <button className="primary-btn" type="submit" disabled={saving}>{saving ? (uploadingPhoto ? "Uploading photo…" : "Adding…") : "Add item"}</button>
    </form>}
    <table><thead><tr><th>Item</th><th>Category</th><th>Station</th><th>Price</th><th>Stock</th><th>Status</th></tr></thead><tbody>{menu.map((i) => <tr key={i.id}><td>{i.imageUrl ? <img src={i.imageUrl} alt={i.name} style={{ width: 24, height: 24, objectFit: "cover", borderRadius: 4, verticalAlign: "middle", marginRight: 6 }} /> : <span>{i.emoji} </span>}{i.name}</td><td>{i.category}</td><td>{i.station}</td><td>{money(i.price)}</td><td>{i.stock}</td><td><span className={i.stock > 3 ? "status-ok" : "status-low"}>{i.stock > 3 ? "In stock" : "Reorder"}</span></td></tr>)}</tbody></table>
  </div>;
}

function ReportsView({ sales, total }: { sales: SaleRow[]; total: number }) {
  const [openSaleId, setOpenSaleId] = useState<number | null>(null);
  const [receiptItems, setReceiptItems] = useState<SaleItem[] | null>(null);
  const [receiptSale, setReceiptSale] = useState<SaleRow | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  async function openReceipt(id: number) {
    setOpenSaleId(id);
    setLoadingReceipt(true);
    setReceiptItems(null);
    setReceiptSale(null);
    const res = await fetch(`/api/sales/${id}`);
    if (res.ok) {
      const data = await res.json();
      setReceiptSale(data.sale);
      setReceiptItems(data.items);
    }
    setLoadingReceipt(false);
  }

  function printReceipt() {
    window.print();
  }

  function downloadReceipt() {
    if (!receiptSale) return;
    const lines = [
      "SWEETVIBES RESTOBAR",
      `Receipt: ${receiptSale.receiptNo}`,
      `Table: ${receiptSale.tableName}`,
      `Date: ${formatTime(receiptSale.createdAt)}`,
      `Cashier: ${receiptSale.cashierName}`,
      `Payment: ${receiptSale.method}`,
      "",
      ...(receiptItems && receiptItems.length
        ? receiptItems.map((line) => `${line.name} x${line.qty} @ ${money(line.price)} = ${money(line.price * line.qty)}`)
        : ["(no itemized detail saved for this sale)"]),
      "",
      `TOTAL: ${money(receiptSale.total)}`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${receiptSale.receiptNo}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <div className="metrics"><article><span>Net sales</span><strong>{money(total)}</strong><small>All recorded sales</small></article><article><span>Orders</span><strong>{sales.length}</strong><small>Avg. {money(sales.length ? total / sales.length : 0)}</small></article><article><span>Open tables</span><strong>4</strong><small>12 active guests</small></article><article><span>Top category</span><strong>Cocktails</strong><small>32% of sales</small></article></div>
    <div className="data-card"><div className="data-head"><strong>Recent completed sales</strong></div>{sales.length ? <table><thead><tr><th>Receipt</th><th>Table</th><th>Time</th><th>Cashier</th><th>Method</th><th>Total</th></tr></thead><tbody>{sales.map((s) => <tr key={s.id} className="clickable-row" onClick={() => openReceipt(s.id)}><td><button className="link-btn">{s.receiptNo}</button></td><td>{s.tableName}</td><td>{formatTime(s.createdAt)}</td><td>{s.cashierName}</td><td>{s.method}</td><td>{money(s.total)}</td></tr>)}</tbody></table> : <div className="report-empty">Complete a payment in Point of Sale to see live records here.</div>}</div>
    {openSaleId !== null && <div className="modal-backdrop" onClick={() => setOpenSaleId(null)}><div className="payment" onClick={(e) => e.stopPropagation()}>
      <button className="modal-close no-print" onClick={() => setOpenSaleId(null)}>×</button>
      {loadingReceipt && <p>Loading receipt…</p>}
      {!loadingReceipt && receiptSale && <>
        <p>RECEIPT · {receiptSale.receiptNo}</p>
        <h2>{money(receiptSale.total)}</h2>
        <span>{receiptSale.tableName} · {receiptSale.method} · {formatTime(receiptSale.createdAt)}</span>
        <div className="order-lines" style={{ marginTop: 16 }}>
          {receiptItems && receiptItems.length ? receiptItems.map((line) => (
            <div className="order-line" key={line.id}>
              <span className="line-emoji">{line.emoji}</span>
              <div><strong>{line.name}</strong><small>{money(line.price)} × {line.qty}</small></div>
              <b>{money(line.price * line.qty)}</b>
            </div>
          )) : <small>No itemized detail was saved for this sale.</small>}
        </div>
        <div className="receipt-actions no-print"><button className="secondary-btn" onClick={printReceipt}>🖨 Print</button><button className="secondary-btn" onClick={downloadReceipt}>⬇ Download</button></div>
      </>}
      {!loadingReceipt && !receiptSale && <p>Could not load this receipt.</p>}
    </div></div>}
    {receiptSale && <div className="receipt-print">
      <h3>Sweetvibes Restobar</h3>
      <p>Receipt: {receiptSale.receiptNo}</p>
      <p>Table: {receiptSale.tableName} · {formatTime(receiptSale.createdAt)}</p>
      <p>Cashier: {receiptSale.cashierName} · Payment: {receiptSale.method}</p>
      <hr />
      {receiptItems && receiptItems.length ? receiptItems.map((line) => (
        <p key={line.id}>{line.name} × {line.qty} — {money(line.price * line.qty)}</p>
      )) : <p>No itemized detail was saved for this sale.</p>}
      <hr />
      <p><strong>Total: {money(receiptSale.total)}</strong></p>
    </div>}
  </>;
}

function Payroll({ initialEmployees, initialSettings, isAdmin }: { initialEmployees: Employee[]; initialSettings: PayrollSettings; isAdmin: boolean }) {
  const [staff, setStaff] = useState(initialEmployees);
  const [settings, setSettings] = useState(initialSettings);
  const [selected, setSelected] = useState(initialEmployees.map((s) => s.id));
  const [saving, setSaving] = useState(false);
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [empForm, setEmpForm] = useState({ name: "", role: "", hours: "0", rate: "0", tips: "0", allowance: "0", deductions: "0" });
  const [empError, setEmpError] = useState("");
  const [empSaving, setEmpSaving] = useState(false);
  const [periodInput, setPeriodInput] = useState(initialSettings.period);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const gross = (s: Employee) => s.hours * s.rate + s.tips + s.allowance;
  const net = (s: Employee) => gross(s) - s.deductions;
  const chosen = staff.filter((s) => selected.includes(s.id));
  const totalGross = chosen.reduce((sum, s) => sum + gross(s), 0);
  const totalDeductions = chosen.reduce((sum, s) => sum + s.deductions, 0);
  const totalNet = totalGross - totalDeductions;
  const toggle = (id: number) => setSelected((x) => x.includes(id) ? x.filter((v) => v !== id) : [...x, id]);

  async function updateStatus(next: string) {
    if (!isAdmin || saving) return;
    setSaving(true);
    const res = await fetch("/api/payroll-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
    }
    setSaving(false);
  }

  async function savePeriod(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || settingsSaving) return;
    setSettingsSaving(true);
    const res = await fetch("/api/payroll-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ period: periodInput }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setShowSettings(false);
    }
    setSettingsSaving(false);
  }

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    setEmpError("");
    setEmpSaving(true);
    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: empForm.name,
        role: empForm.role,
        hours: Number(empForm.hours),
        rate: Number(empForm.rate),
        tips: Number(empForm.tips),
        allowance: Number(empForm.allowance),
        deductions: Number(empForm.deductions),
      }),
    });
    const data = await res.json();
    setEmpSaving(false);
    if (!res.ok) {
      setEmpError(data.error || "Could not add employee");
      return;
    }
    setStaff((s) => [...s, data.employee]);
    setSelected((sel) => [...sel, data.employee.id]);
    setEmpForm({ name: "", role: "", hours: "0", rate: "0", tips: "0", allowance: "0", deductions: "0" });
    setShowAddEmployee(false);
  }

  function exportPayslips() {
    const header = ["Employee", "Role", "Hours", "Rate", "Tips", "Allowance", "Gross", "Deductions", "Net"];
    const rows = chosen.map((s) => [s.name, s.role, s.hours, s.rate, s.tips, s.allowance, gross(s), s.deductions, net(s)]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payslips-${settings.period.replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return <div className="payroll-wrap">
    <div className="payroll-toolbar"><div><label>PAY PERIOD</label><span style={{ padding: "9px 0" }}>{settings.period}</span></div><div className={`payroll-state ${settings.status.toLowerCase()}`}>● {settings.status}</div>{isAdmin && <button className="secondary-btn" onClick={exportPayslips} disabled={!chosen.length}>Export payslips</button>}{isAdmin && <button className="primary-btn" disabled={saving} onClick={() => updateStatus(settings.status === "Draft" ? "Approved" : settings.status === "Approved" ? "Paid" : "Paid")}>{settings.status === "Draft" ? "Review & approve" : settings.status === "Approved" ? "Mark as paid" : "Payroll completed"}</button>}</div>
    <div className="metrics payroll-metrics"><article><span>Selected employees</span><strong>{chosen.length}</strong><small>of {staff.length} active staff</small></article><article><span>Gross payroll</span><strong>{money(totalGross)}</strong><small>Wages, tips &amp; allowances</small></article><article><span>Deductions</span><strong>{money(totalDeductions)}</strong><small>Configured contributions</small></article><article><span>Net payroll</span><strong>{money(totalNet)}</strong><small>Expected disbursement</small></article></div>
    <div className="data-card payroll-table"><div className="data-head"><div><strong>Employee payroll</strong><small>{isAdmin ? "Review hours and configured deductions before approval." : "Read-only view — ask an admin to make changes."}</small></div>{isAdmin && <button onClick={() => setShowAddEmployee((v) => !v)}>{showAddEmployee ? "× Cancel" : "＋ Add employee"}</button>}</div>
      {showAddEmployee && isAdmin && <form className="admin-form" onSubmit={addEmployee}>
        <label>Name<input value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} required /></label>
        <label>Role<input value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })} required /></label>
        <label>Hours<input type="number" min="0" value={empForm.hours} onChange={(e) => setEmpForm({ ...empForm, hours: e.target.value })} /></label>
        <label>Rate (₱/hr)<input type="number" min="0" step="0.01" value={empForm.rate} onChange={(e) => setEmpForm({ ...empForm, rate: e.target.value })} /></label>
        <label>Tips<input type="number" min="0" step="0.01" value={empForm.tips} onChange={(e) => setEmpForm({ ...empForm, tips: e.target.value })} /></label>
        <label>Allowance<input type="number" min="0" step="0.01" value={empForm.allowance} onChange={(e) => setEmpForm({ ...empForm, allowance: e.target.value })} /></label>
        <label>Deductions<input type="number" min="0" step="0.01" value={empForm.deductions} onChange={(e) => setEmpForm({ ...empForm, deductions: e.target.value })} /></label>
        {empError && <p className="auth-error">{empError}</p>}
        <button className="primary-btn" type="submit" disabled={empSaving}>{empSaving ? "Adding…" : "Add employee"}</button>
      </form>}
      <table><thead><tr><th><input type="checkbox" checked={selected.length === staff.length} onChange={() => setSelected(selected.length === staff.length ? [] : staff.map((s) => s.id))} /></th><th>Employee</th><th>Hours</th><th>Rate</th><th>Tips</th><th>Allowance</th><th>Gross pay</th><th>Deductions</th><th>Net pay</th></tr></thead><tbody>{staff.map((s) => <tr key={s.id}><td><input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} /></td><td><div className="employee"><span>{s.name.split(" ").map((x) => x[0]).join("")}</span><div><b>{s.name}</b><small>{s.role} · EMP-{String(s.id).padStart(3, "0")}</small></div></div></td><td>{s.hours}</td><td>{money(s.rate)}/hr</td><td>{money(s.tips)}</td><td>{money(s.allowance)}</td><td>{money(gross(s))}</td><td className="deduction">−{money(s.deductions)}</td><td><b>{money(net(s))}</b></td></tr>)}</tbody><tfoot><tr><td colSpan={6}>Selected payroll total</td><td>{money(totalGross)}</td><td className="deduction">−{money(totalDeductions)}</td><td>{money(totalNet)}</td></tr></tfoot></table></div>
    <div className="payroll-note"><span>ⓘ</span><p><strong>Contribution settings are configurable.</strong><br />Verify SSS, PhilHealth, Pag-IBIG, withholding tax, overtime, holiday pay, and local labor requirements before final payroll approval.</p>{isAdmin && <button onClick={() => setShowSettings((v) => !v)}>{showSettings ? "× Close" : "Open payroll settings"}</button>}</div>
    {showSettings && isAdmin && <form className="admin-form" onSubmit={savePeriod}>
      <label>Pay period label<input value={periodInput} onChange={(e) => setPeriodInput(e.target.value)} required /></label>
      <button className="primary-btn" type="submit" disabled={settingsSaving}>{settingsSaving ? "Saving…" : "Save period"}</button>
    </form>}
  </div>;
}

function AdminPanel() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "staff" as "admin" | "staff" });
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetch("/api/users").then((r) => r.json()).then((data) => {
      setUsers(data.users || []);
      setLoading(false);
    });
  }, []);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCreating(true);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error || "Could not create user");
      return;
    }
    setUsers((u) => (u ? [...u, data.user] : [data.user]));
    setForm({ name: "", email: "", password: "", role: "staff" });
  }

  async function removeUser(id: number) {
    if (!confirm("Remove this user's access?")) return;
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    if (res.ok) setUsers((u) => (u ? u.filter((x) => x.id !== id) : u));
  }

  async function changeRole(id: number, role: "admin" | "staff") {
    const res = await fetch(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      const data = await res.json();
      setUsers((u) => (u ? u.map((x) => (x.id === id ? data.user : x)) : u));
    }
  }

  return (
    <div className="admin-wrap">
      <div className="data-card">
        <div className="data-head"><strong>Staff accounts</strong></div>
        {loading ? <div className="report-empty">Loading…</div> : (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {(users || []).map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <select value={u.role} onChange={(e) => changeRole(u.id, e.target.value as "admin" | "staff")}>
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td><button className="remove" onClick={() => removeUser(u.id)}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="data-card">
        <div className="data-head"><strong>Add a new user</strong></div>
        <form className="admin-form" onSubmit={createUser}>
          <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label>Temporary password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={6} required /></label>
          <label>Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "admin" | "staff" })}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          {error && <p className="auth-error">{error}</p>}
          <button className="primary-btn" type="submit" disabled={creating}>{creating ? "Creating…" : "Create user"}</button>
        </form>
      </div>
    </div>
  );
}
