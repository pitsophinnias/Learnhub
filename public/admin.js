// ============================================================
// admin.js
// Main admin dashboard — bookings, contacts, stats, WebSocket.
// Added: pending solution requests count + pending payments count.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('adminToken');
    let adminId = null;
    let currentBookingLevel = 'high';

    // Redirect to login if no token
    if (!token) {
        window.location.href = 'admin_login.html';
        return;
    }

    // Decode token to get admin ID
    try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        adminId = decoded.id;
    } catch (error) {
        console.error('Error decoding token:', error);
        localStorage.removeItem('adminToken');
        window.location.href = 'admin_login.html';
        return;
    }

    // ── WebSocket ─────────────────────────────────────────────
    const ws = new WebSocket(
        `ws${window.location.protocol === 'https:' ? 's' : ''}://${window.location.host}`
    );

    ws.onopen = () => {
        console.log('WebSocket connected on admin');
        ws.send(JSON.stringify({ type: 'admin_login', token: localStorage.getItem('adminToken') }));
    };

    ws.onmessage = (event) => {
        const notification = JSON.parse(event.data);
        console.log('Received notification:', notification);

        if (!notification.isBrowserNotification) return;

        showNotification(notification.message);

        // Refresh relevant sections
        if (['booking', 'booking_deleted', 'bookings_archived', 'booking_restored'].includes(notification.type)) {
            fetchBookingsByLevel(currentBookingLevel);
            updateStats();
        } else if (['contact', 'contact_deleted'].includes(notification.type)) {
            fetchContacts();
            updateStats();
        } else if (['announcement', 'announcement_deleted', 'tutor_added', 'tutor_deleted'].includes(notification.type)) {
            updateStats();
        } else if (['bundle_activated', 'payment_received'].includes(notification.type)) {
            updateStats();
        }
    };

    ws.onerror  = (error) => console.error('WebSocket error:', error);
    ws.onclose  = () => {
        console.log('WebSocket disconnected — reconnecting in 5s');
        setTimeout(() => location.reload(), 5000);
    };

    // ── Browser / on-page notification ────────────────────────
    function showNotification(message) {
        if ('Notification' in window && Notification.permission !== 'denied') {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    new Notification('LearnHub Admin', { body: message });
                }
            });
        } else if (Notification.permission === 'granted') {
            new Notification('LearnHub Admin', { body: message });
        }

        const div = document.createElement('div');
        div.className = 'notification';
        div.innerHTML = `${message} <span class="close">×</span>`;
        document.body.appendChild(div);

        div.querySelector('.close').addEventListener('click', () => div.remove());
        setTimeout(() => { if (div.parentNode) div.remove(); }, 5000);
    }

    // ── Booking tab switch ────────────────────────────────────
    window.switchBookingTab = function (level) {
        currentBookingLevel = level;
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        event.target.classList.add('active');
        fetchBookingsByLevel(level);
    };

    // ── Fetch bookings by level ───────────────────────────────
    async function fetchBookingsByLevel(level) {
        try {
            const response = await fetch(`/api/admin/bookings/${level}`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });

            if (response.status === 401 || response.status === 403) {
                localStorage.removeItem('adminToken');
                showNotification('Session expired. Please log in again.');
                window.location.href = 'admin_login.html';
                return;
            }

            if (!response.ok) throw new Error(`HTTP error ${response.status}`);

            let bookings = await response.json();

            // Show only last 7 days
            const oneWeekAgo = new Date();
            oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
            bookings = bookings.filter(b => new Date(b.created_at) >= oneWeekAgo);

            const tbody = document.querySelector('#bookings-table tbody');
            tbody.innerHTML = '';

            if (!Array.isArray(bookings) || bookings.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" style="text-align:center; padding:20px;">
                            <i class="fas fa-calendar-times" style="font-size:2rem; color:#ddd; margin-bottom:10px;"></i>
                            <p>No recent ${level} school bookings (last 7 days)</p>
                            <p><small><a href="admin-archives.html" style="color:#3498db;">View Archived Bookings</a></small></p>
                        </td>
                    </tr>`;
                return;
            }

            bookings.forEach(booking => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${booking.id}</td>
                    <td>${escapeText(booking.tutor_name || 'Unknown')}</td>
                    <td>${escapeText(booking.subject)}</td>
                    <td>${escapeText(booking.user_number)}<br><small>${escapeText(booking.student_name || 'Visitor')}</small></td>
                    <td>${new Date(booking.schedule).toLocaleString()}</td>
                    <td>${new Date(booking.created_at).toLocaleString()}</td>
                    <td>
                        <button class="delete-btn" data-type="booking" data-id="${booking.id}" style="padding:5px 10px;">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </td>`;
                tbody.appendChild(row);
            });

            document.getElementById('total-bookings').textContent = bookings.length;

        } catch (error) {
            console.error('Error fetching bookings:', error);
            showNotification('Error fetching bookings');
        }
    }
    window.fetchBookingsByLevel = fetchBookingsByLevel;

    // ── Fetch contacts ────────────────────────────────────────
    async function fetchContacts() {
        try {
            const response = await fetch('/api/contacts', {
                headers: { 'Authorization': `Bearer ${token}` },
            });

            if (response.status === 401 || response.status === 403) {
                localStorage.removeItem('adminToken');
                window.location.href = 'admin_login.html';
                return;
            }

            const contacts = await response.json();
            const tbody    = document.querySelector('#contacts-table tbody');
            tbody.innerHTML = '';

            if (!Array.isArray(contacts) || contacts.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="5" style="text-align:center; padding:20px;">
                            <i class="fas fa-envelope-open" style="font-size:2rem; color:#ddd; margin-bottom:10px;"></i>
                            <p>No messages found</p>
                        </td>
                    </tr>`;
                return;
            }

            contacts.forEach(contact => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${escapeText(contact.name)}</td>
                    <td>${escapeText(contact.number)}</td>
                    <td>${escapeText(contact.message.length > 50 ? contact.message.substring(0, 50) + '…' : contact.message)}</td>
                    <td>${new Date(contact.created_at).toLocaleString()}</td>
                    <td>
                        <button class="delete-btn" data-type="contact" data-id="${contact.id}" style="padding:5px 10px;">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </td>`;
                tbody.appendChild(row);
            });

            document.getElementById('total-contacts').textContent = contacts.length;

        } catch (error) {
            console.error('Error fetching contacts:', error);
            showNotification('Error fetching contacts');
        }
    }
    window.fetchContacts = fetchContacts;

    // ── Update all stats ──────────────────────────────────────
    async function updateStats() {
        try {
            // Bookings — both levels combined
            let totalBookings = 0;
            for (const level of ['high', 'primary']) {
                try {
                    const res = await fetch(`/api/admin/bookings/${level}`, {
                        headers: { 'Authorization': `Bearer ${token}` },
                    });
                    if (res.ok) {
                        const data = await res.json();
                        totalBookings += Array.isArray(data) ? data.length : 0;
                    }
                } catch (_) {}
            }
            document.getElementById('total-bookings').textContent = totalBookings;

            // Contacts
            try {
                const contactsRes = await fetch('/api/contacts', {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                if (contactsRes.ok) {
                    const contacts = await contactsRes.json();
                    document.getElementById('total-contacts').textContent =
                        Array.isArray(contacts) ? contacts.length : 0;
                }
            } catch (_) {}

            // Announcements
            try {
                const announcementsRes = await fetch('/api/announcements');
                if (announcementsRes.ok) {
                    const announcements = await announcementsRes.json();
                    document.getElementById('total-announcements').textContent =
                        Array.isArray(announcements) ? announcements.length : 0;
                }
            } catch (_) {}

            // Active tutors
            try {
                const tutorsRes = await fetch('/api/admin/tutors', {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                if (tutorsRes.ok) {
                    const tutors = await tutorsRes.json();
                    const active = Array.isArray(tutors)
                        ? tutors.filter(t => t.is_active !== false).length
                        : 0;
                    document.getElementById('total-tutors').textContent = active;
                }
            } catch (_) {}

            // ── NEW: Pending solution requests ──────────────────
            try {
                const solRes = await fetch('/api/solutions/admin/all?status=pending', {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                if (solRes.ok) {
                    const solData = await solRes.json();
                    document.getElementById('total-pending-requests').textContent =
                        Array.isArray(solData) ? solData.length : 0;
                }
            } catch (_) {
                // Endpoint may not exist yet — silent
                document.getElementById('total-pending-requests').textContent = '—';
            }

            // ── NEW: Pending bundle payment requests ────────────
            try {
                const payRes = await fetch('/api/payment/admin/requests', {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                if (payRes.ok) {
                    const payData = await payRes.json();
                    const pendingPayments = Array.isArray(payData)
                        ? payData.filter(r => r.status === 'pending').length
                        : 0;
                    document.getElementById('total-pending-payments').textContent = pendingPayments;
                }
            } catch (_) {
                document.getElementById('total-pending-payments').textContent = '—';
            }

        } catch (error) {
            console.error('Error updating stats:', error);
        }
    }

    // ── Delete handler ────────────────────────────────────────
    document.addEventListener('click', async (e) => {
        const btn = e.target.classList.contains('delete-btn')
            ? e.target
            : e.target.closest('.delete-btn');
        if (!btn) return;

        const type = btn.getAttribute('data-type');
        const id   = btn.getAttribute('data-id');

        const password = prompt(`Enter delete password to remove this ${type}:`);
        if (!password) return;

        try {
            const verifyResponse = await fetch('/api/verify-delete-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`,
                },
                body: JSON.stringify({ password }),
            });
            const verifyData = await verifyResponse.json();
            if (!verifyResponse.ok) {
                alert(`Error: ${verifyData.error}`);
                return;
            }

            const endpoint = type === 'booking'
                ? `/api/bookings/${id}`
                : `/api/contacts/${id}`;

            const response = await fetch(endpoint, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` },
            });
            const data = await response.json();

            if (response.ok) {
                showNotification(`${type.charAt(0).toUpperCase() + type.slice(1)} deleted successfully`);
                if (type === 'booking') {
                    fetchBookingsByLevel(currentBookingLevel);
                } else {
                    fetchContacts();
                }
                updateStats();
            } else {
                alert(`Error: ${data.error}`);
            }
        } catch (error) {
            console.error('Error deleting:', error);
            alert('Error deleting record');
        }
    });

    // ── Logout ────────────────────────────────────────────────
    document.getElementById('logout-btn').addEventListener('click', (e) => {
        e.preventDefault();
        if (confirm('Are you sure you want to logout?')) {
            localStorage.removeItem('adminToken');
            ws.close();
            window.location.href = 'admin_login.html';
        }
    });

    // ── Smooth scroll for hash links ──────────────────────────
    document.querySelectorAll('nav a').forEach(anchor => {
        anchor.addEventListener('click', (e) => {
            const href = anchor.getAttribute('href');
            if (href && href.startsWith('#')) {
                e.preventDefault();
                const target = document.querySelector(href);
                if (target) {
                    window.scrollTo({ top: target.offsetTop - 100, behavior: 'smooth' });
                }
            }
        });
    });

    // ── Archive helpers ───────────────────────────────────────
    async function triggerArchive() {
        if (!confirm('Archive all bookings older than 7 days?')) return;
        try {
            const response = await fetch('/api/admin/archive-old-bookings', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ days: 7 }),
            });
            const data = await response.json();
            if (response.ok) {
                showNotification(`Archived ${data.archived} booking(s)`);
                fetchBookingsByLevel(currentBookingLevel);
                updateStats();
            } else {
                showNotification(data.error || 'Archive failed');
            }
        } catch (error) {
            console.error('Error archiving:', error);
            showNotification('Error archiving bookings');
        }
    }

    function addArchiveButton() {
        const bookingsSection = document.querySelector('#bookings');
        if (!bookingsSection || document.getElementById('archive-btn')) return;

        const headerDiv = bookingsSection.querySelector('div');
        if (!headerDiv) return;

        const archiveBtn = document.createElement('a');
        archiveBtn.id = 'archive-btn';
        archiveBtn.href = '#bookings';
        archiveBtn.className = 'btn';
        archiveBtn.style.cssText = 'padding:8px 16px; font-size:0.9rem; margin-left:10px; background:#95a5a6;';
        archiveBtn.innerHTML = '<i class="fas fa-archive"></i> Archive Old';
        archiveBtn.onclick = (e) => { e.preventDefault(); triggerArchive(); };

        const viewArchiveLink = document.createElement('a');
        viewArchiveLink.id = 'view-archive-btn';
        viewArchiveLink.href = 'admin-archives.html';
        viewArchiveLink.className = 'btn';
        viewArchiveLink.style.cssText = 'padding:8px 16px; font-size:0.9rem; margin-left:10px; background:#3498db;';
        viewArchiveLink.innerHTML = '<i class="fas fa-folder-open"></i> View Archives';

        headerDiv.appendChild(archiveBtn);
        headerDiv.appendChild(viewArchiveLink);
    }

    function addArchiveInfo() {
        const firstCard = document.querySelector('#quick-stats .announcement-card:first-child');
        if (!firstCard || firstCard.querySelector('.archive-link')) return;

        const archiveInfo = document.createElement('p');
        archiveInfo.className = 'archive-link';
        archiveInfo.style.cssText = 'font-size:0.8rem; margin-top:5px;';
        archiveInfo.innerHTML = '<a href="admin-archives.html" style="color:#7f8c8d;"><i class="fas fa-archive"></i> View Archives</a>';
        firstCard.appendChild(archiveInfo);
    }

    // ── Init ──────────────────────────────────────────────────
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }

    addArchiveButton();
    addArchiveInfo();

    fetchBookingsByLevel('high');
    fetchContacts();
    updateStats();

    // Refresh stats every 30 seconds
    setInterval(updateStats, 30000);

    // Handle URL success params from archive/restore actions
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('archived') === 'success') {
        showNotification('Bookings archived successfully');
        window.history.replaceState({}, document.title, window.location.pathname);
    } else if (urlParams.get('restored') === 'success') {
        showNotification('Booking restored successfully');
        window.history.replaceState({}, document.title, window.location.pathname);
    }
});

// Visitor-typed text must never be treated as HTML
function escapeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}
