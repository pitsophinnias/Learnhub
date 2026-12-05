// ============================================================
// admin-solutions.js
// Handles: solution request listing, fulfillment modal,
// earnings tab, cashout modal, image lightbox.
// ============================================================

const token = localStorage.getItem('adminToken');
if (!token) window.location.href = 'admin_login.html';

let currentFilter    = 'pending';
let currentFulfillId = null;
let earningsData     = null;

const TYPE_LABELS = {
    'question-paper':  'Question Paper',
    'answer-sheet':    'Answer Sheet',
    'video-solution':  'Video Solution',
    'custom':          'Custom',
};

const STATUS_COLORS = {
    pending:    '#fef9c3;color:#854d0e',
    approved:   '#d1fae5;color:#065f46',
    rejected:   '#fee2e2;color:#991b1b',
};

/* ── API helper ─────────────────────────────────────────────── */
function apiFetch(url, options = {}) {
    return fetch(url, {
        ...options,
        headers: {
            'Authorization': 'Bearer ' + token,
            ...(options.headers || {}),
        },
    });
}

/* ── Tab switching ──────────────────────────────────────────── */
function switchTab(name, btn) {
    document.querySelectorAll('.booking-tabs > .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panelRequests').style.display = name === 'requests' ? 'block' : 'none';
    document.getElementById('panelEarnings').style.display = name === 'earnings'  ? 'block' : 'none';
    if (name === 'earnings') loadEarnings();
}

/* ── Status filter ──────────────────────────────────────────── */
function filterRequests(status, btn) {
    document.querySelectorAll('#panelRequests .booking-tabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = status;
    loadRequests();
}

/* ════════════════════════════════════════════════
   REQUESTS
════════════════════════════════════════════════ */

async function loadRequests() {
    const grid = document.getElementById('reqGrid');
    grid.innerHTML = `<div class="empty-state"><i class="fas fa-spinner fa-spin"></i><p style="font-weight:600;">Loading…</p></div>`;

    try {
        const url = currentFilter
            ? `/api/solutions/admin/all?status=${currentFilter}`
            : '/api/solutions/admin/all';

        const res  = await apiFetch(url);
        if (!res.ok) throw new Error('Failed to load');
        const rows = await res.json();

        const pending = rows.filter(r => r.status === 'pending').length;
        document.getElementById('pendingCount').textContent = pending;

        if (!rows.length) {
            grid.innerHTML = `<div class="empty-state"><i class="fas fa-check-circle" style="color:#27ae60;"></i><p style="font-weight:600;">No requests found.</p></div>`;
            return;
        }

        grid.innerHTML = rows.map(r => buildRequestCard(r)).join('');
        loadRequestImages(grid);

    } catch (err) {
        console.error('[Solutions] Load requests error:', err.message);
        grid.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle" style="color:#e74c3c;"></i><p style="font-weight:600;">Failed to load. Check your connection.</p></div>`;
    }
}

// <img> tags cannot send the Authorization header, so fetch each image first.
function loadRequestImages(root) {
    root.querySelectorAll('img[data-src]').forEach(async img => {
        try {
            const res = await fetch(img.dataset.src, { headers: { Authorization: `Bearer ${token}` } });
            if (!res.ok) throw new Error(res.status);
            img.src = URL.createObjectURL(await res.blob());
        } catch (err) {
            console.error('[Solutions] Image load error:', err.message);
        }
    });
}

function buildRequestCard(r) {
    const isOld     = (Date.now() - new Date(r.created_at)) / 3600000 > 4 && r.status === 'pending';
    const price     = r.final_price || r.suggested_price || r.fixed_price;
    const typeLabel = TYPE_LABELS[r.request_type] || r.request_type;

    // Images — view only, no download
    let imagesHtml = '';
    if (r.image_paths && r.image_paths.length) {
        imagesHtml = `<div class="req-images">${r.image_paths.map(p => {
            const filename = p.split('/').pop().split('\\').pop();
            return `<img class="req-img"
                data-src="/uploads/request-images/${filename}"
                alt="Question"
                onclick="viewImage(this.src)"
                title="Click to view">`;
        }).join('')}</div>`;
    }

    // Actions per status
    let actionsHtml = '';
    if (r.status === 'pending') {
        actionsHtml = `
            <button class="btn-progress" onclick="markInProgress(${r.id})">
                <i class="fas fa-play"></i> Mark In Progress
            </button>
            <button class="btn-fulfill" onclick="openFulfillModal(${r.id}, ${price || 0}, ${r.suggested_price || price || 10})">
                <i class="fas fa-check"></i> Fulfill
            </button>
            <button class="btn-cancel-req" onclick="cancelRequest(${r.id}, this)">
                <i class="fas fa-times"></i> Cancel
            </button>`;
    } else if (r.status === 'in_progress') {
        actionsHtml = `
            <button class="btn-fulfill" onclick="openFulfillModal(${r.id}, ${price || 0}, ${r.suggested_price || price || 10})">
                <i class="fas fa-check"></i> Fulfill Now
            </button>`;
    }

    const fulfilledLine = r.status === 'fulfilled'
        ? `<div class="fulfilled-by-line">
               <i class="fas fa-user-check"></i>
               Fulfilled by ${esc(r.fulfilled_by_name || 'you')} on
               ${new Date(r.fulfilled_at).toLocaleDateString('en-LS', { day:'numeric', month:'short', year:'numeric' })}
           </div>`
        : '';

    const solutionNote = r.solution_note
        ? `<div class="solution-note"><i class="fas fa-comment"></i> <em>${esc(r.solution_note)}</em></div>`
        : '';

    return `
    <div class="req-card ${isOld ? 'urgent' : ''}">
        <div class="req-header">
            <div>
                <div class="req-student">
                    ${esc(r.student_name)}
                    <span class="req-username">@${esc(r.student_username)}</span>
                </div>
                <div class="req-meta">
                    ${r.student_grade ? esc(r.student_grade) + ' · ' : ''}
                    ${new Date(r.created_at).toLocaleString('en-LS', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}
                    ${isOld ? ' <span style="color:#f39c12; font-weight:bold;">⚠ Overdue</span>' : ''}
                </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-type">${typeLabel}</span>
                <span class="badge badge-${r.status}">${r.status.replace('_', ' ')}</span>
                ${r.is_paid ? '<span class="badge badge-paid">Paid</span>' : ''}
            </div>
        </div>

        <div class="req-subject">${esc(r.subject)}</div>
        <div class="req-desc">${esc(r.description)}</div>
        ${imagesHtml}

        <div style="font-size:0.78rem; color:#888; margin-top:4px;">
            ${r.image_count ? `<i class="fas fa-image"></i> ${r.image_count} image(s) &nbsp;·&nbsp;` : ''}
            ${price
                ? `<i class="fas fa-coins"></i> M${parseFloat(price).toFixed(2)}`
                : '<i class="fas fa-coins"></i> Price TBD'}
        </div>

        ${fulfilledLine}
        ${solutionNote}

        ${actionsHtml ? `<div class="req-actions">${actionsHtml}</div>` : ''}

        ${r.status === 'fulfilled' && r.is_paid ? `
        <div class="adm-chat-section" id="chat-section-${r.id}">
            <button class="adm-chat-toggle" onclick="toggleAdminChat(${r.id}, this)">
                <i class="fas fa-comments"></i> Student Q&amp;A
                <span class="adm-chat-badge" id="chat-badge-${r.id}" style="display:none;"></span>
                <i class="fas fa-chevron-down" style="margin-left:auto; font-size:0.7rem;"></i>
            </button>
            <div class="adm-chat-body" id="chat-body-${r.id}" style="display:none;">
                <div class="adm-chat-messages" id="chat-msgs-${r.id}">
                    <div style="text-align:center;padding:16px;color:#aaa;font-size:0.82rem;">Loading…</div>
                </div>
                <div class="adm-chat-reply-row">
                    <textarea class="adm-chat-input" id="chat-input-${r.id}"
                        placeholder="Reply to the student…" rows="2"
                        onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendAdminReply(${r.id});}"></textarea>
                    <button class="adm-chat-send" onclick="sendAdminReply(${r.id})">
                        <i class="fas fa-paper-plane"></i> Reply
                    </button>
                </div>
            </div>
        </div>` : ''}
    </div>`;
}

/* ── Mark in progress ───────────────────────────────────────── */
async function markInProgress(reqId) {
    try {
        await apiFetch(`/api/solutions/admin/${reqId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'in_progress' }),
        });
        showToast('Marked as in progress.', 'info');
        loadRequests();
    } catch (_) {
        showToast('Failed to update status.', 'error');
    }
}

/* ── Cancel request ─────────────────────────────────────────── */
async function cancelRequest(reqId, btn) {
    if (!confirm('Cancel this request? The student will be notified.')) return;
    btn.disabled = true;
    try {
        await apiFetch(`/api/solutions/admin/${reqId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'cancelled' }),
        });
        showToast('Request cancelled.', 'info');
        loadRequests();
    } catch (_) {
        showToast('Failed to cancel.', 'error');
        btn.disabled = false;
    }
}

/* ── Image lightbox ─────────────────────────────────────────── */
function viewImage(src) {
    document.getElementById('imgModalSrc').src = src;
    document.getElementById('imgModal').classList.add('open');
}

/* ════════════════════════════════════════════════
   FULFILL MODAL
════════════════════════════════════════════════ */

function openFulfillModal(reqId, currentPrice, suggestedPrice) {
    currentFulfillId = reqId;

    const sugg = parseFloat(suggestedPrice) || parseFloat(currentPrice) || 10;
    document.getElementById('fmPriceSuggestion').innerHTML =
        `<i class="fas fa-lightbulb"></i> Suggested price: <strong>M${sugg.toFixed(2)}</strong>
         — based on request type and number of questions`;
    document.getElementById('fmPrice').value              = sugg.toFixed(2);
    document.getElementById('fmNote').value               = '';
    document.getElementById('fmFile').value               = '';
    document.getElementById('fmFileName').textContent     = '';
    document.getElementById('fmError').style.display      = 'none';
    document.getElementById('fmSubmitBtn').disabled       = false;
    document.getElementById('fmSubmitBtn').innerHTML      = '<i class="fas fa-check"></i> Submit Solution';
    document.getElementById('fulfillModal').classList.add('open');
}

function closeFulfillModal() {
    document.getElementById('fulfillModal').classList.remove('open');
    currentFulfillId = null;
}

async function submitFulfill() {
    const err   = document.getElementById('fmError');
    const btn   = document.getElementById('fmSubmitBtn');
    const price = parseFloat(document.getElementById('fmPrice').value);
    const file  = document.getElementById('fmFile').files[0];
    const note  = document.getElementById('fmNote').value.trim();
    err.style.display = 'none';

    if (!price || price <= 0) {
        err.textContent   = 'Please enter a valid price greater than 0.';
        err.style.display = 'block';
        return;
    }
    if (!file) {
        err.textContent   = 'Please upload the solution file before submitting.';
        err.style.display = 'block';
        return;
    }

    btn.disabled  = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading…';

    try {
        const fd = new FormData();
        fd.append('final_price', price);
        fd.append('solution',    file);
        if (note) fd.append('solution_note', note);

        const res  = await apiFetch(`/api/solutions/admin/${currentFulfillId}/fulfill`, {
            method: 'PUT',
            body: fd,
        });
        const data = await res.json();

        if (!res.ok) {
            err.textContent   = data.error || 'Failed to submit. Please try again.';
            err.style.display = 'block';
            btn.disabled      = false;
            btn.innerHTML     = '<i class="fas fa-check"></i> Submit Solution';
            return;
        }

        closeFulfillModal();
        showToast('✅ Solution submitted! The student will be notified.', 'success');
        loadRequests();

    } catch (_) {
        err.textContent   = 'Network error. Please check your connection and try again.';
        err.style.display = 'block';
        btn.disabled      = false;
        btn.innerHTML     = '<i class="fas fa-check"></i> Submit Solution';
    }
}

/* ════════════════════════════════════════════════
   EARNINGS TAB
════════════════════════════════════════════════ */

async function loadEarnings() {
    try {
        const res  = await apiFetch('/api/solutions/admin/my-earnings');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        earningsData = data;

        const e = data.earnings || {};
        document.getElementById('eAvailable').textContent  = `M${parseFloat(e.available_balance || 0).toFixed(2)}`;
        document.getElementById('eTotal').textContent      = `M${parseFloat(e.total_earned || 0).toFixed(2)}`;
        document.getElementById('eCashedOut').textContent  = `M${parseFloat(e.total_cashed_out || 0).toFixed(2)}`;
        document.getElementById('eFulfilled').textContent  = data.fulfilledRequests?.length || 0;
        document.getElementById('coAvailable').textContent = `M${parseFloat(e.available_balance || 0).toFixed(2)}`;

        renderFulfilledTable(data.fulfilledRequests || []);
        renderCashoutTable(data.cashouts || []);

    } catch (err) {
        console.error('[Solutions] Load earnings error:', err.message);
        showToast('Failed to load earnings.', 'error');
    }
}

function renderFulfilledTable(rows) {
    const tb = document.getElementById('earningsTbody');
    if (!rows.length) {
        tb.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:#aaa;">No fulfilled requests yet.</td></tr>';
        return;
    }
    tb.innerHTML = rows.map(r => {
        const price  = parseFloat(r.final_price || 0);
        const earned = (price * 0.75).toFixed(2);
        return `<tr>
            <td>${esc(r.student_name)}</td>
            <td>${TYPE_LABELS[r.request_type] || r.request_type}</td>
            <td>${esc(r.subject)}</td>
            <td>M${price.toFixed(2)}</td>
            <td>${r.is_paid ? '<span class="paid-chip">Paid</span>' : '<span class="unpaid-chip">Pending</span>'}</td>
            <td>${r.is_paid ? `<strong style="color:#27ae60;">M${earned}</strong>` : '<span style="color:#aaa;">Credited when student pays</span>'}</td>
            <td>${new Date(r.fulfilled_at).toLocaleDateString('en-LS', { day:'numeric', month:'short', year:'numeric' })}</td>
        </tr>`;
    }).join('');
}

function renderCashoutTable(rows) {
    const tb = document.getElementById('cashoutTbody');
    if (!rows.length) {
        tb.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:24px; color:#aaa;">No cashouts yet.</td></tr>';
        return;
    }
    tb.innerHTML = rows.map(c => `<tr>
        <td>${new Date(c.created_at).toLocaleDateString('en-LS', { day:'numeric', month:'short', year:'numeric' })}</td>
        <td><strong>M${parseFloat(c.amount).toFixed(2)}</strong></td>
        <td>${c.payment_method || '—'}</td>
        <td>
            <span style="background:${STATUS_COLORS[c.status] || '#f1f5f9;color:#64748b'};
                padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:bold;">
                ${c.status}
            </span>
        </td>
    </tr>`).join('');
}

/* ════════════════════════════════════════════════
   CASHOUT MODAL
════════════════════════════════════════════════ */

function openCashoutModal() {
    document.getElementById('coError').style.display = 'none';
    document.getElementById('coAmount').value        = '';
    document.getElementById('coMethod').value        = '';
    document.getElementById('coNumber').value        = '';
    document.getElementById('cashoutModal').classList.add('open');
}

async function submitCashout() {
    const err    = document.getElementById('coError');
    const amount = parseFloat(document.getElementById('coAmount').value);
    const method = document.getElementById('coMethod').value;
    const number = document.getElementById('coNumber').value.trim();
    err.style.display = 'none';

    if (!amount || amount <= 0) {
        err.textContent   = 'Please enter a valid amount.';
        err.style.display = 'block';
        return;
    }
    if (!method) {
        err.textContent   = 'Please select a payment method.';
        err.style.display = 'block';
        return;
    }
    if (!number) {
        err.textContent   = 'Please enter your account or phone number.';
        err.style.display = 'block';
        return;
    }

    const available = parseFloat(earningsData?.earnings?.available_balance || 0);
    if (amount > available) {
        err.textContent   = `Amount exceeds your available balance of M${available.toFixed(2)}.`;
        err.style.display = 'block';
        return;
    }

    try {
        const res = await apiFetch('/api/solutions/admin/request-cashout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount, payment_method: method, payment_number: number }),
        });
        const data = await res.json();

        if (!res.ok) {
            err.textContent   = data.error || 'Failed. Please try again.';
            err.style.display = 'block';
            return;
        }

        document.getElementById('cashoutModal').classList.remove('open');
        showToast(`Cashout of M${amount.toFixed(2)} requested. Admin will process within 24 hours.`, 'success');
        loadEarnings();

    } catch (_) {
        err.textContent   = 'Network error. Please check your connection.';
        err.style.display = 'block';
    }
}

/* ════════════════════════════════════════════════
   HELPERS
════════════════════════════════════════════════ */

function esc(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function showToast(msg, type) {
    const colors = { success: '#27ae60', info: '#3498db', error: '#e74c3c' };
    const toast  = document.createElement('div');
    toast.style.cssText = `
        position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
        background:${colors[type] || colors.info}; color:white;
        padding:12px 24px; border-radius:50px;
        font-weight:bold; font-size:0.875rem; z-index:9999;
        box-shadow:0 8px 24px rgba(0,0,0,0.15);
    `;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

/* ── Init ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
    loadRequests();
});

/* ════════════════════════════════════════════════
   SOLUTION CHAT (ADMIN/TUTOR SIDE)
════════════════════════════════════════════════ */

async function toggleAdminChat(reqId, btn) {
    const body = document.getElementById('chat-body-' + reqId);
    const isOpen = body.style.display !== 'none';

    if (isOpen) {
        body.style.display = 'none';
        btn.querySelector('.fa-chevron-down').style.transform = '';
        return;
    }

    body.style.display = 'block';
    btn.querySelector('.fa-chevron-down').style.transform = 'rotate(180deg)';
    await loadAdminChat(reqId);
}

async function loadAdminChat(reqId) {
    const box = document.getElementById('chat-msgs-' + reqId);
    box.innerHTML = '<div style="text-align:center;padding:16px;color:#aaa;font-size:0.82rem;"><i class="fas fa-spinner fa-spin"></i> Loading…</div>';

    try {
        const res  = await apiFetch('/api/solutions/' + reqId + '/chat');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();

        renderAdminChatMessages(reqId, data.messages, data.studentCount, data.maxAllowed);
        updateAdminChatBadge(reqId, data.messages);

    } catch (err) {
        box.innerHTML = '<div style="text-align:center;padding:16px;color:#e74c3c;font-size:0.82rem;">Failed to load chat.</div>';
    }
}

function renderAdminChatMessages(reqId, messages, studentCount, maxAllowed) {
    const box = document.getElementById('chat-msgs-' + reqId);

    if (!messages.length) {
        box.innerHTML = '<div style="text-align:center;padding:20px;color:#aaa;font-size:0.82rem;">' +
                        '<i class="fas fa-comment-slash"></i><p style="margin-top:6px;">No questions yet from the student.</p></div>';
        return;
    }

    box.innerHTML = messages.map(m => {
        const isStudent = m.sender_role === 'student';
        const time = new Date(m.created_at).toLocaleString('en-LS', {
            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
        });
        return `<div class="adm-chat-msg ${isStudent ? 'adm-msg-student' : 'adm-msg-tutor'}">
            <div class="adm-chat-bubble">${esc(m.message).replace(/\n/g, '<br>')}</div>
            <div class="adm-chat-meta">${esc(m.sender_name)} · ${time}</div>
        </div>`;
    }).join('');

    // Usage counter note for tutor
    const note = document.createElement('div');
    note.style.cssText = 'font-size:0.72rem;color:#aaa;text-align:right;padding:4px 0 0;';
    note.textContent = `Student has used ${studentCount} / ${maxAllowed} messages`;
    box.appendChild(note);

    box.scrollTop = box.scrollHeight;
}

function updateAdminChatBadge(reqId, messages) {
    const badge = document.getElementById('chat-badge-' + reqId);
    if (!badge) return;

    // Count unanswered: student messages after the last tutor message
    let unanswered = 0;
    let lastTutorIdx = -1;
    messages.forEach((m, i) => { if (m.sender_role === 'tutor') lastTutorIdx = i; });
    messages.forEach((m, i) => { if (m.sender_role === 'student' && i > lastTutorIdx) unanswered++; });

    if (unanswered > 0) {
        badge.textContent    = unanswered;
        badge.style.display  = 'inline-block';
    } else {
        badge.style.display  = 'none';
    }
}

async function sendAdminReply(reqId) {
    const input   = document.getElementById('chat-input-' + reqId);
    const message = input.value.trim();
    if (!message) return;

    input.disabled = true;

    try {
        const res  = await apiFetch('/api/solutions/' + reqId + '/chat/reply', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ message }),
        });
        const data = await res.json();

        if (!res.ok) {
            showToast(data.error || 'Failed to send reply.', 'error');
            input.disabled = false;
            return;
        }

        input.value    = '';
        input.disabled = false;
        await loadAdminChat(reqId);

    } catch (_) {
        showToast('Network error. Try again.', 'error');
        input.disabled = false;
    }
}