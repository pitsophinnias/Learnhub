// ============================================================
// admin-payments.js
// ============================================================

const token = localStorage.getItem('adminToken');
if (!token) window.location.href = 'admin_login.html';

let currentSmsFilter  = 'all';
let currentTab        = 'pending';
let selectedRequestId = null;
let selectedSmsId     = null;

/* ── Tab switching ─────────────────────────────────────────── */
function switchTab(name, btn) {
    document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.pay-section').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    currentTab = name;

    const sectionId = 'section' + name.charAt(0).toUpperCase() + name.slice(1);
    document.getElementById(sectionId).classList.add('active');

    if (name === 'pending') loadPending();
    if (name === 'sms')     loadSms();
    if (name === 'all')     loadAllRequests();
}

function refreshCurrentTab() {
    if (currentTab === 'pending') loadPending();
    if (currentTab === 'sms')     loadSms();
    if (currentTab === 'all')     loadAllRequests();
    loadStats();
}

/* ── API helper ────────────────────────────────────────────── */
function apiFetch(url, options = {}) {
    return fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + token,
            ...(options.headers || {}),
        },
    });
}

/* ── Stats ─────────────────────────────────────────────────── */
async function loadStats() {
    try {
        const [reqRes, smsRes] = await Promise.all([
            apiFetch('/api/payment/admin/requests'),
            apiFetch('/api/payment/admin/sms?limit=100'),
        ]);

        if (reqRes.ok) {
            const reqs    = await reqRes.json();
            const pending  = reqs.filter(r => r.status === 'pending').length;
            const matched  = reqs.filter(r => r.status === 'matched').length;
            const today    = new Date().toDateString();
            const revenue  = reqs.filter(r =>
                r.status === 'matched' && new Date(r.matched_at).toDateString() === today
            ).length * 50;

            document.getElementById('statPending').textContent  = pending;
            document.getElementById('statMatched').textContent  = matched;
            document.getElementById('statRevenue').textContent  = revenue;
            document.getElementById('tabCountPending').textContent = pending;
        }

        if (smsRes.ok) {
            const smsData   = await smsRes.json();
            const unmatched = (smsData.sms || []).filter(s => !s.is_processed).length;
            document.getElementById('statSmsUnmatched').textContent = unmatched;
            document.getElementById('tabCountSms').textContent      = unmatched;
        }
    } catch (err) {
        console.error('Stats error:', err);
    }
}

/* ── Pending requests ──────────────────────────────────────── */
async function loadPending() {
    const grid = document.getElementById('pendingGrid');
    grid.innerHTML = '<div class="empty-state"><i class="fas fa-spinner fa-spin"></i><p>Loading…</p></div>';

    try {
        const res  = await apiFetch('/api/payment/admin/requests');
        const all  = await res.json();
        const rows = all.filter(r => r.status === 'pending')
                        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

        if (rows.length === 0) {
            grid.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle" style="color:#2ecc71;"></i><p>No pending payment requests — all clear!</p></div>';
            return;
        }

        grid.innerHTML = rows.map(r => {
            const age   = timeSince(r.created_at);
            const isOld = hoursAgo(r.created_at) > 2;
            const method = (r.method || 'mpesa').toLowerCase();
            return `
            <div class="pending-card ${isOld ? 'urgent' : ''}">
                <div>
                    <div class="pc-name">
                        ${escHtml(r.full_name)}
                        <span class="pc-username">@${escHtml(r.username)}</span>
                    </div>
                    <div class="pc-meta">
                        <span><i class="fas fa-mobile-alt"></i>${escHtml(r.payer_phone)}</span>
                        <span><i class="fas fa-clock"></i>${age}</span>
                        ${r.grade ? `<span><i class="fas fa-graduation-cap"></i>${escHtml(r.grade)}</span>` : ''}
                        ${r.school ? `<span><i class="fas fa-school"></i>${escHtml(r.school)}</span>` : ''}
                    </div>
                    <div class="pc-tags">
                        <span class="tag tag-${method}">${method === 'mpesa' ? 'Mpesa' : 'EcoCash'}</span>
                        <span class="tag" style="${r.purpose === 'wallet_topup' ? 'background:#DBEAFE;color:#1E40AF;' : 'background:#EDE9FE;color:#5B21B6;'}">${r.purpose === 'wallet_topup' ? '💳 Top-Up' : '🚀 Bundle'}</span>
                        ${r.bundle_active
                            ? '<span class="tag tag-active">Bundle Active</span>'
                            : '<span class="tag tag-inactive">Bundle Inactive</span>'
                        }
                        ${isOld ? '<span class="tag tag-overdue"><i class="fas fa-exclamation-triangle"></i> Overdue</span>' : ''}
                    </div>
                </div>
                <div class="pc-actions">
                    <button class="btn-activate" onclick="openActivateModal(${r.id}, '${escHtml(r.full_name)}', '${method}', '${escHtml(r.payer_phone)}', '${escHtml(r.purpose || 'bundle')}')">
                        <i class="fas fa-check"></i> ${r.purpose === 'wallet_topup' ? 'Credit Wallet' : 'Manual Activate'}
                    </button>
                    <button class="btn-expire-req" onclick="expireRequest(${r.id}, this)">
                        <i class="fas fa-times"></i> Mark Expired
                    </button>
                </div>
            </div>`;
        }).join('');

    } catch (err) {
        console.error('Load pending error:', err);
        grid.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle" style="color:#e74c3c;"></i><p>Failed to load. Check your connection.</p></div>';
    }
}

/* ── SMS list ──────────────────────────────────────────────── */
async function loadSms() {
    const tbody = document.getElementById('smsTbody');
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;">Loading…</td></tr>';

    try {
        const res  = await apiFetch('/api/payment/admin/sms?limit=50');
        const data = await res.json();
        let rows   = data.sms || [];

        if (currentSmsFilter === 'unprocessed') rows = rows.filter(s => !s.is_processed);
        if (currentSmsFilter === 'processed')   rows = rows.filter(s => s.is_processed);

        if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;">No SMS records found.</td></tr>';
            return;
        }

        tbody.innerHTML = rows.map(s => `
            <tr>
                <td>${formatDate(s.received_at)}</td>
                <td>${escHtml(s.sender_phone || '—')}</td>
                <td><strong>M${parseFloat(s.amount || 0).toFixed(2)}</strong></td>
                <td>${escHtml(s.reference || '—')}</td>
                <td>${escHtml(s.method || '?')}</td>
                <td>
                    ${s.is_processed
                        ? '<span class="badge-matched">Matched</span>'
                        : '<span class="badge-unmatched">Unmatched</span>'
                    }
                </td>
                <td>${s.matched_student_name ? escHtml(s.matched_student_name) : '—'}</td>
                <td>
                    ${!s.is_processed
                        ? `<button class="btn-sms-match" onclick="openSmsModal(${s.id}, '${escHtml(s.sender_phone)}', '${escHtml(s.reference || '')}', ${s.amount})">
                               <i class="fas fa-bolt"></i> Match
                           </button>`
                        : '—'
                    }
                </td>
            </tr>
        `).join('');

    } catch (err) {
        console.error('Load SMS error:', err);
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#e74c3c;">Failed to load SMS records.</td></tr>';
    }
}

function filterSms(filter, btn) {
    currentSmsFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    loadSms();
}

/* ── All requests ──────────────────────────────────────────── */
async function loadAllRequests() {
    const tbody = document.getElementById('allTbody');
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;">Loading…</td></tr>';

    try {
        const res  = await apiFetch('/api/payment/admin/requests');
        const rows = await res.json();

        if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#aaa;">No payment requests yet.</td></tr>';
            return;
        }

        tbody.innerHTML = rows.map(r => {
            const s = r.status || 'pending';
            return `
            <tr>
                <td><strong>${escHtml(r.full_name)}</strong><br><small style="color:#888;">@${escHtml(r.username)}</small></td>
                <td>${escHtml(r.method || '?')}</td>
                <td>${escHtml(r.payer_phone || '—')}</td>
                <td>${escHtml(r.purpose || '—')}</td>
                <td><span class="status-${s}">${s}</span></td>
                <td>${r.bundle_active ? '<span style="color:#27ae60;font-weight:bold;">✅ Active</span>' : '—'}</td>
                <td>${formatDate(r.created_at)}</td>
                <td>${r.matched_at ? formatDate(r.matched_at) : '—'}</td>
            </tr>`;
        }).join('');

    } catch (err) {
        console.error('Load requests error:', err);
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#e74c3c;">Failed to load.</td></tr>';
    }
}

/* ── Activate modal ────────────────────────────────────────── */
function openActivateModal(requestId, name, method, phone, purpose) {
    selectedRequestId = requestId;
    const isTopup = (purpose || 'bundle') === 'wallet_topup';

    document.getElementById('activateDetail').innerHTML =
        '<strong>Student:</strong> ' + escHtml(name) + '<br>' +
        '<strong>Method:</strong> ' + (method === 'mpesa' ? 'Mpesa' : 'EcoCash') + '<br>' +
        '<strong>Guardian Phone:</strong> ' + escHtml(phone) + '<br>' +
        '<strong>Type:</strong> ' + (isTopup ? 'Wallet Top-Up' : 'Core Bundle — M50');

    document.getElementById('activateModalDesc').textContent = isTopup
        ? 'Enter the exact amount paid so it can be credited to the student\'s wallet.'
        : 'Use this only when you have confirmed the guardian has paid and automatic matching failed.';

    // Show amount field only for top-ups
    document.getElementById('amountFieldWrap').style.display = isTopup ? 'block' : 'none';
    document.getElementById('amountPaidInput').value = '';

    document.getElementById('confirmActivateBtnText').textContent = isTopup ? 'Credit Wallet' : 'Activate Bundle';
    document.getElementById('activateErr').style.display    = 'none';
    document.getElementById('confirmActivateBtn').disabled  = false;
    document.getElementById('confirmActivateBtn').innerHTML =
        '<i class="fas fa-check"></i> ' + (isTopup ? 'Credit Wallet' : 'Activate Bundle');

    document.getElementById('activateModal').classList.add('open');
}

function closeActivateModal() {
    document.getElementById('activateModal').classList.remove('open');
    selectedRequestId = null;
}

async function confirmActivation() {
    if (!selectedRequestId) return;
    const btn     = document.getElementById('confirmActivateBtn');
    const err     = document.getElementById('activateErr');
    const amountInput = document.getElementById('amountPaidInput');
    const amountWrap  = document.getElementById('amountFieldWrap');
    err.style.display = 'none';

    // Validate amount for top-ups
    let amountPaid = null;
    if (amountWrap.style.display !== 'none') {
        amountPaid = parseFloat(amountInput.value);
        if (!amountPaid || amountPaid <= 0) {
            err.textContent   = 'Please enter the amount the guardian paid (e.g. 100.00).';
            err.style.display = 'block';
            return;
        }
    }

    btn.disabled  = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing…';

    try {
        const body = { requestId: selectedRequestId };
        if (amountPaid) body.amountPaid = amountPaid;

        const res  = await apiFetch('/api/payment/admin/manual-activate', {
            method: 'POST',
            body:   JSON.stringify(body),
        });
        const data = await res.json();

        if (!res.ok) {
            err.textContent   = data.error || 'Failed.';
            err.style.display = 'block';
            btn.disabled      = false;
            btn.innerHTML     = '<i class="fas fa-check"></i> ' + document.getElementById('confirmActivateBtnText').textContent;
            return;
        }

        closeActivateModal();
        showToast('✅ ' + (data.message || 'Done!'), 'success');
        loadPending();
        loadStats();
    } catch (_) {
        err.textContent   = 'Network error. Please try again.';
        err.style.display = 'block';
        btn.disabled      = false;
        btn.innerHTML     = '<i class="fas fa-check"></i> ' + document.getElementById('confirmActivateBtnText').textContent;
    }
}

/* ── SMS match modal ───────────────────────────────────────── */
function openSmsModal(smsId, phone, reference, amount) {
    selectedSmsId = smsId;
    document.getElementById('smsMatchDetail').innerHTML =
        `<strong>Sender:</strong> ${escHtml(phone)}<br>
         <strong>Amount:</strong> M${parseFloat(amount || 0).toFixed(2)}<br>
         <strong>Reference:</strong> ${escHtml(reference || '—')}<br>
         <strong>Action:</strong> Run matching engine against all pending requests`;
    document.getElementById('smsMatchErr').style.display = 'none';
    document.getElementById('confirmSmsBtn').disabled = false;
    document.getElementById('confirmSmsBtn').innerHTML = '<i class="fas fa-bolt"></i> Run Matching';
    document.getElementById('smsModal').classList.add('open');
}

function closeSmsModal() {
    document.getElementById('smsModal').classList.remove('open');
    selectedSmsId = null;
}

async function confirmSmsMatch() {
    if (!selectedSmsId) return;
    const btn = document.getElementById('confirmSmsBtn');
    const err = document.getElementById('smsMatchErr');
    btn.disabled  = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Matching…';
    err.style.display = 'none';

    try {
        const res  = await apiFetch('/api/payment/admin/manual-match', {
            method: 'POST',
            body:   JSON.stringify({ smsId: selectedSmsId }),
        });
        const data = await res.json();

        if (!res.ok || !data.matched) {
            err.textContent   = data.message || 'No matching request found. Phone number or name may not match.';
            err.style.display = 'block';
            btn.disabled      = false;
            btn.innerHTML     = '<i class="fas fa-bolt"></i> Run Matching';
            return;
        }

        closeSmsModal();
        showToast('✅ SMS matched and bundle activated!', 'success');
        loadSms();
        loadStats();
    } catch (_) {
        err.textContent   = 'Network error. Please try again.';
        err.style.display = 'block';
        btn.disabled      = false;
        btn.innerHTML     = '<i class="fas fa-bolt"></i> Run Matching';
    }
}

/* ── Expire request ────────────────────────────────────────── */
async function expireRequest(requestId, btn) {
    if (!confirm('Mark this request as expired? The student will need to resubmit.')) return;
    btn.disabled    = true;
    btn.textContent = 'Expiring…';

    try {
        const res = await apiFetch('/api/payment/admin/expire-request', {
            method: 'POST',
            body:   JSON.stringify({ requestId }),
        });

        if (res.ok) {
            showToast('Request marked as expired.', 'info');
            loadPending();
            loadStats();
        } else {
            const d = await res.json();
            showToast(d.error || 'Failed to expire.', 'error');
            btn.disabled    = false;
            btn.textContent = 'Mark Expired';
        }
    } catch (_) {
        showToast('Network error.', 'error');
        btn.disabled    = false;
        btn.textContent = 'Mark Expired';
    }
}

/* ── Toast ─────────────────────────────────────────────────── */
function showToast(msg, type) {
    const colors = { success: '#27ae60', info: '#3498db', error: '#e74c3c' };
    const toast  = document.createElement('div');
    toast.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);
        background:${colors[type]||colors.info};color:white;
        padding:12px 24px;border-radius:50px;font-weight:bold;font-size:0.875rem;
        z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,0.15);`;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

/* ── Utility ───────────────────────────────────────────────── */
function timeSince(dateStr) {
    const secs = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (secs < 60)    return secs + 's ago';
    if (secs < 3600)  return Math.floor(secs / 60) + 'm ago';
    if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
    return Math.floor(secs / 86400) + 'd ago';
}

function hoursAgo(dateStr) {
    return (new Date() - new Date(dateStr)) / 3600000;
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString('en-LS', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    });
}

function escHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ── Init ──────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
    loadStats();
    loadPending();
});