// ============================================================
// auth.js  — shared authentication utility
// Include with <script src="auth.js"></script> on every
// student-facing page BEFORE the page's own script.
//
// Fixes addressed:
//   ✅ Token expiry checked on every page load
//   ✅ Session + token cleared together on logout/expiry
//   ✅ Token injected into every API call via apiFetch()
//   ✅ coreBundleActive synced from server profile on load
// ============================================================

(function () {
  'use strict';

  /* ── Constants ─────────────────────────────────────────── */
  const SESSION_KEY = 'studentSession';
  const TOKEN_KEY   = 'studentToken';

  /* ── Parse and validate the stored JWT ─────────────────── */
  function parseJwt(token) {
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(base64));
    } catch (_) {
      return null;
    }
  }

  function isTokenExpired(token) {
    const payload = parseJwt(token);
    if (!payload || !payload.exp) return true;
    // Add 30s buffer so we don't send requests with a token that's about to expire
    return payload.exp * 1000 < Date.now() + 30_000;
  }

  /* ── Clear session completely ───────────────────────────── */
  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  }

  /* ── Guard: call on every protected page ───────────────── */
  function requireAuth(redirectTo = 'student_login.html') {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    const token   = localStorage.getItem(TOKEN_KEY);

    if (!session) {
      window.location.href = redirectTo;
      return null;
    }

    // If we have a JWT, check expiry
    if (token && isTokenExpired(token)) {
      clearSession();
      window.location.href = redirectTo;
      return null;
    }

    return session;
  }

  /* ── Authenticated fetch wrapper ────────────────────────── */
  async function apiFetch(url, options = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (token && !isTokenExpired(token)) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, { ...options, headers });

    // Auto-logout on 401/403 (token rejected by server)
    if (response.status === 401 || response.status === 403) {
      clearSession();
      window.location.href = 'student_login.html';
      throw new Error('Session expired. Please log in again.');
    }

    return response;
  }

  /* ── Sync bundle state from server ─────────────────────── */
  // Called once on page load. Fetches the real bundle/points state
  // from the API and reconciles with localStorage so they can't drift.
  async function syncProfile() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token || isTokenExpired(token)) return;

    try {
      const res = await apiFetch('/api/student/profile');
      if (!res.ok) return;
      const profile = await res.json();

      // Update session
      const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!session) return;

      session.coreBundleActive  = profile.core_bundle_active;
      session.bundleActivatedAt = profile.activated_at || null;
      session.bundleExpiresAt   = profile.expires_at   || null;
      session.points            = profile.points_balance;
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));

      // Update student_data_N to match
      const key   = `student_data_${session.studentId}`;
      const sData = JSON.parse(localStorage.getItem(key) || '{}');
      sData.coreBundleActive  = profile.core_bundle_active;
      sData.bundleActivatedAt = profile.activated_at || null;
      sData.pointsBalance     = profile.points_balance;
      if (typeof profile.free_exam_used === 'boolean') sData.freeExamUsed = profile.free_exam_used;
      sData.cashBalance       = parseFloat(profile.cash_balance || 0);
      localStorage.setItem(key, JSON.stringify(sData));

    } catch (_) {
      // Network error — silent; localStorage values used as fallback
    }
  }

  /* ── Logout ─────────────────────────────────────────────── */
  function logout() {
    clearSession();
    window.location.href = 'student_login.html';
  }

  /* ── Expose globally ────────────────────────────────────── */
  window.LearnHubAuth = {
    requireAuth,
    apiFetch,
    syncProfile,
    logout,
    clearSession,
    isTokenExpired,
  };

  // Convenience global for legacy code that calls logout() directly
  window.logout = logout;

})();