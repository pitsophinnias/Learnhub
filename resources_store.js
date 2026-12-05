// ============================================================
// resources_store.js
// ============================================================

/* -- Session ------------------------------------------------ */
const session = LearnHubAuth.requireAuth('student_login.html');
const token   = localStorage.getItem('studentToken');

let cashBalance   = 0;
let pointsBalance = 0;
let bundleActive  = session?.coreBundleActive || false;

/* -- Boot --------------------------------------------------- */
document.addEventListener('DOMContentLoaded', async () => {
    renderNav();
    applyBundleState();
    renderResources();
    await fetchLiveWallet();
    renderNav();
    applyBundleState();
    restoreTab(); // restore last-visited tab before calling loadMyRequests
});

/* -- Tab persistence ---------------------------------------- */
function restoreTab() {
    const saved = sessionStorage.getItem('storeTab') || 'browse';
    const btn   = document.querySelector(`.store-tab[data-tab="${saved}"]`);
    if (btn) {
        switchStoreTab(saved, btn);
    }
}

/* -- Live wallet -------------------------------------------- */
async function fetchLiveWallet() {
    if (!token) return;
    try {
        const res = await fetch('/api/payment/wallet', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) return;
        const data  = await res.json();
        cashBalance   = parseFloat(data.cashBalance   || 0);
        pointsBalance = parseInt(data.pointsBalance  || 0);

        const stored         = JSON.parse(localStorage.getItem('studentSession') || '{}');
        stored.cashBalance   = cashBalance;
        stored.points        = pointsBalance;
        localStorage.setItem('studentSession', JSON.stringify(stored));

        const balCash = document.getElementById('balanceCash');
        const balPts  = document.getElementById('balancePoints');
        const navAmt  = document.getElementById('navWalletAmt');
        const navBadge = document.getElementById('navWalletBadge');
        if (balCash)  balCash.textContent  = 'M' + cashBalance.toFixed(2);
        if (balPts)   balPts.textContent   = pointsBalance;
        if (navAmt)   navAmt.textContent   = cashBalance.toFixed(2);
        if (navBadge) navBadge.style.display = 'flex';
    } catch (_) {
        const stored   = JSON.parse(localStorage.getItem('studentSession') || '{}');
        cashBalance    = parseFloat(stored.cashBalance || 0);
        pointsBalance  = parseInt(stored.points       || 0);
    }
}

/* -- Nav ---------------------------------------------------- */
function renderNav() {
    const navAvatar  = document.getElementById('navAvatar');
    const navPts     = document.getElementById('navPoints');
    const balPts     = document.getElementById('balancePoints');
    const balCash    = document.getElementById('balanceCash');
    if (navAvatar) navAvatar.textContent = session?.avatar || '?';
    if (navPts)    navPts.textContent    = pointsBalance;
    if (balPts)    balPts.textContent    = pointsBalance;
    if (balCash)   balCash.textContent   = 'M' + cashBalance.toFixed(2);
}

/* -- Bundle state ------------------------------------------- */
function applyBundleState() {
    const banner  = document.getElementById('storeBundleBanner');
    const starter = document.getElementById('starterPackBanner');
    if (!banner || !starter) return;
    if (bundleActive) {
        banner.style.display  = 'none';
        starter.style.display = 'flex';
    } else {
        banner.style.display  = 'flex';
        starter.style.display = 'none';
    }
}

/* -- Tab switching ------------------------------------------ */
function switchStoreTab(name, btn) {
    document.querySelectorAll('.store-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');

    // Build panel id: 'browse' -> 'panelBrowse', 'my-requests' -> 'panelMyRequests'
    const panelId = 'panel' + name.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
    const panel   = document.getElementById(panelId);
    if (panel) panel.classList.add('active');

    sessionStorage.setItem('storeTab', name);

    if (name === 'my-requests') loadMyRequests();
}

/* ============================================================
   BROWSE TAB
============================================================ */

let activeType    = 'all';
let activeSubject = 'all';
let activeSearch  = '';

const CATALOGUE = [
    { id:1,  type:'past-paper',     subject:'Mathematics', title:'Mathematics LGCSE 2023 Paper 1',   price:10, starterPack:true,  description:'Full past paper, November 2023' },
    { id:2,  type:'past-paper',     subject:'Physics',     title:'Physics LGCSE 2022 Paper 2',       price:10, starterPack:true,  description:'Full past paper, November 2022' },
    { id:3,  type:'notes',          subject:'Chemistry',   title:'Chemistry Summary Notes: Organic',  price:15, starterPack:true,  description:'Key reactions and mechanisms' },
    { id:4,  type:'marking-scheme', subject:'Mathematics', title:'Mathematics LGCSE 2023 Mark Scheme',price:8,  starterPack:false, description:'Official marking guide' },
    { id:5,  type:'video',          subject:'Physics',     title:'Electricity and Magnetism Walkthrough', price:20, starterPack:false, description:'90-minute video solution' },
    { id:6,  type:'worksheet',      subject:'Chemistry',   title:'Stoichiometry Practice Set',        price:5,  starterPack:false, description:'20 graded questions with answers' },
    { id:7,  type:'past-paper',     subject:'Biology',     title:'Biology LGCSE 2021 Paper 1',        price:10, starterPack:false, description:'Full past paper, November 2021' },
    { id:8,  type:'video',          subject:'Mathematics', title:'Calculus Step-by-Step',             price:25, starterPack:false, description:'Differentiation and integration' },
    { id:9,  type:'notes',          subject:'Biology',     title:'Cell Biology Summary Notes',        price:12, starterPack:false, description:'Detailed cell structure and function' },
    { id:10, type:'worksheet',      subject:'ICT',         title:'Spreadsheet Skills Worksheet',      price:5,  starterPack:false, description:'Excel exercises with answers' },
];

function renderResources() {
    applyFilters();
}

function applyFilters() {
    let filtered = CATALOGUE.slice();
    if (activeType    !== 'all') filtered = filtered.filter(r => r.type    === activeType);
    if (activeSubject !== 'all') filtered = filtered.filter(r => r.subject === activeSubject);
    if (activeSearch)            filtered = filtered.filter(r =>
        r.title.toLowerCase().includes(activeSearch)       ||
        r.description.toLowerCase().includes(activeSearch) ||
        r.subject.toLowerCase().includes(activeSearch)
    );

    const grid      = document.getElementById('resourcesGrid');
    const noResults = document.getElementById('noResults');
    if (!grid) return;

    if (!filtered.length) {
        grid.innerHTML = '';
        if (noResults) noResults.style.display = 'block';
        return;
    }
    if (noResults) noResults.style.display = 'none';

    const sData     = JSON.parse(localStorage.getItem('student_data_' + session?.studentId) || '{}');
    const purchased = new Set((sData.resourcePurchases || []).map(p => p.resourceId));

    const TYPE_ICON = {
        'past-paper':     'fa-file-alt',
        'video':          'fa-play-circle',
        'worksheet':      'fa-pencil-alt',
        'marking-scheme': 'fa-check-double',
        'notes':          'fa-sticky-note',
    };

    grid.innerHTML = filtered.map(r => {
        const isFree       = r.starterPack && bundleActive;
        const isOwned      = purchased.has(r.id);
        const icon         = TYPE_ICON[r.type] || 'fa-book';

        let badge, footerBtn;
        if (isFree || isOwned) {
            badge     = '<span class="card-badge free">' + (isFree ? 'FREE' : 'OWNED') + '</span>';
            footerBtn = '<button class="rc-btn rc-btn-access" onclick="accessResource(' + r.id + ')"><i class="fas fa-download"></i> Access</button>';
        } else if (bundleActive) {
            badge     = '<span class="card-badge" style="background:#EDE9FE;color:#5B21B6;">M' + r.price + '</span>';
            footerBtn = '<button class="rc-btn rc-btn-buy" onclick="openPurchaseModal(' + r.id + ')"><i class="fas fa-coins"></i> Buy — M' + r.price + '</button>';
        } else {
            badge     = '<span class="card-badge locked">LOCKED</span>';
            footerBtn = '<button class="rc-btn rc-btn-locked" onclick="showBundleModal()"><i class="fas fa-lock"></i> Locked</button>';
        }

        return '<div class="feature-card" style="cursor:default;">' +
            '<div class="card-header">' +
                '<div class="card-icon-wrap store"><i class="fas ' + icon + '"></i></div>' +
                badge +
            '</div>' +
            '<div class="card-body">' +
                '<div style="font-size:0.78rem;font-weight:700;color:#94A3B8;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">' + r.subject + '</div>' +
                '<h2 style="font-size:0.95rem;">' + r.title + '</h2>' +
                '<p>' + r.description + '</p>' +
            '</div>' +
            '<div class="card-footer">' + footerBtn + '</div>' +
        '</div>';
    }).join('');
}

function filterType(btn, type) {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeType = type;
    applyFilters();
}

function filterSubject() {
    const el = document.getElementById('subjectFilter');
    activeSubject = el ? el.value : 'all';
    applyFilters();
}

function filterSearch() {
    const el = document.getElementById('storeSearch');
    activeSearch = el ? el.value.toLowerCase() : '';
    applyFilters();
}

function resetFilters() {
    activeType = 'all'; activeSubject = 'all'; activeSearch = '';
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    const firstTab = document.querySelector('.filter-tab');
    if (firstTab) firstTab.classList.add('active');
    const sf = document.getElementById('subjectFilter');
    const ss = document.getElementById('storeSearch');
    if (sf) sf.value = 'all';
    if (ss) ss.value = '';
    applyFilters();
}

/* -- Purchase modal ----------------------------------------- */
let currentResourceId = null;

function openPurchaseModal(resourceId) {
    const r = CATALOGUE.find(x => x.id === resourceId);
    if (!r) return;
    currentResourceId = resourceId;

    document.getElementById('pmTitle').textContent     = r.title;
    document.getElementById('pmDesc').textContent      = r.description;
    document.getElementById('pmCashPrice').textContent = 'M' + r.price;
    document.getElementById('pmWalletAmt').textContent = 'M' + cashBalance.toFixed(2);

    const canAfford = cashBalance >= r.price;
    document.getElementById('pmPaySection').style.display   = canAfford ? 'block' : 'none';
    document.getElementById('pmTopupSection').style.display = canAfford ? 'none'  : 'block';
    document.getElementById('pmInsufficient').style.display = canAfford ? 'none'  : 'block';

    if (!canAfford) {
        const shortfall = (r.price - cashBalance).toFixed(2);
        document.getElementById('pmInsufficientText').textContent =
            'Insufficient balance. You need M' + shortfall + ' more.';
        document.getElementById('pmTopupNote').textContent =
            'Top up M' + shortfall + ' to your wallet to purchase this resource.';
    }

    document.getElementById('purchaseModal').classList.add('open');
}

async function purchaseWith(method) {
    if (method !== 'cash') return;
    const r = CATALOGUE.find(x => x.id === currentResourceId);
    if (!r) return;

    if (cashBalance < r.price) { showToast('Insufficient wallet balance.', 'error'); return; }

    try {
        const res = await fetch('/api/student/resource-purchases', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body:    JSON.stringify({ resourceId: r.id, method: 'cash', cashSpent: r.price }),
        });

        if (!res.ok) {
            const d = await res.json();
            showToast(d.error || 'Purchase failed.', 'error');
            return;
        }

        cashBalance -= r.price;
        const key   = 'student_data_' + session?.studentId;
        const sData = JSON.parse(localStorage.getItem(key) || '{}');
        sData.resourcePurchases = sData.resourcePurchases || [];
        sData.resourcePurchases.push({ resourceId: r.id, purchasedAt: new Date().toISOString() });
        sData.cashBalance = cashBalance;
        localStorage.setItem(key, JSON.stringify(sData));

        closePurchaseModal();
        renderNav();
        applyFilters();
        showSuccessToast('"' + r.title + '" unlocked!');
    } catch (_) {
        showToast('Network error. Please try again.', 'error');
    }
}

function accessResource(resourceId) {
    showToast('Opening resource...', 'info');
}

function closePurchaseModal(e) {
    if (e && e.target !== document.getElementById('purchaseModal')) return;
    document.getElementById('purchaseModal').classList.remove('open');
    currentResourceId = null;
}

/* ============================================================
   REQUEST TAB
============================================================ */

let selectedRequestType = null;

function selectRequestType(card) {
    document.querySelectorAll('.price-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedRequestType = card.dataset.type;

    const note = document.getElementById('variablePriceNote');
    if (note) note.style.display = selectedRequestType === 'custom' ? 'block' : 'none';
    if (selectedRequestType === 'custom') updateEstimate();
}

function updateEstimate() {
    const el    = document.getElementById('reqImages');
    const count = el ? el.files.length : 0;
    let est = 10;
    if (count <= 1) est = 10;
    else if (count <= 3) est = 20;
    else if (count <= 6) est = 35;
    else est = 50;
    const ep = document.getElementById('estimatedPrice');
    if (ep) ep.textContent = 'M' + est;
}

function previewImages(input) {
    const preview = document.getElementById('uploadPreview');
    if (!preview) return;
    preview.innerHTML = '';
    Array.from(input.files).slice(0, 5).forEach(file => {
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = e => {
                const img = document.createElement('img');
                img.src   = e.target.result;
                img.className = 'upload-thumb';
                preview.appendChild(img);
            };
            reader.readAsDataURL(file);
        } else {
            const pill = document.createElement('div');
            pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 10px;background:#F1F5F9;border-radius:6px;font-size:0.78rem;font-weight:700;color:#334155;';
            pill.innerHTML = '<i class="fas fa-file-pdf" style="color:#EF4444;"></i>' + file.name.slice(0, 20);
            preview.appendChild(pill);
        }
    });
    if (selectedRequestType === 'custom') updateEstimate();
}

async function submitRequest() {
    const errEl = document.getElementById('reqError');
    if (errEl) errEl.style.display = 'none';

    if (!selectedRequestType) {
        showReqError('Please select a request type.');
        return;
    }
    const subject     = (document.getElementById('reqSubject')?.value || '').trim();
    const description = (document.getElementById('reqDescription')?.value || '').trim();

    if (!subject)     { showReqError('Please select a subject.'); return; }
    if (!description) { showReqError('Please describe what you need.'); return; }

    const btn = document.getElementById('submitReqBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...'; }

    try {
        const formData = new FormData();
        formData.append('request_type', selectedRequestType);
        formData.append('subject',      subject);
        formData.append('description',  description);

        const files = document.getElementById('reqImages')?.files || [];
        Array.from(files).slice(0, 5).forEach(f => formData.append('images', f));

        const res  = await fetch('/api/solutions/request', {
            method:  'POST',
            headers: { 'Authorization': 'Bearer ' + token },
            body:    formData,
        });
        const data = await res.json();

        if (!res.ok) {
            showReqError(data.error || 'Failed to submit request.');
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Request'; }
            return;
        }

        // Reset form
        selectedRequestType = null;
        document.querySelectorAll('.price-card').forEach(c => c.classList.remove('selected'));
        if (document.getElementById('reqSubject'))      document.getElementById('reqSubject').value      = '';
        if (document.getElementById('reqDescription'))  document.getElementById('reqDescription').value  = '';
        if (document.getElementById('reqImages'))       document.getElementById('reqImages').value       = '';
        if (document.getElementById('uploadPreview'))   document.getElementById('uploadPreview').innerHTML = '';
        const note = document.getElementById('variablePriceNote');
        if (note) note.style.display = 'none';

        showToast("Request submitted! We'll notify you when it's ready.", 'success');

        setTimeout(() => {
            const myTab = document.querySelector('.store-tab[data-tab="my-requests"]');
            if (myTab) myTab.click();
        }, 1200);

    } catch (_) {
        showReqError('Network error. Check your connection and try again.');
    }

    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Request'; }
}

function showReqError(msg) {
    const el = document.getElementById('reqError');
    if (!el) return;
    el.textContent   = msg;
    el.style.display = 'block';
}

/* ============================================================
   MY REQUESTS TAB
============================================================ */

async function loadMyRequests() {
    const list = document.getElementById('myRequestsList');
    if (!list) return;
    list.innerHTML = '<div style="text-align:center;padding:40px;color:#94A3B8;"><i class="fas fa-spinner fa-spin" style="font-size:1.5rem;"></i></div>';

    if (!token) {
        list.innerHTML = '<div style="text-align:center;padding:40px;color:#94A3B8;"><p style="font-weight:600;">Please log in to view requests.</p></div>';
        return;
    }

    try {
        const res = await fetch('/api/solutions/my-requests', {
            headers: { 'Authorization': 'Bearer ' + token }
        });

        if (!res.ok) {
            list.innerHTML = '<div style="text-align:center;padding:40px;color:#94A3B8;"><p style="font-weight:600;">Could not load requests. The solutions feature may not be active yet.</p></div>';
            return;
        }

        const requests = await res.json();

        const hasNew = requests.some(r => r.status === 'fulfilled' && !r.is_paid);
        const dot    = document.getElementById('requestsNotifDot');
        if (dot) dot.style.display = hasNew ? 'inline-block' : 'none';

        if (!requests.length) {
            list.innerHTML =
                '<div style="text-align:center;padding:48px 20px;color:#94A3B8;">' +
                '<i class="fas fa-inbox" style="font-size:2.5rem;display:block;margin-bottom:12px;"></i>' +
                '<p style="font-weight:700;font-size:0.95rem;margin-bottom:8px;">No requests yet</p>' +
                '<p style="font-size:0.82rem;font-weight:600;">Use the "Request a Solution" tab to ask a tutor for help.</p>' +
                '</div>';
            return;
        }

        const TYPE_LABELS = {
            'question-paper': 'Question Paper',
            'answer-sheet':   'Answer Sheet',
            'video-solution': 'Video Solution',
            'custom':         'Custom Request',
        };

        list.innerHTML = requests.map(r => {
            const price     = r.final_price || r.fixed_price;
            const typeClass = { 'question-paper':'type-paper','answer-sheet':'type-sheet','video-solution':'type-video','custom':'type-custom' }[r.request_type] || 'type-custom';

            let accessSection = '';
            if (r.status === 'fulfilled' && !r.is_paid) {
                accessSection =
                    '<div class="req-access-row">' +
                    '<button class="btn-access" onclick="checkAndAccess(' + r.id + ',' + (price || 0) + ')"><i class="fas fa-unlock"></i> Access Solution</button>' +
                    (r.fulfilled_by_name ? '<span class="req-fulfilled-by"><i class="fas fa-user-check"></i> Fulfilled by ' + r.fulfilled_by_name + '</span>' : '') +
                    '</div>';
            } else if (r.status === 'fulfilled' && r.is_paid) {
                accessSection =
                    '<div class="req-access-row">' +
                    '<button class="btn-access" style="background:#059669;" onclick="openSolution(' + r.id + ')"><i class="fas fa-folder-open"></i> Open Solution</button>' +
                    (r.fulfilled_by_name ? '<span class="req-fulfilled-by"><i class="fas fa-check-circle"></i> Fulfilled by ' + r.fulfilled_by_name + '</span>' : '') +
                    '</div>';
            } else if (r.status === 'pending') {
                accessSection = '<div class="req-access-row"><span style="color:#94A3B8;font-size:0.82rem;font-weight:600;"><i class="fas fa-clock"></i> Waiting for a tutor...</span></div>';
            } else if (r.status === 'in_progress') {
                accessSection = '<div class="req-access-row"><span style="color:#1E40AF;font-size:0.82rem;font-weight:600;"><i class="fas fa-spinner fa-spin"></i> A tutor is working on this...</span></div>';
            }

            return '<div class="req-card">' +
                '<div class="req-card-header">' +
                '<div><span class="req-type-badge ' + typeClass + '">' + (TYPE_LABELS[r.request_type] || r.request_type) + '</span></div>' +
                '<span class="req-status-badge status-' + r.status + '">' + r.status.replace('_', ' ') + '</span>' +
                '</div>' +
                '<div class="req-subject">' + r.subject + '</div>' +
                '<div class="req-desc">' + r.description + '</div>' +
                '<div class="req-meta">' +
                '<span><i class="fas fa-clock"></i>' + formatDate(r.created_at) + '</span>' +
                (r.image_count ? '<span><i class="fas fa-image"></i>' + r.image_count + ' image' + (r.image_count > 1 ? 's' : '') + '</span>' : '') +
                (price ? '<span><i class="fas fa-coins"></i>M' + parseFloat(price).toFixed(2) + '</span>' : '<span><i class="fas fa-coins"></i>Price pending</span>') +
                '</div>' +
                (r.solution_note ? '<div style="background:#F0FDF4;border-radius:8px;padding:10px 12px;margin-top:10px;font-size:0.82rem;font-weight:600;color:#065F46;"><i class="fas fa-comment"></i> <em>' + r.solution_note + '</em></div>' : '') +
                accessSection +
                '</div>';
        }).join('');

    } catch (_) {
        list.innerHTML = '<div style="text-align:center;padding:40px;color:#94A3B8;"><p style="font-weight:600;">Failed to load. Check your connection.</p></div>';
    }
}

async function checkAndAccess(requestId, price) {
    try {
        const res  = await fetch('/api/solutions/' + requestId + '/access-check', {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        const data = await res.json();

        if (data.alreadyPaid || data.canAccess) {
            showToast('Opening your solution...', 'success');
            return;
        }

        if (!data.canAfford) {
            const shortfall = data.shortfall.toFixed(2);
            if (confirm('You need M' + shortfall + ' more to access this solution (you have M' + data.balance.toFixed(2) + ', resource costs M' + data.price.toFixed(2) + ').\n\nTop up your wallet now?')) {
                window.location.href = 'payment_portal.html?mode=topup';
            }
            return;
        }

        if (confirm('Pay M' + data.price.toFixed(2) + ' from your wallet (M' + data.balance.toFixed(2) + ') to unlock this solution?')) {
            await payForRequest(requestId);
        }
    } catch (_) {
        showToast('Could not check access. Try again.', 'error');
    }
}

async function payForRequest(requestId) {
    try {
        const res  = await fetch('/api/solutions/' + requestId + '/pay', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        });
        const data = await res.json();

        if (!res.ok) {
            showToast(data.error || 'Payment failed.', 'error');
            return;
        }

        // Update wallet balance immediately from server response
        cashBalance = parseFloat(data.newBalance || 0);
        renderNav();

        // Sync to localStorage so nav badge updates
        const stored = JSON.parse(localStorage.getItem('studentSession') || '{}');
        stored.cashBalance = cashBalance;
        localStorage.setItem('studentSession', JSON.stringify(stored));
        const navAmt = document.getElementById('navWalletAmt');
        if (navAmt) navAmt.textContent = cashBalance.toFixed(2);
        const balCash = document.getElementById('balanceCash');
        if (balCash) balCash.textContent = 'M' + cashBalance.toFixed(2);

        showToast('Payment successful! Your solution is now unlocked.', 'success');
        // Reload requests so the card updates to show the open button
        await loadMyRequests();

        // Auto-open the solution
        setTimeout(() => openSolution(requestId), 600);

    } catch (_) {
        showToast('Network error. Try again.', 'error');
    }
}

// Currently open solution request id (for chat)
let currentSolutionId = null;

function openSolution(requestId) {
    const modal   = document.getElementById('solutionPreviewModal');
    const frame   = document.getElementById('solutionPreviewFrame');
    const spinner = document.getElementById('solutionPreviewSpinner');
    const errMsg  = document.getElementById('solutionPreviewError');
    const dlLink  = document.getElementById('solutionDownloadLink');

    if (!modal) return;

    currentSolutionId = requestId;

    // Reset file viewer
    frame.style.display   = 'none';
    frame.src             = '';
    spinner.style.display = 'flex';
    errMsg.style.display  = 'none';

    const url = '/api/solutions/' + requestId + '/view-solution?token=' + encodeURIComponent(token);
    dlLink.href = url;

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';

    frame.onload = () => {
        spinner.style.display = 'none';
        frame.style.display   = 'block';
    };
    frame.onerror = () => {
        spinner.style.display = 'none';
        errMsg.style.display  = 'block';
    };
    frame.src = url;

    // Load chat
    loadChat(requestId);
}

function closeSolutionModal() {
    const modal = document.getElementById('solutionPreviewModal');
    const frame = document.getElementById('solutionPreviewFrame');
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
    frame.src = '';
    currentSolutionId = null;
}

/* ── Solution Chat ─────────────────────────────────────────── */

async function loadChat(requestId) {
    const box     = document.getElementById('chatMessages');
    const counter = document.getElementById('chatCounter');
    const banner  = document.getElementById('chatLimitBanner');
    const inputRow = document.getElementById('chatInputRow');

    box.innerHTML = '<div style="text-align:center;padding:24px;color:#94A3B8;font-size:0.82rem;font-weight:600;">' +
                    '<i class="fas fa-spinner fa-spin"></i> Loading…</div>';

    try {
        const res  = await fetch('/api/solutions/' + requestId + '/chat?token=' + encodeURIComponent(token));
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();

        renderChatMessages(data.messages);
        updateChatMeta(data.studentCount, data.maxAllowed);

    } catch (_) {
        box.innerHTML = '<div style="text-align:center;padding:24px;color:#EF4444;font-size:0.82rem;font-weight:600;">' +
                        'Could not load chat. Try refreshing.</div>';
    }
}

function renderChatMessages(messages) {
    const box = document.getElementById('chatMessages');
    if (!messages.length) {
        box.innerHTML =
            '<div class="sol-chat-empty">' +
            '<i class="fas fa-comment-dots"></i>' +
            '<p>Have a question about this solution? Ask the tutor below.</p>' +
            '</div>';
        return;
    }
    box.innerHTML = messages.map(m => {
        const isStudent = m.sender_role === 'student';
        const time = new Date(m.created_at).toLocaleString('en-LS', {
            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
        });
        return '<div class="sol-chat-msg ' + (isStudent ? 'msg-student' : 'msg-tutor') + '">' +
               '<div class="sol-chat-bubble">' + escChat(m.message) + '</div>' +
               '<div class="sol-chat-meta">' + escChat(m.sender_name) + ' · ' + time + '</div>' +
               '</div>';
    }).join('');
    // Scroll to bottom
    box.scrollTop = box.scrollHeight;
}

function updateChatMeta(used, max) {
    const counter  = document.getElementById('chatCounter');
    const banner   = document.getElementById('chatLimitBanner');
    const inputRow = document.getElementById('chatInputRow');
    const input    = document.getElementById('chatInput');
    const sendBtn  = document.getElementById('chatSendBtn');

    const remaining = max - used;
    counter.textContent = used + ' / ' + max + ' messages used';
    counter.style.color = remaining <= 1 ? '#EF4444' : '#94A3B8';

    if (used >= max) {
        banner.style.display   = 'block';
        inputRow.style.display = 'none';
    } else {
        banner.style.display   = 'none';
        inputRow.style.display = 'flex';
        input.placeholder = remaining === 1
            ? 'Last message — make it count!'
            : 'Type your question… (' + remaining + ' left)';
    }
}

async function sendChatMessage() {
    if (!currentSolutionId) return;
    const input   = document.getElementById('chatInput');
    const sendBtn = document.getElementById('chatSendBtn');
    const message = input.value.trim();
    if (!message) return;

    sendBtn.disabled = true;
    sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        const res  = await fetch('/api/solutions/' + currentSolutionId + '/chat', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body:    JSON.stringify({ message }),
        });
        const data = await res.json();

        if (!res.ok) {
            showToast(data.error || 'Failed to send message.', 'error');
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';
            return;
        }

        input.value = '';
        // Re-fetch full chat so everything is in sync
        await loadChat(currentSolutionId);

    } catch (_) {
        showToast('Network error. Try again.', 'error');
    }

    sendBtn.disabled = false;
    sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';
}

function escChat(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/\n/g, '<br>');
}

/* -- Bundle / modals --------------------------------------- */
function showBundleModal()  { document.getElementById('bundleModal').classList.add('open'); }
function closeBundleModal(e) {
    if (e && e.target !== document.getElementById('bundleModal')) return;
    document.getElementById('bundleModal').classList.remove('open');
}

/* -- Toast / success --------------------------------------- */
function showToast(msg, type) {
    const colors = { success:'#10B981', info:'#0EA5E9', error:'#EF4444' };
    const toast  = document.createElement('div');
    toast.style.cssText = 'position:fixed;bottom:90px;left:50%;transform:translateX(-50%);' +
        'background:' + (colors[type]||colors.info) + ';color:white;' +
        'padding:12px 24px;border-radius:50px;font-family:"Nunito",sans-serif;' +
        'font-size:0.875rem;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,0.15);';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

function showSuccessToast(msg) {
    const el = document.getElementById('purchaseSuccess');
    const tx = document.getElementById('purchaseSuccessText');
    if (!el || !tx) return;
    tx.textContent    = msg;
    el.style.display  = 'flex';
    setTimeout(() => { el.style.display = 'none'; }, 3000);
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-LS', { day:'numeric', month:'short', year:'numeric' });
}