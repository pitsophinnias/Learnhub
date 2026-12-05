// =============================================
    // STUDENT LOGIN — localStorage Auth Simulation
    // Mirrors a future `students` table in the DB
    // =============================================

    // Demo student accounts (simulate DB rows)
    const DEMO_STUDENTS = [
        {
            id: 1,
            username: 'student1',
            password: 'pass123',
            fullName: 'Mpho Mokoena',
            grade: 'Grade 11',
            school: 'Likileng English International School',
            avatar: 'MP',
            subjects: ['Mathematics', 'Physics', 'Chemistry'],
            coreBundleActive: false,
            points: 0,
            joinedAt: '2026-01-15'
        },
        {
            id: 2,
            username: 'grade11learner',
            password: 'exam2026',
            fullName: 'Lerato Sithole',
            grade: 'Grade 11',
            school: 'St. Joseph Secondary School',
            avatar: 'LS',
            subjects: ['Mathematics', 'Biology', 'English'],
            coreBundleActive: false,
            points: 0,
            joinedAt: '2026-02-01'
        }
    ];

    // ---- Toggle password visibility ----
    document.getElementById('togglePwd').addEventListener('click', function () {
        const pwd = document.getElementById('studentPassword');
        const icon = this.querySelector('i');
        if (pwd.type === 'password') {
            pwd.type = 'text';
            icon.className = 'fas fa-eye-slash';
        } else {
            pwd.type = 'password';
            icon.className = 'fas fa-eye';
        }
    });

    // ---- Fill demo credentials ----
    function fillDemo(user, pass) {
        document.getElementById('studentUsername').value = user;
        document.getElementById('studentPassword').value = pass;
        document.getElementById('studentPassword').type = 'password';
        document.getElementById('togglePwd').querySelector('i').className = 'fas fa-eye';
        // Auto-focus submit for quick login
        document.getElementById('loginBtn').focus();
    }

    // ---- Handle login form submit ----
    document.getElementById('studentLoginForm').addEventListener('submit', async function (e) {
        e.preventDefault();

        const username = document.getElementById('studentUsername').value.trim();
        const password = document.getElementById('studentPassword').value;
        const errorEl  = document.getElementById('loginError');
        const errorTxt = document.getElementById('loginErrorText');
        const btn      = document.getElementById('loginBtn');

        // Button loading state
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in…';
        btn.disabled = true;

        // Simulate async check (200ms feels authentic)
        // Try real API first
        try {
            const response = await fetch('/api/student/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
            });

            if (response.ok) {
                const data = await response.json();
                // Store JWT for API calls
                localStorage.setItem('studentToken', data.token);
                // Store session for UI
                const session = {
                    studentId:        data.student.id,
                    username:         data.student.username,
                    fullName:         data.student.fullName,
                    grade:            data.student.grade,
                    school:           data.student.school,
                    avatar:           data.student.avatar,
                    coreBundleActive: data.student.coreBundleActive,
                    points:           data.student.pointsBalance,
                    loginTime:        new Date().toISOString(),
                };
                localStorage.setItem('studentSession', JSON.stringify(session));
                seedStudentData(data.student.id);
                btn.innerHTML = '<i class="fas fa-check"></i> Success!';
                window.location.href = 'student_dashboard.html';
                return;
            }
            // API returned an error (wrong password etc)
            const err = await response.json();
            throw new Error(err.error || 'Invalid credentials');

        } catch (apiErr) {
            // If network error (server down), fall back to localStorage prototype
            if (apiErr.name === 'TypeError') {
                // Network failure — try localStorage demo + registered accounts
                const registered = JSON.parse(localStorage.getItem('registeredStudents') || '[]');
                const allStudents = [...DEMO_STUDENTS, ...registered];
                const student = allStudents.find(
                    s => s.username === username && s.password === password
                );

                if (student) {
                    const session = {
                        studentId:        student.id,
                        username:         student.username,
                        fullName:         student.fullName || student.full_name,
                        grade:            student.grade,
                        school:           student.school,
                        avatar:           student.avatar,
                        coreBundleActive: student.coreBundleActive || false,
                        points:           student.pointsBalance || 0,
                        loginTime:        new Date().toISOString(),
                    };
                    localStorage.setItem('studentSession', JSON.stringify(session));
                    seedStudentData(student.id);
                    btn.innerHTML = '<i class="fas fa-check"></i> Success!';
                    window.location.href = 'student_dashboard.html';
                    return;
                }
            }

            // Show error
            errorTxt.textContent = apiErr.message || 'Invalid username or password.';
            errorEl.classList.add('show');
            btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Sign In';
            btn.disabled = false;
            const card = document.querySelector('.login-card');
            card.style.animation = 'none';
            card.offsetHeight;
            card.style.animation = 'shake 0.4s ease';
        }
    });

    // ---- Seed fresh student data into localStorage ----
    // This mirrors creating rows in the DB tables on first login
    function seedStudentData(studentId) {
        const key = `student_data_${studentId}`;
        if (localStorage.getItem(key)) return; // already seeded

        const data = {
            // Mirrors: study_plans table
            studyPlans: [],
            // Mirrors: exam_sessions table
            examSessions: [],
            // Mirrors: leaderboard_entries table
            leaderboardEntries: [],
            // Mirrors: points_balance table
            pointsBalance: 0,
            // Mirrors: core_bundle_status table
            coreBundleActive: false,
            coreBundleActivatedAt: null,
            // Mirrors: progress_reports table
            progressReports: [],
            // Mirrors: resource_purchases table
            resourcePurchases: [],
            // Free trial tracking
            freeExamUsed: false,
            freeStudyPlanUsed: false,
            // Stats
            totalGamesPlayed: 0,
            bestStreak: 0,
            totalScore: 0
        };

        localStorage.setItem(key, JSON.stringify(data));
    }

    // ---- Redirect if already logged in ----
    (function checkExistingSession() {
        const session = localStorage.getItem('studentSession');
        if (session) {
            window.location.href = 'student_dashboard.html';
        }
    })();

    // ---- CSS shake animation ----
    const shakeStyle = document.createElement('style');
    shakeStyle.textContent = `
        @keyframes shake {
            0%, 100% { transform: translateX(0); }
            20%  { transform: translateX(-10px); }
            40%  { transform: translateX(10px); }
            60%  { transform: translateX(-6px); }
            80%  { transform: translateX(6px); }
        }
    `;
    document.head.appendChild(shakeStyle);