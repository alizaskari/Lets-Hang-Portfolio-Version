const { useState, useEffect, useRef } = React;

//icons
const CalIcon    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
const PlusIcon   = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
const UserIcon   = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
const LogoutIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
const DotsIcon   = () => <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>;

//helpers
function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function formatTime(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
function toLocalISO(dateStr, timeStr) {
  return new Date(`${dateStr}T${timeStr}`).toISOString();
}
function toDateInput(isoStr) {
  if (!isoStr) return "";
  return new Date(isoStr).toISOString().slice(0, 10);
}
function toTimeInput(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  return d.toTimeString().slice(0, 5);
}

//create event modal
function CreateModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    title: "", date: "", startTime: "", endTime: "", guests: "", description: ""
  });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");

  function set(field, val) { setForm(f => ({ ...f, [field]: val })); }

  async function submit() {
    if (!form.title || !form.date || !form.startTime || !form.endTime) {
      setError("Please fill in title, date, start and end time.");
      return;
    }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/calendar/create", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          start: toLocalISO(form.date, form.startTime),
          end:   toLocalISO(form.date, form.endTime),
          guests: form.guests ? form.guests.split(",").map(e => e.trim()).filter(Boolean) : [],
        }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); setLoading(false); return; }
      onCreated(data);
      onClose();
    } catch (e) {
      setError(e.message); setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Plan a hangout</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label>Event name</label>
            <input value={form.title} onChange={e => set("title", e.target.value)} placeholder="e.g. Craft night!!!" />
          </div>
          <div className="field">
            <label>Date</label>
            <input type="date" value={form.date} onChange={e => set("date", e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Start time</label>
              <input type="time" value={form.startTime} onChange={e => set("startTime", e.target.value)} />
            </div>
            <div className="field">
              <label>End time</label>
              <input type="time" value={form.endTime} onChange={e => set("endTime", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Invite friends <span className="label-hint">(comma separated emails)</span></label>
            <input value={form.guests} onChange={e => set("guests", e.target.value)} placeholder="friend@gmail.com, another@gmail.com" />
          </div>
          <div className="field">
            <label>Description <span className="label-hint">(optional)</span></label>
            <textarea value={form.description} onChange={e => set("description", e.target.value)} placeholder="What's the plan?" rows={3} />
          </div>
          {error && <div className="modal-error">{error}</div>}
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={onClose}>Cancel</button>
          <button className="btn-create" onClick={submit} disabled={loading}>
            {loading ? "Creating…" : "Create event"}
          </button>
        </div>
      </div>
    </div>
  );
}

//manage event modal (edit + delete)
function ManageModal({ event, onClose, onUpdated, onDeleted }) {
  const start = event.start?.dateTime || event.start?.date;
  const end   = event.end?.dateTime   || event.end?.date;

  const [form, setForm] = useState({
    title:       event.summary || "",
    date:        toDateInput(start),
    startTime:   toTimeInput(start),
    endTime:     toTimeInput(end),
    description: event.description || "",
  });
  const [loading,    setLoading]    = useState(false);
  const [deleting,   setDeleting]   = useState(false);
  const [error,      setError]      = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  function set(field, val) { setForm(f => ({ ...f, [field]: val })); }

  async function save() {
    if (!form.title || !form.date || !form.startTime || !form.endTime) {
      setError("Please fill in all required fields.");
      return;
    }
    setLoading(true); setError("");
    try {
      const res = await fetch(`/api/calendar/update/${event.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title:       form.title,
          description: form.description,
          start:       toLocalISO(form.date, form.startTime),
          end:         toLocalISO(form.date, form.endTime),
        }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); setLoading(false); return; }
      onUpdated(data);
      onClose();
    } catch (e) {
      setError(e.message); setLoading(false);
    }
  }

  async function deleteEvent() {
    setDeleting(true); setError("");
    try {
      const res = await fetch(`/api/calendar/delete/${event.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) { setError("Failed to delete event."); setDeleting(false); return; }
      onDeleted(event.id);
      onClose();
    } catch (e) {
      setError(e.message); setDeleting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Manage event</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label>Event name</label>
            <input value={form.title} onChange={e => set("title", e.target.value)} />
          </div>
          <div className="field">
            <label>Date</label>
            <input type="date" value={form.date} onChange={e => set("date", e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Start time</label>
              <input type="time" value={form.startTime} onChange={e => set("startTime", e.target.value)} />
            </div>
            <div className="field">
              <label>End time</label>
              <input type="time" value={form.endTime} onChange={e => set("endTime", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Description <span className="label-hint">(optional)</span></label>
            <textarea value={form.description} onChange={e => set("description", e.target.value)} rows={3} />
          </div>
          {error && <div className="modal-error">{error}</div>}

          {confirmDel && (
            <div className="confirm-delete">
              <p>Are you sure you want to delete this event?</p>
              <div className="confirm-actions">
                <button className="btn-cancel" onClick={() => setConfirmDel(false)}>Cancel</button>
                <button className="btn-delete-confirm" onClick={deleteEvent} disabled={deleting}>
                  {deleting ? "Deleting…" : "Yes, delete"}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer manage-footer">
          <button className="btn-delete" onClick={() => setConfirmDel(true)}>Delete</button>
          <div style={{ display: "flex", gap: "8px" }}>
            <button className="btn-cancel" onClick={onClose}>Cancel</button>
            <button className="btn-create" onClick={save} disabled={loading}>
              {loading ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

//event card with three-dot menu
function EventCard({ event, onManage }) {
  const start    = event.start?.dateTime || event.start?.date;
  const end      = event.end?.dateTime   || event.end?.date;
  const isAllDay = !event.start?.dateTime;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="event-card">
      <div className="event-date-col">
        <div className="event-day">{formatDate(start)}</div>
        {isAllDay
          ? <div className="event-time">All day</div>
          : <div className="event-time">{formatTime(start)} – {formatTime(end)}</div>
        }
      </div>
      <div className="event-info">
        <div className="event-title">{event.summary || "(No title)"}</div>
        {event.attendees && event.attendees.length > 0 && (
          <div className="event-guests">
            {event.attendees.slice(0, 3).map(a => (
              <span key={a.email} className="guest-chip">{a.email}</span>
            ))}
            {event.attendees.length > 3 && (
              <span className="guest-chip">+{event.attendees.length - 3} more</span>
            )}
          </div>
        )}
      </div>

      {/* three-dot menu */}
      <div className="event-menu-wrap" ref={menuRef}>
        <button className="event-menu-btn" onClick={() => setMenuOpen(o => !o)}>
          <DotsIcon />
        </button>
        {menuOpen && (
          <div className="event-menu-dropdown">
            <button onClick={() => { setMenuOpen(false); onManage(event); }}>Edit / Delete</button>
          </div>
        )}
      </div>
    </div>
  );
}

//main dashboard
function Dashboard() {
  const [user,        setUser]        = useState(null);
  const [events,      setEvents]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [showCreate,  setShowCreate]  = useState(false);
  const [manageEvent, setManageEvent] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res  = await fetch("/api/me", { credentials: "include" });
        if (!res.ok) { window.location.href = "/"; return; }
        const data = await res.json();
        if (!data.loggedIn) { window.location.href = "/"; return; }
        setUser(data.user);
      } catch { window.location.href = "/"; return; }

      try {
        const res  = await fetch("/api/calendar/events", { credentials: "include" });
        const data = await res.json();
        setEvents(data.items || []);
      } catch (e) { console.error(e); }

      setLoading(false);
    })();
  }, []);

  async function logout() {
    await fetch("/auth/logout", { method: "POST", credentials: "include" });
    window.location.href = "/";
  }

  function onEventCreated(newEvent) {
    setEvents(prev => [newEvent, ...prev]);
  }

  function onEventUpdated(updatedEvent) {
    setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
  }

  function onEventDeleted(deletedId) {
    setEvents(prev => prev.filter(e => e.id !== deletedId));
  }

  if (loading) return (
    <div className="loading-screen">
      <div className="loading-spinner" />
    </div>
  );

  return (
    <>
      <nav className="dash-nav">
        <a href="/" className="dash-nav-logo">
          <img src="/assets/LetsHang.png" alt="Let's Hang" />
        </a>
        <div className="dash-nav-right">
          {user && (
            <div className="dash-user">
              {user.picture
                ? <img src={user.picture} alt={user.name} referrerPolicy="no-referrer" className="dash-avatar" />
                : <div className="dash-avatar-placeholder"><UserIcon /></div>
              }
              <span className="dash-username">{user.name?.split(" ")[0]}</span>
            </div>
          )}
          <button className="dash-logout" onClick={logout} title="Sign out">
            <LogoutIcon />
          </button>
        </div>
      </nav>

      <div className="dash-layout">
        <aside className="dash-sidebar">
          <div className="sidebar-section">
            <div className="sidebar-label">Menu</div>
            <button className="sidebar-item active">
              <CalIcon /> Calendar
            </button>
          </div>
        </aside>

        <main className="dash-main">
          <div className="dash-header">
            <div>
              <h1 className="dash-title">Hey, {user?.name?.split(" ")[0] || "user"}</h1>
              <p className="dash-sub">Here's what's coming up!</p>
            </div>
            <button className="btn-plan" onClick={() => setShowCreate(true)}>
              <PlusIcon /> Plan a hangout
            </button>
          </div>

          <div className="events-section">
            <div className="events-heading">Upcoming events</div>
            {events.length === 0
              ? (
                <div className="events-empty">
                  <div className="events-empty-icon">📅</div>
                  <div>No upcoming events. Plan one!</div>
                </div>
              )
              : events.map(e => (
                  <EventCard key={e.id} event={e} onManage={setManageEvent} />
                ))
            }
          </div>
        </main>
      </div>

      {showCreate && (
        <CreateModal
          onClose={() => setShowCreate(false)}
          onCreated={onEventCreated}
        />
      )}

      {manageEvent && (
        <ManageModal
          event={manageEvent}
          onClose={() => setManageEvent(null)}
          onUpdated={onEventUpdated}
          onDeleted={onEventDeleted}
        />
      )}
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Dashboard />);