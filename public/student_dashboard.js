// =============================================
// STUDENT DASHBOARD — JavaScript
// =============================================

/* ---------- Session & Auth ---------- */

// requireAuth() is provided by auth.js (loaded before this script)
const session = LearnHubAuth.requireAuth();
if (!session) throw new Error('Not authenticated'); // auth.js already redirected

const token = localStorage.getItem('studentToken');

// ── localStorage helpers (offline/fallback) ──
function getStudentData() {
    const key = `student_data_${session.studentId}`;
    return JSON.parse(localStorage.getItem(key) || '{}');
}

function saveStudentData(data) {
    const key = `student_data_${session.studentId}`;
    localStorage.setItem(key, JSON.stringify(data));
}

/* ---------- Boot: sync profile from server then populate ---------- */

async function init() {
    // First paint from localStorage so the page feels instant
    populateDashboard();

    // Sync real data from server — always fetches live balance from DB
    try {
        await LearnHubAuth.syncProfile();
        const freshSession = JSON.parse(localStorage.getItem('studentSession') || 'null');
        if (freshSession) Object.assign(session, freshSession);
    } catch (_) {}

    // Always fetch the live wallet balance separately — ensures top-ups show immediately
    await fetchLiveWallet();

    // Check pending payment
    await checkPendingPayment();

    // Fetch live stats
    try {
        await fetchLiveStats();
    } catch (_) {}

    // Final repaint with all synced data
    populateDashboard();
    fetchLeaderboardRank();
}

/* ---------- Fetch live wallet balance from server ---------- */

async function fetchLiveWallet() {
    if (!token) return;
    try {
        const res = await fetch('/api/payment/wallet', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) return;
        const data = await res.json();

        // Write fresh balance to both storage locations
        const stored = JSON.parse(localStorage.getItem('studentSession') || '{}');
        stored.cashBalance = data.cashBalance;
        stored.points      = data.pointsBalance;
        localStorage.setItem('studentSession', JSON.stringify(stored));
        Object.assign(session, { cashBalance: data.cashBalance, points: data.pointsBalance });

        const key   = `student_data_${session.studentId}`;
        const sData = JSON.parse(localStorage.getItem(key) || '{}');
        sData.cashBalance   = data.cashBalance;
        sData.pointsBalance = data.pointsBalance;
        localStorage.setItem(key, JSON.stringify(sData));

    } catch (_) {
        // Network error — localStorage values used as fallback
    }
}

/* ---------- Check for pending payment request ---------- */

async function checkPendingPayment() {
    if (!token) return;
    try {
        const res = await fetch('/api/payment/pending', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.status === 404) return;
        if (!res.ok) return;

        const data = await res.json();

        const stored = JSON.parse(localStorage.getItem('studentSession') || '{}');
        stored.bundlePending       = data.hasPending || false;
        stored.pendingPurpose      = data.request?.purpose || null; // 'bundle' or 'wallet_topup'
        localStorage.setItem('studentSession', JSON.stringify(stored));

        session.bundlePending  = stored.bundlePending;
        session.pendingPurpose = stored.pendingPurpose;
    } catch (_) {
        // Server unreachable — leave as stored
    }
}

/* ---------- Fetch live stats from the leaderboard API ---------- */

async function fetchLiveStats() {
    try {
        const res = await fetch('/api/student/leaderboard', {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        if (!res.ok) return;

        const entries = await res.json();
        const mine = entries.find(e => e.username === session.username);
        if (!mine) return;

        // Update localStorage with server-side stats
        const data = getStudentData();
        data.totalGamesPlayed = mine.games_played  || data.totalGamesPlayed || 0;
        data.bestScore        = mine.best_score    || data.bestScore || 0;
        data.bestStreak       = mine.best_streak   || data.bestStreak || 0;
        data.totalScore       = mine.total_score   || data.totalScore || 0;
        saveStudentData(data);
    } catch (_) {
        // Silent — localStorage fallback is already shown
    }
}

/* ---------- Populate UI ---------- */

function populateDashboard() {
    const data    = getStudentData();
    const sData   = JSON.parse(localStorage.getItem('studentSession') || '{}');

    // Use server-synced session values where available
    const points    = sData.points     ?? data.pointsBalance ?? 0;
    const cash      = sData.cashBalance ?? data.cashBalance  ?? 0;
    const isActive  = sData.coreBundleActive ?? data.coreBundleActive ?? false;

    // ── Nav ──
    document.getElementById('navAvatar').textContent = session.avatar || '?';
    document.getElementById('navPoints').textContent = points;

    // ── Welcome banner ──
    const firstName = (session.fullName || 'Student').split(' ')[0];
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    document.getElementById('welcomeMsg').textContent = `${greeting}, ${firstName}! 👋`;
    document.getElementById('welcomeSub').textContent = `${session.grade || ''} · ${session.school || ''}`;
    document.getElementById('streakNum').textContent = data.bestStreak || 0;

    // ── Stats row ──
    document.getElementById('statGames').textContent  = data.totalGamesPlayed || 0;
    document.getElementById('statScore').textContent  = data.bestScore || 0;
    document.getElementById('statStreak').textContent = data.bestStreak || 0;
    document.getElementById('statPoints').textContent = points;

    // ── Feature card mini-stats ──
    document.getElementById('examStat').textContent =
        `${data.totalGamesPlayed || 0} games played`;

    const studyStatEl = document.getElementById('studyStat');
    if (studyStatEl) {
        const plans = data.studyPlans || [];
        studyStatEl.textContent = plans.length > 0
            ? `${plans.length} plan${plans.length > 1 ? 's' : ''} active`
            : 'No active plan';
    }

    const storeStatEl = document.getElementById('storeStat');
    if (storeStatEl) {
        const purchases = data.resourcePurchases || [];
        const starterCount = isActive ? 8 : 0;
        const total = purchases.length + starterCount;
        storeStatEl.textContent = total > 0
            ? `${total} resource${total > 1 ? 's' : ''} owned`
            : isActive ? 'Store unlocked' : 'Activate bundle first';
    }

    // ── Wallet panel (below bundle banner) ──
    updateWalletPanel(isActive, cash, points);

    // ── Bundle banner ──
    const isPending      = sData.bundlePending   || false;
    const pendingPurpose = sData.pendingPurpose   || 'bundle';
    const activatedAt    = sData.bundleActivatedAt || null;
    updateBundleUI(isActive, sData.bundleExpiresAt, isPending, activatedAt, pendingPurpose);
}

/* ---------- Wallet panel ---------- */

function updateWalletPanel(isActive, cash, points) {
    const panel = document.getElementById('walletPanel');
    if (!panel) return;

    // Always show wallet panel when bundle is active (even at M0.00)
    if (isActive) {
        panel.classList.add('visible');
        const cashEl   = document.getElementById('walletCash');
        const pointsEl = document.getElementById('walletPoints');
        if (cashEl)   cashEl.textContent   = parseFloat(cash || 0).toFixed(2);
        if (pointsEl) pointsEl.textContent = points || 0;

        // Also update the nav wallet badge
        const navWallet = document.getElementById('navWallet');
        const navCash   = document.getElementById('navCash');
        if (navWallet && navCash) {
            navCash.textContent         = parseFloat(cash || 0).toFixed(2);
            navWallet.style.display     = 'flex';
        }
    } else {
        panel.classList.remove('visible');
        const navWallet = document.getElementById('navWallet');
        if (navWallet) navWallet.style.display = 'none';
    }
}

function scrollToWallet() {
    const panel = document.getElementById('walletPanel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- Bundle UI ---------- */

// Tracks the auto-hide timer so we can cancel it if needed
let bundleBannerTimer = null;

function updateBundleUI(isActive, expiresAt, isPending, activatedAt, pendingPurpose) {
    const banner     = document.getElementById('bundleBanner');
    const btn        = document.getElementById('bundleBtn');
    const title      = document.getElementById('bundleTitle');
    const desc       = document.getElementById('bundleDesc');
    const expiry     = document.getElementById('bundleExpiry');
    const examBadge  = document.getElementById('examBadge');
    const studyBadge = document.getElementById('studyBadge');
    const storeBadge = document.getElementById('storeBadge');

    if (isActive) {
        banner.classList.add('active');
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Bundle Active';
        btn.classList.add('activated');
        btn.onclick = null;
        title.textContent = '✅ Core Bundle Active';
        desc.textContent  = 'You have access to all Pro features and starter resources.';

        if (expiry && expiresAt) {
            const exp = new Date(expiresAt);
            expiry.textContent = `Expires ${exp.toLocaleDateString('en-LS', { day: 'numeric', month: 'long', year: 'numeric' })}`;
        }

        examBadge.textContent  = 'UNLIMITED';
        examBadge.className    = 'card-badge free';
        studyBadge.textContent = 'PRO';
        studyBadge.className   = 'card-badge pro';
        storeBadge.textContent = 'UNLOCKED';
        storeBadge.className   = 'card-badge free';

        // ── Auto-hide the banner 10 minutes after activation ──
        // Only show the banner if it was activated recently (within 10 min)
        if (activatedAt) {
            const activatedMs  = new Date(activatedAt).getTime();
            const nowMs        = Date.now();
            const elapsedMs    = nowMs - activatedMs;
            const tenMinMs     = 10 * 60 * 1000;
            const remainingMs  = tenMinMs - elapsedMs;

            if (elapsedMs > tenMinMs) {
                // Already past 10 minutes — hide immediately
                banner.style.display = 'none';
            } else {
                // Still within 10 minutes — show, then schedule hide
                banner.style.display = '';

                // Fire browser notification only if this is a fresh activation
                // (activated within last 30 seconds = just happened)
                if (elapsedMs < 30_000) {
                    firePaymentNotification();
                }

                // Schedule the banner to disappear when time is up
                if (bundleBannerTimer) clearTimeout(bundleBannerTimer);
                bundleBannerTimer = setTimeout(() => {
                    banner.style.transition = 'opacity 0.6s ease';
                    banner.style.opacity    = '0';
                    setTimeout(() => {
                        banner.style.display = 'none';
                        banner.style.opacity = '';
                    }, 650);
                }, remainingMs);
            }
        } else {
            // No activatedAt timestamp available — hide the banner (old activation)
            banner.style.display = 'none';
        }

    } else if (isPending && pendingPurpose === 'wallet_topup') {
        // Wallet top-up pending — bundle already active, don't touch banner state
        // Instead show a small wallet top-up pending toast/note (not the bundle banner)
        banner.style.display = 'none'; // hide bundle banner entirely for topup pending
        showToast('💳 Wallet top-up pending — we\'ll add the funds once payment is confirmed.', 'info');

    } else if (isPending) {
        // Bundle pending — not yet active
        banner.style.display = '';
        banner.classList.remove('active');
        banner.style.background  = 'linear-gradient(135deg, #FFF7ED, #FFEDD5)';
        banner.style.borderColor = '#FED7AA';
        title.textContent = '⏳ Payment Pending';
        desc.textContent  = "We're waiting for your guardian's payment. Your bundle will activate automatically once it's processed.";
        btn.innerHTML     = '<i class="fas fa-clock"></i> Awaiting Payment';
        btn.style.background = '#F59E0B';
        btn.style.cursor     = 'default';
        btn.onclick = null;

    } else {
        banner.style.display = '';
        banner.classList.remove('active');
        banner.style.background  = '';
        banner.style.borderColor = '';
        btn.style.background     = '';
        btn.style.cursor         = '';
        btn.innerHTML = '<i class="fas fa-lock-open"></i> Activate — M50';
        btn.classList.remove('activated');
        btn.onclick = showBundleModal;
    }
}

/* ---------- Browser notification on payment success ---------- */

function firePaymentNotification() {
    const title   = 'Payment Successful 🎉';
    const body    = 'Your Core Bundle is now active! You have access to Exam Arena, Pro Study Plans, and the Resources Store.';
    const icon    = '/favicon.ico'; // use your site favicon

    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
        sendBrowserNotification(title, body, icon);
    } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                sendBrowserNotification(title, body, icon);
            }
        });
    }
}

function sendBrowserNotification(title, body, icon) {
    try {
        const n = new Notification(title, { body, icon });
        n.onclick = () => {
            window.focus();
            n.close();
        };
        // Also show an in-page toast
        showToast('🎉 Payment confirmed! Core Bundle is now active.', 'success');
    } catch (_) {
        // Notifications not supported — just show toast
        showToast('🎉 Payment confirmed! Core Bundle is now active.', 'success');
    }
}

/* ---------- Bundle modal ---------- */

function showBundleModal() {
    document.getElementById('bundleModal').classList.add('open');
}

function hideBundleModal(e) {
    if (e && e.target !== document.getElementById('bundleModal')) return;
    document.getElementById('bundleModal').classList.remove('open');
}

/* ---------- Leaderboard rank ---------- */

async function fetchLeaderboardRank() {
    let entries = [];

    try {
        const res = await fetch('/api/student/leaderboard');
        if (res.ok) entries = await res.json();
    } catch (_) {
        // Fallback: build from localStorage
        const registered = JSON.parse(localStorage.getItem('registeredStudents') || '[]');
        const demos = [
            { id: 1, username: 'student1',       fullName: 'Mpho Mokoena',   avatar: 'MP' },
            { id: 2, username: 'grade11learner',  fullName: 'Lerato Sithole', avatar: 'LS' },
        ];
        [...demos, ...registered].forEach(s => {
            const sData = JSON.parse(localStorage.getItem(`student_data_${s.id}`) || '{}');
            if ((sData.totalGamesPlayed || 0) > 0) {
                entries.push({
                    username:    s.username,
                    full_name:   s.fullName || s.full_name,
                    total_score: sData.totalScore || 0,
                });
            }
        });
        const sd = getStudentData();
        if ((sd.totalGamesPlayed || 0) > 0) {
            const already = entries.some(e => e.username === session.username);
            if (!already) entries.push({
                username: session.username,
                full_name: session.fullName,
                total_score: sd.totalScore || 0
            });
        }
        entries.sort((a, b) => b.total_score - a.total_score);
    }

    if (entries.length === 0) return;

    const myEntry = entries.find(e => e.username === session.username);
    if (!myEntry) return;

    const myIdx    = entries.indexOf(myEntry);
    const myRank   = myIdx + 1;
    const above    = myIdx > 0 ? entries[myIdx - 1] : null;
    const ptsBehind = above ? Math.max(0, (above.total_score || 0) - (myEntry.total_score || 0)) : 0;

    const rankChip       = document.getElementById('rankChip');
    const rankText       = document.getElementById('rankText');
    const rankBehind     = document.getElementById('rankBehind');
    const rankBehindText = document.getElementById('rankBehindText');

    if (rankChip && rankText) {
        rankText.textContent = `#${myRank} overall`;
        rankChip.style.display = 'inline-flex';
        if (myRank === 1) rankChip.style.background = 'rgba(245,158,11,0.2)';
        else if (myRank <= 3) rankChip.style.background = 'rgba(148,163,184,0.2)';
    }

    if (rankBehind && rankBehindText && above && ptsBehind > 0) {
        rankBehindText.textContent = `${ptsBehind} pts behind ${above.full_name?.split(' ')[0] || 'the player above you'}`;
        rankBehind.style.display = 'block';
    }
}

/* ---------- Coming Soon modal ---------- */

function comingSoon(featureName) {
    document.getElementById('comingSoonTitle').textContent = featureName + ' — Coming Soon!';
    document.getElementById('comingSoonModal').classList.add('open');
}

function hideComingSoon(e) {
    if (e && e.target !== document.getElementById('comingSoonModal')) return;
    document.getElementById('comingSoonModal').classList.remove('open');
}

/* ---------- Chat (Ask Anything) ---------- */

function openChat() {
    document.getElementById('chatModal').classList.add('open');
    document.getElementById('chatInput').focus();
}

function closeChat() {
    document.getElementById('chatModal').classList.remove('open');
}

// The last few turns, so follow-up questions make sense
let chatHistory = [];
let chatBusy = false;

function addChatMessage(kind, text) {
    const messages = document.getElementById('chatMessages');
    const el = document.createElement('div');
    el.className = 'chat-msg ' + kind;
    el.textContent = text;
    el.style.whiteSpace = 'pre-wrap';
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
}

async function sendChat() {
    const input = document.getElementById('chatInput');
    const text  = input.value.trim().slice(0, 500);
    if (!text || chatBusy) return;
    chatBusy = true;

    addChatMessage('user', text);
    input.value = '';
    const typing = addChatMessage('typing', 'Thinking…');
    const turns = [...chatHistory, { role: 'user', content: text }];

    let reply;
    try {
        const res = await fetch('/api/ai/chat', {
            method:  'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + localStorage.getItem('studentToken'),
            },
            body: JSON.stringify({ messages: turns }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
            reply = data.reply;
            chatHistory = [...turns, { role: 'assistant', content: reply.slice(0, 2000) }].slice(-6);
        } else if (data.error === 'daily_limit') {
            reply = `You have used your ${data.limit} questions for today. Please come back tomorrow.`;
        } else if (res.status === 401 || res.status === 403) {
            reply = 'Your session has ended. Please log in again.';
        } else if (['ai_quota', 'ai_auth', 'ai_not_configured'].includes(data.error)) {
            reply = 'The AI Tutor is switched off for now. Please try again later, or ask a tutor.';
        } else {
            reply = 'The AI Tutor is unavailable right now. Please try again later.';
        }
    } catch (_) {
        reply = 'Could not reach LearnHub. Check your connection and try again.';
    }

    typing.remove();
    addChatMessage('bot', reply);
    chatBusy = false;
}

/* ---------- Logout ---------- */

function logout() {
    LearnHubAuth.logout();
}

/* ---------- Toast ---------- */

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const colors = { success: '#10B981', info: '#0EA5E9', error: '#EF4444' };
    toast.style.cssText = `
        position:fixed; bottom:90px; left:50%; transform:translateX(-50%);
        background:${colors[type] || colors.info}; color:white;
        padding:12px 24px; border-radius:50px; font-family:'Nunito',sans-serif;
        font-size:0.875rem; font-weight:700; z-index:9999;
        box-shadow:0 8px 24px rgba(0,0,0,0.15);
        animation: toastIn 0.3s ease;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

const toastStyle = document.createElement('style');
toastStyle.textContent = `
    @keyframes toastIn {
        from { opacity:0; transform:translateX(-50%) translateY(10px); }
        to   { opacity:1; transform:translateX(-50%) translateY(0); }
    }
`;
document.head.appendChild(toastStyle);

/* ---------- Init ---------- */
init();

/* ---------- My Bookings ---------- */
(async function loadMyBookings() {
    const list = document.getElementById('myBookings');
    if (!list) return;
    const show = lines => list.replaceChildren(...lines.map(line => {
        const li = document.createElement('li');
        li.textContent = line;
        li.style.padding = '6px 0';
        return li;
    }));
    try {
        const res = await fetch('/api/student/bookings', {
            headers: { 'Authorization': 'Bearer ' + localStorage.getItem('studentToken') },
        });
        if (!res.ok) throw new Error(res.status);
        const rows = await res.json();
        show(rows.length
            ? rows.map(b => `${b.subject} with ${b.tutor_name || 'a tutor'}, ${new Date(b.schedule).toLocaleString()}`)
            : ['No bookings yet. Book a tutor from the home page while logged in.']);
    } catch (_) {
        show(['Could not load your bookings.']);
    }
})();
