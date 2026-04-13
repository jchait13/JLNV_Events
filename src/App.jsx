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
];
const PURCHASE_PRICES = {
  "Raffle Tickets (1)": 5,
  "Raffle Tickets (5)": 15,
  "Raffle Tickets (10)": 30,
  "Drink Tickets (1)": 9,
  "Extra Bingo Card": 10,
  "Special Round Card": 15,
};
const FOOD_OPTIONS = [
  "Standard",
  "Vegetarian",
  "Vegan",
  "Gluten-Free",
  "Dairy-Free",
  "Other",
  "Unknown",
];
const MEMBERSHIP_OPTIONS = [
  "Active",
  "Sustainer",
  "New Member",
  "Prospective",
  "Different League",
  "Not a Member",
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
    groupName: "",
    guestNames: "",
    guestFoodPreferences: "",
    guestFoodNotes: "",
    membershipStatus: "",
    purchasesQuantities: {
        "Extra Bingo Cards": 0,
        "Special Round Cards": 0,
        "Raffle Tickets": 0,
        "Drink Tickets": 0,
    },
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
    groupName: row.group_name || "",
    guestNames: row.guest_names || "",
    guestFoodPreferences: row.guest_food_preferences || "",
    guestFoodNotes: row.guest_food_notes || "",
    membershipStatus: row.membership_status || "",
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
    group_name: attendee.groupName || "",
    guest_names: attendee.guestNames || "",
    guest_food_preferences: attendee.guestFoodPreferences || "",
    guest_food_notes: attendee.guestFoodNotes || "",
    membership_status: attendee.membershipStatus || "",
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
    attendee.groupName = attendee.groupName || "";
    attendee.guestNames = attendee.guestNames || "";
    attendee.guestFoodPreferences = attendee.guestFoodPreferences || "";
    attendee.guestFoodNotes = attendee.guestFoodNotes || "";
    attendee.purchases = [];
    attendee.membershipStatus = normalizeMembershipStatus(attendee.membershipStatus || "");
    attendee.purchaseQuantities = {
      "Extra Bingo Cards": Number(attendee.extraBingoCards || 0) || 0,
      "Special Round Cards": Number(attendee.specialRoundCards || 0) || 0,
      "Raffle Tickets": Number(attendee.raffleTickets || 0) || 0,
      "Drink Tickets": Number(attendee.drinkTickets || 0) || 0,
      "Dessert Add-On": Number(attendee.dessertAddOn || 0) || 0,
};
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

    ticket_count: "ticketCount",
    tickets: "ticketCount",
    guest_count: "ticketCount",
    
    checked_in: "checkedIn",

    dietary_preference: "foodPreference",
    meal_preference: "foodPreference",
    food_preference: "foodPreference",
    
    dietary_restrictions: "foodNotes",
    food_notes: "foodNotes",
    
    seat_with: "seatingPreference",
    seating_request: "seatingPreference",
    seating_preference: "seatingPreference",
    
    table: "tableAssignment",
    table_number: "tableAssignment",
    table_assignment: "tableAssignment",
    
    group_name: "groupName",
    guest_names: "guestNames",
    guest_food_preferences: "guestFoodPreferences",
    guest_food_notes: "guestFoodNotes",
  
    notes_internal: "notes",
    notes: "notes",

    membership_status: "membershipStatus",
    membershipstatus: "membershipStatus",
    membership: "membershipStatus",
    members_status: "membershipStatus",
    member_status: "membershipStatus",

    acessibility: "accessibility",

    extra_bingo_cards: "extraBingoCards",
    special_round_cards: "specialRoundCards",
    raffle_tickets: "raffleTickets",
    drink_tickets: "drinkTickets",
    dessert_add_on: "dessertAddOn",
    dessert_addon: "dessertAddOn",
  };
  return aliases[h] || h;
}

function normalizeMembershipStatus(value) {
  if (!value) return "";

  const cleaned = String(value).trim().toLowerCase();

  const map = {
    active: "Active",
    sustainer: "Sustainer",
    "new member": "New Member",
    new_member: "New Member",
    prospective: "Prospective",
    "different league": "Different League",
    different_league: "Different League",
    "not a member": "Not a Member",
    not_a_member: "Not a Member",
  };

  return map[cleaned] || value;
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
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(defaultEventId);
  const [view,setView] = useState("dashboard");
  const [eventSummaries, setEventSummaries] = useState([]);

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
 
  async function updateEventTableSettings(nextTableCount, nextSeatsPerTable) {
  if (!selectedEventId) return;

  const { error } = await supabase
    .from("events")
    .update({
      table_count: nextTableCount,
      seats_per_table: nextSeatsPerTable,
    })
    .eq("id", selectedEventId);

  if (error) {
    setError(error.message || "Could not save table settings.");
    return;
  }

  setEvents((current) =>
    current.map((event) =>
      event.id === selectedEventId
        ? {
            ...event,
            table_count: nextTableCount,
            seats_per_table: nextSeatsPerTable,
          }
        : event
    )
  );
}
  useEffect(() => {
    console.log("Events:", events);
    console.log("Selected Event ID:", selectedEventId);

    if (!selectedEventId || !events.length) return;

    const selectedEvent = events.find((e) => e.id === selectedEventId);
    if (!selectedEvent) return;

    setTableCount(selectedEvent.table_count || DEFAULT_TABLE_COUNT);
    setSeatsPerTable(selectedEvent.seats_per_table || DEFAULT_SEATS_PER_TABLE);
  }, [selectedEventId, events]);

  useEffect(() => {
    if (!session) return;
    loadEventSummaries();
  }, [session]);

  useEffect(() => {
    if (!supabase || !session || !selectedEventId) {
      setAttendees([]);
      return;
    }
    refreshAttendees();
  }, [session, selectedEventId]);

  async function loadEventSummaries() {
  const { data: eventsData, error: eventsError } = await supabase
    .from("events")
    .select("*")
    .order("created_at", { ascending: true });

  if (eventsError) {
    setError(eventsError.message || "Could not load events.");
    return;
  }

  const summaries = await Promise.all(
    (eventsData || []).map(async (event) => {
      const { data: attendeesData, error: attendeesError } = await supabase
        .from("attendees")
        .select("id, checked_in")
        .eq("event_id", event.id);

      if (attendeesError) {
        return {
          ...event,
          totalAttendees: 0,
          checkedIn: 0,
          revenue: 0,
        };
      }
      const attendeeIds = attendeesData.map((a) => a.id);

      let revenue = 0;

      if (attendeeIds.length) {
        const { data: purchasesData, error: purchasesError } = await supabase
          .from("purchases")
          .select("type, quantity, attendee_id")
          .in("attendee_id", attendeeIds);

        if (!purchasesError && purchasesData) {
          revenue = purchasesData.reduce((sum, purchase) => {
            const unitPrice = PURCHASE_PRICES[purchase.type] || 0;
            return sum + unitPrice * Number(purchase.quantity || 0);
          }, 0);
        }
      }

      return {
        ...event,
        totalAttendees: attendeesData.length,
        checkedIn: attendeesData.filter((a) => a.checked_in).length,
        revenue,
      };
    })
  );

  setEvents(eventsData || []);
  setEventSummaries(summaries);
}
  async function importPurchasesForAttendee(attendeeId, purchaseQuantities) {
  if (!purchaseQuantities) return;

  const purchasesToInsert = Object.entries(purchaseQuantities)
    .filter(([, quantity]) => Number(quantity || 0) > 0)
    .map(([type, quantity]) => ({
      attendee_id: attendeeId,
      type,
      quantity: Number(quantity || 0),
      note: "Imported from CSV",
    }));

  if (!purchasesToInsert.length) return;

  const { error } = await supabase.from("purchases").insert(purchasesToInsert);
  if (error) throw error;
}
  async function refreshAttendees() {
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await supabase
        .from("attendees")
        .select("*, purchases(*)")
        .eq("event_id", selectedEventId)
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
  async function loadEvents() {
    const {data,error} = await supabase
      .from("events")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      setError(error.message||"Could not load events.");
      return;
    }
    setEvents(data || []);
  }
  async function createEvent() {
  const name = prompt("Event name?");
  if (!name) return;

  const { data, error } = await supabase
    .from("events")
    .insert({ name })
    .select()
    .single();

  if (error) {
    setError(error.message || "Could not create event.");
    return;
  }

  setEvents((prev) => [...prev, data]);
  setSelectedEventId(data.id);
  setView("tracker");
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
    if (!selectedEventId) {
      setError("Select an event first.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { error: saveError } = await supabase
        .from("attendees")
        .upsert(toDbAttendee(attendee, selectedEventId));
      if (saveError) throw saveError;
      await refreshAttendees();
    } catch (err) {
      setError(err.message || "Could not save attendee.");
    } finally {
      setSaving(false);
    }
  }

async function convertGuestsToAttendees(attendee) {
  if (!attendee?.guestNames) return;

  const confirmed = window.confirm("Convert guest names into individual attendees?");
  if (!confirmed) return;

  const rawNames = attendee.guestNames
    .split(/[,;\n]/)
    .map((n) => n.trim());

  const names = rawNames.filter((n) => n.length > 0);
  const blankCount = rawNames.length - names.length;

  if (!names.length) {
    setMessage("No valid guest names found.");
    return;
  }

  const existingNames = new Set(
    attendees.map((a) => (a.name || "").toLowerCase().trim())
  );

  function parseGuestLines(text) {
    const map = new Map();
    if (!text || typeof text !== "string") return map;

    text
      .split(/\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => {
        const parts = line.split("-");
        if (parts.length < 2) return;

        const guestName = parts[0].trim().toLowerCase();
        const value = parts.slice(1).join("-").trim();

        if (guestName && value) {
          map.set(guestName, value);
        }
      });

    return map;
  }

  const guestPreferenceMap = parseGuestLines(attendee.guestFoodPreferences);
  const guestNotesMap = parseGuestLines(attendee.guestFoodNotes);

  let duplicateCount = 0;

  const newAttendees = names
    .filter((name) => {
      const normalized = name.toLowerCase().trim();
      const isDuplicate = existingNames.has(normalized);

      if (isDuplicate) duplicateCount += 1;
      return !isDuplicate;
    })
    .map((name) => {
      const normalized = name.toLowerCase().trim();

      return {
        id: crypto.randomUUID(),
        name,
        email: "",
        phone: "",
        ticketCount: 1,
        checkedIn: false,
        foodPreference: guestPreferenceMap.get(normalized) || "Unknown",
        foodNotes: guestNotesMap.get(normalized) || "",
        seatingPreference: "",
        tableAssignment: attendee.tableAssignment || "",
        accessibility: "",
        notes: "",
        groupName: attendee.groupName || attendee.name || "",
        guestNames: "",
        guestFoodPreferences: "",
        guestFoodNotes: "",
        purchases: [],
      };
    });

  if (!newAttendees.length) {
    const parts = [];
    if (duplicateCount) parts.push(`${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"} skipped`);
    if (blankCount) parts.push(`${blankCount} blank entr${blankCount === 1 ? "y" : "ies"} skipped`);

    const summary = parts.length ? parts.join(". ") + "." : "No guests were added.";
    window.alert(summary);
    setMessage(parts.length ? parts.join(". ") + "." : "No guests were added.");
    return;
  }

  try {
    setSaving(true);
    setError("");
    setMessage("");

    for (const newAtt of newAttendees) {
      await supabase
        .from("attendees")
        .insert(toDbAttendee(newAtt, selectedEventId));
    }

    await updateAttendee(attendee.id, {
      guestNames: "",
      guestFoodPreferences: "",
      guestFoodNotes: "",
    });

    await refreshAttendees();

    const parts = [`${newAttendees.length} guest${newAttendees.length === 1 ? "" : "s"} added`];
    if (duplicateCount) parts.push(`${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"} skipped`);
    if (blankCount) parts.push(`${blankCount} blank entr${blankCount === 1 ? "y" : "ies"} skipped`);

    window.alert(parts.join(". ") + ".");
    setMessage(parts.join(". ") + ".");
  } catch (err) {
    setError(err.message || "Failed to convert guests.");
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

    let updatedAttendees = attendees.map((a) => 
      a.id === id ? next : a
    );

    const assigningTable = Object.prototype.hasOwnProperty.call(updates, "tableAssignment");
    const groupName = (next.groupName || "").trim();

    if (assigningTable && groupName) {
      updatedAttendees = updatedAttendees.map((a) => 
        a.id !== id && (a.groupName || "").trim() === groupName
          ? { ...a, tableAssignment: updates.tableAssignment }
          : a
      );
    }
    setAttendees(updatedAttendees);

    await saveAttendee(next);

    if (assigningTable && groupName) {
      const grouped = updatedAttendees.filter((a) => (a.groupName || "").trim() === groupName);
    
      for (const groupedAttendee of grouped) {
        await saveAttendee(groupedAttendee);
      }
    }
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

  if (!selectedEventId) {
    setError("Select an event first.");
    return;
  }

  const text = await file.text();
  const parsed = parseCSV(text);

  setSaving(true);
  setError("");
  setMessage("");

  try {
    const { data: existing, error: loadError } = await supabase
      .from("attendees")
      .select("*")
      .eq("event_id", selectedEventId);

    if (loadError) throw loadError;

    const existingMap = new Map(
      (existing || []).map((a) => [
        (a.name || "").toLowerCase().trim(),
        a,
      ])
    );

    const hasExistingMatches = parsed.some((attendee) => {
      const normalizedName = (attendee.name || "").toLowerCase().trim();
      return existingMap.has(normalizedName);
    });

    let importPurchasesForExisting = false;

    if (hasExistingMatches) {
      importPurchasesForExisting = window.confirm(
        "Some attendees already exist. Do you want to import purchases for existing attendees too?\n\nOK = yes\nCancel = no, update attendee details only"
      );
    }

    function isBlank(value) {
      return value === null || value === undefined || String(value).trim() === "";
    }

    function smartMergeAttendee(existingRecord, parsedAttendee) {
      const incoming = toDbAttendee(parsedAttendee, selectedEventId);

      return {
        ...existingRecord,
        id: existingRecord.id,
        event_id: selectedEventId,

        name: isBlank(incoming.name) ? existingRecord.name : incoming.name,
        email: isBlank(incoming.email) ? existingRecord.email : incoming.email,
        phone: isBlank(incoming.phone) ? existingRecord.phone : incoming.phone,

        ticket_count:
          incoming.ticket_count === null || incoming.ticket_count === undefined
            ? existingRecord.ticket_count
            : incoming.ticket_count,

        checked_in:
          typeof parsedAttendee.checkedIn === "boolean"
            ? incoming.checked_in
            : existingRecord.checked_in,

        food_preference: isBlank(incoming.food_preference)
          ? existingRecord.food_preference
          : incoming.food_preference,

        food_notes: isBlank(incoming.food_notes)
          ? existingRecord.food_notes
          : incoming.food_notes,

        seating_preference: isBlank(incoming.seating_preference)
          ? existingRecord.seating_preference
          : incoming.seating_preference,

        table_assignment: isBlank(incoming.table_assignment)
          ? existingRecord.table_assignment
          : incoming.table_assignment,

        accessibility: isBlank(incoming.accessibility)
          ? existingRecord.accessibility
          : incoming.accessibility,

        notes: isBlank(incoming.notes)
          ? existingRecord.notes
          : incoming.notes,

        group_name: isBlank(incoming.group_name)
          ? existingRecord.group_name
          : incoming.group_name,

        guest_names: isBlank(incoming.guest_names)
          ? existingRecord.guest_names
          : incoming.guest_names,

        guest_food_preferences: isBlank(incoming.guest_food_preferences)
          ? existingRecord.guest_food_preferences
          : incoming.guest_food_preferences,

        guest_food_notes: isBlank(incoming.guest_food_notes)
          ? existingRecord.guest_food_notes
          : incoming.guest_food_notes,

        membership_status: isBlank(incoming.membership_status)
          ? existingRecord.membership_status
          : incoming.membership_status,
      };
    }

    let addedCount = 0;
    let updatedCount = 0;
    let purchasesImportedForNew = 0;
    let purchasesImportedForExisting = 0;
    let purchasesSkippedForExisting = 0;

    for (const attendee of parsed) {
      const normalizedName = (attendee.name || "").toLowerCase().trim();
      if (!normalizedName) continue;

      const existingRecord = existingMap.get(normalizedName);

      let attendeeId = null;

      if (existingRecord) {
        const merged = smartMergeAttendee(existingRecord, attendee);

        const { data: updatedRow, error: updateError } = await supabase
          .from("attendees")
          .upsert(merged)
          .select()
          .single();

        if (updateError) throw updateError;

        attendeeId = updatedRow.id;
        updatedCount += 1;

        if (importPurchasesForExisting) {
          await importPurchasesForAttendee(attendeeId, attendee.purchaseQuantities);
          purchasesImportedForExisting += 1;
        } else {
          const hasPurchases =
            attendee.purchaseQuantities &&
            Object.values(attendee.purchaseQuantities).some((qty) => Number(qty || 0) > 0);

          if (hasPurchases) {
            purchasesSkippedForExisting += 1;
          }
        }
      } else {
        const dbAttendee = toDbAttendee(attendee, selectedEventId);

        const { data: insertedRow, error: insertError } = await supabase
          .from("attendees")
          .insert(dbAttendee)
          .select()
          .single();

        if (insertError) throw insertError;

        attendeeId = insertedRow.id;
        addedCount += 1;

        await importPurchasesForAttendee(attendeeId, attendee.purchaseQuantities);
        purchasesImportedForNew += 1;
      }
    }

    await refreshAttendees();
    await loadEventSummaries?.();

    const parts = [];
    if (addedCount) parts.push(`${addedCount} attendee${addedCount === 1 ? "" : "s"} added`);
    if (updatedCount) parts.push(`${updatedCount} attendee${updatedCount === 1 ? "" : "s"} updated`);
    if (purchasesImportedForNew) parts.push(`purchases imported for ${purchasesImportedForNew} new attendee${purchasesImportedForNew === 1 ? "" : "s"}`);
    if (purchasesImportedForExisting) parts.push(`purchases imported for ${purchasesImportedForExisting} existing attendee${purchasesImportedForExisting === 1 ? "" : "s"}`);
    if (purchasesSkippedForExisting) parts.push(`purchases skipped for ${purchasesSkippedForExisting} existing attendee${purchasesSkippedForExisting === 1 ? "" : "s"}`);
    if (!parts.length) parts.push("No attendees imported");

    setMessage(parts.join(". ") + ".");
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
      //main attendee's food preference
      const key = a.foodPreference || "Unknown";
      counts[key] = (counts[key] || 0) + 1;
      
      //guest food preferences from text field
      if (a.guestFoodPreferences) {
        const entries = a.guestFoodPreferences
          .split(/[,;\n]/) //split by comma, semicolon, or newline
          .map((s) => s.trim())
          .filter(Boolean);
        
          entries.forEach((entry) => {//extract just food prefernece part
          const parts = entry.split("-");
          const pref = parts.length > 1
          ? parts[1].trim()
          : entry.trim();

          if (pref) {
            counts[pref] = (counts[pref] || 0) + 1;
          }
        });
      }
    });

    return Object.entries(counts);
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
      membershipStatus: a.membershipStatus,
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
        <p className="muted">Use your Supabase user account.</p>

        <div className="field">
          <label>Email</label>
          <input
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Password</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error ? <div className="alert error">{error}</div> : null}
        {message ? <div className="alert success">{message}</div> : null}

        <button className="button" onClick={signIn} disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </div>
    </div>
  );
}

return view === "dashboard" ? (
  <div className="page">
    <div className="stack">
      <header className="hero heroRefined">
        <div className="heroLeft">
          <div className="brandKicker">JUNIOR LEAGUE OF NORTHERN VIRGINIA</div>
          <h1>Fundraising Event Dashboard</h1>
          <p className="heroSubtitle">
            View and manage all active events in one place.
          </p>
        </div>

        <div className="heroRight">
          <div className="toolbar toolbarRefined">
            <button className="button" onClick={createEvent}>
              <Plus size={16} /> New Event
            </button>
            <button className="button secondary" onClick={signOut}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <section className="tableGrid">
        {eventSummaries.length ? (
          eventSummaries.map((event) => (
            <div className="card" key={event.id}>
              <div className="stack">
                <div>
                  <h2>{event.name}</h2>
                  <div className="muted tiny">Created event</div>
                </div>

                <div className="summaryRow">
                  <span>Total Attendees</span>
                  <span className="pill">{event.totalAttendees}</span>
                </div>

                <div className="summaryRow">
                  <span>Checked In</span>
                  <span className="pill">{event.checkedIn}</span>
                </div>

                <div className="row">
                  <button
                    className="button"
                    onClick={() => {
                      setSelectedEventId(event.id);
                      setView("tracker");
                    }}
                  >
                    Open Event
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="empty">No events yet. Create your first event.</div>
        )}
      </section>
    </div>
  </div>
) : (
  <div className="page">
    <header className="hero">
      <div>
        <h1>JLNV Event Attendee Dashboard</h1>
        <p className="muted">React + Supabase version. Saves across browsers and devices.</p>
        <p className="muted tiny">Event ID: {selectedEventId || "Not set"}</p>
      </div>

      <div className="toolbar">
        <div className="eventIdBox">
          <label>Select Event</label>
          <select
            className="input"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            <option value="">Select event</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </select>
        </div>

        <input
          ref={fileInputRef}
          hidden
          type="file"
          accept=".csv,text/csv"
          onChange={uploadCSV}
        />

        <button className="button secondary" onClick={() => setView("dashboard")}>
          Back to Dashboard
        </button>
        <button className="button secondary" onClick={() => fileInputRef.current?.click()}>
          <Upload size={16} /> Upload CSV
        </button>
        <button className="button secondary" onClick={addAttendee}>
          <Plus size={16} /> Add Attendee
        </button>
        <button className="button secondary" onClick={exportAttendees}>
          <Download size={16} /> Export Attendees
        </button>
        <button className="button secondary" onClick={exportPurchases}>
          <Download size={16} /> Export Purchases
        </button>
        <button className="button secondary" onClick={signOut}>
          <LogOut size={16} /> Sign out
        </button>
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
        <button
          key={tab}
          className={`tab ${activeTab === tab ? "active" : ""}`}
          onClick={() => setActiveTab(tab)}
        >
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
              <input
                className="input search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search attendees"
              />
            </div>
          </div>

          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Food</th>
                  <th>Table</th>
                  <th>Check-In</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="4">Loading attendees…</td></tr>
                ) : filteredAttendees.length ? (
                  filteredAttendees.map((attendee) => (
                    <tr
                      key={attendee.id}
                      className={selectedId === attendee.id ? "selected" : ""}
                      onClick={() => setSelectedId(attendee.id)}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", attendee.id)}
                    >
                      <td>
                        <strong>{attendee.name || "Unnamed attendee"}</strong>
                        <div className="muted tiny">{attendee.email || "No email"}</div>
                      </td>
                      <td>{attendee.foodPreference || "Unknown"}</td>
                      <td>{attendee.tableAssignment ? `Table ${attendee.tableAssignment}` : "Unassigned"}</td>
                      <td>{attendee.checkedIn ? "Yes" : "No"}</td>
                    </tr>
                  ))
                ) : (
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
            <input
              className="input search"
              value={checkinSearch}
              onChange={(e) => setCheckinSearch(e.target.value)}
              placeholder="Search by name, email, or phone"
            />
          </div>
        </div>

        <div className="cards">
          {checkinMatches.length ? (
            checkinMatches.map((attendee) => (
              <div className="miniCard" key={attendee.id}>
                <div className="miniTop">
                  <div>
                    <strong>{attendee.name || "Unnamed attendee"}</strong>
                    <div className="muted tiny">{attendee.email || attendee.phone || "No contact info"}</div>
                    <div className="muted tiny">{attendee.tableAssignment ? `Table ${attendee.tableAssignment}` : "Unassigned"}</div>
                  </div>
                  <span className={`pill ${attendee.checkedIn ? "green" : ""}`}>
                    {attendee.checkedIn ? "Checked In" : "Not Checked In"}
                  </span>
                </div>

                <div className="row">
                  <button
                    className="button"
                    onClick={() => updateAttendee(attendee.id, { checkedIn: !attendee.checkedIn })}
                  >
                    {attendee.checkedIn ? "Undo" : "Check In"}
                  </button>
                  <button
                    className="button secondary"
                    onClick={() => {
                      setSelectedId(attendee.id);
                      setActiveTab("attendees");
                    }}
                  >
                    Open Record
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="empty">No attendees matched that search.</div>
          )}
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
              <input
                className="input"
                type="number"
                min="1"
                value={tableCount}
                onChange={async (e) => {
                  const value = Number(e.target.value || 0);
                  setTableCount(value);
                  await updateEventTableSettings(value, seatsPerTable);
                }}
              />
            </div>
            <div className="field compact">
              <label>Seats/Table</label>
              <input
                className="input"
                type="number"
                min="1"
                value={seatsPerTable}
                onChange={async (e) => {
                  const value = Number(e.target.value || 1);
                  setSeatsPerTable(value);
                  await updateEventTableSettings(tableCount, value);
                }}
              />
            </div>
          </div>
        </div>

        <div className="tableGrid">
          {tables.assigned.map((table) => (
            <div
              key={table.tableNumber}
              className={`tableCard ${dragOverTable === table.tableNumber ? "dragOver" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOverTable(table.tableNumber);
              }}
              onDragLeave={() =>
                setDragOverTable((current) =>
                  current === table.tableNumber ? null : current
                )
              }
              onDrop={(event) => {
                event.preventDefault();
                const attendeeId = event.dataTransfer.getData("text/plain");
                if (attendeeId) {
                  updateAttendee(attendeeId, { tableAssignment: String(table.tableNumber) });
                }
                setDragOverTable(null);
              }}
            >
              <div className="cardHeader">
                <h3>Table {table.tableNumber}</h3>
                <span className="pill">{table.guests.length}/{seatsPerTable}</span>
              </div>

              <div className="stack">
                {table.guests.length ? (
                  table.guests.map((guest) => (
                    <div
                      key={guest.id}
                      className="seatCard"
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", guest.id)}
                      onClick={() => {
                        setSelectedId(guest.id);
                        setActiveTab("attendees");
                      }}
                    >
                      <strong>{guest.name || "Unnamed attendee"}</strong>
                      <div className="muted tiny">
                        {guest.seatingPreference || guest.foodPreference || "No notes"}
                      </div>

                      <div className="row">
                        <select
                          className="input select"
                          value={String(guest.tableAssignment || "")}
                          onChange={(e) => updateAttendee(guest.id, { tableAssignment: e.target.value })}
                        >
                          {Array.from({ length: Number(tableCount) || 0 }, (_, idx) => String(idx + 1)).map((n) => (
                            <option key={n} value={n}>Table {n}</option>
                          ))}
                        </select>

                        <button
                          className="button secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateAttendee(guest.id, { tableAssignment: "" });
                          }}
                        >
                          Unassign
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty small">No one assigned yet.</div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="unassigned">
          <h3>Unassigned attendees</h3>
          <div className="chips">
            {tables.unassigned.length ? (
              tables.unassigned.map((attendee) => (
                <span
                  key={attendee.id}
                  className="chip"
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", attendee.id)}
                  onClick={() => {
                    setSelectedId(attendee.id);
                    setActiveTab("attendees");
                  }}
                >
                  {attendee.name || "Unnamed attendee"}
                </span>
              ))
            ) : (
              <div className="empty small">Everyone has a table assignment.</div>
            )}
          </div>
        </div>
      </section>
    )}

    {activeTab === "summary" && (
      <section className="summary">
        <div className="card">
          <h2>Purchase totals</h2>
          <div className="stack">
            {purchaseSummary.length ? (
              purchaseSummary.map(([label, count]) => (
                <div className="summaryRow" key={label}>
                  <span>{label}</span>
                  <span className="pill">{count}</span>
                </div>
              ))
            ) : (
              <div className="empty">No add-on purchases recorded yet.</div>
            )}
          </div>
        </div>

        <div className="card">
          <h2>Food preference counts</h2>
          <div className="stack">
            {foodSummary.length ? (
              foodSummary.map(([label, count]) => (
                <div className="summaryRow" key={label}>
                  <span>{label}</span>
                  <span className="pill">{count}</span>
                </div>
              ))
            ) : (
              <div className="empty">No food preferences tracked yet.</div>
            )}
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
        <Field label = "Membership Status">
          <select className="input select" 
          value={formData.membershipStatus || ""} 
          onChange={(e) => {
          updateForm("membershipStatus", e.target.value); 
          onUpdate(attendee.id, {membershipStatus: e.target.value});
          }}
          >
            <option value="">Select Status</option>
            {MEMBERSHIP_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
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

      <Field label = "Group name">
        <input className="input" value={formData.groupName || ""} onChange={(e) => updateForm("groupName", e.target.value)} onBlur={() => saveField("groupName")}placeholder="Example: Smith Party" />
      </Field>

      <Field label="Guest names">
        <textarea className="input textarea" value={formData.guestNames || ""} onChange={(e) => updateForm("guestNames", e.target.value)} onBlur={() => saveField("guestNames")} placeholder="List the names of all guests in this party, separated by commas." />
      </Field>

      <button
  className="button secondary"
  onClick={() => convertGuestsToAttendees(attendee)}
>
  Convert Guests to Attendees
</button>
      <Field label = "Guest food preferences">
        <textarea className="input textarea" value={formData.guestFoodPreferences || ""} onChange={(e) => updateForm("guestFoodPreferences", e.target.value)} onBlur={() => saveField("guestFoodPreferences")} placeholder="Example: Sarah - Vegetarian; Emily - Gluten-free" />
      </Field>

      <Field label = "Guest food notes">
        <textarea className="input textarea" value={formData.guestFoodNotes || ""} onChange={(e) => updateForm("guestFoodNotes", e.target.value)} onBlur={() => saveField("guestFoodNotes")} placeholder="Example: Sarah - Allergic to nuts; Emily - Prefers vegan options" />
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
}}
