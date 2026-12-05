// =============================================
// STUDENT REGISTRATION — JavaScript
// Mirrors admin_register.js in structure.
//
// Production:  POST /api/student/register
// Prototype:   Falls back to localStorage when
//              the API is unavailable, so the
//              frontend works standalone.
// =============================================

document.addEventListener('DOMContentLoaded', () => {

    const form          = document.getElementById('student-register-form');
    const errorEl       = document.getElementById('register-error');
    const registerBtn   = document.getElementById('register-btn');
    const pwdInput      = document.getElementById('password');
    const confirmInput  = document.getElementById('confirm-password');
    const toggleBtn     = document.getElementById('toggle-pwd');
    const strengthBar   = document.getElementById('strength-bar');
    const strengthLabel = document.getElementById('strength-label');
    const matchHint     = document.getElementById('match-hint');
    const usernameInput = document.getElementById('username');

    /* ----------------------------------------------------------------
       Password visibility toggle
    ---------------------------------------------------------------- */
    toggleBtn.addEventListener('click', () => {
        const isHidden = pwdInput.type === 'password';
        pwdInput.type  = isHidden ? 'text' : 'password';
        toggleBtn.querySelector('i').className = isHidden ? 'fas fa-eye-slash' : 'fas fa-eye';
    });

    /* ----------------------------------------------------------------
       Password strength meter
    ---------------------------------------------------------------- */
    pwdInput.addEventListener('input', () => {
        const val = pwdInput.value;
        let score = 0;
        if (val.length >= 8)                          score++;
        if (val.length >= 12)                         score++;
        if (/[A-Z]/.test(val))                        score++;
        if (/[0-9]/.test(val))                        score++;
        if (/[^A-Za-z0-9]/.test(val))                score++;

        const levels = [
            { label: '',          color: 'transparent', width: '0%'   },
            { label: 'Too short', color: '#EF4444',     width: '20%'  },
            { label: 'Weak',      color: '#F59E0B',     width: '40%'  },
            { label: 'Fair',      color: '#EAB308',     width: '60%'  },
            { label: 'Good',      color: '#10B981',     width: '80%'  },
            { label: 'Strong',    color: '#059669',     width: '100%' },
        ];
        const level = levels[Math.min(score, 5)];
        strengthBar.style.background = level.color;
        strengthBar.style.width      = level.width;
        strengthLabel.textContent    = level.label;
        strengthLabel.style.color    = level.color;

        // Also re-check match hint if confirm is filled
        if (confirmInput.value) checkMatch();
    });

    /* ----------------------------------------------------------------
       Password match hint
    ---------------------------------------------------------------- */
    confirmInput.addEventListener('input', checkMatch);

    function checkMatch() {
        if (!confirmInput.value) { matchHint.textContent = ''; return; }
        const ok = pwdInput.value === confirmInput.value;
        matchHint.textContent = ok ? '✓ Passwords match' : '✗ Passwords do not match';
        matchHint.style.color = ok ? '#10B981' : '#EF4444';
    }

    /* ----------------------------------------------------------------
       Username: only allow letters, numbers, underscores
    ---------------------------------------------------------------- */
    usernameInput.addEventListener('input', () => {
        const raw     = usernameInput.value;
        const cleaned = raw.replace(/[^A-Za-z0-9_]/g, '');
        if (raw !== cleaned) usernameInput.value = cleaned;
    });

    /* ----------------------------------------------------------------
       FORM SUBMIT
    ---------------------------------------------------------------- */
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideError();

        const fullName       = document.getElementById('full-name').value.trim();
        const grade          = document.getElementById('grade').value;
        const school         = document.getElementById('school').value.trim();
        const username       = usernameInput.value.trim();
        const password       = pwdInput.value;
        const confirmPassword = confirmInput.value;

        /* ---- Client-side validation ---- */
        if (password !== confirmPassword) {
            showError('Passwords do not match. Please re-enter them.');
            return;
        }

        if (password.length < 8) {
            showError('Password must be at least 8 characters long.');
            return;
        }

        if (username.length < 3) {
            showError('Username must be at least 3 characters.');
            return;
        }

        // Loading state
        registerBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating account…';
        registerBtn.disabled  = true;

        /* ---- Try the real API first (production) ---- */
        try {
            const response = await fetch('/api/student/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fullName, grade, school, username, password }),
            });

            const data = await response.json();

            if (response.ok) {
                // API success — redirect to login
                showSuccess();
            } else {
                showError(data.error || 'Registration failed. Please try again.');
                resetBtn();
            }

        } catch (err) {
            if (err.name === 'TypeError') {
                // Network error — server not running, use localStorage prototype
                console.info('Server not reachable — using localStorage prototype mode.');
                localStorageRegister({ fullName, grade, school, username, password });
            } else {
                showError('Registration failed. Please try again.');
                resetBtn();
            }
        }
    });

    /* ----------------------------------------------------------------
       PROTOTYPE FALLBACK — localStorage registration
       Mirrors what the real API would do:
       - Checks username uniqueness
       - Stores the student record
       - Creates a blank student_data_N entry
       This is removed once the real backend is live.
    ---------------------------------------------------------------- */
    function localStorageRegister({ fullName, grade, school, username, password }) {

        // Load existing registered students
        const existing = JSON.parse(localStorage.getItem('registeredStudents') || '[]');

        // Check username uniqueness
        if (existing.some(s => s.username.toLowerCase() === username.toLowerCase())) {
            showError('That username is already taken. Please choose a different one.');
            resetBtn();
            return;
        }

        // Build avatar initials from full name
        const parts    = fullName.trim().split(' ');
        const initials = (parts[0]?.[0] || '') + (parts[1]?.[0] || '');

        // Create new student record (mirrors students table row)
        const newId = Date.now(); // prototype ID — real DB uses SERIAL
        const student = {
            id:            newId,
            username:      username,
            password:      password,       // ⚠ plain-text only in prototype; use bcrypt in production
            fullName:      fullName,
            grade:         grade,
            school:        school,
            avatar:        initials.toUpperCase(),
            pointsBalance: 0,
            coreBundleActive: false,
            joinedAt:      new Date().toISOString(),
        };

        existing.push(student);
        localStorage.setItem('registeredStudents', JSON.stringify(existing));

        // Seed blank student_data entry (mirrors all the per-student tables)
        const dataKey = `student_data_${newId}`;
        if (!localStorage.getItem(dataKey)) {
            localStorage.setItem(dataKey, JSON.stringify({
                studyPlans:        [],
                examSessions:      [],
                leaderboardEntries:[],
                pointsBalance:     0,
                coreBundleActive:  false,
                coreBundleActivatedAt: null,
                progressReports:   [],
                resourcePurchases: [],
                freeExamUsed:      false,
                freeStudyPlanUsed: false,
                totalGamesPlayed:  0,
                bestScore:         0,
                bestStreak:        0,
                totalScore:        0,
            }));
        }

        showSuccess();
    }

    /* ----------------------------------------------------------------
       UI helpers
    ---------------------------------------------------------------- */
    function showError(message) {
        errorEl.textContent    = message;
        errorEl.style.display  = 'block';
    }

    function hideError() {
        errorEl.style.display  = 'none';
        errorEl.textContent    = '';
    }

    function resetBtn() {
        registerBtn.innerHTML = '<i class="fas fa-user-plus"></i> Create Account';
        registerBtn.disabled  = false;
    }

    function showSuccess() {
        // Replace form with a success message
        const section = document.querySelector('.login-section');
        section.innerHTML = `
            <div style="text-align:center; padding:20px 0;">
                <div style="width:72px; height:72px; background:#D1FAE5; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; margin-bottom:20px;">
                    <i class="fas fa-check-circle" style="font-size:2rem; color:#10B981;"></i>
                </div>
                <h2 style="font-family:'Poppins',sans-serif; font-weight:700; color:#0F172A; margin-bottom:10px;">
                    Account Created!
                </h2>
                <p style="color:#64748B; font-size:0.95rem; font-weight:600; margin-bottom:24px;">
                    Welcome to LearnHub. You can now sign in and start your LGCSE prep.
                </p>
                <a href="student_login.html"
                   style="display:inline-flex; align-items:center; gap:8px; background:linear-gradient(135deg,#0EA5E9,#0284C7); color:white; padding:13px 32px; border-radius:12px; text-decoration:none; font-family:'Poppins',sans-serif; font-weight:700; font-size:0.95rem; box-shadow:0 6px 18px rgba(14,165,233,0.35);">
                    <i class="fas fa-sign-in-alt"></i> Go to Login
                </a>
            </div>
        `;
    }

});