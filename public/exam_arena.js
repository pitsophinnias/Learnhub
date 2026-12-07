// =============================================
    // EXAM ARENA — Full Game Logic
    // =============================================

    /* ---- Auth check ---- */
    const session = JSON.parse(localStorage.getItem('studentSession') || 'null');
    if (!session) { window.location.href = 'student_login.html'; }

    /* ---- Get/save student data (mirrors DB tables) ---- */
    function getSD() {
        return JSON.parse(localStorage.getItem(`student_data_${session.studentId}`) || '{}');
    }

    function saveSD(d) {
        localStorage.setItem(`student_data_${session.studentId}`, JSON.stringify(d));
    }

    /* ==============================================================
       CONSOLE LOGGER — defined first so every subsequent line can use it
       ============================================================== */
    const log = (() => {
        const tag = (lvl) => `%c[LearnHub · ExamArena · ${new Date().toLocaleTimeString()}] ${lvl}`;
        const styles = {
            info:  'color:#60A5FA;font-weight:600',
            ok:    'color:#34D399;font-weight:700',
            warn:  'color:#FBBF24;font-weight:700',
            error: 'color:#F87171;font-weight:700',
            game:  'color:#A78BFA;font-weight:700',
            ai:    'color:#22D3EE;font-weight:600',
        };
        return {
            info:  (...a) => console.info( tag('ℹ️ '),  styles.info,  ...a),
            ok:    (...a) => console.log(  tag('✅'),   styles.ok,    ...a),
            warn:  (...a) => console.warn( tag('⚠️ '),  styles.warn,  ...a),
            error: (...a) => console.error(tag('❌'),   styles.error, ...a),
            game:  (...a) => console.log(  tag('🎮'),   styles.game,  ...a),
            ai:    (...a) => console.log(  tag('🤖'),   styles.ai,    ...a),
        };
    })();
    log.ok('exam_arena.js loaded. Session:', session ? (session.fullName || session.studentId) : '⚠️ none');

    /* ==============================================================
       QUESTION BANK — 5 core subjects only
       Correct answers are RANDOMISED on load via scrambleQuestion()
       ============================================================== */

    // Raw questions: correctAnswer holds the text of the right answer
    // scrambleQuestion() shuffles options and sets correct index before use
    const RAW_QUESTIONS = [
        /* ---- MATHEMATICS ---- */
        { subject:'Mathematics', difficulty:'basic',      question:'What is the value of π (pi) to 2 decimal places?',                           correctAnswer:'3.14',             options:['3.14','3.16','3.12','3.18'],           explanation:'π ≈ 3.14159…, which rounds to 3.14 to 2 decimal places.' },
        { subject:'Mathematics', difficulty:'basic',      question:'Solve for x: 2x + 6 = 14',                                                   correctAnswer:'x = 4',            options:['x = 4','x = 10','x = 3','x = 7'],     explanation:'Subtract 6 from both sides: 2x = 8. Divide by 2: x = 4.' },
        { subject:'Mathematics', difficulty:'basic',      question:'What is the area of a rectangle with length 8 cm and width 5 cm?',           correctAnswer:'40 cm²',           options:['40 cm²','26 cm²','13 cm²','45 cm²'],  explanation:'Area = length × width = 8 × 5 = 40 cm².' },
        { subject:'Mathematics', difficulty:'basic',      question:'What is 15% of 200?',                                                         correctAnswer:'30',               options:['30','25','35','20'],                   explanation:'15% of 200 = 0.15 × 200 = 30.' },
        { subject:'Mathematics', difficulty:'basic',      question:'Simplify: 3x + 5x',                                                           correctAnswer:'8x',               options:['8x','15x','8','2x'],                   explanation:'Like terms: 3x + 5x = 8x.' },
        { subject:'Mathematics', difficulty:'application',question:'A shop sells a shirt for M250 with a 20% discount. What is the sale price?', correctAnswer:'M200',             options:['M200','M225','M210','M180'],           explanation:'Discount = 20% of 250 = M50. Sale price = 250 − 50 = M200.' },
        { subject:'Mathematics', difficulty:'application',question:'The gradient of a line through (2, 3) and (6, 11) is:',                       correctAnswer:'2',                options:['2','3','4','1.5'],                     explanation:'Gradient = (11−3)/(6−2) = 8/4 = 2.' },
        { subject:'Mathematics', difficulty:'application',question:'A car drives 240 km in 3 hours. What is its average speed?',                  correctAnswer:'80 km/h',          options:['80 km/h','60 km/h','100 km/h','90 km/h'], explanation:'Speed = distance ÷ time = 240 ÷ 3 = 80 km/h.' },
        { subject:'Mathematics', difficulty:'application',question:'What is the perimeter of a square with side length 7 cm?',                    correctAnswer:'28 cm',            options:['28 cm','14 cm','49 cm','21 cm'],       explanation:'Perimeter = 4 × side = 4 × 7 = 28 cm.' },
        { subject:'Mathematics', difficulty:'exam-style', question:'A circle has circumference 44 cm. What is its radius? (π = 22/7)',            correctAnswer:'7 cm',             options:['7 cm','6 cm','8 cm','14 cm'],          explanation:'C = 2πr → 44 = 2 × (22/7) × r → r = 7 cm.' },
        { subject:'Mathematics', difficulty:'exam-style', question:'Factorise: x² − 9',                                                           correctAnswer:'(x+3)(x−3)',       options:['(x+3)(x−3)','(x−3)²','(x+9)(x−1)','(x−3)(x+1)'], explanation:'Difference of two squares: x² − 9 = (x+3)(x−3).' },
        { subject:'Mathematics', difficulty:'exam-style', question:'The nth term of a sequence is 3n − 1. What is the 10th term?',               correctAnswer:'29',               options:['29','30','28','31'],                   explanation:'3(10) − 1 = 30 − 1 = 29.' },

        /* ---- PHYSICS ---- */
        { subject:'Physics', difficulty:'basic',      question:"Newton's Second Law states that Force equals:",                                    correctAnswer:'Mass × Acceleration', options:['Mass × Acceleration','Mass × Velocity','Weight × Distance','Speed × Time'], explanation:'F = ma: Force = mass × acceleration.' },
        { subject:'Physics', difficulty:'basic',      question:'What is the unit of electric current?',                                           correctAnswer:'Ampere (A)',       options:['Ampere (A)','Volt (V)','Ohm (Ω)','Watt (W)'], explanation:'Electric current is measured in Amperes (A), symbol A.' },
        { subject:'Physics', difficulty:'basic',      question:'What type of energy is stored in a stretched spring?',                            correctAnswer:'Elastic potential energy', options:['Elastic potential energy','Kinetic energy','Thermal energy','Chemical energy'], explanation:'A stretched spring stores elastic potential energy.' },
        { subject:'Physics', difficulty:'basic',      question:'What is the speed of light in a vacuum (approximately)?',                         correctAnswer:'3 × 10⁸ m/s',     options:['3 × 10⁸ m/s','3 × 10⁶ m/s','3 × 10¹⁰ m/s','3 × 10⁴ m/s'], explanation:'The speed of light c ≈ 3 × 10⁸ m/s.' },
        { subject:'Physics', difficulty:'basic',      question:'Which of these is NOT a vector quantity?',                                         correctAnswer:'Speed',            options:['Speed','Velocity','Force','Acceleration'], explanation:'Speed has magnitude only (scalar). Velocity, force, and acceleration have direction too (vectors).' },
        { subject:'Physics', difficulty:'application',question:'A car travels 120 km in 2 hours. What is its average speed?',                    correctAnswer:'60 km/h',          options:['60 km/h','40 km/h','80 km/h','100 km/h'], explanation:'Speed = distance ÷ time = 120 ÷ 2 = 60 km/h.' },
        { subject:'Physics', difficulty:'application',question:'A 5 kg object is dropped from rest. Its speed after 3 seconds? (g = 10 m/s²)',  correctAnswer:'30 m/s',           options:['30 m/s','15 m/s','50 m/s','10 m/s'],  explanation:'v = u + at = 0 + 10 × 3 = 30 m/s.' },
        { subject:'Physics', difficulty:'application',question:'A wire has resistance 4 Ω and current 3 A. What is the voltage?',               correctAnswer:'12 V',             options:['12 V','7 V','1.33 V','0.75 V'],        explanation:"V = IR = 3 × 4 = 12 V (Ohm's Law)." },
        { subject:'Physics', difficulty:'exam-style', question:'Which type of electromagnetic wave has the highest frequency?',                   correctAnswer:'Gamma rays',       options:['Gamma rays','X-rays','Ultraviolet','Radio waves'], explanation:'Gamma rays have the highest frequency (and most energy) in the EM spectrum.' },
        { subject:'Physics', difficulty:'exam-style', question:'An object of mass 2 kg is moving at 5 m/s. Its kinetic energy is:',              correctAnswer:'25 J',             options:['25 J','10 J','50 J','5 J'],            explanation:'KE = ½mv² = ½ × 2 × 5² = ½ × 2 × 25 = 25 J.' },
        { subject:'Physics', difficulty:'exam-style', question:'Which particle in an atom has no electric charge?',                               correctAnswer:'Neutron',          options:['Neutron','Proton','Electron','Positron'], explanation:'Neutrons carry no charge. Protons are positive, electrons are negative.' },

        /* ---- CHEMISTRY ---- */
        { subject:'Chemistry', difficulty:'basic',      question:'What is the chemical symbol for gold?',                                          correctAnswer:'Au',               options:['Au','Go','Gd','Ag'],                   explanation:'Gold\'s symbol is Au, from the Latin word "Aurum".' },
        { subject:'Chemistry', difficulty:'basic',      question:'Which gas is produced when an acid reacts with a metal?',                       correctAnswer:'Hydrogen',         options:['Hydrogen','Oxygen','Carbon dioxide','Nitrogen'], explanation:'Acid + metal → salt + hydrogen gas.' },
        { subject:'Chemistry', difficulty:'basic',      question:'How many protons does a carbon atom have?',                                      correctAnswer:'6',                options:['6','12','4','8'],                      explanation:'Carbon has atomic number 6, so it has 6 protons.' },
        { subject:'Chemistry', difficulty:'basic',      question:'What state of matter has a definite volume but no fixed shape?',                correctAnswer:'Liquid',           options:['Liquid','Solid','Gas','Plasma'],        explanation:'Liquids have fixed volume but take the shape of their container.' },
        { subject:'Chemistry', difficulty:'basic',      question:'Which of these is a compound?',                                                  correctAnswer:'Water (H₂O)',      options:['Water (H₂O)','Oxygen (O₂)','Iron (Fe)','Gold (Au)'], explanation:'A compound contains two or more elements chemically combined. H₂O = hydrogen + oxygen.' },
        { subject:'Chemistry', difficulty:'application',question:'What is the pH of a neutral solution?',                                          correctAnswer:'7',                options:['7','0','14','10'],                     explanation:'pH 7 is neutral. Below 7 = acidic, above 7 = alkaline.' },
        { subject:'Chemistry', difficulty:'application',question:'How many moles are in 44 g of CO₂? (Molar mass of CO₂ = 44 g/mol)',           correctAnswer:'1 mole',           options:['1 mole','2 moles','0.5 moles','44 moles'], explanation:'Moles = mass ÷ molar mass = 44 ÷ 44 = 1 mole.' },
        { subject:'Chemistry', difficulty:'application',question:'What type of bond forms between a metal and a non-metal?',                      correctAnswer:'Ionic bond',       options:['Ionic bond','Covalent bond','Metallic bond','Hydrogen bond'], explanation:'Metal + non-metal → ionic bond (electron transfer).' },
        { subject:'Chemistry', difficulty:'exam-style', question:'Balance the equation: H₂ + O₂ → H₂O. The correct balanced form is:',          correctAnswer:'2H₂ + O₂ → 2H₂O', options:['2H₂ + O₂ → 2H₂O','H₂ + O₂ → H₂O','H₂ + 2O₂ → 2H₂O','2H₂ + 2O₂ → H₂O'], explanation:'2H₂ + O₂ → 2H₂O balances hydrogen (4 on each side) and oxygen (2 on each side).' },
        { subject:'Chemistry', difficulty:'exam-style', question:'Which element is the most reactive in the reactivity series?',                  correctAnswer:'Potassium',        options:['Potassium','Iron','Gold','Copper'],    explanation:'Potassium (K) is near the top of the reactivity series — extremely reactive.' },
        { subject:'Chemistry', difficulty:'exam-style', question:'What is produced at the cathode during electrolysis of copper sulfate?',        correctAnswer:'Copper',           options:['Copper','Oxygen','Hydrogen','Sulfur'],  explanation:'During electrolysis, positive Cu²⁺ ions are reduced at the cathode (negative electrode) to form copper.' },

        /* ---- BIOLOGY ---- */
        { subject:'Biology', difficulty:'basic',      question:'Which organelle is the "powerhouse of the cell"?',                                correctAnswer:'Mitochondria',     options:['Mitochondria','Nucleus','Ribosome','Chloroplast'], explanation:'Mitochondria produce ATP (energy) through cellular respiration.' },
        { subject:'Biology', difficulty:'basic',      question:'What is the process by which plants make their own food?',                        correctAnswer:'Photosynthesis',   options:['Photosynthesis','Respiration','Digestion','Transpiration'], explanation:'6CO₂ + 6H₂O + light energy → C₆H₁₂O₆ + 6O₂.' },
        { subject:'Biology', difficulty:'basic',      question:'Which blood type is known as the universal donor?',                               correctAnswer:'O negative',       options:['O negative','A positive','AB positive','B negative'], explanation:'O negative red blood cells can be given to almost any patient.' },
        { subject:'Biology', difficulty:'basic',      question:'What is the basic unit of life?',                                                  correctAnswer:'The cell',         options:['The cell','The nucleus','The atom','The tissue'], explanation:'All living organisms are made of cells — the fundamental unit of life.' },
        { subject:'Biology', difficulty:'basic',      question:'Which organ produces insulin in the human body?',                                  correctAnswer:'Pancreas',         options:['Pancreas','Liver','Kidney','Stomach'],  explanation:'The pancreas produces insulin, which regulates blood glucose levels.' },
        { subject:'Biology', difficulty:'application',question:'In a food chain, what percentage of energy is transferred to the next level?',   correctAnswer:'10%',              options:['10%','50%','90%','25%'],               explanation:'Only ~10% of energy transfers between trophic levels; the rest is lost as heat.' },
        { subject:'Biology', difficulty:'application',question:'A plant is placed in a dark room. Which process will STOP?',                      correctAnswer:'Photosynthesis',   options:['Photosynthesis','Respiration','Transpiration','Osmosis'], explanation:'Photosynthesis requires light. It stops in darkness; respiration continues.' },
        { subject:'Biology', difficulty:'application',question:'Which type of reproduction produces genetically identical offspring?',             correctAnswer:'Asexual reproduction', options:['Asexual reproduction','Sexual reproduction','Fertilisation','Pollination'], explanation:'Asexual reproduction (e.g. budding, cloning) produces identical clones.' },
        { subject:'Biology', difficulty:'exam-style', question:'A cross between two heterozygous tall plants (Tt × Tt). Ratio of tall to short?', correctAnswer:'3:1',              options:['3:1','1:1','1:3','2:1'],               explanation:'Tt × Tt gives TT, Tt, Tt, tt — 3 tall : 1 short.' },
        { subject:'Biology', difficulty:'exam-style', question:'Which part of the neuron carries impulses AWAY from the cell body?',              correctAnswer:'Axon',             options:['Axon','Dendrite','Myelin sheath','Synapse'], explanation:'Axons carry impulses away from the cell body. Dendrites carry impulses toward it.' },
        { subject:'Biology', difficulty:'exam-style', question:'What is the role of haemoglobin in red blood cells?',                             correctAnswer:'Carry oxygen',     options:['Carry oxygen','Produce energy','Fight infection','Clot blood'], explanation:'Haemoglobin binds to oxygen in the lungs and releases it to body tissues.' },

        /* ---- ICT ---- */
        { subject:'ICT', difficulty:'basic',      question:'What does "CPU" stand for?',                                                           correctAnswer:'Central Processing Unit', options:['Central Processing Unit','Computer Processing Utility','Core Program Unit','Central Program Utility'], explanation:'CPU = Central Processing Unit — the "brain" of the computer.' },
        { subject:'ICT', difficulty:'basic',      question:'Which of the following is an OUTPUT device?',                                          correctAnswer:'Monitor',          options:['Monitor','Keyboard','Mouse','Scanner'], explanation:'A monitor displays data (output). Keyboard, mouse, scanner are input devices.' },
        { subject:'ICT', difficulty:'basic',      question:'What does RAM stand for?',                                                             correctAnswer:'Random Access Memory', options:['Random Access Memory','Read All Memory','Rapid Access Module','Read Access Memory'], explanation:'RAM = Random Access Memory — temporary, fast storage used while the computer is on.' },
        { subject:'ICT', difficulty:'basic',      question:'Which of these is an example of system software?',                                     correctAnswer:'Operating system', options:['Operating system','Word processor','Web browser','Spreadsheet'], explanation:'The OS manages hardware and runs programs — it is system software.' },
        { subject:'ICT', difficulty:'basic',      question:'What does "LAN" stand for?',                                                           correctAnswer:'Local Area Network', options:['Local Area Network','Large Access Node','Long Area Network','Light Access Network'], explanation:'LAN = Local Area Network — connects devices in a small area like a school or office.' },
        { subject:'ICT', difficulty:'application',question:'A file is 2 MB. How many bytes is this?',                                              correctAnswer:'2,097,152 bytes',  options:['2,097,152 bytes','2,000,000 bytes','200,000 bytes','20,971,520 bytes'], explanation:'1 MB = 1,024 KB = 1,048,576 bytes. 2 MB = 2,097,152 bytes.' },
        { subject:'ICT', difficulty:'application',question:'Which formula in a spreadsheet adds all values in cells A1 to A5?',                    correctAnswer:'=SUM(A1:A5)',      options:['=SUM(A1:A5)','=ADD(A1,A5)','=TOTAL(A1:A5)','=PLUS(A1:A5)'], explanation:'=SUM(A1:A5) is the correct spreadsheet formula to sum a range of cells.' },
        { subject:'ICT', difficulty:'application',question:'What is "phishing"?',                                                                  correctAnswer:'Tricking users into revealing personal information', options:['Tricking users into revealing personal information','A type of computer virus','Blocking a website','Encrypting your data'], explanation:'Phishing uses fake emails/websites to trick people into giving passwords or bank details.' },
        { subject:'ICT', difficulty:'exam-style', question:'Which protocol is used to send emails?',                                               correctAnswer:'SMTP',             options:['SMTP','HTTP','FTP','DNS'],              explanation:'SMTP (Simple Mail Transfer Protocol) is used to SEND emails. POP3/IMAP receive them.' },
        { subject:'ICT', difficulty:'exam-style', question:'What is the purpose of a primary key in a database?',                                  correctAnswer:'To uniquely identify each record', options:['To uniquely identify each record','To sort records alphabetically','To link tables together','To encrypt the data'], explanation:'A primary key is a unique identifier — no two records share the same primary key.' },
        { subject:'ICT', difficulty:'exam-style', question:'Binary for decimal 13 is:',                                                            correctAnswer:'1101',             options:['1101','1011','1110','1001'],            explanation:'13 = 8+4+1 = 1101 in binary (8,4,2,1 place values).' },
    ];

    // Scramble options so the correct answer appears at a random position each time
    function scrambleQuestion(raw) {
        const opts        = [...raw.options];
        const correctText = raw.correctAnswer;

        // Fisher-Yates shuffle
        for (let i = opts.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [opts[i], opts[j]] = [opts[j], opts[i]];
        }

        return {
            subject:     raw.subject,
            difficulty:  raw.difficulty,
            question:    raw.question,
            options:     opts,
            correct:     opts.indexOf(correctText),  // now truly random position
            explanation: raw.explanation,
        };
    }

    // Build the final QUESTION_BANK by scrambling every raw question once
    const QUESTION_BANK = RAW_QUESTIONS.map(scrambleQuestion);


    /* ==============================================================
       SUBJECTS CONFIG — 5 core subjects only in Exam Arena
       ============================================================== */
    const SUBJECTS = [
        { name:'Mathematics', icon:'fas fa-calculator' },
        { name:'Physics',     icon:'fas fa-atom' },
        { name:'Chemistry',   icon:'fas fa-flask' },
        { name:'Biology',     icon:'fas fa-dna' },
        { name:'ICT',         icon:'fas fa-laptop-code' },
    ];

    // [log moved to top — see below]

    /* ==============================================================
       SESSION HISTORY — prevents question repeats across rounds
       Keyed by subject. Cleared only when the student fails (< 40%)
       so they restart from familiar ground on the next attempt.
       ============================================================== */
    const _seenQuestions = {};

    function _seenSet(subject) {
        if (!_seenQuestions[subject]) _seenQuestions[subject] = new Set();
        return _seenQuestions[subject];
    }
    function _markSeen(questions, subject) {
        const before = _seenSet(subject).size;
        questions.forEach(q => _seenSet(subject).add(q.question));
        const after = _seenSet(subject).size;
        const added  = after - before;
        if (added < questions.length) {
            log.warn(`_markSeen: ${questions.length} questions submitted, only ${added} were new (${questions.length - added} were duplicates — these were the same AI question repeated). Total seen for ${subject}: ${after}.`);
        } else {
            log.info(`Marked ${added} questions seen for ${subject}. Total seen: ${after}.`);
        }
    }
    function _clearSeen(subject) {
        _seenQuestions[subject] = new Set();
        log.info(`Seen-question history cleared for ${subject} (player failed — restarting).`);
    }
    function _filterUnseen(pool, subject) {
        const seen   = _seenSet(subject);
        const unseen = pool.filter(q => !seen.has(q.question));
        log.info(`[${subject}] Pool: ${pool.length} total · ${unseen.length} unseen · ${seen.size} already seen this session.`);
        return unseen;
    }

    /* ==============================================================
       WWTBAM DIFFICULTY SEQUENCER
       Questions escalate like Who Wants to be a Millionaire.
       The player's chosen difficulty is the CEILING — not the floor.

         Ceiling = basic       → all 10 Basic
         Ceiling = application → Q1-2 Basic, Q3-10 Application
         Ceiling = exam-style  → Q1-2 Basic, Q3-6 Application, Q7-10 Exam-Style

       Questions are drawn from unseen pool first, so no repeats
       across rounds unless the player failed the previous game.
       ============================================================== */
    // WWTBAM escalation ratios — values are proportions, not fixed counts.
    // _buildStaticPool scales these to what the bank actually has available.
    //   basic ceiling:      100% basic
    //   application ceiling: 20% basic warm-up, 80% application
    //   exam-style ceiling:  20% basic, 40% application, 40% exam-style
    const WWTBAM_RATIOS = {
        'basic':       { basic: 1.0,  application: 0.0,  'exam-style': 0.0  },
        'application': { basic: 0.20, application: 0.80, 'exam-style': 0.0  },
        'exam-style':  { basic: 0.20, application: 0.40, 'exam-style': 0.40 },
    };

    // Keep for logging / Study Plans reference
    const WWTBAM_PLAN = {
        'basic':       ['basic','basic','basic','basic','basic','basic','basic','basic','basic','basic'],
        'application': ['basic','basic','application','application','application','application','application','application','application','application'],
        'exam-style':  ['basic','basic','application','application','application','application','exam-style','exam-style','exam-style','exam-style'],
    };

    function _buildStaticPool(subject, ceiling) {
        const allForSubject = QUESTION_BANK.filter(q => q.subject === subject);

        // Build unseen buckets, falling back to full pool if all seen
        const buckets = {};
        ['basic','application','exam-style'].forEach(d => {
            let pool = shuffleArray(_filterUnseen(allForSubject.filter(q => q.difficulty === d), subject));
            if (pool.length === 0) {
                log.warn(`All ${d} questions seen for ${subject} — reusing full pool for this tier.`);
                pool = shuffleArray(allForSubject.filter(q => q.difficulty === d));
            }
            buckets[d] = pool;
        });

        const avail = { basic: buckets.basic.length, application: buckets.application.length, 'exam-style': buckets['exam-style'].length };
        log.info(`[${subject}] Available unseen: basic=${avail.basic} application=${avail.application} exam-style=${avail['exam-style']}`);

        // Calculate how many slots we can fill at each tier based on availability
        const ratios = WWTBAM_RATIOS[ceiling] || WWTBAM_RATIOS['basic'];

        // Total questions = min(10, what we can actually serve)
        const maxFromCeiling    = ceiling === 'basic'       ? avail.basic :
                                  ceiling === 'application' ? Math.min(avail.basic + avail.application, 10) :
                                  Math.min(avail.basic + avail.application + avail['exam-style'], 10);
        const total = Math.min(10, maxFromCeiling);

        // Allocate slots proportionally, always keeping at least 2 basic warm-up questions
        // as long as we have them (WWTBAM confidence builder rule)
        let nBasic  = ceiling === 'basic' ? total : Math.min(avail.basic, Math.max(2, Math.round(total * ratios.basic)));
        let nApp    = ceiling === 'basic' ? 0      : Math.min(avail.application, Math.round(total * ratios.application));
        let nExam   = Math.min(avail['exam-style'], Math.round(total * ratios['exam-style']));

        // Cap to what's available
        nBasic = Math.min(nBasic, avail.basic);
        nApp   = Math.min(nApp,   avail.application);
        nExam  = Math.min(nExam,  avail['exam-style']);

        // If we're short of total, try to top up from easier tiers
        let assigned = nBasic + nApp + nExam;
        if (assigned < total) {
            const gap = total - assigned;
            const extraApp  = Math.min(gap, avail.application - nApp);
            nApp    += extraApp;
            assigned += extraApp;
        }
        if (assigned < total) {
            const gap = total - assigned;
            const extraBasic = Math.min(gap, avail.basic - nBasic);
            nBasic  += extraBasic;
            assigned += extraBasic;
        }

        log.info(`[${subject}] WWTBAM allocation: basic=${nBasic} application=${nApp} exam-style=${nExam} (total=${nBasic+nApp+nExam})`);

        // Build ordered sequence: basic first (warm-up), then application, then exam-style
        const result = [
            ...buckets.basic.slice(0, nBasic),
            ...buckets.application.slice(0, nApp),
            ...buckets['exam-style'].slice(0, nExam),
        ];

        result.forEach((q, i) => {
            log.game(`Slot ${i+1} [${q.difficulty}]: "${q.question.slice(0, 60)}…"`);
        });

        log.ok(`Static WWTBAM pool: ${result.length} questions for ${subject} @ ceiling=${ceiling} | ${nBasic} basic → ${nApp} application → ${nExam} exam-style`);
        return result;
    }

    /* ==============================================================
       GAME STATE
       ============================================================== */
    let state = {
        selectedSubject: 'Mathematics',
        selectedDiff:    'basic',
        questions:       [],
        currentQ:        0,
        score:           0,
        streak:          0,
        bestStreak:      0,
        correctCount:    0,
        timeLeft:        30,
        timerInterval:   null,
        answered:        false,
        timeTaken:       [],
        powerups:        { '50-50': 1, time: 1, skip: 1 },
        gameActive:      false,
        lastGameFailed:  false,
    };

    /* ==============================================================
       LOBBY SETUP
       ============================================================== */
    function buildSubjectGrid() {
        const grid = document.getElementById('subjectGrid');
        grid.innerHTML = '';
        SUBJECTS.forEach(s => {
            const btn = document.createElement('button');
            btn.className = 'subject-btn' + (s.name === state.selectedSubject ? ' selected' : '');
            btn.innerHTML = `<i class="${s.icon}"></i>${s.name}`;
            btn.onclick = () => selectSubject(s.name, btn);
            grid.appendChild(btn);
        });
    }

    function selectSubject(name, btn) {
        state.selectedSubject = name;
        document.querySelectorAll('.subject-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        document.getElementById('summarySubject').textContent = name;
        log.info(`Subject selected: ${name} | Seen questions in session: ${(_seenQuestions[name] || new Set()).size}`);
        checkStartAvailable();
    }

    function selectDiff(btn) {
        document.querySelectorAll('.diff-btn').forEach(b => {
            b.classList.remove('selected');
        });
        btn.classList.add('selected');
        state.selectedDiff = btn.dataset.diff;
        const labels = { 'basic':'Basic', 'application':'Application', 'exam-style':'Exam-Style' };
        document.getElementById('summaryDiff').textContent = labels[state.selectedDiff];
        log.info(`Ceiling difficulty selected: ${state.selectedDiff} → WWTBAM plan: [${(WWTBAM_PLAN[state.selectedDiff]||[]).join(', ')}]`);
        checkStartAvailable();
    }

    function checkStartAvailable() {
        const sd = getSD();
        const startBtn = document.getElementById('startBtn');
        const notice   = document.getElementById('freeTrialNotice');

        if (!sd.coreBundleActive && sd.freeExamUsed) {
            startBtn.disabled = true;
            startBtn.innerHTML = '<i class="fas fa-lock"></i> Activate Bundle to Play More';
            notice.textContent = '🔒 You have used your free game. Activate Core Bundle for unlimited play!';
        } else {
            startBtn.disabled = false;
            startBtn.innerHTML = '<i class="fas fa-play"></i> Start Game';
            if (!sd.coreBundleActive) {
                notice.textContent = '⚠️ Free Trial: You have 1 free game. Activate Core Bundle for unlimited play.';
                notice.classList.remove('hidden');
            } else {
                notice.classList.add('hidden');
            }
        }
    }

    /* ==============================================================
       LEADERBOARD — live from API, falls back to localStorage
       ============================================================== */

    /* Tab switching */
    let currentLbFilter = 'all';

    function switchLbTab(btn, filter) {
        document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
        btn.classList.add('active');
        currentLbFilter = filter;
        buildLeaderboard(filter);
    }

    async function buildLeaderboard(subjectFilter) {
        subjectFilter = subjectFilter || currentLbFilter || 'all';
        const lb = document.getElementById('leaderboardCard');
        const sd = getSD();

        // Show loading state
        lb.innerHTML = `
            <div class="lb-header">
                <h2><i class="fas fa-trophy"></i> Top Players</h2>
                <span>Loading…</span>
            </div>
            <div style="padding:24px; text-align:center; color:#94A3B8; font-size:0.875rem;">
                <i class="fas fa-spinner fa-spin"></i> Fetching leaderboard…
            </div>`;

        let entries = [];
        let apiOk   = false;

        // Try the live API first. A subject board only counts that subject's games.
        try {
            const qs   = subjectFilter === 'all' ? '' : '?subject=' + encodeURIComponent(subjectFilter);
            const res  = await fetch('/api/student/leaderboard' + qs);
            if (res.ok) {
                apiOk = true;
                const data = await res.json();
                entries = data.map(row => ({
                    name:    row.full_name,
                    avatar:  row.avatar_initials || row.username.slice(0,2).toUpperCase(),
                    score:   row.total_score,
                    subject: row.last_subject || 'Various',
                    games:   row.games_played,
                    isMe:    row.username === session.username,
                }));
            }
        } catch (_) {
            // API not reachable — fall through to localStorage fallback
        }

        // This student's own results for the board being shown
        const mySessions = (sd.examSessions || []).filter(s =>
            subjectFilter === 'all' || s.subject === subjectFilter);
        const myLocal = {
            score: subjectFilter === 'all'
                ? (sd.totalScore || 0)
                : mySessions.reduce((t, s) => t + (s.score || 0), 0),
            games: subjectFilter === 'all' ? (sd.totalGamesPlayed || 0) : mySessions.length,
            subject: subjectFilter === 'all' ? (sd.lastSubject || state.selectedSubject) : subjectFilter,
        };

        // localStorage fallback, only when the server could not be reached
        if (!apiOk && subjectFilter === 'all') {
            const registeredStudents = JSON.parse(localStorage.getItem('registeredStudents') || '[]');
            const DEMO_STUDENTS = [
                { id:1, username:'student1',       fullName:'Mpho Mokoena',  avatar:'MP' },
                { id:2, username:'grade11learner', fullName:'Lerato Sithole',avatar:'LS' },
            ];
            const allStudents = [...DEMO_STUDENTS, ...registeredStudents];

            allStudents.forEach(s => {
                const sData = JSON.parse(localStorage.getItem(`student_data_${s.id}`) || '{}');
                if ((sData.totalGamesPlayed || 0) > 0) {
                    entries.push({
                        name:    s.fullName || s.full_name,
                        avatar:  s.avatar   || (s.fullName || s.full_name || '?').slice(0,2).toUpperCase(),
                        score:   sData.totalScore || 0,
                        subject: sData.lastSubject || 'Various',
                        games:   sData.totalGamesPlayed || 0,
                        isMe:    s.username === session.username,
                    });
                }
            });
        }

        // Always include current user if they have played, even if not in list
        const alreadyIn = entries.some(e => e.isMe);
        if (!alreadyIn && myLocal.games > 0) {
            entries.push({
                name:    session.fullName,
                avatar:  session.avatar,
                score:   myLocal.score,
                subject: myLocal.subject,
                games:   myLocal.games,
                isMe:    true,
            });
        }

        // Sort descending
        entries.sort((a, b) => b.score - a.score);

        const rankIcons = ['gold','silver','bronze'];
        const isEmpty   = entries.length === 0;

        const filterLabel = subjectFilter === 'all' ? 'All subjects' : subjectFilter;
        lb.innerHTML = `
            <div class="lb-header">
                <h2><i class="fas fa-trophy"></i> ${subjectFilter === 'all' ? 'Overall' : subjectFilter} Leaderboard</h2>
                <span>${isEmpty ? 'No games yet' : filterLabel}</span>
            </div>
            ${isEmpty
                ? `<div style="padding:28px; text-align:center; color:#94A3B8; font-size:0.875rem; font-weight:700;">
                       <i class="fas fa-gamepad" style="font-size:1.5rem; margin-bottom:8px; display:block;"></i>
                       Play a game to appear on the leaderboard!
                   </div>`
                : entries.slice(0, 10).map((e, i) => `
                    <div class="lb-row${e.isMe ? ' mine' : ''}">
                        <div class="lb-rank ${rankIcons[i] || ''}">
                            ${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i+1)}
                        </div>
                        <div class="lb-avatar">${escapeHtml(e.avatar || '??')}</div>
                        <div class="lb-info">
                            <div class="lb-name">${escapeHtml(e.name)}${e.isMe ? ' <span style="color:#10B981;font-size:0.7rem;">(You)</span>' : ''}</div>
                            <div class="lb-sub">${escapeHtml(e.subject)} · ${Number(e.games) || 0} game${e.games !== 1 ? 's' : ''}</div>
                        </div>
                        <div class="lb-score">${Number(e.score) || 0}<small>pts</small></div>
                    </div>
                `).join('')
            }
        `;
    }

    /* ==============================================================
       START GAME
       ============================================================== */
    async function startGame() {
        const sub      = state.selectedSubject;
        const ceiling  = state.selectedDiff;
        const startBtn = document.getElementById('startBtn');
        const origHTML = startBtn.innerHTML;
        startBtn.disabled = true;

        log.game(`▶ Game starting — Subject: ${sub} | Ceiling difficulty: ${ceiling} | Last game failed: ${state.lastGameFailed}`);

        // If the player failed last round, clear their seen history so they
        // get fresh questions from the start (familiar ground helps confidence).
        if (state.lastGameFailed) _clearSeen(sub);

        // Reset round state
        state.currentQ     = 0;
        state.score        = 0;
        state.streak       = 0;
        state.bestStreak   = 0;
        state.correctCount = 0;
        state.timeTaken    = [];
        state.powerups     = { '50-50': 1, time: 1, skip: 1 };
        state.gameActive       = true;
        state.lastGameFailed   = false;
        state.missedQuestions  = [];

        const AI_TOTAL = 10;
        let   aiQuestions = [];

        // ── Step 1: try AI-generated questions ────────────────────
        if (typeof AI_ENGINE !== 'undefined') {
            log.ai(`Requesting ${AI_TOTAL} AI questions from HuggingFace…`);
            const onProgress = (done, total) => {
                startBtn.innerHTML = `<i class="fas fa-robot"></i> Generating… ${done}/${total}`;
                log.ai(`AI question ${done}/${total} received.`);
            };
            onProgress(0, AI_TOTAL);

            try {
                aiQuestions = await AI_ENGINE.generateBatch(sub, ceiling, AI_TOTAL, onProgress);
                log.ai(`AI batch complete: ${aiQuestions.length}/${AI_TOTAL} questions parsed successfully.`);
            } catch (err) {
                log.error('AI batch threw unexpectedly:', err.message);
            }
        } else {
            log.warn('AI_ENGINE not defined — skipping AI generation, using static bank only.');
        }

        // ── Step 2: build WWTBAM-ordered pool ────────────────────
        // AI questions arrive pre-tagged with the requested difficulty.
        // We still order them into the WWTBAM escalation structure.
        // Any shortfall is filled from the static bank.
        let pool = [];

        if (aiQuestions.length >= 5) {
            // AI questions are all tagged with the ceiling difficulty because
            // generateBatch calls the model with one difficulty parameter.
            // Strategy: use AI questions for the ceiling-difficulty slots in the
            // WWTBAM plan, and fill the lower-difficulty warm-up slots (Q1-2)
            // from the static bank so we always get genuine Basic starters.
            log.ai(`Using ${aiQuestions.length} AI questions for ceiling=${ceiling} slots.`);
            const plan = WWTBAM_PLAN[ceiling] || WWTBAM_PLAN['basic'];

            // Count how many slots need each difficulty in this plan
            const slotsNeeded = { 'basic':0, 'application':0, 'exam-style':0 };
            plan.forEach(d => slotsNeeded[d]++);
            log.ai(`WWTBAM plan needs: basic×${slotsNeeded.basic} application×${slotsNeeded.application} exam-style×${slotsNeeded['exam-style']}`);

            // AI fills ceiling-difficulty slots; static bank fills the rest
            const staticForSubject = QUESTION_BANK.filter(q => q.subject === sub);
            const aiShuffled    = shuffleArray([...aiQuestions]);
            let   aiIdx         = 0;

            // Pre-fill static buckets for non-ceiling tiers (the warm-up slots)
            const staticBuckets = {
                'basic':       shuffleArray(_filterUnseen(staticForSubject.filter(q => q.difficulty === 'basic'),       sub)),
                'application': shuffleArray(_filterUnseen(staticForSubject.filter(q => q.difficulty === 'application'), sub)),
                'exam-style':  shuffleArray(_filterUnseen(staticForSubject.filter(q => q.difficulty === 'exam-style'),  sub)),
            };
            ['basic','application','exam-style'].forEach(d => {
                if (staticBuckets[d].length === 0)
                    staticBuckets[d] = shuffleArray(staticForSubject.filter(q => q.difficulty === d));
            });
            const staticUsed = { 'basic':0, 'application':0, 'exam-style':0 };

            plan.forEach((diff, slot) => {
                if (diff === ceiling && aiIdx < aiShuffled.length) {
                    // Use an AI question for this ceiling slot
                    pool.push(aiShuffled[aiIdx++]);
                    log.game(`Slot ${slot+1} (${diff}): AI question`);
                } else {
                    // Use static bank for warm-up / lower-tier slots
                    const q = staticBuckets[diff][staticUsed[diff]];
                    if (q) {
                        pool.push(q);
                        staticUsed[diff]++;
                        log.game(`Slot ${slot+1} (${diff}): static bank`);
                    } else if (aiIdx < aiShuffled.length) {
                        pool.push(aiShuffled[aiIdx++]);
                        log.game(`Slot ${slot+1} (${diff}): static empty → AI fallback`);
                    }
                }
            });
            log.ai(`WWTBAM pool assembled: ${pool.length} questions (${aiIdx} AI + ${pool.length - aiIdx} static).`);
            _showAIBadge(aiIdx);
        } else {
            // Fall back to static bank with WWTBAM ordering
            log.warn(`AI returned only ${aiQuestions.length} questions — falling back to static bank.`);
            pool = _buildStaticPool(sub, ceiling);

            // AI questions are at the ceiling difficulty, so they replace the
            // last (hardest) slots and the Basic warm-up stays at the start
            if (aiQuestions.length > 0 && pool.length > 0) {
                const n = Math.min(aiQuestions.length, 2, pool.length);
                pool.splice(pool.length - n, n, ...aiQuestions.slice(0, n));
                log.ai(`Spliced ${n} partial AI question(s) into the end of the static pool.`);
                _showAIBadge(n);
            }
        }

        // Ensure we always have exactly 10 (or fewer if bank is tiny)
        state.questions = pool.slice(0, AI_TOTAL);
        // NOTE: _markSeen is called in endGame, not here, so that if the student
        // quits/refreshes mid-game the questions aren't permanently burned.

        log.ok(`Question pool ready: ${state.questions.length} questions. Difficulties: ${
            state.questions.map((q,i) => `Q${i+1}:${q.difficulty||ceiling}`).join(' | ')
        }`);

        // Reset powerup buttons
        document.getElementById('puFiftyFifty').disabled = false;
        document.getElementById('puExtraTime').disabled  = false;
        document.getElementById('puSkip').disabled       = false;
        document.getElementById('pu50Count').textContent   = '1×';
        document.getElementById('puTimeCount').textContent = '1×';
        document.getElementById('puSkipCount').textContent = '1×';

        // Update game header
        document.getElementById('gameMeta_Subject').textContent = sub;
        const diffLabels = { 'basic':'Basic', 'application':'Application', 'exam-style':'Exam-Style' };
        document.getElementById('gameMeta_Diff').textContent = diffLabels[ceiling];

        startBtn.disabled  = false;
        startBtn.innerHTML = origHTML;

        showScreen('gameScreen');
        renderQuestion();
    }

    // Shows "🤖 N AI Qs" chip in the game header
    function _showAIBadge(count) {
        const meta = document.querySelector('.game-meta');
        if (!meta) return;
        const existing = meta.querySelector('.ai-badge');
        if (existing) existing.remove();
        const chip = document.createElement('div');
        chip.className = 'meta-chip ai-badge';
        chip.style.cssText = 'background:linear-gradient(135deg,#7C3AED,#6D28D9);color:#fff;';
        chip.innerHTML = `<i class="fas fa-robot"></i> ${count} AI Qs`;
        chip.title = 'These questions were generated live by the LearnHub AI model';
        meta.appendChild(chip);
    }

    /* ==============================================================
       RENDER QUESTION
       ============================================================== */
    function renderQuestion() {
        let q = state.questions[state.currentQ];
        const total = state.questions.length;
        const qIdx  = state.currentQ + 1;

        // Guard: skip questions with duplicate options (shouldn't reach here, but just in case)
        const uniqueOpts = new Set(q.options.map(o => o.trim().toLowerCase()));
        if (uniqueOpts.size < q.options.length) {
            log.warn(`Q${qIdx} has duplicate options — skipping to next question. Options were: ${JSON.stringify(q.options)}`);
            state.currentQ++;
            if (state.currentQ >= state.questions.length) { endGame(); return; }
            q = state.questions[state.currentQ];
        }

        log.game(`── Q${qIdx}/${total} ──  [${q.difficulty || state.selectedDiff}] ${q.source === 'ai' ? '🤖 AI' : '📚 Static'}  "${q.question.slice(0,70)}…"`);

        // Clear feedback
        const fb = document.getElementById('feedbackBar');
        fb.className    = 'feedback-bar';
        fb.innerHTML    = '';

        // Question number and text
        document.getElementById('qNumber').textContent = `Question ${qIdx} of ${total}`;
        document.getElementById('qText').textContent   = q.question;
        document.getElementById('qCounter').textContent = `Q ${qIdx} of ${total}`;

        // Progress bar
        document.getElementById('progressBar').style.width =
            ((qIdx - 1) / total * 100) + '%';

        // Score and streak
        document.getElementById('currentScore').textContent  = state.score;
        document.getElementById('currentStreak').textContent = state.streak;

        // Build options
        const grid = document.getElementById('optionsGrid');
        grid.innerHTML = '';
        const labels = ['A', 'B', 'C', 'D'];

        q.options.forEach((opt, i) => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.dataset.index = i;
            btn.innerHTML = `<span class="option-label">${labels[i]}</span>${opt}`;
            btn.onclick = () => selectAnswer(i);
            grid.appendChild(btn);
        });

        state.answered = false;
        state.qStartedAt = Date.now();

        // Start timer
        startTimer(30);
    }

    /* ==============================================================
       TIMER
       ============================================================== */
    const CIRCUMFERENCE = 2 * Math.PI * 30; // r=30

    function startTimer(seconds) {
        clearInterval(state.timerInterval);
        state.timeLeft = seconds;

        const fill   = document.getElementById('ringFill');
        const numEl  = document.getElementById('timerNumber');
        fill.style.strokeDasharray  = CIRCUMFERENCE;
        fill.style.strokeDashoffset = 0;
        fill.className = 'ring-fill';
        numEl.className = 'timer-number';

        const startTime = seconds;

        state.timerInterval = setInterval(() => {
            state.timeLeft--;

            // Update ring
            const offset = CIRCUMFERENCE * (1 - state.timeLeft / startTime);
            fill.style.strokeDashoffset = offset;

            numEl.textContent = state.timeLeft;

            // Colour warnings
            if (state.timeLeft <= 10 && state.timeLeft > 5) {
                fill.className = 'ring-fill warning';
            } else if (state.timeLeft <= 5) {
                fill.className = 'ring-fill danger';
                numEl.className = 'timer-number danger';
            }

            if (state.timeLeft <= 0) {
                clearInterval(state.timerInterval);
                handleTimeout();
            }
        }, 1000);
    }

    function handleTimeout() {
        if (state.answered) return;
        state.answered = true;
        state.streak   = 0;

        const q = state.questions[state.currentQ];
        log.warn(`Q${state.currentQ+1} TIMEOUT | Correct was: "${q.options[q.correct]}" | Streak reset.`);
        // Track timed-out question for weak-topic analysis
        if (!state.missedQuestions) state.missedQuestions = [];
        state.missedQuestions.push(q);

        const btns = document.querySelectorAll('.option-btn');
        btns.forEach(b => {
            b.disabled = true;
            if (parseInt(b.dataset.index) === q.correct) b.classList.add('correct');
        });

        showFeedback(false, `⏱️ Time's up! The correct answer was: ${q.options[q.correct]}. ${q.explanation}`);

        state.timeTaken.push(_secondsOnQuestion());

        setTimeout(nextQuestion, 2000);
    }

    /* ==============================================================
       ANSWER SELECTION
       ============================================================== */
    function selectAnswer(selectedIndex) {
        if (state.answered) return;
        state.answered = true;

        clearInterval(state.timerInterval);

        const q       = state.questions[state.currentQ];
        const isRight = selectedIndex === q.correct;
        // Real time spent: 30 − timeLeft goes negative after the +10s power-up
        const timeSec = _secondsOnQuestion();
        state.timeTaken.push(timeSec);

        const btns = document.querySelectorAll('.option-btn');
        btns.forEach(b => {
            b.disabled = true;
            const idx = parseInt(b.dataset.index);
            if (idx === q.correct) b.classList.add('correct');
            if (idx === selectedIndex && !isRight) b.classList.add('wrong');
        });

        if (isRight) {
            // Score: base 10pts + time bonus + streak bonus
            // 0–5 points; the +10s power-up must not push it past 5
            const timeBonus   = Math.max(0, Math.floor((Math.min(state.timeLeft, 30) / 30) * 5));
            const streakBonus = Math.min(state.streak * 2, 10);
            const pts         = 10 + timeBonus + streakBonus;
            state.score       += pts;
            state.streak++;
            state.correctCount++;
            if (state.streak > state.bestStreak) state.bestStreak = state.streak;

            document.getElementById('currentScore').textContent  = state.score;
            document.getElementById('currentStreak').textContent = state.streak;

            log.ok(`Q${state.currentQ+1} CORRECT (${timeSec}s) | +${pts} pts (base 10 + time ${timeBonus} + streak ${streakBonus}) | Score: ${state.score} | Streak: ${state.streak}`);
            showFeedback(true, `✅ Correct! +${pts} pts${streakBonus > 0 ? ' (streak bonus: +'+streakBonus+'!)' : ''}  ${q.explanation}`);
        } else {
            state.streak = 0;
            document.getElementById('currentStreak').textContent = 0;
            log.warn(`Q${state.currentQ+1} WRONG — Selected: "${q.options[selectedIndex]}" | Correct: "${q.options[q.correct]}" (${timeSec}s) | Score stays: ${state.score}`);
            // Track missed question for weak-topic analysis
            if (!state.missedQuestions) state.missedQuestions = [];
            state.missedQuestions.push(q);
            showFeedback(false, `❌ Not quite. ${q.explanation}`);
        }

        setTimeout(nextQuestion, 2000);
    }

    function _secondsOnQuestion() {
        return Math.max(0, Math.round((Date.now() - (state.qStartedAt || Date.now())) / 1000));
    }

    function showFeedback(isCorrect, text) {
        // Small inline bar (kept for layout consistency)
        const fb = document.getElementById('feedbackBar');
        fb.className = 'feedback-bar ' + (isCorrect ? 'correct-fb' : 'wrong-fb');
        fb.innerHTML = `<i class="fas ${isCorrect ? 'fa-check-circle' : 'fa-times-circle'}"></i>
            ${isCorrect ? 'Correct!' : 'Not quite.'} <span class="see-why-link" onclick="openExplanationModal()">See explanation →</span>`;

        // Store for modal
        window._lastExplanation = { isCorrect, text };

        // Auto-open the explanation modal after a tiny delay (so option colours render first)
        setTimeout(() => openExplanationModal(), 350);
    }

    function openExplanationModal() {
        if (!window._lastExplanation) return;
        const { isCorrect, text } = window._lastExplanation;
        const modal = document.getElementById('explanationModal');
        const icon  = document.getElementById('explanationIcon');
        const title = document.getElementById('explanationTitle');
        const body  = document.getElementById('explanationBody');

        icon.className  = isCorrect ? 'fas fa-check-circle' : 'fas fa-times-circle';
        icon.style.color = isCorrect ? '#10B981' : '#EF4444';
        title.textContent = isCorrect ? '✅ Correct!' : '❌ Not quite';
        body.textContent  = text.replace(/^[✅❌⏱️]\s*(Correct!\s*|Not quite\.\s*|Time\'s up!\s*)/,'');

        modal.classList.add('open');
    }

    function closeExplanationModal() {
        document.getElementById('explanationModal').classList.remove('open');
        window._lastExplanation = null;
    }

    /* ==============================================================
       NEXT QUESTION / END GAME
       ============================================================== */
    function nextQuestion() {
        state.currentQ++;

        if (state.currentQ >= state.questions.length) {
            endGame();
        } else {
            renderQuestion();
        }
    }

    /* ==============================================================
       POWER-UPS
       ============================================================== */
    function usePowerup(type) {
        if (state.answered || !state.powerups[type]) return;
        state.powerups[type]--;

        if (type === '50-50') {
            document.getElementById('pu50Count').textContent = '0×';
            document.getElementById('puFiftyFifty').disabled = true;

            // Hide 2 wrong answers
            const q    = state.questions[state.currentQ];
            const btns = [...document.querySelectorAll('.option-btn')];
            const wrong = btns.filter(b => parseInt(b.dataset.index) !== q.correct);
            // Shuffle wrong and hide 2
            shuffleArray(wrong).slice(0, 2).forEach(b => {
                b.style.visibility = 'hidden';
            });

        } else if (type === 'time') {
            document.getElementById('puTimeCount').textContent = '0×';
            document.getElementById('puExtraTime').disabled = true;
            state.timeLeft = Math.min(state.timeLeft + 10, 60);

        } else if (type === 'skip') {
            document.getElementById('puSkipCount').textContent = '0×';
            document.getElementById('puSkip').disabled = true;
            state.answered = true;
            clearInterval(state.timerInterval);
            state.timeTaken.push(0);
            setTimeout(nextQuestion, 300);
        }
    }

    /* ==============================================================
       END GAME
       ============================================================== */
    function endGame() {
        state.gameActive = false;
        clearInterval(state.timerInterval);

        const total     = state.questions.length;
        const correct   = state.correctCount;
        const avgTime   = state.timeTaken.length
            ? Math.round(state.timeTaken.reduce((a,b) => a+b, 0) / state.timeTaken.length)
            : 0;
        const pct       = Math.round((correct / total) * 100);
        const lhPoints  = Math.round(state.score / 10);

        // Track whether the player failed so next round knows to reset seen-questions
        state.lastGameFailed = pct < 40;

        // Only mark questions as seen when the game actually completes
        _markSeen(state.questions, state.selectedSubject);

        log.game(`── GAME OVER ──────────────────────────────────`);
        log.game(`Subject: ${state.selectedSubject} | Ceiling: ${state.selectedDiff}`);
        log.game(`Score: ${state.score} | Correct: ${correct}/${total} (${pct}%) | Best streak: ${state.bestStreak} | Avg time: ${avgTime}s`);
        log.game(`LearnHub points earned: +${lhPoints}`);
        if (state.lastGameFailed) {
            log.warn(`Result: FAILED (<40%). Seen-question history will be cleared for ${state.selectedSubject} next round.`);
        } else {
            log.ok(`Result: PASSED. Seen questions remain tracked — no repeats next round.`);
        }
        log.game(`───────────────────────────────────────────────`);

        // Grade message
        let trophy = '🏆', title = 'Excellent!';
        if (pct >= 80)      { trophy = '🏆'; title = 'Outstanding!'; }
        else if (pct >= 60) { trophy = '⭐'; title = 'Well Done!'; }
        else if (pct >= 40) { trophy = '📚'; title = 'Keep Practising!'; }
        else                { trophy = '💪'; title = "Don't Give Up!"; }

        // Update results screen
        document.getElementById('resultsTrophy').textContent       = trophy;
        document.getElementById('resultsTitle').textContent        = title;
        document.getElementById('resultsGrade').textContent        = `${correct}/${total} correct · ${pct}% · ${state.selectedSubject}`;
        document.getElementById('resultsBigScore').textContent     = state.score;
        document.getElementById('resultsScoreSub').textContent     = 'game score';
        document.getElementById('pointsEarnedBadge').innerHTML     = `<i class="fas fa-star"></i> +${lhPoints} LearnHub Points earned!`;
        document.getElementById('rsCorrect').textContent  = `${correct}/${total}`;
        document.getElementById('rsTime').textContent     = `${avgTime}s`;
        document.getElementById('rsStreak').textContent   = state.bestStreak;

        // Save to localStorage
        const sd = getSD();
        sd.totalGamesPlayed = (sd.totalGamesPlayed || 0) + 1;
        sd.totalScore       = (sd.totalScore || 0) + state.score;
        sd.bestScore        = Math.max(sd.bestScore || 0, state.score);
        sd.bestStreak       = Math.max(sd.bestStreak || 0, state.bestStreak);
        sd.pointsBalance    = (sd.pointsBalance || 0) + lhPoints;
        sd.freeExamUsed     = true;
        sd.lastSubject      = state.selectedSubject;

        if (!sd.examSessions) sd.examSessions = [];
        sd.examSessions.push({
            id:         Date.now(),
            subject:    state.selectedSubject,
            difficulty: state.selectedDiff,
            score:      state.score,
            correct,
            total,
            avgTime,
            bestStreak: state.bestStreak,
            playedAt:   new Date().toISOString(),
        });

        saveSD(sd);

        // Also post to real API (non-blocking — fire and forget)
        const token = localStorage.getItem('studentToken');
        if (token) {
            fetch('/api/student/exam-sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify({
                    subject:      state.selectedSubject,
                    difficulty:   state.selectedDiff,
                    score:        state.score,
                    correct,
                    totalQs:      total,
                    bestStreak:   state.bestStreak,
                    avgTimeSec:   avgTime,
                    pointsEarned: lhPoints,
                })
            }).then(async res => {
                if (res.ok) return;
                const body = await res.json().catch(() => ({}));
                log.warn(`Result not recorded on the server (HTTP ${res.status}: ${body.error || 'unknown'}).`);
                if (body.error === 'free_game_used') {
                    document.getElementById('pointsEarnedBadge').innerHTML =
                        '<i class="fas fa-lock"></i> Free game already used — activate the Core Bundle to earn points';
                }
            }).catch(() => log.warn('Could not reach the server to record this result.'));
        }

        showScreen('resultsScreen');
        buildLeaderboard('all');

        // ── Weak topic analysis ──────────────────────────────────
        _showWeakTopics(state.missedQuestions || [], state.selectedSubject, sd);

        // ── Study plan suggestion (shown when score < 60%) ───────
        _showStudyPlanSuggestion(pct, state.selectedSubject, sd);
    }

    function _showStudyPlanSuggestion(pct, subject, sd) {
        const panel = document.getElementById('studyPlanSuggestion');
        if (!panel) return;

        // Only show when the student struggled (below 60%)
        if (pct >= 60) { panel.style.display = 'none'; return; }

        const titleEl   = document.getElementById('studyPlanSuggTitle');
        const bodyEl    = document.getElementById('studyPlanSuggBody');
        const actionsEl = document.getElementById('studyPlanSuggActions');

        const hasBundle = sd.coreBundleActive;
        // Check if they already have an active study plan for this subject
        const existingPlan = (sd.studyPlans || []).find(p => p.subjects && p.subjects[0] === subject);

        panel.style.display = 'block';
        actionsEl.innerHTML = '';

        if (existingPlan) {
            // Has a plan — just remind them to use it
            titleEl.textContent = 'You have a study plan for ' + subject;
            bodyEl.textContent  = 'Your ' + subject + ' study plan is ready. Use it to build the skills you need for this subject.';
            const btn = document.createElement('a');
            btn.href      = 'study_plans.html';
            btn.className = 'btn-play-again';
            btn.style.cssText = 'font-size:0.82rem;padding:10px 16px;text-decoration:none;';
            btn.innerHTML = '<i class="fas fa-calendar-check"></i> View Study Plan';
            actionsEl.appendChild(btn);

        } else if (hasBundle) {
            // Has Core Bundle — go straight to plan creation with subject locked
            titleEl.textContent = 'Create a ' + subject + ' Study Plan';
            bodyEl.textContent  = 'You scored below 60%. A personalised study plan will help you build the skills you need. You can create one free — it\'s included in your Core Bundle.';
            const btn = document.createElement('a');
            btn.href      = 'study_plans.html?newplan=1&subject=' + encodeURIComponent(subject);
            btn.className = 'btn-play-again';
            btn.style.cssText = 'font-size:0.82rem;padding:10px 16px;text-decoration:none;';
            btn.innerHTML = '<i class="fas fa-plus"></i> Create Study Plan';
            actionsEl.appendChild(btn);

        } else {
            // No bundle — offer two options: Core Bundle (M50) or just this plan (M10)
            titleEl.textContent = 'Get a ' + subject + ' Study Plan';
            bodyEl.textContent  = 'You scored below 60% on ' + subject + '. A personalised study plan can help. Choose an option below:';

            // Option 1: Buy just this plan (M10)
            const btnPlan = document.createElement('a');
            btnPlan.href      = 'payment_portal.html?mode=study_plan&subject=' + encodeURIComponent(subject);
            btnPlan.className = 'btn-play-again';
            btnPlan.style.cssText = 'font-size:0.8rem;padding:10px 14px;text-decoration:none;background:#7C3AED;';
            btnPlan.innerHTML = '<i class="fas fa-book"></i> ' + subject + ' Plan — M10';
            actionsEl.appendChild(btnPlan);

            // Option 2: Full Core Bundle (M50 — all features)
            const btnBundle = document.createElement('a');
            btnBundle.href      = 'payment_portal.html?mode=bundle';
            btnBundle.className = 'btn-dashboard';
            btnBundle.style.cssText = 'font-size:0.8rem;padding:10px 14px;text-decoration:none;';
            btnBundle.innerHTML = '<i class="fas fa-star"></i> Core Bundle — M50';
            actionsEl.appendChild(btnBundle);
        }

        log.game('Study plan suggestion shown — pct=' + pct + '% hasBundle=' + hasBundle + ' subject=' + subject);
    }

    function _showWeakTopics(missed, subject, sd) {
        const panel    = document.getElementById('weakTopicsPanel');
        const list     = document.getElementById('weakTopicsList');
        const impactEl = document.getElementById('studyPlanImpactMsg');

        // Always show panel if any questions were missed — even with no pattern match
        if (!missed.length) { panel.style.display = 'none'; return; }

        // Broad topic map — patterns match common words in question text and explanations.
        // For AI questions that don't use syllabus keywords, we fall back to difficulty-based labels.
        // Topic keywords per subject. Only the played subject's topics are
        // checked, so a Physics question about light is never labelled
        // Photosynthesis, and a Biology energy question never becomes Physics.
        const TOPICS_BY_SUBJECT = {
            'Mathematics': {
                'triangle|hypotenuse|pythag|right.?angled':    'Pythagoras & Trigonometry',
                'gradient|slope|intercept|coordinate':          'Coordinate Geometry',
                'factorise|factori[sz]|quadratic|expand':       'Algebra — Quadratics',
                'percent|discount|profit|tax|interest|price':   'Percentages & Finance',
                'area|perimeter|volume|surface|circumference':  'Mensuration (Area/Volume)',
                'speed|distance|time|rate|km.?h|m.?s':         'Speed, Distance & Time',
                'probability|chance|event|likelihood':          'Probability',
                'sequence|nth.?term|pattern|series':            'Sequences',
                'fraction|decimal|ratio|proportion|simplif':    'Number & Ratio',
                'equation|solve|algebra|expression|variable':   'Algebra',
                'angle|geometry|parallel|perpendicular':        'Geometry',
            },
            'Biology': {
                'photosynthesis|chlorophyll|glucose|light':     'Photosynthesis',
                'respiration|atp|aerobic|anaerobic|oxygen':     'Respiration',
                'osmosis|diffusion|concentration|membrane':     'Transport in Cells',
                'dna|allele|dominant|recessive|punnett|gene':   'Genetics',
                'food chain|ecosystem|trophic|energy.?transfer|predator': 'Ecology',
                'cell|organelle|mitochondria|nucleus|cytoplasm':'Cell Biology',
                'heart|blood|circulation|artery|vein':          'Circulatory System',
                'enzyme|digest|stomach|intestine|amylase':      'Digestion',
                'hormone|nervous|neuron|reflex':                'Nervous System & Hormones',
                'population|species|habitat|organism':          'Ecology & Populations',
            },
            'Chemistry': {
                'mole|molar|stoichiom':                        'Mole Calculations',
                'acid|base|alkali|\\bph\\b|salt|neutrali':            'Acids, Bases & Salts',
                'ionic|covalent|metallic|bond':                 'Chemical Bonding',
                'electrolysis|cathode|anode|electrode':         'Electrolysis',
                'rate|collision|catalyst|activation':           'Rates of Reaction',
                'atom|proton|neutron|electron|element|period':  'Atomic Structure',
                'organic|alkane|alkene|polymer|carbon':         'Organic Chemistry',
                'react|product|equation|compound|formula':      'Chemical Reactions',
                'metal|non.?metal|reactivity|extract':          'Metals & Reactivity',
            },
            'Physics': {
                'force|newton|acceleration|mass':               'Forces & Newton\'s Laws',
                'current|voltage|resistance|ohm|circuit|volt':  'Electricity & Circuits',
                'wave|frequency|wavelength|sound|light':        'Waves',
                'energy|work|power|joule|watt|kinetic|potential': 'Energy & Power',
                'radioactiv|alpha|beta|gamma|nuclear|decay':    'Radioactivity',
                'pressure|fluid|density|float|sink':            'Pressure & Density',
                'motion|speed|distance|velocity|displacement':  'Motion & Kinematics',
            },
            'ICT': {
                'binary|decimal|hexadecimal|bit|byte':          'Number Systems',
                'database|primary key|record|field|query':      'Databases',
                'network|protocol|http|smtp|dns|packet':        'Networks & Protocols',
                'algorithm|pseudocode|flowchart|loop|variable': 'Algorithms & Programming',
                'cpu|memory|ram|storage|input|output':          'Computer Hardware',
            },
        };
        const topicMap = TOPICS_BY_SUBJECT[subject] || {};

        const identified = new Set();
        missed.forEach(q => {
            const text = (q.question + ' ' + (q.explanation || '')).toLowerCase();
            let matched = false;
            Object.entries(topicMap).forEach(([pattern, label]) => {
                if (new RegExp(pattern, 'i').test(text)) { identified.add(label); matched = true; }
            });
            // Fallback for AI questions whose wording doesn't match any keyword:
            // use the subject + difficulty as the label
            if (!matched) {
                const diffLabel = { basic: 'foundational', application: 'application', 'exam-style': 'exam-style' }[q.difficulty] || 'mixed';
                identified.add(`${subject} — ${diffLabel} level questions (review your notes)`);
            }
        });

        const topics = [...identified].slice(0, 5);
        list.innerHTML = topics.map(t => `<li>${t}</li>`).join('');
        panel.style.display = 'block';
        log.game(`Weak topics identified: ${topics.join(', ')}`);

        // ── Study plan impact (Premium only) ────────────────────
        impactEl.style.display = 'none';
        if (!sd.coreBundleActive) return;

        const plans = (sd.studyPlans || []).filter(p => p.subjects && p.subjects[0] === subject);
        if (!plans.length) return;

        // Find the active plan (most recently created)
        const plan = plans[plans.length - 1];
        let tasksAdded = 0;

        // Insert revision tasks for each weak topic into the next undone day
        plan.weeksData.forEach(week => {
            week.days.forEach(day => {
                if (tasksAdded >= topics.length) return;
                // Find the first undone day that doesn't already have a revision task for this topic
                const hasRevision = day.tasks.some(t => t.task.startsWith('🔄'));
                if (!day.tasks.some(t => t.done) && !hasRevision) {
                    topics.slice(tasksAdded, tasksAdded + 1).forEach(topic => {
                        day.tasks.unshift({
                            task: `🔄 Exam Arena revision: ${topic}`,
                            tip:     `You missed questions on this topic in Exam Arena. Focus here before your next game.`,
                            subject: subject,
                            done:    false,
                            addedByArena: true,
                        });
                        tasksAdded++;
                    });
                }
            });
        });

        if (tasksAdded > 0) {
            sd.studyPlans = sd.studyPlans.map(p => p.id === plan.id ? plan : p);
            // study_plans.js sends this to the server on its next load
            sd.unsaved = { ...sd.unsaved, [plan.id]: true };
            saveSD(sd);
            impactEl.style.display = 'block';
            impactEl.innerHTML = `<i class="fas fa-calendar-check" style="margin-right:6px;"></i>` +
                `${tasksAdded} revision task${tasksAdded > 1 ? 's' : ''} added to your <strong>${subject}</strong> study plan automatically.`;
            log.ok(`Study plan updated: ${tasksAdded} weak-topic revision tasks injected into plan "${plan.id}".`);
        } else {
            impactEl.style.display = 'block';
            impactEl.innerHTML = `<i class="fas fa-calendar-check" style="margin-right:6px;"></i>` +
                `Your <strong>${subject}</strong> study plan already has revision tasks scheduled.`;
        }
    }

    /* ==============================================================
       SCREEN MANAGEMENT
       ============================================================== */
    function showScreen(id) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(id).classList.add('active');
        window.scrollTo(0, 0);
    }

    function goToLobby() {
        showScreen('lobbyScreen');
        checkStartAvailable();
        buildLeaderboard('all');
    }

    /* ==============================================================
       UTILITY
       ============================================================== */
    function escapeHtml(v) {
        return String(v ?? '').replace(/[&<>"']/g, c =>
            ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
    }

    function shuffleArray(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    /* ==============================================================
       INIT
       ============================================================== */
    log.info('Exam Arena initialising…');
    log.info(`Student session: ${session ? session.fullName || session.studentId : 'none'}`);
    buildSubjectGrid();
    checkStartAvailable();
    buildLeaderboard('all');
    log.ok('Exam Arena ready. Lobby loaded.');

    // auth.js loads after this file. Once it has synced bundle and free-game
    // state from the server, check again whether the student may start.
    window.addEventListener('load', async () => {
        if (!window.LearnHubAuth) return;
        await LearnHubAuth.syncProfile();
        if (!state.gameActive) checkStartAvailable();
    });

    // Check if arriving from leaderboard anchor link
    if (window.location.hash === '#leaderboard') {
        setTimeout(() => {
            document.getElementById('leaderboard').scrollIntoView({ behavior: 'smooth' });
        }, 300);
    }