// =============================================
// STUDY PLANS v2 — study_plans.js
// Free: 1 subject, 2-week plan, view only
// Pro: Multiple subjects, personalised intake,
//      session ticking, miss reasons, check-in
//      quizzes, master calendar, 20pts/plan
// =============================================
const SUBJECTS = [
    { name: 'Mathematics',  icon: 'fas fa-calculator' },
    { name: 'Physics',      icon: 'fas fa-atom' },
    { name: 'Chemistry',    icon: 'fas fa-flask' },
    { name: 'Biology',      icon: 'fas fa-dna' },
    { name: 'English',      icon: 'fas fa-book' },
    { name: 'Accounting',   icon: 'fas fa-chart-line' },
    { name: 'Geography',    icon: 'fas fa-map' },
    { name: 'ICT',          icon: 'fas fa-laptop-code' },
    { name: 'English Lit.', icon: 'fas fa-book-open' },
    { name: 'Sesotho',      icon: 'fas fa-language' },
];

const TASK_TEMPLATES = {
    'Mathematics': [
        { task: 'Review algebra — solve 10 linear equations', tip: 'Write each step on its own line. Marks are awarded for working, not just the answer.' },
        { task: 'Practice quadratics & factorisation', tip: 'Use x = (−b ± √(b²−4ac)) / 2a when factorising by inspection is difficult.' },
        { task: 'Geometry: angles, triangles & circle theorems', tip: 'Draw and label a clear diagram for every geometry question — it earns marks.' },
        { task: 'Statistics: mean, median, mode & range', tip: 'Sort the data first. The median is the middle value, not the most frequent.' },
        { task: 'Trigonometry: sin, cos, tan ratios', tip: 'SOH-CAH-TOA. Sketch the right-angle triangle before writing any formula.' },
        { task: 'Number work: fractions, decimals & percentages', tip: 'Convert to the same form before comparing. Percentages are easiest to compare.' },
        { task: 'Past paper — Paper 1 timed practice (45 min)', tip: 'Attempt every question. A partial answer can earn marks. A blank earns none.' },
        { task: 'Sequences & patterns — finding the nth term', tip: 'Find the common difference first. For arithmetic: nth term = a + (n−1)d.' },
        { task: 'Coordinate geometry — gradient, intercept & line equations', tip: 'Gradient = rise ÷ run = (y₂−y₁)/(x₂−x₁). Always include units.' },
        { task: 'Probability — tree diagrams & combined events', tip: 'Multiply along branches, add between separate outcomes.' },
        { task: 'Vectors & transformations', tip: 'Column vectors: top = horizontal movement, bottom = vertical. Right and up are positive.' },
        { task: 'Past paper — Paper 2 timed practice (45 min)', tip: 'Check units throughout. Marks are lost for missing or wrong units.' },
        { task: 'Review all marked work — list every topic where marks were lost', tip: 'That list is your revision priority. Work the weakest topics most.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'Work under real exam conditions. Only by doing this do you know where you truly stand.' },
    ],
    'Physics': [
        { task: 'Forces & Newton\'s Laws — notes + worked examples', tip: 'F = ma. Always check: force in N, mass in kg, acceleration in m/s².' },
        { task: 'Energy, work & power — calculation practice', tip: 'Work = Force × distance. Power = Work ÷ time. Keep units consistent throughout.' },
        { task: 'Electricity: Ohm\'s Law & circuit diagrams', tip: 'V = IR. In a series circuit, current is the same at every point.' },
        { task: 'Waves: sound & light — key definitions & calculations', tip: 'Speed = frequency × wavelength. Sound cannot travel through a vacuum.' },
        { task: 'Thermal physics — conduction, convection & radiation', tip: 'Metals conduct heat well because of free electrons. Vacuum flasks use all three methods.' },
        { task: 'Motion graphs: distance-time & velocity-time', tip: 'Gradient of a v-t graph = acceleration. Area under a v-t graph = distance travelled.' },
        { task: 'Past paper: Section A timed short answers', tip: 'Read the units in the question carefully. Never round intermediate answers.' },
        { task: 'Pressure in solids, liquids & gases', tip: 'P = F/A for solids. P = hρg for liquids. Know both formulas and when to use each.' },
        { task: 'Magnetism & electromagnetism — right-hand rule', tip: 'Right-hand grip rule: thumb points in current direction, fingers show field direction.' },
        { task: 'Radioactivity — alpha, beta & gamma properties', tip: 'Alpha: stopped by paper. Beta: by aluminium. Gamma: needs thick lead or concrete.' },
        { task: 'Space physics — planets, stars & the life cycle of a star', tip: 'Know the stellar life cycle: nebula → main sequence → red giant → white dwarf / supernova.' },
        { task: 'Past paper: Section B extended answers (timed)', tip: 'Use labelled diagrams wherever possible. They earn marks independently of the text.' },
        { task: 'Draw from memory: circuit, ray diagram, force diagram', tip: 'Draw each, then check against your notes. Gaps in recall = topics to revisit.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'Practise writing full-sentence explanations. Physics answers often require description.' },
    ],
    'Chemistry': [
        { task: 'Atomic structure — protons, neutrons & electrons', tip: 'Atomic number = protons = electrons (neutral atom). Mass number = protons + neutrons.' },
        { task: 'Periodic Table — groups, periods & trends', tip: 'Group number = valence electrons. Period number = number of electron shells.' },
        { task: 'Chemical bonding — ionic, covalent & metallic', tip: 'Ionic = metal + non-metal. Covalent = non-metal + non-metal. Metallic = metal atoms only.' },
        { task: 'Acids, bases & salts — reactions & the pH scale', tip: 'Acid + base → salt + water. pH 7 = neutral. Below 7 = acid. Above 7 = alkali.' },
        { task: 'Mole calculations & balancing equations', tip: 'Moles = mass ÷ molar mass. Balance the equation before doing any calculation.' },
        { task: 'Rates of reaction — factors & collision theory', tip: 'More temperature = more energy = more frequent successful collisions = faster reaction.' },
        { task: 'Past paper: multiple choice section (timed)', tip: 'Eliminate clearly wrong answers first. Never leave a multiple choice blank — guess if needed.' },
        { task: 'Electrolysis — what forms at each electrode', tip: 'OILRIG: Oxidation Is Loss of electrons, Reduction Is Gain. Oxidation happens at the anode.' },
        { task: 'Organic chemistry — alkanes, alkenes & polymers', tip: 'Alkanes: CₙH₂ₙ₊₂, single bonds, less reactive. Alkenes: CₙH₂ₙ, double bond, more reactive.' },
        { task: 'Energy changes — exothermic vs endothermic reactions', tip: 'Exothermic releases heat (combustion, respiration). Endothermic absorbs it (photosynthesis).' },
        { task: 'Metals — reactivity series & extraction methods', tip: 'Above zinc in reactivity: electrolysis needed. Below zinc: reduction with carbon works.' },
        { task: 'Past paper: structured calculation questions (timed)', tip: 'Show every step. Partial marks are available even if the final answer is wrong.' },
        { task: 'Write 10 balanced equations from memory, including state symbols', tip: 'State symbols: (s) solid, (l) liquid, (g) gas, (aq) aqueous solution.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'If you forget a formula, try deriving it from what you do know. This habit saves exam marks.' },
    ],
    'Biology': [
        { task: 'Cell structure — plant vs animal cell differences', tip: 'Plant cells have: cell wall, chloroplasts, large central vacuole. Animal cells have none of these.' },
        { task: 'Photosynthesis — equation, limiting factors & leaf structure', tip: '6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂. Occurs in chloroplasts. Light, CO₂ & temp are limiting factors.' },
        { task: 'Respiration — aerobic & anaerobic pathways', tip: 'Aerobic: glucose + O₂ → CO₂ + H₂O + ATP. Anaerobic in humans: glucose → lactic acid + less ATP.' },
        { task: 'Digestive system — organs, enzymes & where they act', tip: 'Amylase breaks starch (mouth). Protease breaks proteins (stomach). Lipase breaks fats (small intestine).' },
        { task: 'Circulatory system — heart structure, blood vessels & blood', tip: 'Oxygenated blood: left side. Deoxygenated: right side. Arteries carry blood away from the heart.' },
        { task: 'Genetics — DNA, alleles, dominant/recessive & Punnett squares', tip: 'Capital letter = dominant (masks recessive). Draw the Punnett square for every genetics question.' },
        { task: 'Past paper: describe & explain questions (timed)', tip: '\'Describe\' = state what happens. \'Explain\' = give the reason why. Never confuse the two.' },
        { task: 'Nervous system & hormones — how the body coordinates', tip: 'Nervous: fast, electrical, short-lived. Hormonal: slower, chemical, longer lasting.' },
        { task: 'Ecology — food chains, energy transfer & nutrient cycles', tip: 'Only ~10% of energy passes to the next trophic level. The rest is lost as heat and waste.' },
        { task: 'Reproduction — sexual vs asexual, fertilisation & development', tip: 'Sexual: variation (two parents). Asexual: identical offspring (one parent, e.g. budding, cloning).' },
        { task: 'Disease & immunity — pathogens, antibodies & vaccination', tip: 'Each antibody is specific to one antigen. Memory cells provide long-term immunity after exposure.' },
        { task: 'Past paper: data interpretation & graph question (timed)', tip: 'Always quote figures from the graph. Describe the trend, then explain the cause.' },
        { task: 'Draw from memory: cell, heart, flower, leaf — then check', tip: 'Labels must be ruled lines touching the correct part. Diagrams in pencil only in exams.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'Focus extra time on any topic where your explanation felt uncertain — that is where marks hide.' },
    ],
    'English': [
        { task: 'Reading comprehension — identify main ideas & find evidence', tip: 'Always quote directly from the text. Use quotation marks. Point → Evidence → Explain.' },
        { task: 'Grammar: tenses, clauses, punctuation & sentence variety', tip: 'Vary sentence length deliberately. Short sentences create tension. Long ones build complexity.' },
        { task: 'Essay planning — brainstorm, outline, then draft an introduction', tip: 'A good introduction states your argument clearly and maps the points you will make.' },
        { task: 'Vocabulary building — 15 new words: definition, context & usage', tip: 'Learn words in context, not in isolation. Use each word in your own sentence immediately.' },
        { task: 'Poetry analysis — imagery, tone, mood & structural choices', tip: 'Use SMILE: Structure, Meaning, Imagery, Language, Effect on the reader.' },
        { task: 'Formal letter writing — layout, register, salutation & sign-off', tip: 'Dear Sir/Madam → Yours faithfully. Dear Mr/Ms Name → Yours sincerely. Never mix these.' },
        { task: 'Timed summary writing — condense a passage into 200 words', tip: 'Use your own words throughout. Direct copying earns zero marks. Focus on key points only.' },
        { task: 'Descriptive writing — write a scene or character description (30 min)', tip: 'Show, don\'t tell: "her hands trembled" is more powerful than "she was scared".' },
        { task: 'Argumentative essay — write a complete draft (45 min)', tip: 'PEEL paragraphs: Point, Evidence, Explain, Link back to the question.' },
        { task: 'Unseen comprehension — timed passage with questions', tip: 'Skim for the gist first, then scan for specific answers. Reference line numbers in responses.' },
        { task: 'Language analysis — identify literary devices & explain their effect', tip: 'Never just name a device. Always explain the effect it has on the reader.' },
        { task: 'Timed essay — exam conditions, 45 minutes, no notes', tip: 'Spend 5 minutes planning. A planned essay consistently scores higher than an unplanned one.' },
        { task: 'Review a past essay — check structure, argument & evidence quality', tip: 'Ask: does every paragraph answer the question? Is each point supported by evidence?' },
        { task: 'Full self-test: past paper Section B — write then self-mark', tip: 'Read the mark scheme honestly after. Note exactly what you missed and why.' },
    ],
    'Accounting': [
        { task: 'Double-entry bookkeeping — debit & credit rules', tip: 'Debit = left side of the T-account. Credit = right side. Every transaction affects at least two accounts.' },
        { task: 'T-accounts — record 5 full transactions from scratch', tip: 'Start from the source document. Identify what is increasing and what is decreasing for each entry.' },
        { task: 'Trial balance — prepare one and check that it balances', tip: 'If it doesn\'t balance, check for transposition errors and omitted second entries first.' },
        { task: 'Trading account — calculate gross profit correctly', tip: 'Gross profit = Sales − Cost of Goods Sold. Operating expenses do not belong here.' },
        { task: 'Profit & Loss account — calculate net profit', tip: 'Net profit = Gross profit − All operating expenses. Expenses go on the debit side.' },
        { task: 'Balance sheet — assets, liabilities & owner\'s equity', tip: 'Assets = Capital + Liabilities. Fixed assets at top, then current assets, then liabilities.' },
        { task: 'Past paper: full bookkeeping question (timed)', tip: 'Show every journal entry. Marks are awarded for correct working even if totals are wrong.' },
        { task: 'Cash flow statement — operating, investing & financing activities', tip: 'Profit does not equal cash. A profitable business can still fail from poor cash flow.' },
        { task: 'Bank reconciliation — understand & practise the process', tip: 'Start with the cash book balance. Add unpresented cheques, deduct outstanding deposits.' },
        { task: 'Depreciation — straight-line & reducing balance methods', tip: 'Straight-line: same amount each year. Reducing balance: same percentage of the reducing value.' },
        { task: 'Ratio analysis — liquidity, profitability & efficiency ratios', tip: 'Current ratio = Current assets ÷ Current liabilities. A ratio of 2:1 is generally healthy.' },
        { task: 'Past paper: financial statements question (timed)', tip: 'Present accounts with clear headings. Neat layout earns presentation marks in Accounting.' },
        { task: 'Errors — six types & how to correct each with journal entries', tip: 'Types: omission, commission, principle, original entry, complete reversal, compensating.' },
        { task: 'Full self-test: complete a set of accounts from scratch', tip: 'Follow the sequence: Journal → Ledger → Trial Balance → Final Accounts. Never skip steps.' },
    ],
    'Geography': [
        { task: 'Lesotho physical features — mountains, rivers & highland zones', tip: 'Know the Maluti and Drakensberg ranges. The Orange River has its source in Lesotho.' },
        { task: 'Population & settlement patterns — factors & distribution', tip: 'Push factors drive people away from a place. Pull factors attract them to another.' },
        { task: 'Economic activities — farming, diamond mining & textiles', tip: 'Lesotho\'s main activities: subsistence farming, diamond mining, textile manufacturing for export.' },
        { task: 'Climate & weather — Lesotho\'s climate zones & seasonal patterns', tip: 'Altitude strongly affects temperature. Higher altitude = cooler temperatures year-round.' },
        { task: 'Map skills — scale, grid references & reading contour lines', tip: 'Eastings first (along the corridor), then Northings (up the stairs). Contours close together = steep slope.' },
        { task: 'Environmental issues — soil erosion & deforestation in Lesotho', tip: 'Steep slopes + overgrazing + poor vegetation cover = severe erosion. A major national challenge.' },
        { task: 'Past paper: describe a map extract (timed)', tip: 'Use compass directions. Reference grid squares. Always support description with map evidence.' },
        { task: 'Urbanisation — causes, effects on Maseru & management', tip: 'Rural-urban migration is driven by lack of services and jobs in rural Lesotho. Link causes to effects.' },
        { task: 'Water resources — rivers, dams & the LHWP', tip: 'The Lesotho Highlands Water Project supplies water to South Africa. Know the benefits, costs & controversy.' },
        { task: 'Global climate change — causes, effects & responses in Africa', tip: 'CO₂ and methane trap heat. Effects in Africa: droughts, floods, crop failure, displacement.' },
        { task: 'Natural hazards — floods, droughts & responses in Southern Africa', tip: 'Link each hazard to Lesotho\'s geography. Know both short-term and long-term management strategies.' },
        { task: 'Past paper: explain & evaluate question (timed)', tip: '\'Evaluate\' requires advantages AND disadvantages, then a conclusion. Marks are lost without balance.' },
        { task: 'Sketch maps — draw Lesotho from memory with key features labelled', tip: 'Include: borders, major towns, rivers, mountain areas. Use a ruler for straight borders.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'Geography data must be accurate. After the test, verify any fact you were unsure of.' },
    ],
    'ICT': [
        { task: 'Hardware — input, output, storage & processing devices', tip: 'CPU = brain (processes). RAM = short-term memory (temporary). ROM = long-term (permanent). Don\'t confuse RAM and ROM.' },
        { task: 'Software — system software vs application software', tip: 'Operating system = system software. Word processor, browser, games = application software.' },
        { task: 'Networking — LAN, WAN, the internet & communication protocols', tip: 'LAN: local (one building). WAN: wide area (multiple sites). Internet: the global public WAN.' },
        { task: 'Data representation — binary, denary & file sizes', tip: '1 byte = 8 bits. 1 KB = 1024 bytes. Convert binary to denary using place values: 128,64,32,16,8,4,2,1.' },
        { task: 'Databases — tables, fields, records, primary keys & queries', tip: 'Primary key uniquely identifies each record. No two records can share the same primary key.' },
        { task: 'Spreadsheets — formulas, functions & charts', tip: 'Absolute reference: $A$1 (stays fixed when copied). Relative: A1 (adjusts when copied).' },
        { task: 'Past paper: short answer section (timed)', tip: 'Use technical vocabulary throughout. "Saves files" scores less than "writes data to secondary storage".' },
        { task: 'Cyber security — threats, types of attacks & prevention', tip: 'Know: phishing, malware, ransomware, brute force, social engineering — and a prevention for each.' },
        { task: 'Programming concepts — variables, loops, conditions & functions', tip: 'A loop repeats. A condition decides. A function is reusable code. Know pseudocode and flowcharts.' },
        { task: 'Systems analysis — the systems life cycle & documentation', tip: 'Every system: Analysis → Design → Implementation → Testing → Evaluation → Maintenance.' },
        { task: 'Digital communication — email, web, video & file transfer protocols', tip: 'HTTP = web pages. SMTP/POP3 = email. FTP = file transfer. Know what each protocol does.' },
        { task: 'Past paper: case study question (timed)', tip: 'Read the scenario carefully. Apply your general knowledge to the specific situation described.' },
        { task: 'Ethics & social impacts — privacy, copyright, digital divide', tip: 'Always give a balanced answer on ethics: benefits and drawbacks, then a reasoned conclusion.' },
        { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'Focus on concepts, not brand names. ICT concepts apply regardless of which software or device is used.' },
    ],
    'English Lit.': [
        { task: 'Set text overview — plot timeline, key events & main characters', tip: 'Build a timeline of events. Know which chapter or act each major moment belongs to.' },
        { task: 'Close reading — analyse a key passage in detail', tip: 'PETER: Point, Evidence, Technique used, Effect created, Reader response.' },
        { task: 'Character study — motivations, development & key relationships', tip: 'Support every character point with a quotation. Show how the character changes across the text.' },
        { task: 'Theme analysis — write 3 topic sentences on a major theme', tip: 'Common themes: power, love, conflict, identity, justice. Find where each one appears across the text.' },
        { task: 'Contextual background — author biography & the historical setting', tip: 'Context explains the choices an author makes. Always link context directly back to the text.' },
        { task: 'Essay structure — plan a full essay: intro, 3 body paragraphs, conclusion', tip: 'Introduction: your argument + roadmap of points. Each paragraph: one point, evidence, analysis, link.' },
        { task: 'Timed extract question — 45 minutes, exam conditions', tip: 'Spend 5 min annotating, 5 min planning, 35 min writing. Analyse the language, don\'t summarise the plot.' },
        { task: 'Imagery & symbolism — identify and explain in 2 chosen scenes', tip: 'Ask: why did the author choose this image? What does it suggest about a character or theme?' },
        { task: 'Comparative essay — connect two characters or themes across the text', tip: 'Use linking language: similarly, by contrast, whereas, in comparison, on the other hand.' },
        { task: 'Language analysis — tone, word choice & sentence structure', tip: 'Short sentences = tension or finality. Long sentences = reflection or confusion. Comment on the effect.' },
        { task: 'Key quotations — learn 5 versatile quotes per major character', tip: 'Choose quotations that work for multiple themes and question types. Flexibility saves time in exams.' },
        { task: 'Timed full essay — exam conditions, 60 minutes', tip: 'Answer the exact question set, not a memorised essay. Adapt your knowledge every time.' },
        { task: 'Model essay study — identify where analysis outperforms summary', tip: 'The best essays analyse language choices. Weak essays just retell the story. Know the difference.' },
        { task: 'Final self-test: write an unseen essay question without preparation', tip: 'Write first. Then check: does every single paragraph directly answer the question asked?' },
    ],
    'Sesotho': [
        { task: 'Lipuo tsa Sesotho — ho bua ka maemo le mehlala', tip: 'Sebelisa mehlala e bontšang puo e ntse e sebelisoa seneneng sa letsatsi.' },
        { task: 'Ho ngola lengolo la semmuso — sebōpeho le puo e nepahetseng', tip: 'Qala ka "Mohlomphehi". Phethahatsa molaetsa ka bokhutšoanyane. Phethela ka "Wa hao ka hlompho".' },
        { task: 'Puo e tšoarellang — ho ithuta mantsoe a 15 a matjha le ho a sebelisa', tip: 'Ithuta lentsoe le leng le leng seneneng. Ho sebelisa mantsoe a matjha ke tsela e betere ea ho a hopola.' },
        { task: 'Thothokiso — ho bua ka meelelo le kelello ea theto', tip: 'Sheba: mokhoa oa ho ngola, maikutlo a moqoqi, meelelo e sebelisoang le molaetsa o ka ntle.' },
        { task: 'Lipale tsa Sesotho — ho bala le ho araba lipotso', tip: 'Hopola: ho ngoloa ke mang? Ke bua ka eng? Molaetsa o ka ntle ho pale ke ofe?' },
        { task: 'Ho ngola karolo ea buka ea pale — ho sebelisa boqapi le puo e tebileng', tip: 'Sebelisa litlhaloso tse ngata. Bontša maikutlo a baanyi mme u se u re "a ne a thabile".' },
        { task: 'Tlhahlobo ea boitokisetso — ho araba potso ea nomoro (45 min)', tip: 'Bala potso ka tlhokomelo habeli. Ngola likarabo tse ngata. Araba ka botlalo.' },
        { task: 'Lipuo tsa sefahleho — meelelo e emelang lipuo tsa tlhaho', tip: 'Lipuo tsa Sesotho e ntse e na le maemo a fapaneng. Seneneng se fetoha molaetsa oa eona.' },
        { task: 'Puo ea semmuso vs tlwaelo — phapang le mehlala ea ho sebelisoa', tip: 'Puo ea semmuso: mangoloa, lipuisano tsa mekhatlo. Tlwaelo: lipuisano tsa letsatsi le letsatsi.' },
        { task: 'Ho ngola lengolo la thepa le ho araba lihlahiso tse fapaneng', tip: 'Sebōpeho se nepahetseng se bontša boiteknologi le ho hlompha moamoheli.' },
        { task: 'Ho bala le ho utloisisa — karolo ea ho bala ho se na li-notes', tip: 'Bala habeli. Leka ho hopola molaetsa o moholo pele o leka ho araba lipotso.' },
        { task: 'Ho ngola eseye ea kganetso — maikutlo, bopaki le pheletso', tip: 'Eseye e ntle: boitsebiso ba maikutlo → bopaki → ho lekanya maqha ao motho a nang le ona.' },
        { task: 'Litlhaloso tsa mantsoe — ngola "bukana ea mantsoe" ea hao', tip: 'Sebelisa mantsoe ao o a ithutileng seneneng sa hau. Ho ithuta ka ho sebelisa ho phetha.' },
        { task: 'Tlhahlobo e phethehileng — lipotso tsohle tse 20, ho se na li-notes, nako e lekanyelitsoeng', tip: 'Etsa tlhahlobo tlas\'a maemo a sebetsang. Ipea nako. Leka ho se khaotse.' },
    ],
};


const DEFAULT_TASKS = [
    { task: 'Read the textbook chapter & write notes in your own words', tip: 'Writing notes in your own words forces understanding — copying does not.' },
    { task: 'Summarise the full topic on one page from memory', tip: 'A one-page summary from memory reveals exactly what you know vs what you think you know.' },
    { task: 'Complete 10 practice questions from the textbook', tip: 'Show working even when you\'re confident. Examiners award marks for method, not just answers.' },
    { task: 'Review wrong answers & identify the pattern of errors', tip: 'Wrong answers often share a cause. Fix the pattern and you fix multiple questions at once.' },
    { task: 'Create a colour-coded mind map of all subtopics', tip: 'Colour by difficulty. Red = weakest. Revisit red areas most before the exam.' },
    { task: 'Find and attempt one full past paper question on this topic', tip: 'Past paper questions show exactly what the examiner values. Mirror that style in your answers.' },
    { task: 'Self-test: cover notes & recall the main points aloud', tip: 'If you can explain it clearly out loud, you understand it. Silence means revisit it.' },
    { task: 'Write down the 5 most likely exam questions on this topic', tip: 'Predict, then prepare. Students who do this consistently outperform those who don\'t.' },
    { task: 'Do a timed 20-minute mini test on this topic only', tip: 'Time pressure reveals which facts are truly memorised vs merely familiar.' },
    { task: 'Explain the topic to someone else — or to your wall', tip: 'The Feynman technique: if you can\'t explain it simply, you don\'t understand it yet.' },
    { task: 'Find the 3 subtopics you\'re least confident in & focus there', tip: 'Spending revision time on what you already know feels comfortable but doesn\'t improve your grade.' },
    { task: 'Write a one-page cheat sheet of key formulas & definitions', tip: 'Deciding what\'s important enough to include is itself a powerful form of active revision.' },
    { task: 'Attempt a full past paper question under timed exam conditions', tip: 'Simulate the exam: timed, no notes, no phone. Check your answer honestly afterwards.' },
    { task: 'Full self-test: 20 mixed questions, no notes, timed', tip: 'This is your benchmark. Compare with where you started. The difference is your progress.' },
];


function getTasksForSubject(subject) {
    return TASK_TEMPLATES[subject] || DEFAULT_TASKS;
}
// =============================================
// STUDY PLANS v2 — Full Pro + Free Logic
// =============================================

/* ---- Auth ---- */
const session = JSON.parse(localStorage.getItem('studentSession') || 'null');
if (!session) { window.location.href = 'student_login.html'; }

function getSD() { return JSON.parse(localStorage.getItem(`student_data_${session.studentId}`) || '{}'); }
function saveSD(d) { localStorage.setItem(`student_data_${session.studentId}`, JSON.stringify(d)); }

/* ---- Subject colors for calendar & plan cards ---- */
const SUBJECT_COLORS = {
    'Mathematics': '#0EA5E9', 'Physics': '#8B5CF6', 'Chemistry': '#10B981',
    'Biology': '#F59E0B', 'English': '#EF4444', 'Accounting': '#14B8A6',
    'Geography': '#F97316', 'ICT': '#6366F1', 'English Lit.': '#EC4899',
    'Sesotho': '#84CC16', 'default': '#64748B'
};
function subjectColor(s) { return SUBJECT_COLORS[s] || SUBJECT_COLORS.default; }

/* ======================================================
   STATE
   ====================================================== */
let currentPlanId   = null;  // which plan is open in detail view
let currentWeek     = 0;
let quizState       = {};    // active quiz session
let missContext     = {};    // which task triggered miss modal
let calYear         = new Date().getFullYear();
let calMonth        = new Date().getMonth();
let intakeNewSubject = null; // subject chosen in step 2
let intakeDuration  = 2;
let intakeAggression = 'steady';
let freeSelectedSub = null;

/* ======================================================
   NAV
   ====================================================== */
function initNav() {
    const sd = getSD();
    document.getElementById('navAvatar').textContent = session.avatar || '?';
    document.getElementById('navPoints').textContent  = sd.pointsBalance || 0;
}

/* ======================================================
   TAB SWITCHING
   ====================================================== */
function switchTab(tab) {
    // Hide all screens
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.sp-top-tab').forEach(t => t.classList.remove('active'));

    const screenMap = {
        myPlans:  'screenMyPlans',
        newPlan:  'screenNewPlan',
        calendar: 'screenCalendar',
    };
    const tabMap = {
        myPlans:  'tabMyPlans',
        newPlan:  'tabNewPlan',
        calendar: 'tabCalendar',
    };

    if (screenMap[tab]) {
        document.getElementById(screenMap[tab]).classList.add('active');
        document.getElementById(tabMap[tab]).classList.add('active');
    }

    if (tab === 'myPlans')  renderMyPlans();
    if (tab === 'newPlan')  renderNewPlan();
    if (tab === 'calendar') renderCalendar();
}

/* ======================================================
   MY PLANS SCREEN
   ====================================================== */
function renderMyPlans() {
    const sd    = getSD();
    const isPro = sd.coreBundleActive;

    if (isPro) {
        document.getElementById('freePlanSection').style.display = 'none';
        document.getElementById('proPlanSection').style.display  = 'block';
        renderProPlanGrid(sd);
    } else {
        document.getElementById('freePlanSection').style.display = 'block';
        document.getElementById('proPlanSection').style.display  = 'none';
        renderFreePlanSection(sd);
    }
}

function renderFreePlanSection(sd) {
    const freePlans = (sd.studyPlans || []).filter(p => !p.isPro);
    const listEl    = document.getElementById('freePlanList');
    const pickerEl  = document.getElementById('freePickerSection');

    if (freePlans.length > 0) {
        // Show the existing free plan as a card
        pickerEl.style.display = 'none';
        listEl.innerHTML = freePlans.map(p => `
            <div class="pro-plan-card" style="border-left:4px solid ${subjectColor(p.subjects[0])}; cursor:pointer;"
                 onclick="openPlanDetail('${p.id}')">
                <div class="ppc-top">
                    <div class="ppc-icon" style="background:${subjectColor(p.subjects[0])}22; color:${subjectColor(p.subjects[0])};">
                        <i class="fas fa-book"></i>
                    </div>
                    <div class="ppc-info">
                        <h3>${p.subjects[0]}</h3>
                        <span class="ppc-sub">Free Plan · 2 weeks · View only</span>
                    </div>
                    <span class="tier-badge free-badge">FREE</span>
                </div>
                <div class="ppc-footer">
                    <span><i class="fas fa-calendar"></i> ${new Date(p.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>
                    <button class="btn-resource download" style="padding:6px 14px; font-size:0.75rem;" onclick="event.stopPropagation(); openPlanDetail('${p.id}')">
                        <i class="fas fa-eye"></i> View Plan
                    </button>
                </div>
            </div>
        `).join('');
        // Show quiet nudge to upgrade
        listEl.innerHTML += `
            <div class="pro-quiet-nudge" style="margin-top:16px;">
                <div class="pqn-inner">
                    <div class="pqn-left">
                        <i class="fas fa-crown pqn-icon"></i>
                        <div>
                            <p class="pqn-title">Want plans for more subjects?</p>
                            <p class="pqn-desc">Pro gives you unlimited subjects, personalised plans, check-in quizzes, and the master calendar.</p>
                        </div>
                    </div>
                    <button class="pqn-btn" onclick="document.getElementById('bundleModal').classList.add('open')">See Pro Features</button>
                </div>
            </div>`;
    } else {
        // No free plan yet — show subject picker
        pickerEl.style.display = 'block';
        listEl.innerHTML = '';
        buildSubjectPicker('freeSubjectGrid', false);
    }
}

function renderProPlanGrid(sd) {
    const plans  = (sd.studyPlans || []).filter(p => p.isPro);
    const grid   = document.getElementById('proPlanGrid');
    const noMsg  = document.getElementById('noProPlansMsg');

    if (plans.length === 0) {
        grid.innerHTML = '';
        noMsg.style.display = 'flex';
        return;
    }
    noMsg.style.display = 'none';

    grid.innerHTML = plans.map(p => {
        const color   = subjectColor(p.subjects[0]);
        const done    = countDone(p);
        const total   = countTotal(p);
        const pct     = total ? Math.round(done / total * 100) : 0;
        const quizDue = isQuizDue(p);
        const aggrLabel = { steady:'Steady', focused:'Focused', intensive:'Intensive' }[p.aggression] || 'Steady';
        return `
            <div class="pro-plan-card" style="border-left:4px solid ${color}; cursor:pointer;"
                 onclick="openPlanDetail('${p.id}')">
                <div class="ppc-top">
                    <div class="ppc-icon" style="background:${color}22; color:${color};">
                        <i class="fas fa-book"></i>
                    </div>
                    <div class="ppc-info">
                        <h3>${p.subjects[0]}</h3>
                        <span class="ppc-sub">${p.weeks}-week · ${aggrLabel} · ${pct}% done</span>
                    </div>
                    ${quizDue ? '<span class="quiz-due-badge"><i class="fas fa-bolt"></i> Quiz due</span>' : ''}
                </div>
                <div class="ppc-progress-bar">
                    <div class="ppc-progress-fill" style="width:${pct}%; background:${color};"></div>
                </div>
                <div class="ppc-footer">
                    <span><i class="fas fa-check-circle" style="color:${color};"></i> ${done}/${total} sessions</span>
                    <span><i class="fas fa-fire" style="color:#F59E0B;"></i> ${p.currentStreak || 0} streak</span>
                    <button class="btn-resource download" style="padding:6px 14px; font-size:0.75rem;" onclick="event.stopPropagation(); openPlanDetail('${p.id}')">
                        <i class="fas fa-arrow-right"></i> Open
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function countDone(plan)  { let d=0; plan.weeksData.forEach(w=>w.days.forEach(d2=>d2.tasks.forEach(t=>{if(t.done)d++;}))); return d; }
function countTotal(plan) { let t=0; plan.weeksData.forEach(w=>w.days.forEach(d=>t+=d.tasks.length)); return t; }

/* ======================================================
   FREE SUBJECT PICKER
   ====================================================== */
function buildSubjectPicker(containerId, multi = false) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    grid.innerHTML = '';
    SUBJECTS.forEach(s => {
        const btn = document.createElement('button');
        btn.className = 'sp-subject-btn';
        btn.dataset.subject = s.name;
        btn.innerHTML = `<i class="${s.icon}" style="color:${subjectColor(s.name)};"></i><span>${s.name}</span>`;
        btn.onclick = () => {
            if (!multi) {
                document.querySelectorAll(`#${containerId} .sp-subject-btn`).forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                freeSelectedSub = s.name;
                document.getElementById('btnCreateFreePlan').disabled = false;
                document.getElementById('freePickerHint').textContent = `Ready: ${s.name} · 2-week plan`;
            }
        };
        grid.appendChild(btn);
    });
}

/* ======================================================
   FREE PLAN — create
   ====================================================== */
async function createFreePlan() {
    if (!freeSelectedSub) return;
    const sd = getSD();
    if (sd.freeStudyPlanUsed) {
        document.getElementById('bundleModal').classList.add('open');
        return;
    }
    const plan = buildPlanObject({ subjects:[freeSelectedSub], weeks:2, isPro:false, aggression:'steady' }, sd);
    if (!await createOnServer(plan)) return;
    openPlanDetail(plan.id);
    switchTab('myPlans');
}


/* ======================================================
   FIND CURRENT POSITION
   Returns the week and day of the first undone/unmissed task
   ====================================================== */
function findCurrentPosition(plan) {
    for (let wIdx = 0; wIdx < plan.weeksData.length; wIdx++) {
        const week = plan.weeksData[wIdx];
        for (let dIdx = 0; dIdx < week.days.length; dIdx++) {
            const day = week.days[dIdx];
            const hasUndone = day.tasks.some(t => !t.done && !t.missReason);
            if (hasUndone) return { weekIdx: wIdx, dayIdx: dIdx };
        }
    }
    // All done — return last position
    return { weekIdx: plan.weeksData.length - 1, dayIdx: 6 };
}

/* ======================================================
   OPEN PLAN DETAIL
   ====================================================== */
function openPlanDetail(planId) {
    const sd   = getSD();
    const plan = (sd.studyPlans || []).find(p => String(p.id) === String(planId));
    if (!plan) return;

    currentPlanId = plan.id;
    currentWeek   = 0;

    // Migrate old plans missing tip
    migratePlanTips(plan);

    // Switch to detail screen
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screenPlanDetail').classList.add('active');
    document.querySelectorAll('.sp-top-tab').forEach(t => t.classList.remove('active'));

    // Header
    document.getElementById('planTitle').textContent = `${plan.subjects[0]} — ${plan.weeks}-Week Study Plan`;
    document.getElementById('planSubtitle').textContent = plan.isPro
        ? `Pro Plan · ${({ steady:'Steady', focused:'Focused', intensive:'Intensive' }[plan.aggression] || 'Steady')} · started ${new Date(plan.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}`
        : `Free Plan · View only`;

    // Pro features visibility
    const isPro = plan.isPro;
    document.getElementById('marksPanel').style.display       = isPro ? 'block' : 'none';
    document.getElementById('planHeaderRight').style.display  = isPro ? 'flex'  : 'none';
    document.getElementById('arenaSuggestion').style.display  = isPro ? 'flex'  : 'none';

    if (isPro) {
        document.getElementById('arenaSuggestSubject').textContent = plan.subjects[0];
        loadMarks(plan);
        updateProgress(plan);
        checkCheckinAlert(plan);
    }

    buildWeekTabs(plan);

    // Jump to the week and task where the student currently is
    const { weekIdx: currentWkIdx, dayIdx: currentDyIdx } = findCurrentPosition(plan);
    currentWeek = currentWkIdx;
    document.querySelectorAll('.week-tab').forEach((t,i) => t.classList.toggle('active', i === currentWkIdx));
    renderWeek(plan, currentWkIdx);

    // Scroll to the current day card after render
    setTimeout(() => {
        const dayCards = document.querySelectorAll('.day-card');
        if (dayCards[currentDyIdx]) {
            dayCards[currentDyIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
            dayCards[currentDyIdx].classList.add('current-day-highlight');
        }
    }, 150);
}

function backToMyPlans() {
    currentPlanId = null;
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screenMyPlans').classList.add('active');
    document.getElementById('tabMyPlans').classList.add('active');
    renderMyPlans();
}

/* ======================================================
   WEEK TABS & RENDER
   ====================================================== */
function buildWeekTabs(plan) {
    const tabs   = document.getElementById('weekTabs');
    const planId = plan.id;
    tabs.innerHTML = '';
    for (let w = 0; w < plan.weeks; w++) {
        const btn = document.createElement('button');
        btn.className = 'week-tab' + (w === 0 ? ' active' : '');
        btn.textContent = `Week ${w + 1}`;
        btn.onclick = () => {
            document.querySelectorAll('.week-tab').forEach((t,i) => t.classList.toggle('active', i === w));
            currentWeek = w;
            // Always re-fetch plan from storage so we get the latest saved state
            const freshSD   = getSD();
            const freshPlan = freshSD.studyPlans.find(p => String(p.id) === String(planId));
            if (freshPlan) renderWeek(freshPlan, w);
        };
        tabs.appendChild(btn);
    }
}

function renderWeek(plan, weekIndex) {
    const week  = plan.weeksData[weekIndex];
    const isPro = plan.isPro;
    const grid  = document.getElementById('daysGrid');
    grid.innerHTML = '';

    week.days.forEach(day => {
        const dayCard = document.createElement('div');
        dayCard.className = 'day-card';
        const allDone = isPro && day.tasks.every(t => t.done);
        if (allDone) dayCard.classList.add('all-done');

        dayCard.innerHTML = `
            <div class="day-header">
                <span class="day-name">${day.dayName}</span>
                ${allDone ? '<span class="day-done-badge"><i class="fas fa-check-circle"></i> Done</span>' : ''}
            </div>
            <ul class="task-list">
                ${day.tasks.map((task, tIdx) => renderTask(task, weekIndex, day.dayIndex, tIdx, isPro, plan.subjects[0])).join('')}
            </ul>
        `;
        grid.appendChild(dayCard);
    });

    // One quiet nudge at end of last week for free users
    if (!isPro && weekIndex === plan.weeks - 1) {
        const nudge = document.createElement('div');
        nudge.className = 'pro-quiet-nudge';
        nudge.style.gridColumn = '1 / -1';
        nudge.innerHTML = `
            <div class="pqn-inner">
                <div class="pqn-left">
                    <i class="fas fa-crown pqn-icon"></i>
                    <div>
                        <p class="pqn-title">Want more from your study plan?</p>
                        <p class="pqn-desc">Pro lets you tick sessions, log missed reasons, get check-in quizzes, and see all subjects on the master calendar.</p>
                    </div>
                </div>
                <button class="pqn-btn" onclick="document.getElementById('bundleModal').classList.add('open')">See Pro Features</button>
            </div>`;
        grid.appendChild(nudge);
    }
}

function renderTask(task, weekIdx, dayIdx, tIdx, isPro, planSubject) {
    const subj = task.subject || planSubject || '';
    const tip = task.tip || getTipFallback(subj, task.task);
    const done = task.done;

    if (!isPro) {
        return `
            <li class="task-item">
                <span class="task-bullet"><i class="fas fa-circle-dot"></i></span>
                <div class="task-content">
                    <span class="task-subject-tag">${subj}</span>
                    <span class="task-text">${task.task}</span>
                    <span class="task-tip"><i class="fas fa-lightbulb"></i> ${tip}</span>
                </div>
            </li>`;
    }

    // Pro: tick button + miss button
    return `
        <li class="task-item${done ? ' done' : ''}">
            <div class="task-actions-col">
                <button class="task-check${done ? ' checked' : ''}"
                    onclick="toggleTask('${currentPlanId}', ${weekIdx}, ${dayIdx}, ${tIdx})"
                    title="${done ? 'Mark as not done' : 'Mark as done'}">
                    <i class="fas ${done ? 'fa-check-circle' : 'fa-circle'}"></i>
                </button>
                ${!done ? `<button class="task-miss-btn" title="Log missed session"
                    onclick="openMissModal('${currentPlanId}', ${weekIdx}, ${dayIdx}, ${tIdx})">
                    <i class="fas fa-times-circle"></i>
                </button>` : ''}
            </div>
            <div class="task-content">
                <span class="task-subject-tag">${subj}</span>
                <span class="task-text">${task.task}</span>
                <span class="task-tip"><i class="fas fa-lightbulb"></i> ${tip}</span>
                ${task.missReason ? `<span class="task-miss-label"><i class="fas fa-exclamation-circle"></i> Missed: ${task.missReason}</span>` : ''}
            </div>
        </li>`;
}

/* ======================================================
   TOGGLE TASK DONE
   ====================================================== */
function toggleTask(planId, weekIdx, dayIdx, taskIdx) {
    const sd   = getSD();
    const plan = sd.studyPlans.find(p => String(p.id) === String(planId));
    if (!plan) return;

    const task = plan.weeksData[weekIdx].days[dayIdx].tasks[taskIdx];
    task.done  = !task.done;
    if (task.done) {
        task.completedAt = new Date().toISOString();
        task.missReason  = null;
        // Update streak
        plan.currentStreak = (plan.currentStreak || 0) + 1;
        plan.sessionsCompleted = (plan.sessionsCompleted || 0) + 1;
        // Deduct 1 point per session tick (Pro feature usage)
        sd.pointsBalance = Math.max(0, (sd.pointsBalance || 0) - 1);
    } else {
        plan.currentStreak = Math.max(0, (plan.currentStreak || 0) - 1);
        plan.sessionsCompleted = Math.max(0, (plan.sessionsCompleted || 0) - 1);
    }

    savePlan(sd, plan);

    // Check if the entire current week is now done → auto-advance to next week
    const weekData = plan.weeksData[weekIdx];
    const weekAllDone = weekData && weekData.days.every(d => d.tasks.every(t => t.done || t.missReason));
    if (task.done && weekAllDone && weekIdx < plan.weeksData.length - 1) {
        const nextWeek = weekIdx + 1;
        currentWeek    = nextWeek;
        document.querySelectorAll('.week-tab').forEach((t,i) => t.classList.toggle('active', i === nextWeek));
        renderWeek(plan, nextWeek);
        showToast(`Week ${weekIdx + 1} complete! 🎉 Moving to Week ${nextWeek + 1}`, 'success');
    } else {
        renderWeek(plan, weekIdx);
    }

    updateProgress(plan);
    document.getElementById('navPoints').textContent = sd.pointsBalance || 0;

    // Check quiz due — show as MODAL not just the top banner
    if (task.done) checkCheckinModal(plan);
}

/* ======================================================
   MISS MODAL
   ====================================================== */
function openMissModal(planId, weekIdx, dayIdx, taskIdx) {
    missContext = { planId, weekIdx, dayIdx, taskIdx };
    document.getElementById('missModal').classList.add('open');
}

function closeMissModal(e) {
    if (e && e.target !== document.getElementById('missModal')) return;
    document.getElementById('missModal').classList.remove('open');
    missContext = {};
}

function logMissReason(reason) {
    // Capture everything from missContext FIRST — before any state mutation
    const planId  = missContext.planId;
    const weekIdx = missContext.weekIdx;
    const dayIdx  = missContext.dayIdx;
    const taskIdx = missContext.taskIdx;

    // Close modal and clear context immediately so overlay doesn't block the screen
    document.getElementById('missModal').classList.remove('open');
    missContext = {};

    // Now load fresh plan from storage (avoids stale closure reference)
    const sd   = getSD();
    const plan = sd.studyPlans.find(p => String(p.id) === String(planId));
    if (!plan) { console.error('logMissReason: plan not found', planId); return; }

    // Guard against bad indices
    if (!plan.weeksData[weekIdx] || !plan.weeksData[weekIdx].days[dayIdx]) {
        console.error('logMissReason: invalid week/day index', weekIdx, dayIdx);
        return;
    }

    const task = plan.weeksData[weekIdx].days[dayIdx].tasks[taskIdx];
    if (!task) { console.error('logMissReason: task not found', taskIdx); return; }

    task.missReason    = reason;
    task.done          = false;
    task.completedAt   = null;
    plan.currentStreak = Math.max(0, (plan.currentStreak || 0) - 1);

    if (!plan.missLog) plan.missLog = [];
    plan.missLog.push({ reason, week: weekIdx, day: dayIdx, at: new Date().toISOString() });

    savePlan(sd, plan);

    // Re-assert the plan detail screen (modal hides everything behind it)
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screenPlanDetail').classList.add('active');
    document.querySelectorAll('.sp-top-tab').forEach(t => t.classList.remove('active'));

    // Re-render using the fresh plan object from storage
    currentPlanId = planId;
    currentWeek   = weekIdx;
    renderWeek(plan, weekIdx);
    updateProgress(plan);
    adjustPlanForMisses(plan, sd);
}

function adjustPlanForMisses(plan, sd) {
    const recentMisses = (plan.missLog || []).slice(-3);
    if (recentMisses.length >= 3) {
        showToast('📋 3 missed sessions detected — your plan has been lightened for the next week.', 'info');
        // Simulated adjustment: add a "catch-up" note to next undone task
        let adjusted = false;
        plan.weeksData.forEach(week => {
            if (adjusted) return;
            week.days.forEach(day => {
                if (adjusted) return;
                day.tasks.forEach(task => {
                    if (!task.done && !task.catchUp) {
                        task.catchUp = true;
                        task.task = '🔄 Catch-up: ' + task.task;
                        adjusted = true;
                    }
                });
            });
        });
        savePlan(sd, plan);
    }
}

/* ======================================================
   PROGRESS RING
   ====================================================== */
const CIRC = 2 * Math.PI * 24;

function updateProgress(plan) {
    let done = countDone(plan), total = countTotal(plan);
    const pct = total ? Math.round(done / total * 100) : 0;
    const fill = document.getElementById('prFill');
    if (fill) { fill.style.strokeDasharray = CIRC; fill.style.strokeDashoffset = CIRC * (1 - pct / 100); }
    const lbl = document.getElementById('prLabel');
    if (lbl) lbl.textContent = pct + '%';
    if (document.getElementById('phsDone'))  document.getElementById('phsDone').textContent  = done;
    if (document.getElementById('phsTotal')) document.getElementById('phsTotal').textContent = total;
    if (document.getElementById('phsStreak'))document.getElementById('phsStreak').textContent = plan.currentStreak || 0;
}

/* ======================================================
   CHECK-IN QUIZ ALERT
   ====================================================== */
function isQuizDue(plan) {
    if (!plan.isPro) return false;
    const sessions   = plan.sessionsCompleted || 0;
    const lastQuiz   = plan.lastQuizSession   || 0;
    const aggrMap    = { steady: 7, focused: 5, intensive: 3 };
    const threshold  = aggrMap[plan.aggression] || 7;
    return (sessions - lastQuiz) >= threshold;
}

function checkCheckinAlert(plan) {
    // Keep top banner updated (for when plan first opens)
    const alertEl = document.getElementById('checkinAlert');
    if (!alertEl) return;
    if (isQuizDue(plan)) {
        const sub = document.getElementById('checkinAlertSub');
        const aggrMap = { steady: 7, focused: 5, intensive: 3 };
        const thr = aggrMap[plan.aggression] || 7;
        if (sub) sub.textContent = ` — ${thr} sessions completed since your last quiz`;
        alertEl.style.display = 'block';
    } else {
        alertEl.style.display = 'none';
    }
}

function checkCheckinModal(plan) {
    // Show a modal when quiz becomes due — impossible to miss
    if (!isQuizDue(plan)) return;
    const modal = document.getElementById('quizDueModal');
    if (!modal) return;
    document.getElementById('quizDueSubject').textContent = plan.subjects[0];
    const aggrMap   = { steady: 7, focused: 5, intensive: 3 };
    const thr       = aggrMap[plan.aggression] || 7;
    document.getElementById('quizDueSessions').textContent = thr;
    // Store plan id so the Take Quiz button knows which plan
    modal.dataset.planId = plan.id;
    modal.classList.add('open');
}

function closeQuizDueModal(openQuiz) {
    const modal = document.getElementById('quizDueModal');
    if (!modal) return;
    modal.classList.remove('open');
    if (openQuiz) {
        // find the plan and open quiz
        const sd   = getSD();
        const plan = sd.studyPlans.find(p => String(p.id) === String(modal.dataset.planId));
        if (plan) openCheckinQuiz(plan);
    }
}

/* ======================================================
   CHECK-IN QUIZ
   ====================================================== */
async function openCheckinQuiz(planArg) {
    const sd   = getSD();
    const plan = planArg || sd.studyPlans.find(p => String(p.id) === String(currentPlanId));
    if (!plan) return;

    const subject = plan.subjects[0];

    // Switch to quiz screen immediately with a loading state
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screenQuiz').classList.add('active');
    document.getElementById('quizCard').style.display    = 'block';
    document.getElementById('quizResults').style.display = 'none';
    document.getElementById('quizSubjectChip').textContent = subject;
    document.getElementById('quizFeedback').className    = 'feedback-bar';
    document.getElementById('quizFeedback').innerHTML    = '';

    // Show loading while we request AI questions
    document.getElementById('quizQText').textContent = '⏳ Generating fresh questions with AI…';
    document.getElementById('quizOptions').innerHTML = '';
    document.getElementById('quizQNum').textContent  = 'Loading…';

    // ── Try AI questions first ──────────────────────────────────
    let questions = [];
    let aiResults = [];
    const QUIZ_TOTAL = 5;

    if (typeof AI_ENGINE !== 'undefined') {
        try {
            // Determine quiz difficulty from plan aggression
            const diffMap   = { intensive: 'exam-style', focused: 'application', steady: 'basic' };
            const quizDiff  = diffMap[plan.aggression] || 'basic';

            aiResults = await AI_ENGINE.generateBatch(
                subject,
                quizDiff,
                QUIZ_TOTAL,
                (done, total) => {
                    document.getElementById('quizQText').textContent =
                        `⏳ Generating fresh questions… ${done}/${total}`;
                }
            );
            questions = aiResults.filter(q => q && q.source === 'ai');
        } catch (_) { /* fall through */ }
    }

    // ── Static bank fallback ────────────────────────────────────
    // Only this plan's subject: a shorter quiz is better than one that
    // marks the student on another subject's questions.
    if (questions.length < QUIZ_TOTAL) {
        const pool     = QUESTION_BANK.filter(q => q.subject === subject);
        const staticQs = shuffleArr([...pool]).slice(0, QUIZ_TOTAL - questions.length);
        questions = [...questions, ...staticQs];
    }

    if (questions.length === 0) {
        document.getElementById('quizQNum').textContent     = '';
        document.getElementById('quizQCounter').textContent = 'No questions';
        document.getElementById('quizQText').textContent    =
            `No practice questions are available for ${subject} right now. Please try again later.`;
        return;
    }

    quizState = { plan, questions, current: 0, score: 0, correct: 0, timerInterval: null };

    // Show AI badge if any AI questions were generated
    const aiCount = questions.filter(q => q.source === 'ai').length;
    if (aiCount > 0) {
        const chip = document.getElementById('quizSubjectChip');
        chip.innerHTML = `${subject} <span style="background:rgba(255,255,255,0.25);padding:2px 7px;border-radius:20px;font-size:0.7rem;margin-left:6px;"><i class="fas fa-robot"></i> ${aiCount} AI</span>`;
    }

    renderQuizQuestion();
}

function renderQuizQuestion() {
    const { questions, current } = quizState;
    let q = questions[current];
    const total = questions.length;
    const labels = ['A','B','C','D'];

    // Re-shuffle options so correct answer is never stuck at position A.
    // We do this once per question and store the shuffled version back so
    // answerQuiz() sees the same ordering when comparing indices.
    if (!q._shuffled) {
        const correctText = q.options[q.correct];
        const shuffled = [...q.options];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        q.options = shuffled;
        q.correct = shuffled.indexOf(correctText);
        q._shuffled = true;
        questions[current] = q; // write back
    }

    document.getElementById('quizQNum').textContent     = `Question ${current + 1} of ${total}`;
    document.getElementById('quizQCounter').textContent = `Q ${current + 1} of ${total}`;
    document.getElementById('quizQText').textContent    = q.question;
    document.getElementById('quizProgressBar').style.width = `${(current / total) * 100}%`;

    const opts = document.getElementById('quizOptions');
    opts.innerHTML = '';
    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.dataset.index = i;
        btn.innerHTML = `<span class="option-label">${labels[i]}</span>${opt}`;
        btn.onclick = () => answerQuiz(i);
        opts.appendChild(btn);
    });

    document.getElementById('quizFeedback').className = 'feedback-bar';
    document.getElementById('quizFeedback').innerHTML = '';
    startQuizTimer();
}

function startQuizTimer() {
    clearInterval(quizState.timerInterval);
    let t = 30;
    const CIRC2 = 2 * Math.PI * 30;
    const fill  = document.getElementById('quizRingFill');
    const num   = document.getElementById('quizTimerNum');
    fill.style.strokeDasharray  = CIRC2;
    fill.style.strokeDashoffset = 0;
    fill.className = 'ring-fill';
    num.className  = 'timer-number';
    num.textContent = 30;

    quizState.timerInterval = setInterval(() => {
        t--;
        fill.style.strokeDashoffset = CIRC2 * (1 - t / 30);
        num.textContent = t;
        if (t <= 5) { fill.className = 'ring-fill danger'; num.className = 'timer-number danger'; }
        else if (t <= 10) fill.className = 'ring-fill warning';
        if (t <= 0) { clearInterval(quizState.timerInterval); answerQuiz(-1); }
    }, 1000);
}

function answerQuiz(selected) {
    clearInterval(quizState.timerInterval);
    const q      = quizState.questions[quizState.current];
    const isRight = selected === q.correct;

    document.querySelectorAll('.option-btn').forEach(b => {
        b.disabled = true;
        if (parseInt(b.dataset.index) === q.correct) b.classList.add('correct');
        if (parseInt(b.dataset.index) === selected && !isRight) b.classList.add('wrong');
    });

    if (isRight) {
        quizState.score += 10;
        quizState.correct++;
    } else {
        if (!quizState.missed) quizState.missed = [];
        quizState.missed.push(q);
    }

    const fb = document.getElementById('quizFeedback');
    fb.className = 'feedback-bar ' + (isRight ? 'correct-fb' : 'wrong-fb');
    fb.innerHTML = `<i class="fas ${isRight ? 'fa-check-circle' : 'fa-times-circle'}"></i>
        ${isRight ? '✅ Correct! ' : (selected === -1 ? '⏱️ Time\'s up! ' : '❌ Not quite. ')}${q.explanation}`;

    setTimeout(() => {
        quizState.current++;
        if (quizState.current >= quizState.questions.length) finishQuiz();
        else renderQuizQuestion();
    }, 1800);
}

function finishQuiz() {
    const sd   = getSD();
    const plan = sd.studyPlans.find(p => p.id === quizState.plan.id);
    const pct  = Math.round(quizState.correct / quizState.questions.length * 100);

    // Update plan with quiz result
    plan.lastQuizSession  = plan.sessionsCompleted || 0;
    plan.lastQuizScore    = pct;
    if (!plan.quizHistory) plan.quizHistory = [];
    plan.quizHistory.push({ score: pct, correct: quizState.correct, total: quizState.questions.length, at: new Date().toISOString() });

    // Deduct 5 points for taking the quiz (pro feature)
    sd.pointsBalance = Math.max(0, (sd.pointsBalance || 0) - 5);
    savePlan(sd, plan);
    document.getElementById('navPoints').textContent = sd.pointsBalance || 0;

    // Determine plan adjustment
    let adjustMsg = '', adjustLabel = '—';
    if (pct >= 80) {
        adjustMsg  = '🎉 Excellent! Your plan intensity will increase slightly next week.';
        adjustLabel = 'Levelled up';
    } else if (pct >= 60) {
        adjustMsg  = '👍 Good work. Your plan stays on track.';
        adjustLabel = 'On track';
    } else {
        adjustMsg  = '📋 Score below 60% — your next week will revisit the weaker topics.';
        adjustLabel = 'Revised';
        // Simulated revision: mark first 3 undone tasks as catch-up
        let count = 0;
        plan.weeksData.forEach(week => {
            week.days.forEach(day => {
                day.tasks.forEach(task => {
                    if (!task.done && count < 3) { task.task = '🔄 Revisit: ' + task.task.replace('🔄 Revisit: ',''); count++; }
                });
            });
        });
        savePlan(sd, plan);
    }

    const trophy = pct >= 80 ? '🏆' : pct >= 60 ? '⭐' : '📚';
    document.getElementById('quizCard').style.display    = 'none';
    document.getElementById('quizFeedback').innerHTML    = '';
    document.getElementById('quizResults').style.display = 'block';
    document.getElementById('quizTrophy').textContent    = trophy;
    document.getElementById('quizResultTitle').textContent = pct >= 80 ? 'Outstanding!' : pct >= 60 ? 'Well Done!' : 'Keep Practising!';
    document.getElementById('quizResultSub').textContent  = `${quizState.correct}/${quizState.questions.length} correct · ${pct}%`;
    document.getElementById('qrCorrect').textContent   = `${quizState.correct}/${quizState.questions.length}`;
    document.getElementById('qrScore').textContent     = quizState.score;
    document.getElementById('qrAdjust').textContent    = adjustLabel;
    document.getElementById('quizProgressBar').style.width = '100%';

    // ── Weak topic suggestions ────────────────────────────────────
    const missed = quizState.missed || [];
    const weakHtml = _buildQuizWeakTopics(missed, plan, sd, adjustMsg);
    document.getElementById('quizAdjustMsg').innerHTML = weakHtml;

    // Hide the check-in alert now
    const alert2 = document.getElementById('checkinAlert');
    if (alert2) alert2.style.display = 'none';
}

function _buildQuizWeakTopics(missed, plan, sd, adjustMsg) {
    const TOPIC_MAP = {
        'triangle|hypotenuse|pythag|right.?angled':    'Pythagoras & Trigonometry',
        'gradient|slope|intercept|coordinate':          'Coordinate Geometry',
        'factorise|factori.|quadratic|expand':          'Algebra — Quadratics',
        'percent|discount|profit|tax|interest|price':   'Percentages & Finance',
        'area|perimeter|volume|surface|circumference':  'Mensuration',
        'speed|distance|time|rate|km.h':                'Speed, Distance & Time',
        'probability|chance|event|likelihood':          'Probability',
        'fraction|decimal|ratio|proportion':            'Number & Ratio',
        'equation|solve|algebra|expression':            'Algebra',
        'angle|geometry|parallel|perpendicular':        'Geometry',
        'photosynthesis|chlorophyll|glucose':           'Photosynthesis',
        'respiration|atp|aerobic|anaerobic':            'Respiration',
        'osmosis|diffusion|concentration|membrane':     'Transport in Cells',
        'dna|allele|dominant|recessive|punnett|gene':   'Genetics',
        'food chain|ecosystem|trophic|predator':        'Ecology',
        'cell|organelle|mitochondria|nucleus':          'Cell Biology',
        'heart|blood|circulation|artery|vein':          'Circulatory System',
        'mole|molar|stoichiom':                        'Mole Calculations',
        'acid|base|alkali|ph|salt|neutrali':            'Acids, Bases & Salts',
        'ionic|covalent|metallic|bond':                 'Chemical Bonding',
        'electrolysis|cathode|anode|electrode':         'Electrolysis',
        'rate|collision|catalyst|activation':           'Rates of Reaction',
        'atom|proton|neutron|electron|element':         'Atomic Structure',
        'react|product|compound|formula':               'Chemical Reactions',
        'force|newton|acceleration|mass':               "Forces & Newton's Laws",
        'current|voltage|resistance|ohm|circuit':       'Electricity & Circuits',
        'wave|frequency|wavelength|sound|light':        'Waves',
        'energy|work|power|joule|kinetic|potential':    'Energy & Power',
        'radioactiv|alpha|beta|gamma|nuclear':          'Radioactivity',
        'motion|velocity|displacement':                 'Motion & Kinematics',
        'binary|decimal|hexadecimal|bit|byte':          'Number Systems',
        'database|primary key|record|field':            'Databases',
        'network|protocol|http|smtp|dns':               'Networks & Protocols',
        'algorithm|pseudocode|flowchart|loop':          'Algorithms & Programming',
        'cpu|memory|ram|storage|input|output':          'Computer Hardware',
    };

    const subject = plan ? plan.subjects[0] : '';
    const identified = new Set();
    missed.forEach(q => {
        const text = (q.question + ' ' + (q.explanation || '')).toLowerCase();
        let matched = false;
        Object.entries(TOPIC_MAP).forEach(([pattern, label]) => {
            if (new RegExp(pattern, 'i').test(text)) { identified.add(label); matched = true; }
        });
        if (!matched) {
            const diffLabel = { basic: 'foundational', application: 'application', 'exam-style': 'exam-style' }[q.difficulty] || 'mixed';
            identified.add((subject || 'this subject') + ' — ' + diffLabel + ' level questions (review your notes)');
        }
    });

    let html = `<p style="margin:0 0 6px;">${adjustMsg}</p>`;

    if (identified.size > 0) {
        const topics = [...identified].slice(0, 4);
        html += `<div style="margin-top:10px;padding:10px 12px;background:#FEF3C7;border-radius:8px;border:1px solid #F59E0B;">
            <strong style="color:#92400E;font-size:0.8rem;">⚠️ Focus on these topics:</strong>
            <ul style="margin:6px 0 0;padding-left:16px;font-size:0.78rem;color:#78350F;line-height:1.7;">
                ${topics.map(t => `<li>${t}</li>`).join('')}
            </ul>`;

        // Inject revision tasks into study plan if premium
        if (sd.coreBundleActive && plan) {
            let tasksAdded = 0;
            const reloadedSd = getSD();
            const livePlan = reloadedSd.studyPlans.find(p => p.id === plan.id);
            if (livePlan) {
                livePlan.weeksData.forEach(week => {
                    week.days.forEach(day => {
                        if (tasksAdded >= topics.length) return;
                        const alreadyHas = day.tasks.some(t => t.addedByQuiz);
                        if (!alreadyHas && !day.tasks.every(t => t.done)) {
                            topics.slice(tasksAdded, tasksAdded + 1).forEach(topic => {
                                day.tasks.unshift({
                                    task:    `🔄 Quiz revision: ${topic}`,
                                    tip:     `You missed this in your check-in quiz. Revisit before the next quiz.`,
                                    subject: subject,
                                    done:    false,
                                    addedByQuiz: true,
                                });
                                tasksAdded++;
                            });
                        }
                    });
                });
                reloadedSd.studyPlans = reloadedSd.studyPlans.map(p => p.id === livePlan.id ? livePlan : p);
                savePlan(reloadedSd, livePlan);
                if (tasksAdded > 0) {
                    html += `<p style="margin:8px 0 0;font-size:0.78rem;color:#92400E;">
                        <i class="fas fa-calendar-check"></i>
                        ${tasksAdded} revision task${tasksAdded > 1 ? 's' : ''} added to your study plan.
                    </p>`;
                }
            }
        }
        html += '</div>';
    }

    return html;
}

function closeQuiz() {
    clearInterval(quizState.timerInterval);
    quizState = {};
    // Return to plan detail
    const sd = getSD();
    const plan = sd.studyPlans.find(p => String(p.id) === String(currentPlanId));
    document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screenPlanDetail').classList.add('active');
    if (plan) { updateProgress(plan); checkCheckinAlert(plan); }
}

/* ======================================================
   MARKS TRACKING
   ====================================================== */
function saveMark() {
    const input = document.getElementById('marksInput');
    const val   = parseInt(input.value);
    if (isNaN(val) || val < 0 || val > 100) { input.style.borderColor = '#EF4444'; setTimeout(() => { input.style.borderColor = ''; }, 1200); return; }
    const sd   = getSD();
    const plan = sd.studyPlans.find(p => String(p.id) === String(currentPlanId));
    if (!plan) return;
    if (!plan.marksHistory) plan.marksHistory = [];
    plan.marksHistory.push({ score: val, recordedAt: new Date().toISOString() });
    savePlan(sd, plan);
    input.value = '';
    const saved = document.getElementById('marksSaved');
    if (saved) { saved.style.display = 'inline-flex'; setTimeout(() => { saved.style.display = 'none'; }, 2000); }
    loadMarks(plan);
}

function loadMarks(plan) {
    if (plan.marksHistory && plan.marksHistory.length) {
        const last = plan.marksHistory[plan.marksHistory.length - 1];
        const inp  = document.getElementById('marksInput');
        if (inp) inp.placeholder = `Last: ${last.score}%`;
    }
}

/* ======================================================
   NEW PLAN SCREEN — intake form
   ====================================================== */
function renderNewPlan() {
    const sd = getSD();
    if (!sd.coreBundleActive) {
        document.getElementById('freeNewPlanMsg').style.display  = 'block';
        document.getElementById('proNewPlanForm').style.display  = 'none';
        return;
    }
    document.getElementById('freeNewPlanMsg').style.display = 'none';
    document.getElementById('proNewPlanForm').style.display = 'block';

    const profile = sd.studentProfile || {};
    const hasProfile = profile.goal && profile.homeHours;

    goToStep(hasProfile ? 2 : 1);

    if (hasProfile) {
        // Profile already saved — skip to step 2
        buildProSubjectPicker();
        buildDurationRow();
    } else {
        // Build intake subject grid
        buildIntakeSubjectGrid(profile.subjects || []);
        // Pre-fill if editing
        if (profile.extras)     document.getElementById('intakeExtras').value      = profile.extras;
        if (profile.goal)       document.getElementById('intakeGoal').value        = profile.goal;
        if (profile.weakest)    document.getElementById('intakeWeakest').value     = profile.weakest;
        if (profile.homeHours)  document.getElementById('intakeHomeHours').value   = profile.homeHours;
        if (profile.schoolHours)document.getElementById('intakeSchoolHours').value = profile.schoolHours;
        if (profile.bestTime)   document.getElementById('intakeBestTime').value    = profile.bestTime;
        if (profile.learnStyle) document.getElementById('intakeLearnStyle').value  = profile.learnStyle;
        if (profile.notes)      document.getElementById('intakeNotes').value       = profile.notes;
    }
}

function buildIntakeSubjectGrid(selected = []) {
    const grid = document.getElementById('intakeSubjectGrid');
    if (!grid) return;
    grid.innerHTML = '';

    // Standard subjects
    SUBJECTS.forEach(s => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-subject-btn' + (selected.includes(s.name) ? ' selected' : '');
        btn.innerHTML = `<i class="${s.icon}" style="color:${subjectColor(s.name)};"></i><span>${s.name}</span>`;
        btn.onclick = () => btn.classList.toggle('selected');
        grid.appendChild(btn);
    });

    // Re-add any previously entered custom subjects
    const sd = getSD();
    const customSubs = (sd.studentProfile && sd.studentProfile.customSubjects) || [];
    customSubs.forEach(name => addCustomSubjectBtn(grid, name, selected.includes(name)));

    // "Add your own" button
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'sp-subject-btn add-custom-subject-btn';
    addBtn.innerHTML = '<i class="fas fa-plus" style="color:#64748B;"></i><span>Add subject</span>';
    addBtn.onclick = () => promptCustomSubject(grid, addBtn);
    grid.appendChild(addBtn);
}

function addCustomSubjectBtn(grid, name, selected = false) {
    const addBtn = grid.querySelector('.add-custom-subject-btn');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sp-subject-btn custom-subject-btn' + (selected ? ' selected' : '');
    btn.dataset.subject = name;
    btn.innerHTML = `<i class="fas fa-book-open" style="color:#8B5CF6;"></i><span>${name}</span>`;
    btn.onclick = () => btn.classList.toggle('selected');
    // Insert before the add button
    if (addBtn) grid.insertBefore(btn, addBtn);
    else grid.appendChild(btn);
    return btn;
}

function promptCustomSubject(grid, addBtn) {
    const name = prompt('Enter your subject name (e.g. French, Design, History):');
    if (!name || !name.trim()) return;
    const clean = name.trim();

    // Save to profile
    const sd = getSD();
    if (!sd.studentProfile) sd.studentProfile = {};
    if (!sd.studentProfile.customSubjects) sd.studentProfile.customSubjects = [];
    if (!sd.studentProfile.customSubjects.includes(clean)) {
        sd.studentProfile.customSubjects.push(clean);
        saveSD(sd);
    }

    addCustomSubjectBtn(grid, clean, true);
}

function buildProSubjectPicker() {
    const sd     = getSD();
    const owned  = (sd.studyPlans || []).filter(p => p.isPro).map(p => p.subjects[0]);
    const grid   = document.getElementById('proSubjectGrid');
    if (!grid) return;
    grid.innerHTML = '';
    SUBJECTS.forEach(s => {
        const isOwned = owned.includes(s.name);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-subject-btn' + (isOwned ? ' owned-subject' : '');
        btn.dataset.subject = s.name;
        btn.innerHTML = `<i class="${s.icon}" style="color:${subjectColor(s.name)};"></i><span>${s.name}</span>${isOwned ? '<small style="color:#10B981;font-size:0.6rem;">✓ Have plan</small>' : ''}`;
        btn.onclick = () => {
            if (isOwned) { showToast('You already have a plan for ' + s.name + '. Open it in My Plans.', 'info'); return; }
            document.querySelectorAll('#proSubjectGrid .sp-subject-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            intakeNewSubject = s.name;
            document.getElementById('btnStep2Next').disabled = false;
            updateStep3Preview();
        };
        grid.appendChild(btn);
    });

    // ── Lock subject if arriving from Exam Arena (?newplan=1&subject=X) ──
    const _urlParams = new URLSearchParams(window.location.search);
    const _lockedSubject = _urlParams.get('newplan') === '1' ? _urlParams.get('subject') : null;
    if (_lockedSubject) {
        _lockSubjectPicker(grid, _lockedSubject);
    }
}

// Called after buildProSubjectPicker renders — pre-selects and locks one subject
function _lockSubjectPicker(grid, subject) {
    // Find the matching button by data-subject
    const targetBtn = grid.querySelector(`[data-subject="${subject}"]`);
    if (!targetBtn) return;

    // Simulate a click to properly set intakeNewSubject and enable Next
    targetBtn.click();

    // Now disable every OTHER button so the student can't change the subject
    grid.querySelectorAll('.sp-subject-btn').forEach(btn => {
        if (btn.dataset.subject !== subject) {
            btn.disabled = true;
            btn.style.opacity = '0.35';
            btn.style.cursor  = 'not-allowed';
            btn.style.pointerEvents = 'none';
        }
    });

    // Style the locked button to make it obvious it's pre-selected
    targetBtn.style.boxShadow = '0 0 0 3px #7C3AED';
    targetBtn.style.cursor    = 'default';
    // Prevent the user from un-clicking it
    targetBtn.onclick = (e) => { e.stopPropagation(); };

    // Insert a locked banner above the grid
    const existing = document.getElementById('arenaSubjectLockBanner');
    if (!existing) {
        const banner = document.createElement('div');
        banner.id = 'arenaSubjectLockBanner';
        banner.style.cssText = [
            'background:#EDE9FE',
            'border:1.5px solid #7C3AED',
            'border-radius:10px',
            'padding:10px 14px',
            'font-size:0.82rem',
            'color:#5B21B6',
            'margin-bottom:14px',
            'display:flex',
            'align-items:center',
            'gap:8px',
        ].join(';');
        banner.innerHTML = `<i class="fas fa-bolt"></i>
            <span><strong>Coming from Exam Arena:</strong> Subject locked to <strong>${subject}</strong> based on your last game.</span>`;
        grid.parentNode.insertBefore(banner, grid);
    }
}

function buildDurationRow() {
    const row = document.getElementById('durationRow');
    if (!row) return;
    row.innerHTML = '';
    [2,3,4,6,8,10,12].forEach(w => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'duration-btn' + (w === intakeDuration ? ' selected' : '');
        btn.textContent = `${w}w`;
        btn.onclick = () => {
            document.querySelectorAll('.duration-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            intakeDuration = w;
            updateStep3Preview();
        };
        row.appendChild(btn);
    });
}

function selectAggression(btn) {
    document.querySelectorAll('.aggression-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    intakeAggression = btn.dataset.val;
    updateStep3Preview();
}

function addMarkRow() {
    const grid = document.getElementById('marksEntryGrid');
    const row  = document.createElement('div');
    row.className = 'mark-entry-row';
    row.innerHTML = `
        <input type="text"   class="intake-input mark-subject" placeholder="Subject" style="flex:1;">
        <input type="number" class="intake-input mark-score"   placeholder="%" min="0" max="100" style="width:80px;">
        <button type="button" onclick="this.parentElement.remove()" style="background:none;border:none;color:#EF4444;cursor:pointer;font-size:1rem;"><i class="fas fa-times"></i></button>
    `;
    grid.appendChild(row);
}

/* ======================================================
   STEP NAVIGATION
   ====================================================== */
function goToStep(step) {
    [1,2,3].forEach(s => {
        const el = document.getElementById(`intakeStep${s}`);
        if (el) el.style.display = s === step ? 'block' : 'none';
    });
    document.querySelectorAll('.step-dot').forEach(d => {
        const n = parseInt(d.dataset.step);
        d.classList.toggle('active',   n === step);
        d.classList.toggle('complete', n < step);
    });
    if (step === 2) { buildProSubjectPicker(); buildDurationRow(); }
    if (step === 3) updateStep3Preview();
}

function saveProfileAndNext() {
    const goal       = document.getElementById('intakeGoal').value;
    const homeHours  = document.getElementById('intakeHomeHours').value;
    if (!goal || !homeHours) { showToast('Please fill in the required fields (goal and home study hours).', 'error'); return; }

    // Collect both standard and custom selected subjects
    const selectedSubs = [...document.querySelectorAll('#intakeSubjectGrid .sp-subject-btn.selected')]
        .map(b => b.dataset.subject || b.querySelector('span')?.textContent?.trim())
        .filter(Boolean);
    if (selectedSubs.length === 0) { showToast('Please select at least one subject you study.', 'error'); return; }

    // Collect recent marks
    const recentMarks = [];
    document.querySelectorAll('.mark-entry-row').forEach(row => {
        const sub   = row.querySelector('.mark-subject')?.value?.trim();
        const score = parseInt(row.querySelector('.mark-score')?.value);
        if (sub && !isNaN(score)) recentMarks.push({ subject: sub, score });
    });

    const profile = {
        subjects:     selectedSubs,
        extras:       document.getElementById('intakeExtras').value,
        goal,
        weakest:      document.getElementById('intakeWeakest').value,
        homeHours,
        schoolHours:  document.getElementById('intakeSchoolHours').value,
        bestTime:     document.getElementById('intakeBestTime').value,
        learnStyle:   document.getElementById('intakeLearnStyle').value,
        notes:        document.getElementById('intakeNotes').value,
        recentMarks,
        savedAt:      new Date().toISOString(),
    };

    const sd = getSD();
    sd.studentProfile = profile;
    saveSD(sd);

    goToStep(2);
}

function updateStep3Preview() {
    const sd      = getSD();
    const profile = sd.studentProfile || {};
    const preview = document.getElementById('planPreviewCard');
    if (!preview || !intakeNewSubject) return;

    const aggrLabels = { steady:'Every 7 days', focused:'Every 5 days', intensive:'Every 3 days' };
    const goalLabels = { pass:'Pass (50%+)', merit:'Merit (60–69%)', distinction:'Distinction (70%+)', top3:'Top 3 in class', rewrite:'Improve rewrite' };

    preview.innerHTML = `
        <div class="preview-row"><i class="fas fa-book" style="color:${subjectColor(intakeNewSubject)};"></i><strong>Subject:</strong> ${intakeNewSubject}</div>
        <div class="preview-row"><i class="fas fa-clock" style="color:#0EA5E9;"></i><strong>Duration:</strong> ${intakeDuration} weeks</div>
        <div class="preview-row"><i class="fas fa-bolt" style="color:#F59E0B;"></i><strong>Check-in quiz:</strong> ${aggrLabels[intakeAggression]}</div>
        <div class="preview-row"><i class="fas fa-target" style="color:#10B981;"></i><strong>Goal:</strong> ${goalLabels[profile.goal] || 'Set in profile'}</div>
        <div class="preview-row"><i class="fas fa-house" style="color:#8B5CF6;"></i><strong>Home study:</strong> ${profile.homeHours || 'Not set'}</div>
        <div class="preview-row"><i class="fas fa-star" style="color:#F59E0B;"></i><strong>Cost:</strong> 20 LearnHub Points (you have ${sd.pointsBalance || 0})</div>
    `;
}

/* ======================================================
   GENERATE PRO PLAN
   ====================================================== */
async function generateProPlan() {
    const sd = getSD();

    if ((sd.pointsBalance || 0) < 20) {
        document.getElementById('noPointsCurrent').textContent = sd.pointsBalance || 0;
        document.getElementById('noPointsModal').classList.add('open');
        return;
    }
    if (!intakeNewSubject) { showToast('Please choose a subject first.', 'error'); return; }

    // Check not already having a plan for this subject
    const existing = (sd.studyPlans || []).find(p => p.isPro && p.subjects[0] === intakeNewSubject);
    if (existing) { showToast('You already have a plan for ' + intakeNewSubject + '!', 'info'); return; }

    // Build plan
    const plan = buildPlanObject({
        subjects:    [intakeNewSubject],
        weeks:       intakeDuration,
        isPro:       true,
        aggression:  intakeAggression,
        profile:     sd.studentProfile,
    }, sd);

    // The server charges the points
    if (!await createOnServer(plan)) return;

    showToast(`✅ ${intakeNewSubject} study plan generated! –20 pts`, 'success');

    // Reset step state
    intakeNewSubject = null;
    intakeDuration   = 2;
    intakeAggression = 'steady';

    // Open the new plan
    openPlanDetail(plan.id);
}

/* ======================================================
   BUILD PLAN OBJECT
   ====================================================== */
function buildPlanObject({ subjects, weeks, isPro, aggression, profile }, sd) {
    const weeksData = [];

    // Use profile to weight tasks if available
    const recentMarks = profile?.recentMarks || [];
    const weakSubject = profile?.weakest || '';

    for (let w = 0; w < weeks; w++) {
        const days = [];
        for (let d = 0; d < 7; d++) {
            const dayTasks = [];
            subjects.forEach(sub => {
                const tasks = getTasksForSubject(sub);
                const idx   = (w * 7 + d) % tasks.length;
                const t     = tasks[idx];

                // Boost intensity for weak subjects: use next task too
                const isWeak = sub === weakSubject;
                dayTasks.push({
                    subject:     sub,
                    task:        t.task,
                    tip:         t.tip,
                    done:        false,
                    missReason:  null,
                    completedAt: null,
                    boosted:     isWeak,
                });
            });
            days.push({
                dayIndex: d,
                dayName:  ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][d],
                tasks:    dayTasks,
            });
        }
        weeksData.push({ weekIndex: w, days });
    }

    return {
        id:                String(Date.now()),
        subjects,
        weeks,
        isPro,
        aggression,
        weeksData,
        marksHistory:      [],
        quizHistory:       [],
        missLog:           [],
        currentStreak:     0,
        sessionsCompleted: 0,
        lastQuizSession:   0,
        startDate:         new Date().toISOString(),
        createdAt:         new Date().toISOString(),
    };
}

/* ======================================================
   MASTER CALENDAR
   ====================================================== */
function renderCalendar() {
    const sd    = getSD();
    const plans = (sd.studyPlans || []).filter(p => p.isPro);

    const noMsg  = document.getElementById('noCalMsg');
    const legend = document.getElementById('calLegend');

    if (plans.length === 0) {
        noMsg.style.display  = 'flex';
        legend.innerHTML     = '';
        renderCalGrid({});
        return;
    }
    noMsg.style.display = 'none';

    // Build session map: dateStr -> [{subject, done}]
    const sessionMap = {};
    plans.forEach(plan => {
        const startDate = new Date(plan.startDate || plan.createdAt);
        plan.weeksData.forEach((week, wIdx) => {
            week.days.forEach((day, dIdx) => {
                const d = new Date(startDate);
                d.setDate(d.getDate() + wIdx * 7 + dIdx);
                const key = d.toISOString().slice(0, 10);
                if (!sessionMap[key]) sessionMap[key] = [];
                day.tasks.forEach(task => {
                    sessionMap[key].push({ subject: task.subject || plan.subjects[0] || '', done: task.done, color: subjectColor(task.subject || plan.subjects[0] || '') });
                });
            });
        });
    });

    // Build legend
    const legendSubjects = [...new Set(plans.map(p => p.subjects[0]))];
    legend.innerHTML = legendSubjects.map(s => `
        <div class="legend-item">
            <span class="legend-dot" style="background:${subjectColor(s)};"></span>
            <span>${s}</span>
        </div>`).join('');

    renderCalGrid(sessionMap);
}

function renderCalGrid(sessionMap) {
    const label = document.getElementById('calMonthLabel');
    label.textContent = new Date(calYear, calMonth).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    const grid = document.getElementById('calDaysGrid');
    grid.innerHTML = '';

    // First day of month (adjust so Monday = 0)
    const firstDay   = new Date(calYear, calMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const today       = new Date().toISOString().slice(0, 10);

    // Empty cells before first day
    for (let i = 0; i < startOffset; i++) {
        const empty = document.createElement('div');
        empty.className = 'cal-day-cell empty';
        grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${calYear}-${String(calMonth + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const sessions = sessionMap[dateStr] || [];
        const isToday  = dateStr === today;

        const cell = document.createElement('div');
        cell.className = 'cal-day-cell' + (isToday ? ' today' : '') + (sessions.length > 0 ? ' has-sessions' : '');

        const dots = [...new Set(sessions.map(s => s.color))].slice(0, 3).map(c =>
            `<span class="cal-dot" style="background:${c};"></span>`).join('');

        const allDone  = sessions.length > 0 && sessions.every(s => s.done);
        const someDone = sessions.some(s => s.done);

        cell.innerHTML = `
            <span class="cal-day-num${allDone ? ' cal-done' : someDone ? ' cal-partial' : ''}">${d}</span>
            <div class="cal-dots">${dots}</div>
        `;
        grid.appendChild(cell);
    }
}

function changeCalMonth(dir) {
    calMonth += dir;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    if (calMonth < 0)  { calMonth = 11; calYear--; }
    const sd    = getSD();
    const plans = (sd.studyPlans || []).filter(p => p.isPro);
    const sessionMap = {};
    plans.forEach(plan => {
        const startDate = new Date(plan.startDate || plan.createdAt);
        plan.weeksData.forEach((week, wIdx) => {
            week.days.forEach((day, dIdx) => {
                const d2 = new Date(startDate);
                d2.setDate(d2.getDate() + wIdx * 7 + dIdx);
                const key = d2.toISOString().slice(0, 10);
                if (!sessionMap[key]) sessionMap[key] = [];
                day.tasks.forEach(t => sessionMap[key].push({ subject: t.subject || plan.subjects[0] || '', done: t.done, color: subjectColor(t.subject || plan.subjects[0] || '') }));
            });
        });
    });
    renderCalGrid(sessionMap);
}

/* ======================================================
   HELPERS
   ====================================================== */
function savePlan(sd, plan) {
    const i = sd.studyPlans.findIndex(p => String(p.id) === String(plan.id));
    if (i !== -1) sd.studyPlans[i] = plan;
    ensureUids(plan);
    sd.unsaved = { ...sd.unsaved, [plan.id]: true };
    saveSD(sd);
    queuePush(plan);
}

/* ======================================================
   SERVER SYNC
   The database is the record. localStorage is a cache.
   ====================================================== */
function ensureUids(plan) {
    plan.weeksData.forEach(w => w.days.forEach(d => d.tasks.forEach(t => {
        if (!t.uid) t.uid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    })));
}

async function planApi(method, path, body) {
    const res = await fetch('/api/student/study-plans' + path, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + localStorage.getItem('studentToken'),
        },
        body: body && JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
    return data;
}

function setPoints(points) {
    const sd = getSD();
    sd.pointsBalance = points;
    saveSD(sd);
    document.getElementById('navPoints').textContent = points;
}

async function createOnServer(plan, imported = false) {
    ensureUids(plan);
    try {
        const data = await planApi('POST', '', { plan, imported });
        const sd = getSD();
        sd.studyPlans = [...(sd.studyPlans || []).filter(p => p.id !== plan.id), data.plan];
        if (!plan.isPro) sd.freeStudyPlanUsed = true;
        saveSD(sd);
        plan.serverId = data.plan.serverId;
        setPoints(data.pointsBalance);
        return true;
    } catch (err) {
        showToast(err.message, 'error');
        return false;
    }
}

// Saves are sent one at a time, in order
let pushQueue = Promise.resolve();
function queuePush(plan) {
    if (!plan.serverId) return pushQueue;
    const copy = JSON.parse(JSON.stringify(plan));
    pushQueue = pushQueue.then(async () => {
        try {
            const data = await planApi('PUT', '/' + copy.serverId, { plan: copy });
            const sd = getSD();
            if (sd.unsaved) delete sd.unsaved[copy.id];
            saveSD(sd);
            setPoints(data.pointsBalance);
        } catch (err) {
            showToast('Not saved to your account: ' + err.message, 'error');
        }
    });
    return pushQueue;
}

async function syncPlans() {
    try {
        let server = await planApi('GET', '');
        const local = getSD().studyPlans || [];

        // Send changes made while offline or by Exam Arena
        const pending = local.filter(p => p.serverId && getSD().unsaved?.[p.id]);
        for (const plan of pending) { ensureUids(plan); await queuePush(plan); }

        // Upload plans saved in this browser before plans were stored online
        const rejected = [];
        for (const plan of local.filter(p => !p.serverId)) {
            if (server.plans.some(p => p.id === plan.id)) continue;
            if (!await createOnServer(plan, true)) rejected.push(plan);
        }

        server = await planApi('GET', '');
        const sd = getSD();
        if (rejected.length) sd.unsyncedPlans = [...(sd.unsyncedPlans || []), ...rejected];
        // Keep the local copy of anything that still has unsaved changes
        sd.studyPlans = server.plans.map(p =>
            (sd.unsaved?.[p.id] && local.find(l => l.id === p.id && l.serverId)) || p);
        sd.freeStudyPlanUsed = server.plans.some(p => !p.isPro);
        sd.coreBundleActive  = server.coreBundleActive;
        sd.pointsBalance     = server.pointsBalance;
        saveSD(sd);
    } catch (err) {
        showToast('Could not load your saved plans: ' + err.message, 'error');
    }
}

function shuffleArr(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function getTipFallback(subject, taskText) {
    const templates = TASK_TEMPLATES[subject] || DEFAULT_TASKS;
    const match     = templates.find(t => t.task === taskText);
    if (match) return match.tip;
    return 'Work through this carefully — exam marks often come from steps you think are obvious.';
}

function migratePlanTips(plan) {
    let changed = false;
    plan.weeksData.forEach(w => w.days.forEach(d => d.tasks.forEach(task => {
        if (!task.tip) { task.tip = getTipFallback(task.subject || plan.subjects[0] || '', task.task); changed = true; }
    })));
    if (changed) { const sd = getSD(); savePlan(sd, plan); }
}

/* ======================================================
   MODALS
   ====================================================== */
function closeBundleModal(e) {
    if (e && e.target !== document.getElementById('bundleModal')) return;
    document.getElementById('bundleModal').classList.remove('open');
}

function closeNoPointsModal(e) {
    if (e && e.target !== document.getElementById('noPointsModal')) return;
    document.getElementById('noPointsModal').classList.remove('open');
}

function activateBundleFromModal() {
    window.location.href = 'payment_portal.html';
}

/* ======================================================
   TOAST
   ====================================================== */
function showToast(msg, type = 'success') {
    const colors = { success:'#10B981', info:'#0EA5E9', error:'#EF4444' };
    const t = document.createElement('div');
    t.style.cssText = `position:fixed;bottom:28px;left:50%;transform:translateX(-50%);
        background:${colors[type]||colors.info};color:white;padding:13px 24px;border-radius:50px;
        font-family:'Nunito',sans-serif;font-size:0.875rem;font-weight:700;z-index:9999;
        box-shadow:0 8px 24px rgba(0,0,0,0.15);max-width:90vw;text-align:center;
        animation:toastIn 0.3s ease;`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}

const _ts = document.createElement('style');
_ts.textContent = `@keyframes toastIn{from{opacity:0;transform:translateX(-50%) translateY(12px);}to{opacity:1;transform:translateX(-50%) translateY(0);}}`;
document.head.appendChild(_ts);

/* ======================================================
   QUESTION BANK (for check-in quizzes — pulled from exam_arena)
   ====================================================== */
// Full question bank for study plan check-in quizzes (covers all subjects)
// The Exam Arena uses its own RAW_QUESTIONS (5 core subjects only)
const QUESTION_BANK = [
    { subject:'Mathematics', difficulty:'basic',      question:'Solve for x: 2x + 6 = 14',                           options:['x = 4','x = 10','x = 3','x = 7'],           correct:0, explanation:'2x = 8, so x = 4.' },
    { subject:'Mathematics', difficulty:'basic',      question:'What is the area of a rectangle 8cm × 5cm?',          options:['40 cm²','26 cm²','13 cm²','45 cm²'],         correct:0, explanation:'Area = 8 × 5 = 40 cm².' },
    { subject:'Mathematics', difficulty:'application',question:'A shirt costs M250 with 20% discount. Sale price?',  options:['M200','M225','M210','M180'],                  correct:0, explanation:'250 − 50 = M200.' },
    { subject:'Mathematics', difficulty:'application',question:'Gradient through (2,3) and (6,11)?',                  options:['2','3','4','1.5'],                            correct:0, explanation:'(11−3)/(6−2) = 2.' },
    { subject:'Mathematics', difficulty:'exam-style', question:'Circle circumference 44cm. Radius? (π=22/7)',         options:['7 cm','6 cm','8 cm','14 cm'],                 correct:0, explanation:'r = 44/(2π) = 7 cm.' },
    { subject:'Physics',     difficulty:'basic',      question:'Newton\'s 2nd Law: Force equals?',                    options:['Mass × Acceleration','Mass × Velocity','Weight × Distance','Speed × Time'], correct:0, explanation:'F = ma.' },
    { subject:'Physics',     difficulty:'basic',      question:'Unit of electric current?',                           options:['Ampere','Volt','Ohm','Watt'],                 correct:0, explanation:'Current is measured in Amperes (A).' },
    { subject:'Physics',     difficulty:'application',question:'Car travels 120 km in 2 hours. Average speed?',       options:['60 km/h','40 km/h','80 km/h','100 km/h'],     correct:0, explanation:'Speed = 120/2 = 60 km/h.' },
    { subject:'Chemistry',   difficulty:'basic',      question:'Chemical symbol for gold?',                           options:['Au','Go','Gd','Ag'],                          correct:0, explanation:'Au from Latin Aurum.' },
    { subject:'Chemistry',   difficulty:'basic',      question:'Gas produced when acid reacts with metal?',           options:['Hydrogen','Oxygen','CO₂','Nitrogen'],          correct:0, explanation:'Acid + metal → salt + hydrogen.' },
    { subject:'Chemistry',   difficulty:'application',question:'pH of a neutral solution?',                           options:['7','0','14','10'],                            correct:0, explanation:'pH 7 is neutral.' },
    { subject:'Biology',     difficulty:'basic',      question:'Powerhouse of the cell?',                             options:['Mitochondria','Nucleus','Ribosome','Chloroplast'], correct:0, explanation:'Mitochondria produce ATP.' },
    { subject:'Biology',     difficulty:'basic',      question:'Process by which plants make food?',                  options:['Photosynthesis','Respiration','Digestion','Transpiration'], correct:0, explanation:'6CO₂ + 6H₂O + light → glucose + O₂.' },
    { subject:'Biology',     difficulty:'application',question:'Universal blood donor type?',                         options:['O negative','A positive','AB positive','B negative'], correct:0, explanation:'O negative can be given to almost any patient.' },
    { subject:'English',     difficulty:'basic',      question:'Which is a noun?',                                    options:['Mountain','Beautiful','Run','Quietly'],        correct:0, explanation:'Mountain is a naming word (noun).' },
    { subject:'English',     difficulty:'basic',      question:'"The wind whispered" — which device?',                options:['Personification','Simile','Metaphor','Alliteration'], correct:0, explanation:'Giving human qualities to non-human things = personification.' },
    { subject:'Accounting',  difficulty:'basic',      question:'Debit means entry on which side?',                    options:['Left','Right','Top','Bottom'],                 correct:0, explanation:'Debits are on the LEFT side of a T-account.' },
    { subject:'Accounting',  difficulty:'application',question:'Assets M50,000, Liabilities M20,000. Equity?',       options:['M30,000','M70,000','M20,000','M50,000'],       correct:0, explanation:'Equity = Assets − Liabilities = M30,000.' },
    { subject:'Geography',   difficulty:'basic',      question:'Capital city of Lesotho?',                            options:['Maseru','Butha-Buthe','Leribe','Mafeteng'],    correct:0, explanation:'Maseru is the capital and largest city.' },
    { subject:'ICT',         difficulty:'basic',      question:'What does CPU stand for?',                            options:['Central Processing Unit','Computer Processing Utility','Core Program Unit','Central Program Utility'], correct:0, explanation:'CPU = Central Processing Unit.' },
    { subject:'English Lit.',difficulty:'basic',      question:'What does a protagonist mean?',                       options:['The main character','The villain','The narrator','A minor character'], correct:0, explanation:'The protagonist is the central character of the story.' },
    { subject:'Sesotho',     difficulty:'basic',      question:'Mantsoe a "Thothokiso" a bolela eng?',                options:['Theto','Pale','Puo','Lengolo'],                correct:0, explanation:'Thothokiso e bolela theto ea Sesotho.' },
    /* ---- ENGLISH LITERATURE ---- */
    { subject:'English Lit.', difficulty:'basic',     question:'What is a protagonist?',                               options:['The main character','The villain','The narrator','A minor character'], correct:0, explanation:'The protagonist is the central character whose journey drives the story.' },
    { subject:'English Lit.', difficulty:'basic',     question:'What is a metaphor?',                                  options:['A direct comparison without "like" or "as"','A comparison using "like" or "as"','Giving human traits to objects','Repetition of a consonant sound'], correct:0, explanation:'A metaphor directly compares two unlike things, e.g. "Life is a journey".' },
    { subject:'English Lit.', difficulty:'application',question:'Which term describes the feeling or atmosphere of a text?',  options:['Mood','Theme','Tone','Setting'], correct:0, explanation:"Mood is the emotional atmosphere created for the reader. Tone is the author's attitude." },
    /* ---- GEOGRAPHY ---- */
    { subject:'Geography',   difficulty:'basic',      question:'What is the capital city of Lesotho?',                  options:['Maseru','Butha-Buthe','Leribe','Mafeteng'],    correct:0, explanation:'Maseru is the capital and largest city of the Kingdom of Lesotho.' },
    { subject:'Geography',   difficulty:'basic',      question:'Which type of rock is formed from cooled magma?',        options:['Igneous','Sedimentary','Metamorphic','Chalk'],  correct:0, explanation:'Igneous rock (e.g. basalt, granite) forms when magma or lava cools and solidifies.' },
    { subject:'Geography',   difficulty:'application',question:'What percentage of Lesotho lies above 1000 metres elevation?', options:['100%','80%','50%','60%'],              correct:0, explanation:'Lesotho is the only country on Earth entirely above 1000 m — hence "Kingdom in the Sky".' },
    /* ---- ACCOUNTING ---- */
    { subject:'Accounting',  difficulty:'basic',      question:'In double-entry bookkeeping, a debit entry is on which side?', options:['Left','Right','Top','Bottom'],             correct:0, explanation:'Debits are always recorded on the LEFT side of a T-account.' },
    { subject:'Accounting',  difficulty:'application',question:'Assets = M50,000 and Liabilities = M20,000. Equity?',  options:['M30,000','M70,000','M20,000','M50,000'],       correct:0, explanation:'Accounting equation: Equity = Assets − Liabilities = 50,000 − 20,000 = M30,000.' },
    { subject:'Accounting',  difficulty:'exam-style', question:'Gross Profit = Sales − ?',                              options:['Cost of Goods Sold','All expenses','Net profit','Revenue'], correct:0, explanation:'Gross Profit = Sales − Cost of Goods Sold (COGS). Operating expenses are deducted later for Net Profit.' },
    /* ---- DESIGN ---- */
    { subject:'Design',      difficulty:'basic',      question:'What does CAD stand for?',                              options:['Computer-Aided Design','Computer Algorithm Drawing','Creative Art Design','Computer Application Draft'], correct:0, explanation:'CAD = Computer-Aided Design — software used to create 2D drawings and 3D models.' },
    { subject:'Design',      difficulty:'application',question:'Which type of line on a technical drawing indicates a hidden edge?', options:['Dashed line','Solid line','Centre line','Dotted line'], correct:0, explanation:'Hidden edges are shown as dashed lines in orthographic projection drawings.' },
    /* ---- FRENCH ---- */
    { subject:'French',      difficulty:'basic',      question:'How do you say "Good morning" in French?',              options:['Bonjour','Bonsoir','Salut','Au revoir'],        correct:0, explanation:'"Bonjour" = Good morning/day. "Bonsoir" = Good evening. "Salut" = informal Hi.' },
    { subject:'French',      difficulty:'basic',      question:'What is the French word for "book"?',                   options:['Livre','Stylo','Cahier','Table'],               correct:0, explanation:'Livre = book. Stylo = pen. Cahier = exercise book. Table = table.' },
    /* ---- HISTORY ---- */
    { subject:'History',     difficulty:'basic',      question:'In which year did World War II end?',                   options:['1945','1939','1918','1950'],                   correct:0, explanation:'World War II ended in 1945 — VE Day (Europe) in May, VJ Day (Japan) in September.' },
    { subject:'History',     difficulty:'application',question:'What was the main cause of World War I?',               options:['A complex web of alliances, militarism, imperialism, and nationalism','The assassination of Abraham Lincoln','The rise of communism in Russia','Economic depression in Europe'], correct:0, explanation:"WWI was caused by MAIN factors: Militarism, Alliances, Imperialism, Nationalism. The spark was Archduke Franz Ferdinand's assassination." },
];

/* ======================================================
   INIT
   ====================================================== */
initNav();
const plansLoaded = syncPlans().then(() => { initNav(); renderMyPlans(); });

// ── Auto-navigate to New Plan if arriving from Exam Arena ──────
(function() {
    const p = new URLSearchParams(window.location.search);
    if (p.get('newplan') === '1' && p.get('subject')) {
        // Small delay to let renderMyPlans() finish painting
        setTimeout(() => {
            document.querySelectorAll('.sp-screen').forEach(s => s.classList.remove('active'));
            const screen = document.getElementById('screenNewPlan');
            if (screen) screen.classList.add('active');
            renderNewPlan(); // this calls buildProSubjectPicker → _lockSubjectPicker
        }, 80);
    }
})();