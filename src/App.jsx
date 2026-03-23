import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Search,
  Upload,
  Download,
  Plus,
  LogIn,
  LogOut,
  Users,
  ClipboardList,
  Armchair,
  UtensilsCrossed,
  Trash2,
} from "lucide-react";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const defaultEventId = import.meta.env.VITE_DEFAULT_EVENT_ID || "";

const DEFAULT_TABLE_COUNT = 20;
const DEFAULT_SEATS_PER_TABLE = 10;
const PURCHASE_TYPES = [
  "Extra Bingo Cards",
  "Special Round Cards",
  "Raffle Tickets",
  "Drink Tickets",
  "Dessert Add-On",
];
const FOOD_OPTIONS = [
  "Standard",
  "Vegetarian",
  "Vegan",
  "Gluten-Free",
  "Dairy-Free",
  "Other",
  "Unknown",
];

const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

function emptyAttendee() {
  return {
    id: crypto.randomUUID(),
    name: "",
    email: "",
    phone: "",
    ticketCount: 1,
    checkedIn: false,
    foodPreference: "Unknown",
    foodNotes: "",
    seatingPreference: "",
    tableAssignment: "",
    accessibility: "",
    notes: "",
    purchases: [],
  };
}

function mapDbAttendee(row) {
  return {
    id: row.id,
    name: row.name || "",
    email: row.email || "",
    phone: row.phone || "",
    ticketCount: row.ticket_count ?? 1,
    checkedIn: !!row.checked_in,
    foodPreference: row.food_preference || "Unknown",
    foodNotes: row.food_notes || "",
    seatingPreference: row.seating_preference || "",
    tableAssignment: row.table_assignment || "",
    accessibility: row.accessibility || "",
    notes: row.notes || "",
    purchases: (row.purchases || []).map((p) => ({
      id: p.id,
      type: p.type,
      quantity: p.quantity,
      note: p.note || "",
    })),
  };
}

function toDbAttendee(attendee, eventId) {
  return {
    id: attendee.id,
    event_id: eventId,
    name: attendee.name || null,
    email: attendee.email || null,
    phone: attendee.phone || null,
    ticket_count: Number(attendee.ticketCount || 1),
    checked_in: !!attendee.checkedIn,
    food_preference: attendee.foodPreference || "Unknown",
    food_notes: attendee.foodNotes || "",
    seating_preference: attendee.seatingPreference || "",
    table_assignment: attendee.tableAssignment || "",
    accessibility: attendee.accessibility || "",
    notes: attendee.notes || "",
  };
}

function parseCSV(text) {
  const rows = [];
  let current = [];
  let value = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      current.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      current.push(value);
      if (current.some((cell) => String(cell).trim() !== "")) rows.push(current);
      current = [];
      value = "";
    } else {
      value += char;
    }
  }

  if (value.length > 0 || current.length > 0) {
    current.push(value);
    if (current.some((cell) => String(cell).trim() !== "")) rows.push(current);
  }

  if (!rows.length) return [];

  const headers = rows[0].map((h) => normalizeHeader(h));
  return rows.slice(1).map((row) => {
    const attendee = emptyAttendee();
    headers.forEach((header, idx) => {
      attendee[header] = row[idx] ?? attendee[header] ?? "";
    });

    attendee.name = attendee.name || [attendee.first_name, attendee.last_name].filter(Boolean).join(" ").trim();
    attendee.ticketCount = Number(attendee.ticketCount || 1) || 1;
    attendee.checkedIn = ["true", "yes"].includes(String(attendee.checkedIn || "").toLowerCase());
    attendee.foodPreference = attendee.foodPreference || "Unknown";
    attendee.foodNotes = attendee.foodNotes || "";
    attendee.seatingPreference = attendee.seatingPreference || "";
    attendee.tableAssignment = attendee.tableAssignment || "";
    attendee.accessibility = attendee.accessibility || "";
    attendee.notes = attendee.notes || "";
    attendee.purchases = [];
    return attendee;
  });
}

function normalizeHeader(header) {
  const h = String(header || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const aliases = {
    full_name: "name",
    attendee_name: "name",
    email_address: "email",
    phone_number: "phone",
    mobile: "phone",
    dietary_preference: "foodPreference",
    meal_preference: "foodPreference",
    dietary_restrictions: "foodNotes",
    seat_with: "seatingPreference",
    seating_request: "seatingPreference",
    table: "tableAssignment",
    table_number: "tableAssignment",
    checked_in: "checkedIn",
    tickets: "ticketCount",
    guest_count: "ticketCount",
  };
  return aliases[h] || h;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function downloadCSV(filename, rows) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [eventId, setEventId] = useState(defaultEventId);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attendees, setAttendees] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");
  const [checkinSearch, setCheckinSearch] = useState("");
  const [tableCount, setTableCount] = useState(DEFAULT_TABLE_COUNT);
  const [seatsPerTable, setSeatsPerTable] = useState(DEFAULT_SEATS_PER_TABLE);
  const [activeTab, setActiveTab] = useState("attendees");
  const [dragOverTable, setDragOverTable] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session ?? null);
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !session || !eventId) {
      setAttendees([]);
      return;
    }
    refreshAttendees();
  }, [session, eventId]);

  async function refreshAttendees() {
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await supabase
        .from("attendees")
        .select("*, purchases(*)")
        .eq("event_id", eventId)
        .order("created_at", { ascending: true });

      if (loadError) throw loadError;
      const mapped = (data || []).map(mapDbAttendee);
      setAttendees(mapped);
      setSelectedId((current) => current || mapped[0]?.id || null);
    } catch (err) {
      setError(err.message || "Could not load attendees.");
    } finally {
      setLoading(false);
    }
  }

  async function signIn() {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      setMessage("Signed in.");
    } catch (err) {
      setError(err.message || "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setError("");
    setMessage("");
    await supabase.auth.signOut();
    setAttendees([]);
    setSelectedId(null);
    setMessage("Signed out.");
  }

  async function saveAttendee(attendee) {
    if (!eventId) {
      setError("Add an event ID first.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { error: saveError } = await supabase
        .from("attendees")
        .upsert(toDbAttendee(attendee, eventId));
      if (saveError) throw saveError;
      await refreshAttendees();
    } catch (err) {
      setError(err.message || "Could not save attendee.");
    } finally {
      setSaving(false);
    }
  }

  async function addAttendee() {
    const attendee = emptyAttendee();
    setAttendees((current) => [attendee, ...current]);
    setSelectedId(attendee.id);
    await saveAttendee(attendee);
  }

  async function updateAttendee(id, updates) {
    const attendee = attendees.find((a) => a.id === id);
    if (!attendee) return;
    const next = { ...attendee, ...updates };
    setAttendees((current) => current.map((a) => (a.id === id ? next : a)));
    await saveAttendee(next);
  }

  async function removeAttendee(id) {
    if (!confirm("Delete this attendee?")) return;
    const previous = attendees;
    setAttendees((current) => current.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
    setSaving(true);
    try {
      const { error: deleteError } = await supabase.from("attendees").delete().eq("id", id);
      if (deleteError) throw deleteError;
    } catch (err) {
      setAttendees(previous);
      setError(err.message || "Could not delete attendee.");
    } finally {
      setSaving(false);
    }
  }

  async function addPurchase(attendeeId, purchase) {
    setSaving(true);
    setError("");
    try {
      const { error: insertError } = await supabase.from("purchases").insert({
        attendee_id: attendeeId,
        type: purchase.type,
        quantity: Number(purchase.quantity || 1),
        note: purchase.note || "",
      });
      if (insertError) throw insertError;
      await refreshAttendees();
    } catch (err) {
      setError(err.message || "Could not save purchase.");
    } finally {
      setSaving(false);
    }
  }

  async function removePurchase(attendeeId, purchaseId) {
    setSaving(true);
    setError("");
    try {
      const { error: deleteError } = await supabase.from("purchases").delete().eq("id", purchaseId);
      if (deleteError) throw deleteError;
      setAttendees((current) =>
        current.map((a) =>
          a.id === attendeeId ? { ...a, purchases: (a.purchases || []).filter((p) => p.id !== purchaseId) } : a
        )
      );
    } catch (err) {
      setError(err.message || "Could not remove purchase.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadCSV(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!eventId) {
      setError("Add an event ID first.");
      return;
    }
    const text = await file.text();
    const parsed = parseCSV(text);
    setSaving(true);
    setError("");
    try {
      const payload = parsed.map((attendee) => toDbAttendee(attendee, eventId));
      const { error: insertError } = await supabase.from("attendees").insert(payload);
      if (insertError) throw insertError;
      await refreshAttendees();
      setMessage(`Imported ${parsed.length} attendees.`);
    } catch (err) {
      setError(err.message || "Could not import CSV.");
    } finally {
      setSaving(false);
      event.target.value = "";
    }
  }

  const filteredAttendees = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return attendees;
    return attendees.filter((a) =>
      [a.name, a.email, a.phone, a.foodPreference, a.foodNotes, a.seatingPreference, a.tableAssignment, a.notes]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [attendees, search]);

  const selectedAttendee = attendees.find((a) => a.id === selectedId) || null;

  const checkinMatches = useMemo(() => {
    const term = checkinSearch.trim().toLowerCase();
    if (!term) return attendees.slice(0, 20);
    return attendees
      .filter((a) => [a.name, a.email, a.phone].join(" ").toLowerCase().includes(term))
      .slice(0, 30);
  }, [attendees, checkinSearch]);

  const purchaseSummary = useMemo(() => {
    const counts = {};
    attendees.forEach((attendee) => {
      (attendee.purchases || []).forEach((p) => {
        counts[p.type] = (counts[p.type] || 0) + Number(p.quantity || 0);
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [attendees]);

  const foodSummary = useMemo(() => {
    const counts = {};
    attendees.forEach((a) => {
      const key = a.foodPreference || "Unknown";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [attendees]);

  const metrics = useMemo(() => {
    const checkedIn = attendees.filter((a) => a.checkedIn).length;
    const purchases = attendees.reduce(
      (sum, a) => sum + (a.purchases || []).reduce((purchaseSum, p) => purchaseSum + Number(p.quantity || 0), 0),
      0
    );
    const assigned = attendees.filter((a) => a.tableAssignment).length;
    return {
      total: attendees.length,
      checkedIn,
      purchases,
      assigned,
      foodTypes: foodSummary.length,
    };
  }, [attendees, foodSummary]);

  const tables = useMemo(() => {
    const list = Array.from({ length: Number(tableCount) || 0 }, (_, idx) => ({
      tableNumber: idx + 1,
      guests: attendees.filter((a) => String(a.tableAssignment).trim() === String(idx + 1)),
    }));
    return {
      assigned: list,
      unassigned: attendees.filter((a) => !a.tableAssignment),
    };
  }, [attendees, tableCount]);

  function exportAttendees() {
    const rows = attendees.map((a) => ({
      name: a.name,
      email: a.email,
      phone: a.phone,
      ticketCount: a.ticketCount,
      checkedIn: a.checkedIn ? "Yes" : "No",
      foodPreference: a.foodPreference,
      foodNotes: a.foodNotes,
      seatingPreference: a.seatingPreference,
      tableAssignment: a.tableAssignment,
      accessibility: a.accessibility,
      notes: a.notes,
      purchaseSummary: (a.purchases || []).map((p) => `${p.type} x${p.quantity}`).join("; "),
    }));
    downloadCSV("event-attendees-export.csv", rows);
  }

  function exportPurchases() {
    const rows = attendees.flatMap((a) =>
      (a.purchases || []).map((p) => ({
        attendeeName: a.name,
        attendeeEmail: a.email,
        attendeeTable: a.tableAssignment,
        type: p.type,
        quantity: p.quantity,
        note: p.note || "",
      }))
    );
    downloadCSV("event-purchases-export.csv", rows);
  }

  if (!supabase) {
    return (
      <div className="screen">
        <div className="card narrow">
          <h1>Missing environment variables</h1>
          <p>Add these to your local <code>.env.local</code> and in Vercel:</p>
          <pre className="pre">VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_DEFAULT_EVENT_ID=...</pre>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="screen">
        <div className="card narrow">
          <div className="titleRow">
            <h1>Sign in</h1>
            <LogIn size={20} />
          </div>
          <p className="muted">Use your Supabase user account. The app loads attendees for one event ID.</p>
          <div className="field">
            <label>Email</label>
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label>Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <label>Event ID</label>
            <input className="input" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Paste your event UUID" />
          </div>
          {error ? <div className="alert error">{error}</div> : null}
          {message ? <div className="alert success">{message}</div> : null}
          <button className="button" onClick={signIn} disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="hero">
        <div>
          <h1>Event Attendee Tracker</h1>
          <p className="muted">React + Supabase version. Saves across browsers and devices.</p>
          <p className="muted tiny">Event ID: {eventId || "Not set"}</p>
        </div>
        <div className="toolbar">
          <input className="input smallInput" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Event ID" />
          <input ref={fileInputRef} hidden type="file" accept=".csv,text/csv" onChange={uploadCSV} />
          <button className="button secondary" onClick={() => fileInputRef.current?.click()}><Upload size={16} /> Upload CSV</button>
          <button className="button secondary" onClick={addAttendee}><Plus size={16} /> Add Attendee</button>
          <button className="button secondary" onClick={exportAttendees}><Download size={16} /> Export Attendees</button>
          <button className="button secondary" onClick={exportPurchases}><Download size={16} /> Export Purchases</button>
          <button className="button secondary" onClick={signOut}><LogOut size={16} /> Sign out</button>
        </div>
      </header>

      {error ? <div className="alert error">{error}</div> : null}
      {message ? <div className="alert success">{message}</div> : null}
      {saving ? <div className="saving">Saving…</div> : null}

      <section className="metrics">
        <Metric label="Total Attendees" value={metrics.total} icon={<Users size={18} />} />
        <Metric label="Checked In" value={metrics.checkedIn} icon={<ClipboardList size={18} />} />
        <Metric label="Add-On Purchases" value={metrics.purchases} icon={<ClipboardList size={18} />} />
        <Metric label="Assigned Tables" value={metrics.assigned} icon={<Armchair size={18} />} />
        <Metric label="Food Options" value={metrics.foodTypes} icon={<UtensilsCrossed size={18} />} />
      </section>

      <nav className="tabs">
        {["attendees", "checkin", "seating", "summary", "setup"].map((tab) => (
          <button key={tab} className={`tab ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>
            {tab === "checkin" ? "Check-In" : tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </nav>

      {activeTab === "attendees" && (
        <section className="grid">
          <div className="card">
            <div className="cardHeader">
              <h2>Attendee list</h2>
              <div className="searchWrap">
                <Search size={16} />
                <input className="input search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search attendees" />
              </div>
            </div>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th><th>Food</th><th>Table</th><th>Check-In</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="4">Loading attendees…</td></tr>
                  ) : filteredAttendees.length ? filteredAttendees.map((attendee) => (
                    <tr
                      key={attendee.id}
                      className={selectedId === attendee.id ? "selected" : ""}
                      onClick={() => setSelectedId(attendee.id)}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", attendee.id)}
                    >
                      <td><strong>{attendee.name || "Unnamed attendee"}</strong><div className="muted tiny">{attendee.email || "No email"}</div></td>
                      <td>{attendee.foodPreference || "Unknown"}</td>
                      <td>{attendee.tableAssignment ? `Table ${attendee.tableAssignment}` : "Unassigned"}</td>
                      <td>{attendee.checkedIn ? "Yes" : "No"}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="4">No attendees yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>Attendee details</h2>
            {selectedAttendee ? (
              <AttendeeEditor
                attendee={selectedAttendee}
                onUpdate={updateAttendee}
                onAddPurchase={addPurchase}
                onRemovePurchase={removePurchase}
                onRemoveAttendee={removeAttendee}
                tableCount={tableCount}
              />
            ) : (
              <div className="empty">Select an attendee to edit their record.</div>
            )}
          </div>
        </section>
      )}

      {activeTab === "checkin" && (
        <section className="card">
          <div className="cardHeader">
            <h2>Fast check-in</h2>
            <div className="searchWrap">
              <Search size={16} />
              <input className="input search" value={checkinSearch} onChange={(e) => setCheckinSearch(e.target.value)} placeholder="Search by name, email, or phone" />
            </div>
          </div>
          <div className="cards">
            {checkinMatches.length ? checkinMatches.map((attendee) => (
              <div className="miniCard" key={attendee.id}>
                <div className="miniTop">
                  <div>
                    <strong>{attendee.name || "Unnamed attendee"}</strong>
                    <div className="muted tiny">{attendee.email || attendee.phone || "No contact info"}</div>
                    <div className="muted tiny">{attendee.tableAssignment ? `Table ${attendee.tableAssignment}` : "Unassigned"}</div>
                  </div>
                  <span className={`pill ${attendee.checkedIn ? "green" : ""}`}>{attendee.checkedIn ? "Checked In" : "Not Checked In"}</span>
                </div>
                <div className="row">
                  <button className="button" onClick={() => updateAttendee(attendee.id, { checkedIn: !attendee.checkedIn })}>
                    {attendee.checkedIn ? "Undo" : "Check In"}
                  </button>
                  <button className="button secondary" onClick={() => { setSelectedId(attendee.id); setActiveTab("attendees"); }}>
                    Open Record
                  </button>
                </div>
              </div>
            )) : <div className="empty">No attendees matched that search.</div>}
          </div>
        </section>
      )}

      {activeTab === "seating" && (
        <section className="card">
          <div className="cardHeader">
            <h2>Table seating</h2>
            <div className="row">
              <div className="field compact">
                <label>Tables</label>
                <input className="input" type="number" min="1" value={tableCount} onChange={(e) => setTableCount(Number(e.target.value || 1))} />
              </div>
              <div className="field compact">
                <label>Seats/Table</label>
                <input className="input" type="number" min="1" value={seatsPerTable} onChange={(e) => setSeatsPerTable(Number(e.target.value || 1))} />
              </div>
            </div>
          </div>

          <div className="tableGrid">
            {tables.assigned.map((table) => (
              <div
                key={table.tableNumber}
                className={`tableCard ${dragOverTable === table.tableNumber ? "dragOver" : ""}`}
                onDragOver={(event) => { event.preventDefault(); setDragOverTable(table.tableNumber); }}
                onDragLeave={() => setDragOverTable((current) => current === table.tableNumber ? null : current)}
                onDrop={(event) => {
                  event.preventDefault();
                  const attendeeId = event.dataTransfer.getData("text/plain");
                  if (attendeeId) updateAttendee(attendeeId, { tableAssignment: String(table.tableNumber) });
                  setDragOverTable(null);
                }}
              >
                <div className="cardHeader">
                  <h3>Table {table.tableNumber}</h3>
                  <span className="pill">{table.guests.length}/{seatsPerTable}</span>
                </div>
                <div className="stack">
                  {table.guests.length ? table.guests.map((guest) => (
                    <div
                      key={guest.id}
                      className="seatCard"
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", guest.id)}
                      onClick={() => { setSelectedId(guest.id); setActiveTab("attendees"); }}
                    >
                      <strong>{guest.name || "Unnamed attendee"}</strong>
                      <div className="muted tiny">{guest.seatingPreference || guest.foodPreference || "No notes"}</div>
                      <div className="row">
                        <select className="input select" value={String(guest.tableAssignment || "")} onChange={(e) => updateAttendee(guest.id, { tableAssignment: e.target.value })}>
                          {Array.from({ length: Number(tableCount) || 0 }, (_, idx) => String(idx + 1)).map((n) => (
                            <option key={n} value={n}>Table {n}</option>
                          ))}
                        </select>
                        <button className="button secondary" onClick={(e) => { e.stopPropagation(); updateAttendee(guest.id, { tableAssignment: "" }); }}>Unassign</button>
                      </div>
                    </div>
                  )) : <div className="empty small">No one assigned yet.</div>}
                </div>
              </div>
            ))}
          </div>

          <div className="unassigned">
            <h3>Unassigned attendees</h3>
            <div className="chips">
              {tables.unassigned.length ? tables.unassigned.map((attendee) => (
                <span
                  key={attendee.id}
                  className="chip"
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", attendee.id)}
                  onClick={() => { setSelectedId(attendee.id); setActiveTab("attendees"); }}
                >
                  {attendee.name || "Unnamed attendee"}
                </span>
              )) : <div className="empty small">Everyone has a table assignment.</div>}
            </div>
          </div>
        </section>
      )}

      {activeTab === "summary" && (
        <section className="summary">
          <div className="card">
            <h2>Purchase totals</h2>
            <div className="stack">
              {purchaseSummary.length ? purchaseSummary.map(([label, count]) => (
                <div className="summaryRow" key={label}><span>{label}</span><span className="pill">{count}</span></div>
              )) : <div className="empty">No add-on purchases recorded yet.</div>}
            </div>
          </div>
          <div className="card">
            <h2>Food preference counts</h2>
            <div className="stack">
              {foodSummary.length ? foodSummary.map(([label, count]) => (
                <div className="summaryRow" key={label}><span>{label}</span><span className="pill">{count}</span></div>
              )) : <div className="empty">No food preferences tracked yet.</div>}
            </div>
          </div>
        </section>
      )}

      {activeTab === "setup" && (
        <section className="card">
          <h2>Setup reminders</h2>
          <ul className="list">
            <li>Add <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and <code>VITE_DEFAULT_EVENT_ID</code> to your local <code>.env.local</code>.</li>
            <li>Add the same three variables in Vercel.</li>
            <li>Create the Supabase tables and policies before testing the live site.</li>
            <li>Use the main Vercel domain, not a direct asset file URL.</li>
          </ul>
        </section>
      )}
    </div>
  );
}

function Metric({ label, value, icon }) {
  return (
    <div className="metric">
      <div>
        <div className="muted tiny">{label}</div>
        <div className="metricValue">{value}</div>
      </div>
      <div className="metricIcon">{icon}</div>
    </div>
  );
}

function AttendeeEditor({ attendee, onUpdate, onAddPurchase, onRemovePurchase, onRemoveAttendee, tableCount }) {
  const [formData, setFormData] = useState(attendee);
  const [purchaseType, setPurchaseType] = useState(PURCHASE_TYPES[0]);
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [purchaseNote, setPurchaseNote] = useState("");

  useEffect(() => {
    setFormData(attendee);
  }, [attendee]);

  function updateForm(field, value) {
    setFormData((current) => ({ ...current, [field]: value }));
  }

  function saveField(field) {
    onUpdate(attendee.id, { [field]: formData[field] });
  }

  return (
    <div className="stack">
      <div className="formGrid">
        <Field label="Name">
          <input className="input" value={formData.name || ""} onChange={(e) => updateForm("name", e.target.value)} onBlur={() => saveField("name")} />
        </Field>
        <Field label="Email">
          <input className="input" value={formData.email || ""} onChange={(e) => updateForm("email", e.target.value)} onBlur={() => saveField("email")} />
        </Field>
        <Field label="Phone">
          <input className="input" value={formData.phone || ""} onChange={(e) => updateForm("phone", e.target.value)} onBlur={() => saveField("phone")} />
        </Field>
        <Field label="Tickets">
          <input className="input" type="number" min="1" value={formData.ticketCount || 1} onChange={(e) => updateForm("ticketCount", Number(e.target.value || 1))} onBlur={() => saveField("ticketCount")} />
        </Field>
      </div>

      <label className="checkboxRow">
        <input type="checkbox" checked={!!formData.checkedIn} onChange={(e) => { updateForm("checkedIn", e.target.checked); onUpdate(attendee.id, { checkedIn: e.target.checked }); }} />
        <span>Checked in</span>
      </label>

      <div className="formGrid">
        <Field label="Food preference">
          <select className="input select" value={formData.foodPreference || "Unknown"} onChange={(e) => { updateForm("foodPreference", e.target.value); onUpdate(attendee.id, { foodPreference: e.target.value }); }}>
            {FOOD_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </Field>
        <Field label="Food notes">
          <input className="input" value={formData.foodNotes || ""} onChange={(e) => updateForm("foodNotes", e.target.value)} onBlur={() => saveField("foodNotes")} />
        </Field>
        <Field label="Seating request">
          <input className="input" value={formData.seatingPreference || ""} onChange={(e) => updateForm("seatingPreference", e.target.value)} onBlur={() => saveField("seatingPreference")} />
        </Field>
        <Field label="Table assignment">
          <select className="input select" value={String(formData.tableAssignment || "")} onChange={(e) => { updateForm("tableAssignment", e.target.value); onUpdate(attendee.id, { tableAssignment: e.target.value }); }}>
            <option value="">Unassigned</option>
            {Array.from({ length: Number(tableCount) || 0 }, (_, idx) => String(idx + 1)).map((n) => <option key={n} value={n}>Table {n}</option>)}
          </select>
        </Field>
      </div>

      <Field label="Accessibility needs">
        <input className="input" value={formData.accessibility || ""} onChange={(e) => updateForm("accessibility", e.target.value)} onBlur={() => saveField("accessibility")} />
      </Field>

      <Field label="Internal notes">
        <textarea className="input textarea" value={formData.notes || ""} onChange={(e) => updateForm("notes", e.target.value)} onBlur={() => saveField("notes")} />
      </Field>

      <div className="purchaseBox">
        <div className="cardHeader">
          <h3>Additional purchases</h3>
          <span className="pill">{(attendee.purchases || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0)} total</span>
        </div>
        <div className="purchaseRow">
          <select className="input select" value={purchaseType} onChange={(e) => setPurchaseType(e.target.value)}>
            {PURCHASE_TYPES.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <input className="input" type="number" min="1" value={purchaseQty} onChange={(e) => setPurchaseQty(Number(e.target.value || 1))} />
          <input className="input" value={purchaseNote} placeholder="Optional note" onChange={(e) => setPurchaseNote(e.target.value)} />
          <button className="button" onClick={() => { onAddPurchase(attendee.id, { type: purchaseType, quantity: purchaseQty, note: purchaseNote }); setPurchaseQty(1); setPurchaseNote(""); }}>Add</button>
        </div>
        <div className="stack">
          {(attendee.purchases || []).length ? attendee.purchases.map((purchase) => (
            <div key={purchase.id} className="summaryRow">
              <div>
                <strong>{purchase.type} x{purchase.quantity}</strong>
                {purchase.note ? <div className="muted tiny">{purchase.note}</div> : null}
              </div>
              <button className="button secondary" onClick={() => onRemovePurchase(attendee.id, purchase.id)}><Trash2 size={14} /> Remove</button>
            </div>
          )) : <div className="empty small">No purchases recorded.</div>}
        </div>
      </div>

      <div className="row spread">
        <button className="button secondary" onClick={() => onRemoveAttendee(attendee.id)}>Delete attendee</button>
        <div className="muted tiny">Fields save when you leave them. Purchases save immediately.</div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}
