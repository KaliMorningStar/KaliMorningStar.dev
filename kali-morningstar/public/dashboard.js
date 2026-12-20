// Kali MorningStar — booking dashboard
// Talks to the Pages Functions API backed by D1. No localStorage.

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

const state = {
  bookings: [],
  stats: null,
  filters: { status: '', q: '', from: '', to: '' }
};

const $ = id => document.getElementById(id);

document.addEventListener('DOMContentLoaded', () => {
  $('loginForm').addEventListener('submit', onLogin);
  $('logoutBtn').addEventListener('click', onLogout);
  $('exportBtn').addEventListener('click', exportCsv);
  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  $('searchInput').addEventListener('input', debounce(applyFilters, 300));
  $('statusFilter').addEventListener('change', applyFilters);
  $('fromFilter').addEventListener('change', applyFilters);
  $('toFilter').addEventListener('change', applyFilters);
  $('clearFilters').addEventListener('click', () => {
    $('searchInput').value = '';
    $('statusFilter').value = '';
    $('fromFilter').value = '';
    $('toFilter').value = '';
    applyFilters();
  });

  boot();
});

async function boot() {
  const res = await api('/api/bookings');
  if (res.status === 401) return showLogin();
  if (!res.ok) return showError(res.data?.error || 'Could not load bookings.');
  showDashboard();
  state.bookings = res.data.bookings;
  state.stats = res.data.stats;
  render();
}

function showLogin() {
  $('loginView').hidden = false;
  $('dashboardView').hidden = true;
  $('password').focus();
}

function showDashboard() {
  $('loginView').hidden = true;
  $('dashboardView').hidden = false;
}

async function onLogin(e) {
  e.preventDefault();
  const password = $('password').value;
  $('loginError').textContent = '';
  const res = await api('/api/admin/login', { method: 'POST', body: { password } });
  if (!res.ok) {
    $('loginError').textContent = res.data?.error || 'Sign in failed.';
    return;
  }
  $('password').value = '';
  await boot();
}

async function onLogout() {
  await api('/api/admin/logout', { method: 'POST' });
  state.bookings = [];
  showLogin();
}

function applyFilters() {
  state.filters = {
    status: $('statusFilter').value,
    q: $('searchInput').value.trim(),
    from: $('fromFilter').value,
    to: $('toFilter').value
  };
  refresh();
}

async function refresh() {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(state.filters)) if (v) params.set(k, v);
  const res = await api(`/api/bookings?${params}`);
  if (res.status === 401) return showLogin();
  if (!res.ok) return showError(res.data?.error || 'Could not load bookings.');
  $('tableError').textContent = '';
  state.bookings = res.data.bookings;
  state.stats = res.data.stats;
  render();
}

function render() {
  renderStats();
  renderTable();
}

function renderStats() {
  const s = state.stats || {};
  $('totalBookings').textContent = s.total ?? 0;
  $('pendingBookings').textContent = s.pending ?? 0;
  $('monthBookings').textContent = s.this_month ?? 0;
  $('totalRevenue').textContent = money(s.revenue_cents ?? 0);
}

function renderTable() {
  const tbody = $('bookingsBody');

  if (!state.bookings.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="no-bookings">
          <i class="fas fa-inbox"></i>
          <p>No bookings yet</p>
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = state.bookings.map(b => `
    <tr>
      <td class="kms-mono">${esc(b.id)}</td>
      <td>
        <strong>${esc(b.service_name || '—')}</strong><br>
        <small class="kms-dim">${esc(b.service_price || '')}</small>
      </td>
      <td>
        <strong>${esc(b.customer_name)}</strong><br>
        <small class="kms-dim">${esc(b.customer_phone || '')}</small><br>
        <small class="kms-faint">${esc(b.customer_email)}</small>
      </td>
      <td>${esc(formatDate(b.service_date))}</td>
      <td>
        <select class="kms-status status-${esc(b.status)}" data-id="${esc(b.id)}" aria-label="Status">
          ${STATUSES.map(s => `<option value="${s}"${s === b.status ? ' selected' : ''}>${s.toUpperCase()}</option>`).join('')}
        </select>
      </td>
      <td>
        <button class="action-btn btn-view" data-view="${esc(b.id)}" title="View details">
          <i class="fas fa-eye"></i>
        </button>
        <button class="action-btn btn-delete" data-delete="${esc(b.id)}" title="Delete booking">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-view]').forEach(el =>
    el.addEventListener('click', () => openModal(el.dataset.view)));
  tbody.querySelectorAll('[data-delete]').forEach(el =>
    el.addEventListener('click', () => removeBooking(el.dataset.delete)));
  tbody.querySelectorAll('.kms-status').forEach(el =>
    el.addEventListener('change', () => setStatus(el.dataset.id, el.value, el)));
}

function openModal(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;

  $('modalBody').innerHTML = `
    <dl class="kms-detail">
      <dt>Booking ID</dt><dd class="kms-mono">${esc(b.id)}</dd>
      <dt>Service</dt><dd>${esc(b.service_name || '—')}</dd>
      <dt>Price quote</dt><dd>${esc(b.service_price || '—')}</dd>
      <dt>Service date</dt><dd>${esc(formatDate(b.service_date))}</dd>
      <dt>Status</dt><dd>${esc((b.status || 'pending').toUpperCase())}</dd>
      <dt>Name</dt><dd>${esc(b.customer_name)}</dd>
      <dt>Email</dt><dd><a href="mailto:${esc(b.customer_email)}">${esc(b.customer_email)}</a></dd>
      <dt>Phone</dt><dd><a href="tel:${esc(b.customer_phone || '')}">${esc(b.customer_phone || '—')}</a></dd>
      <dt>Address</dt><dd>${esc(b.service_address || '—')}</dd>
      <dt>Notes</dt><dd>${esc(b.notes || '—')}</dd>
      <dt>Submitted</dt><dd>${esc(new Date(b.created_at + 'Z').toLocaleString())}</dd>
    </dl>`;
  $('modal').hidden = false;
}

function closeModal() {
  $('modal').hidden = true;
}

async function setStatus(id, status, el) {
  const res = await api(`/api/bookings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { status }
  });
  if (res.status === 401) return showLogin();
  if (!res.ok) {
    showError(res.data?.error || 'Could not update status.');
    return refresh();
  }
  el.className = `kms-status status-${status}`;
  const b = state.bookings.find(x => x.id === id);
  if (b) b.status = status;
  refresh();
}

async function removeBooking(id) {
  if (!confirm('Delete this booking permanently? This cannot be undone.')) return;
  const res = await api(`/api/bookings/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res.status === 401) return showLogin();
  if (!res.ok) return showError(res.data?.error || 'Could not delete booking.');
  state.bookings = state.bookings.filter(b => b.id !== id);
  render();
  refresh();
}

function exportCsv() {
  if (!state.bookings.length) {
    alert('No bookings to export.');
    return;
  }
  const cols = [
    'id', 'service_date', 'status', 'service_name', 'service_price',
    'customer_name', 'customer_email', 'customer_phone', 'service_address',
    'notes', 'amount_cents', 'created_at'
  ];
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    cols.join(','),
    ...state.bookings.map(b => cols.map(c => cell(b[c])).join(','))
  ];
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `kali-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

// --- helpers -------------------------------------------------------------

async function api(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'Network error. Check your connection.' } };
  }
}

function showError(msg) {
  $('tableError').textContent = msg;
}

function money(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
}

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
