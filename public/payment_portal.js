// ============================================================
// payment_portal.js
// Handles two modes:
//   'bundle'   — Core Bundle activation (M50, bundle inactive)
//   'topup'    — Wallet top-up (any amount, bundle already active)
// Mode is detected automatically on load from the student session.
// ============================================================

/* ── Session ──────────────────────────────────────────────── */
const session = JSON.parse(localStorage.getItem('studentSession') || 'null');
if (!session) window.location.href = 'student_login.html';

const token = localStorage.getItem('studentToken');

/* ── Detect mode ──────────────────────────────────────────── */
// Check URL param first (e.g. payment_portal.html?mode=topup)
// then fall back to session bundle state
const urlParams   = new URLSearchParams(window.location.search);
const forcedMode  = urlParams.get('mode'); // 'bundle' or 'topup'
const bundleActive = session.coreBundleActive || false;
const subjectParam = urlParams.get('subject') || '';
const MODE = forcedMode || (bundleActive ? 'topup' : 'bundle');

/* ── State ────────────────────────────────────────────────── */
let selectedMethod   = null;
let paymentRequestId = null;
let pollInterval     = null;
let pollCountdown    = 15;
let pollAttempts     = 0;
const MAX_POLL_ATTEMPTS = 40; // 40 x 15s = 10 minutes

/* ── Boot ─────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', function() {
    // Nav
    document.getElementById('navAvatar').textContent = session.avatar || '?';
    document.getElementById('navPoints').textContent  = session.points || 0;

    const cashBal = parseFloat(session.cashBalance || 0);
    if (cashBal > 0) {
        document.getElementById('navCash').textContent    = cashBal.toFixed(2);
        document.getElementById('navWallet').style.display = 'flex';
    }

    applyMode();
});

/* ── Apply mode-specific UI ───────────────────────────────── */
function applyMode() {
    if (MODE === 'topup') {
        // Header
        document.getElementById('headerEmoji').textContent    = '💳';
        document.getElementById('headerTitle').textContent    = 'Top Up Wallet';
        document.getElementById('headerSubtitle').textContent = 'Add funds to your wallet to purchase resources and more';
        const priceTag = document.getElementById('headerPriceTag');
        priceTag.className = 'topup-price-tag';
        priceTag.innerHTML = '<i class="fas fa-wallet"></i> Any Amount';

        document.getElementById('navBrandTitle').textContent = 'Wallet Top-Up';

        // Step 1 label
        document.getElementById('s1Label').textContent = 'STEP 1 OF 3';

        // Step 2
        document.getElementById('s2Label').textContent = 'STEP 2 OF 3';
        document.getElementById('s2Title').textContent = MODE === 'study_plan'
            ? 'Pay M10 for your ' + (subjectParam || '') + ' Study Plan'
            : 'Who will be making the payment?';
        document.getElementById('walletInfoBox').style.display = 'flex';
        document.getElementById('amountNote').style.display    = 'block';
        document.getElementById('currentWalletBal').textContent =
            parseFloat(session.cashBalance || 0).toFixed(2);

        // Step 2 button
        document.getElementById('s2SubmitBtn').className = 'btn-pay green';

    } else {
        // Bundle mode — defaults already set in HTML
        document.getElementById('navBrandTitle').textContent   = 'Activate Bundle';
        document.getElementById('walletInfoBox').style.display = 'none';
        document.getElementById('amountNote').style.display    = 'none';
    }

    // Step 3 polling sub-text
    var pollSub = document.querySelector('#pollStatus .poll-sub');
    if (pollSub) {
        pollSub.textContent = MODE === 'topup'
            ? 'Your guardian should now send any amount using the merchant number above. Once LearnHub confirms receipt, the exact amount paid will be credited to your wallet. You will be notified automatically.'
            : MODE === 'study_plan'
            ? 'Once the M10 payment is made, your study plan for ' + (subjectParam || 'this subject') + ' will be unlocked automatically.'
            : 'Once your parent or guardian completes the M50 payment, LearnHub will process it automatically. This page checks every few seconds.';
    }

    updateWhatNextList();
}

function updateWhatNextList() {
    const list = document.getElementById('whatNextList');
    if (MODE === 'topup') {
        list.innerHTML =
            '<li>1. Your guardian sends any amount to the merchant number above</li>' +
            '<li>2. LearnHub receives and verifies the payment</li>' +
            '<li>3. The exact amount paid is credited to your wallet</li>' +
            '<li>4. If it doesn\'t appear within 24 hours, contact support</li>';
    } else {
        list.innerHTML =
            '<li>1. Your guardian sends M50 to the merchant number above</li>' +
            '<li>2. LearnHub receives and verifies the payment</li>' +
            '<li>3. Your bundle activates automatically — no action needed</li>' +
            '<li>4. If it doesn\'t activate within 24 hours, contact support</li>';
    }
}

/* ── Step navigation ──────────────────────────────────────── */
function goToStep(n) {
    document.querySelectorAll('.step-card').forEach(function(c) { c.classList.remove('active'); });
    document.getElementById('step' + n).classList.add('active');
    updateDots(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateDots(activeStep) {
    for (var i = 1; i <= 4; i++) {
        var dot = document.getElementById('dot' + i);
        if (!dot) continue;
        dot.className = 'dot';
        if (i < activeStep) dot.classList.add('done');
        else if (i === activeStep) dot.classList.add('active');
    }
}

/* ── Step 1: Select method ────────────────────────────────── */
function selectMethod(method) {
    selectedMethod = method;
    document.getElementById('btnMpesa').classList.toggle('selected', method === 'mpesa');
    document.getElementById('btnEcocash').classList.toggle('selected', method === 'ecocash');
}

function goToStep2() {
    hideError('s1Error');
    if (!selectedMethod) {
        showError('s1Error', 'Please select a payment method first.');
        return;
    }
    goToStep(2);
}

/* ── Step 2: Submit payment request ───────────────────────── */
async function submitPaymentRequest() {
    hideError('s2Error');

    var phone = document.getElementById('payerPhone').value.trim();
    if (!/^[56]\d{7}$/.test(phone)) {
        showError('s2Error', 'Please enter a valid 8-digit phone number.');
        return;
    }

    var btn     = document.getElementById('s2SubmitBtn');
    var btnText = document.getElementById('step2BtnText');
    btn.disabled        = true;
    btnText.textContent = 'Sending...';

    try {
        var response = await fetch('/api/payment/request', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token,
            },
            body: JSON.stringify({
                method:     selectedMethod,
                payerPhone: phone,
                purpose:    MODE === 'topup' ? 'wallet_topup' : MODE === 'study_plan' ? 'study_plan' : 'bundle',
            }),
        });

        var data = await response.json();

        if (!response.ok) {
            showError('s2Error', data.error || 'Failed to create payment request.');
            btn.disabled        = false;
            btnText.textContent = 'Get Payment Instructions';
            return;
        }

        paymentRequestId = data.requestId;
        renderInstructions(data);
        goToStep(3);
        startPolling();

    } catch (err) {
        showError('s2Error', 'Could not reach the server. Please check your connection and try again.');
        btn.disabled        = false;
        btnText.textContent = 'Get Payment Instructions';
    }
}

/* ── Render step 3 ────────────────────────────────────────── */
function renderInstructions(data) {
    var methodLabel = data.method === 'mpesa' ? 'Mpesa' : 'EcoCash';
    var amountLabel = MODE === 'topup' ? 'any amount' : 'M50';

    document.getElementById('s3Title').textContent        = 'Send ' + amountLabel + ' via ' + methodLabel;
    document.getElementById('merchantNumber').textContent = data.merchantNumber;
    document.getElementById('merchantMethod').textContent = methodLabel + ' Merchant Number';
    document.getElementById('paymentReference').textContent = data.reference || session.fullName;

    // Update the poll spinner title
    var pollText = document.querySelector('#pollStatus .poll-text');
    if (pollText) {
        pollText.textContent = MODE === 'topup'
            ? 'Top-up request submitted — waiting for payment…'
            : 'Waiting for payment…';
    }

    var list  = document.getElementById('instructionsList');
    var steps = data.instructions || [];
    list.innerHTML = steps.map(function(step, i) {
        return '<li><span class="step-num">' + (i + 1) + '</span><span>' + step + '</span></li>';
    }).join('');
}

/* ── Polling ──────────────────────────────────────────────── */
function startPolling() {
    if (!paymentRequestId) return;

    pollCountdown = 15;
    pollAttempts  = 0;
    updatePollTimer();

    pollInterval = setInterval(async function() {
        pollCountdown--;
        updatePollTimer();

        if (pollCountdown <= 0) {
            pollCountdown = 15;
            pollAttempts++;

            if (pollAttempts >= MAX_POLL_ATTEMPTS) {
                clearInterval(pollInterval);
                var titleEl = document.querySelector('#pollStatus .poll-text');
                var subEl   = document.querySelector('#pollStatus .poll-sub');
                if (titleEl) titleEl.textContent = 'Still waiting for payment...';
                if (subEl)   subEl.textContent   = "You can leave this page — we'll add the funds automatically once payment is confirmed. Check your dashboard later.";
                return;
            }

            await checkPaymentStatus();
        }
    }, 1000);
}

function updatePollTimer() {
    var el = document.getElementById('pollTimer');
    if (el) el.textContent = 'Checking in ' + pollCountdown + 's';
}

async function checkPaymentStatus() {
    try {
        var res = await fetch('/api/payment/status/' + paymentRequestId, {
            headers: { 'Authorization': 'Bearer ' + token },
        });
        if (!res.ok) return;

        var data = await res.json();

        // For bundle mode: trigger success when request is matched OR bundle just activated
        // For topup mode: ONLY trigger when this specific request is matched (status === 'matched')
        // Never use data.bundle_active alone — it's always true for top-up users
        var shouldSucceed = false;
        if (MODE === 'bundle') {
            shouldSucceed = data.status === 'matched' || data.bundle_active;
        } else {
            // Top-up: only the request status matters
            shouldSucceed = data.status === 'matched';
        }

        if (shouldSucceed) {
            clearInterval(pollInterval);
            showSuccessScreen(data);
        }
    } catch (_) {
        // Silent — keep polling
    }
}

/* ── Success screen ───────────────────────────────────────── */
function showSuccessScreen(data) {
    var nowIso  = new Date().toISOString();
    var cashBal = parseFloat(data.cash_balance || 0).toFixed(2);

    if (MODE === 'bundle') {
        // Sync session for bundle activation
        session.coreBundleActive  = true;
        session.bundleActivatedAt = nowIso;
        localStorage.setItem('studentSession', JSON.stringify(session));

        var key   = 'student_data_' + session.studentId;
        var sData = JSON.parse(localStorage.getItem(key) || '{}');
        sData.coreBundleActive      = true;
        sData.coreBundleActivatedAt = nowIso;
        sData.bundleActivatedAt     = nowIso;
        sData.pointsBalance         = (sData.pointsBalance || 0) + 100;
        sData.cashBalance           = parseFloat(cashBal);
        localStorage.setItem(key, JSON.stringify(sData));

        document.getElementById('successTitle').textContent    = 'Bundle Activated! 🎉';
        document.getElementById('successSubtitle').textContent = 'Your Core Bundle is now active. You have access to all Pro features.';
        document.getElementById('successDetails').innerHTML =
            '<div style="font-weight:800; font-size:0.85rem; color:#5B21B6; margin-bottom:8px;">✅ What\'s unlocked:</div>' +
            '<ul style="list-style:none; padding:0; margin:0;">' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#4C1D95;">⚡ Unlimited Exam Arena games</li>' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#4C1D95;">📅 Pro Study Plans (multi-subject)</li>' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#4C1D95;">📚 Resources Store access</li>' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#4C1D95;">⭐ +100 LearnHub Points</li>' +
            '</ul>';

        if (data.bundle_expires_at) {
            var exp = new Date(data.bundle_expires_at);
            document.getElementById('bundleExpiryNote').textContent =
                'Bundle active until ' + exp.toLocaleDateString('en-LS', { day: 'numeric', month: 'long', year: 'numeric' });
        }

    } else {
        // Top-up mode
        var key2   = 'student_data_' + session.studentId;
        var sData2 = JSON.parse(localStorage.getItem(key2) || '{}');
        sData2.cashBalance = parseFloat(cashBal);
        localStorage.setItem(key2, JSON.stringify(sData2));

        session.cashBalance = parseFloat(cashBal);
        localStorage.setItem('studentSession', JSON.stringify(session));

        document.getElementById('successTitle').textContent    = 'Wallet Topped Up! 💰';
        document.getElementById('successSubtitle').textContent = 'Your payment has been received and added to your wallet.';
        document.getElementById('successDetails').innerHTML =
            '<div style="font-weight:800; font-size:0.85rem; color:#065F46; margin-bottom:8px; color:#059669;">💳 Wallet updated:</div>' +
            '<ul style="list-style:none; padding:0; margin:0;">' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#065F46;">💵 New balance: M' + cashBal + '</li>' +
            '<li style="padding:4px 0; font-size:0.85rem; font-weight:600; color:#065F46;">🛍️ Use your balance to purchase resources</li>' +
            '</ul>';
        document.getElementById('successDetails').style.background = '#F0FDF4';

        document.getElementById('bundleExpiryNote').textContent = '';
    }

    // Update wallet chip
    document.getElementById('walletBalDisplay').textContent = 'M' + cashBal;

    // Fire browser notification
    firePaymentNotification();

    goToStep(4);
}

/* ── Browser notification ─────────────────────────────────── */
function firePaymentNotification() {
    var title = MODE === 'bundle'
        ? 'Bundle Activated! \uD83C\uDF89'
        : 'Wallet Topped Up! \uD83D\uDCB0';
    var body = MODE === 'bundle'
        ? 'Your Core Bundle is now active! Exam Arena, Pro Study Plans and the Resources Store are all unlocked.'
        : 'Your wallet has been topped up. You can now spend your balance on resources.';
    var icon = '/favicon.ico';

    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
        sendNotification(title, body, icon);
    } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(function(permission) {
            if (permission === 'granted') sendNotification(title, body, icon);
        });
    }
}

function sendNotification(title, body, icon) {
    try {
        var n = new Notification(title, { body: body, icon: icon });
        n.onclick = function() { window.focus(); n.close(); };
    } catch (_) {}
}

/* ── UI helpers ───────────────────────────────────────────── */
function showError(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent   = msg;
    el.style.display = 'block';
}

function hideError(id) {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
}

/* ── Cleanup ──────────────────────────────────────────────── */
window.addEventListener('beforeunload', function() {
    if (pollInterval) clearInterval(pollInterval);
});