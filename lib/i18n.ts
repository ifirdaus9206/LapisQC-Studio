import { UiLang } from './types';

export const UI_COPY = {
  brand: 'LapisQC Studio',
  nav: {
    audit: { bm: 'Audit QC', en: 'QC Audit' },
    playstore: { bm: 'Play Store', en: 'Play Store' },
    images: { bm: 'Studio Imej', en: 'Image Studio' },
    video: { bm: 'Editor Video', en: 'Video Editor' },
    vault: { bm: 'Simpanan Video', en: 'Video Vault' },
  },
  auth: {
    signIn: { bm: 'Log Masuk Google', en: 'Sign in with Google' },
    signOut: { bm: 'Log Keluar', en: 'Sign Out' },
    signInPromptTitle: {
      bm: 'Simpan projek merentas peranti & buka 3 pintu kawalan',
      en: 'Save projects across devices & unlock all 3 gates',
    },
    signInPromptBody: {
      bm: 'Log masuk dengan akaun Google untuk menyimpan laporan 6 ejen QC, penjejak 14 hari Google Play Store, skrip cerita viral 36 saat, dan tetapan domain utama anda di awan Firebase.',
      en: 'Sign in with Google to save your 6-agent QC reports, 14-day Google Play Store testing tracker, 36s viral story scripts, and single-domain campaign settings in Firebase.',
    },
    checking: { bm: 'Menyemak sesi...', en: 'Checking session...' },
  },
  hero: {
    title: {
      bm: 'Uji setiap lapisan app anda dulu, baru bina video viral TikTok 36 saat.',
      en: 'Test every app layer first, then craft a 36s viral TikTok video.',
    },
    subtitle: {
      bm: '6 ejen mengesan ralat, isu visual yang belum cantik, dan syarat lulus Google Play Store. Hanya selepas sifar masalah terbuka, anda membuka Studio 4 Imej (cerita viral + bukti ujian dalam app) dan menjana video 4 × 9s ke satu domain utama.',
      en: '6 agents catch bugs, unpolished UI issues, and Google Play Store readiness gaps. Only after zero open issues remain do you unlock the 4-image studio (viral story + in-app trust proof) and render 4 × 9s videos driving traffic to one main domain.',
    },
    cta: { bm: 'Mulakan Projek Baharu', en: 'Start New Project' },
    gate1: { bm: 'Pintu 1: Audit 6 Ejen & Pembetulan QC', en: 'Gate 1: 6-Agent Audit & QC Fixes' },
    gate2: { bm: 'Pintu 2: 4 Imej & Bukti Ujian App', en: 'Gate 2: 4 Images & In-App Proof' },
    gate3: { bm: 'Pintu 3: Video 36s & Pakej TikTok', en: 'Gate 3: 36s Video & TikTok Pack' },
  },
  sidebar: {
    projects: { bm: 'Projek Tersimpan', en: 'Saved Projects' },
    newProject: { bm: 'Projek Baharu', en: 'New Project' },
    empty: { bm: 'Belum ada projek lagi.', en: 'No projects yet.' },
    delete: { bm: 'Padam', en: 'Delete' },
    domainGuide: { bm: 'Panduan Domain Vercel → Firebase', en: 'Vercel → Firebase Domain Guide' },
  },
  input: {
    sectionTitle: {
      bm: 'Maklumat App, Logo & Domain Utama',
      en: 'App Details, Logo & Main Domain',
    },
    appName: { bm: 'Nama Aplikasi / Web', en: 'App / Web Name' },
    targetUrl: { bm: 'Pautan App / Web untuk Diuji', en: 'App / Web URL to Audit' },
    targetDomain: {
      bm: 'Domain Utama Destinasi TikTok (cth. domain Vercel)',
      en: 'Main TikTok Destination Domain (e.g. Vercel domain)',
    },
    brandTagline: { bm: 'Slogan Ringkas Jenama', en: 'Short Brand Tagline' },
    logoLabel: { bm: 'Logo App / Jenama (Imej 3 & Penutup)', en: 'App / Brand Logo (Image 3 & Outro)' },
    uploadLogo: { bm: 'Muat Naik Logo', en: 'Upload Logo' },
    screenshotsLabel: {
      bm: 'Tangkapan Skrin App (maks. 6 gambar untuk audit & bukti Imej 3)',
      en: 'App Screenshots (max 6 for audit & Image 3 proof)',
    },
    uploadScreenshots: { bm: 'Tambah Tangkapan Skrin', en: 'Add Screenshots' },
    notesLabel: {
      bm: 'Nota Tambahan / Cara Guna Asas (pilihan)',
      en: 'Extra Notes / Basic How-To (optional)',
    },
    runAudit: { bm: 'Jalankan Audit 6 Ejen', en: 'Run 6-Agent Audit' },
    runningAudit: { bm: '6 ejen sedang menguji setiap lapisan...', en: '6 agents are testing every layer...' },
    saveDetails: { bm: 'Simpan Tetapan', en: 'Save Settings' },
    saved: { bm: 'Disimpan ke awan', en: 'Saved to cloud' },
  },
  qc: {
    title: { bm: 'Senarai Lengkap QC, Ralat & Kecantikan Visual', en: 'Complete QC, Errors & Visual Polish List' },
    criticalOpen: { bm: 'Ralat Kritikal Terbuka', en: 'Open Critical Errors' },
    visualOpen: { bm: 'Isu Visual Tak Cantik', en: 'Open Visual Polish Issues' },
    playStoreOpen: { bm: 'Syarat Play Store Terbuka', en: 'Open Play Store Items' },
    fixedCount: { bm: 'Telah Diselesaikan', en: 'Fixed & Verified' },
    filterAll: { bm: 'Semua', en: 'All' },
    statusOpen: { bm: 'Belum Baiki', en: 'Open' },
    statusInProgress: { bm: 'Sedang Baiki', en: 'In Progress' },
    statusFixed: { bm: 'Selesai', en: 'Fixed' },
    finding: { bm: 'Temuan Ejen', en: 'Agent Finding' },
    fixSteps: { bm: 'Apa Yang Perlu Dibetulkan', en: 'How to Fix' },
    evidence: { bm: 'Bukti / Lokasi', en: 'Evidence / Location' },
    fixNote: { bm: 'Nota Pembetulan Anda', en: 'Your Fix Note' },
    saveNote: { bm: 'Simpan Nota', en: 'Save Note' },
    approveGateBtn: {
      bm: 'Sahkan Tiada Ralat & Buka Studio 4 Imej',
      en: 'Confirm Zero Issues & Unlock 4-Image Studio',
    },
    lockedGateMsg: {
      bm: 'Studio 4 Imej dikunci. Selesaikan semua item Ralat Kritikal dan Isu Visual Tak Cantik terlebih dahulu.',
      en: '4-Image Studio is locked. Resolve all Critical Errors and Visual Polish Issues first.',
    },
    unlockedMsg: {
      bm: 'Pintu 1 lulus — semua ralat & visual utama sudah disahkan.',
      en: 'Gate 1 passed — all critical & visual issues verified fixed.',
    },
    severityLabels: {
      critical: { bm: 'Ralat Kritikal', en: 'Critical Error' },
      visual_issue: { bm: 'Visual Tak Cantik', en: 'Visual Issue' },
      medium: { bm: 'Sederhana', en: 'Medium' },
      suggestion: { bm: 'Cadangan', en: 'Suggestion' },
    },
    healthScoreLabel: { bm: 'Skor Kesihatan QC', en: 'QC Health Score' },
    riskScoreLabel: { bm: 'Skor Risiko Terbuka', en: 'Open Severity Risk' },
    layerBreakdownTitle: {
      bm: 'Skor Kesihatan 6 Lapisan Ejen',
      en: '6-Agent Layer Severity Breakdown',
    },
    searchPlaceholder: {
      bm: 'Cari isu, bukti, atau langkah pembetulan...',
      en: 'Search issues, evidence, or fix steps...',
    },
    addManualBtn: { bm: 'Tambah Isu Manual', en: 'Log Manual Issue' },
    deleteIssue: { bm: 'Padam Isu', en: 'Delete Issue' },
    bilingualViewBoth: { bm: 'BM + EN', en: 'BM + EN' },
    sortSeverity: { bm: 'Susun: Skor Tertinggi', en: 'Sort: Highest Severity' },
    sortStatus: { bm: 'Susun: Status', en: 'Sort: Status' },
    exportPdfBtn: { bm: 'Eksport PDF', en: 'Export PDF' },
    exportingPdf: { bm: 'Menjana PDF...', en: 'Exporting PDF...' },
    loggedAt: { bm: 'Direkod', en: 'Logged' },
    updatedAtLabel: { bm: 'Dikemas Kini', en: 'Updated' },
    protocolTitle: {
      bm: 'Protokol Ejen Ujian Automatik & Analisis Seni Bina',
      en: 'Automated Testing Agent Protocol & Architecture Analysis',
    },
    protocolSubtitle: {
      bm: 'Mengimbas seni bina sebenar, pengepala keselamatan, dan menjalankan ujian fungsi mendalam merentas 6 lapisan sebelum menjana laporan pepijat.',
      en: 'Probes live app architecture and security headers, then executes deep functional tests across all 6 layers to pinpoint exact bugs and required fixes.',
    },
    runProtocolBtn: {
      bm: 'Jalankan Protokol Ejen Ujian Penuh',
      en: 'Run Full Testing Agent Protocol',
    },
    codeFixTitle: {
      bm: 'Analisis AI Mendalam & Cadangan Pembetulan Kod Automatik',
      en: 'Deep AI QC Analysis & Automatic Code-Fix Suggestions',
    },
    codeFixSubtitle: {
      bm: 'Menyiasat punca sebenar isu QC semasa dan menjana tampalan kod (Sebelum → Selepas) sedia salin mengikut timbunan teknologi aplikasi anda.',
      en: 'Diagnoses root causes across your current QC issues and generates copy-ready Before → After code patches tailored to your app stack.',
    },
    runCodeFixBtn: {
      bm: 'Analisis Isu & Jana Kod Pembetulan AI',
      en: 'Analyze Issues & Generate AI Code Fixes',
    },
    runningCodeFix: {
      bm: 'AI sedang menganalisis punca & menulis kod pembetulan...',
      en: 'AI is diagnosing root causes & writing code patches...',
    },
  },
  playstore: {
    title: {
      bm: 'Penjejak Ujian Tertutup Google Play Store',
      en: 'Google Play Store Closed Testing Tracker',
    },
    policyTitle: {
      bm: 'Syarat Rasmi Google Play Console (12 Penguji · 14 Hari Berturut-turut)',
      en: 'Official Google Play Console Rule (12 Testers · 14 Consecutive Days)',
    },
    policyBody: {
      bm: 'Untuk akaun pembangun peribadi baharu (selepas Nov 2023), Google mewajibkan minimum 12 penguji aktif (opt-in) secara berterusan selama 14 hari berturut-turut sebelum butang Production dibuka. Jika bilangan jatuh bawah 12 pada mana-mana hari, kiraan 14 hari boleh terhenti atau berulang. Syorkan 15–20 penguji sebagai penampan selamat.',
      en: 'For personal developer accounts (created after Nov 2023), Google requires at least 12 opted-in testers continuously for 14 consecutive days before unlocking Production. Dropping below 12 testers on any day can pause or reset the 14-day clock. Aim for 15–20 testers as a safety buffer.',
    },
    startDate: { bm: 'Tarikh Mula Ujian', en: 'Test Start Date' },
    targetTesters: { bm: 'Sasaran Penguji (Min 12)', en: 'Target Testers (Min 12)' },
    completedDays: { bm: 'Streak Berterusan (≥12 Penguji)', en: 'Continuous Streak (≥12 Testers)' },
    estimatedUnlock: { bm: 'Anggaran Buka Production', en: 'Est. Production Unlock' },
    addTester: { bm: 'Tambah Nama / Emel Penguji', en: 'Add Tester Name / Email' },
    bulkPastePlaceholder: {
      bm: 'Tampal beberapa nama penguji (dipisah koma atau baris baharu)...',
      en: 'Bulk paste tester names (comma or newline separated)...',
    },
    rosterTitle: {
      bm: 'Senarai Induk Penguji (Opt-In Roster)',
      en: 'Master Tester Roster (Opt-In Pool)',
    },
    applyToDay: { bm: 'Guna pada Hari Dipilih', en: 'Apply to Selected Day' },
    syncAllDays: { bm: 'Segerak ke Semua 14 Hari', en: 'Sync Roster to All 14 Days' },
    syncingAll: { bm: 'Menyegerakkan 14 hari...', en: 'Syncing 14 days...' },
    continuityDropWarn: {
      bm: 'Amaran Kesinambungan: Hari di bawah 12 penguji boleh menjejaskan kiraan 14 hari berturut-turut Google Play:',
      en: 'Continuity Warning: Days below 12 active testers may break Google Play’s 14-day consecutive streak:',
    },
    productionReadyBanner: {
      bm: 'Sedia Mohon Production! 14 hari berturut-turut dengan ≥12 penguji telah lengkap.',
      en: 'Ready for Production Access! 14 consecutive days with ≥12 testers completed.',
    },
    logBugToQc: { bm: 'Hantar Pepijat ke Senarai QC', en: 'Send Bug to QC List' },
    bugLogged: { bm: 'Pepijat dihantar ke Senarai QC — Pintu 1 disemak semula.', en: 'Bug added to QC list — Gate 1 re-checked.' },
    dayLabel: { bm: 'Hari', en: 'Day' },
    markComplete: { bm: 'Tandakan Hari Selesai (Sah Aktif)', en: 'Mark Day Complete (Verified Active)' },
    saveDay: { bm: 'Simpan Rekod Hari', en: 'Save Day Log' },
    feedbackPlaceholder: { bm: 'Catat maklum balas penguji, skrin diuji, atau pepijat...', en: 'Log tester feedback, flows tested, or bugs...' },
    questionnaireTitle: {
      bm: 'Ringkasan Soal Selidik Production Google Play',
      en: 'Google Play Production Questionnaire Summary',
    },
    copyReport: { bm: 'Salin Ringkasan', en: 'Copy Summary' },
    countdownTitle: {
      bm: 'Kiraan Detik & Bar Kemajuan 14 Hari Berturut-turut',
      en: '14-Day Consecutive Testing Countdown & Progress Bars',
    },
    streakBarLabel: {
      bm: 'Streak Sah Berterusan (≥12 Penguji)',
      en: 'Verified Continuous Streak (≥12 Testers)',
    },
    calendarBarLabel: {
      bm: 'Tetingkap Kalendar 14 Hari Berjalan',
      en: '14-Day Calendar Window Elapsed',
    },
    rosterBarLabel: {
      bm: 'Status Roster 12 Penguji Langsung',
      en: 'Live 12-Tester Roster Threshold',
    },
    liveSyncLabel: {
      bm: 'Segerak langsung Firebase',
      en: 'Live Firebase sync',
    },
    fillSample12: {
      bm: 'Isi 12 Templat Penguji',
      en: 'Quick-Fill 12 Roster Slots',
    },
    rosterSearchPlaceholder: {
      bm: 'Tapis nama atau emel penguji...',
      en: 'Filter tester name or email...',
    },
    statusConsistent: { bm: 'Konsisten', en: 'Consistent' },
    statusAtRisk: { bm: 'Berisiko', en: 'At Risk' },
    statusDropped: { bm: 'Tercicir', en: 'Dropped' },
    inviteTitle: {
      bm: 'Penjana Pautan Jemputan & Templat Emel Penguji (BM / EN)',
      en: 'Automated Invite Link Generator & Tester Outreach Email (BM / EN)',
    },
    packageIdLabel: {
      bm: 'ID Pakej Android (Application ID)',
      en: 'Android Package Name (Application ID)',
    },
    groupUrlLabel: {
      bm: 'Pautan Google Group Penguji (Pilihan)',
      en: 'Tester Google Group URL (Optional)',
    },
    saveLinksBtn: { bm: 'Simpan Tetapan Pautan', en: 'Save Invite Links' },
    webOptInLabel: {
      bm: 'Pautan Rasmi Opt-In Web (Google Play Testing)',
      en: 'Official Web Opt-In Link (Google Play Testing)',
    },
    androidLinkLabel: {
      bm: 'Pautan Pasang Android (Google Play Store)',
      en: 'Android Install Link (Google Play Store)',
    },
    copyAllLinks: { bm: 'Salin Semua Pautan', en: 'Copy All Links' },
    outreachTitle: {
      bm: 'Templat Emel & Mesej Jemputan 12 Penguji',
      en: '12-Tester Outreach Email & Message Template',
    },
    copySubject: { bm: 'Salin Subjek', en: 'Copy Subject' },
    copyEmail: { bm: 'Salin Emel Penuh', en: 'Copy Full Email' },
    openMailDraft: { bm: 'Buka Draf Emel', en: 'Open Email Draft' },
    trendChartTitle: {
      bm: 'Carta Trend Aktiviti Penguji 14 Hari',
      en: '14-Day Tester Activity Trend Chart',
    },
    trendChartSubtitle: {
      bm: 'Pantau kesinambungan opt-in harian berbanding garis minimum rasmi 12 penguji Google Play.',
      en: 'Track daily opted-in continuity against Google Play’s official 12-tester minimum threshold.',
    },
    feedbackTitle: {
      bm: 'Log Maklum Balas Penguji & Papan Pemuka Analisis Sentimen',
      en: 'Tester Feedback Log & Sentiment Analysis Dashboard',
    },
    feedbackSubtitle: {
      bm: 'Rekod ulasan sebenar daripada 12+ penguji, nilai sentimen secara automatik dengan AI (BM & EN), dan kesan tema pepijat sebelum memohon Production.',
      en: 'Capture real feedback from your 12+ testers, score sentiment automatically with AI (BM & EN), and surface recurring issues before applying for Production.',
    },
    analyzeLogBtn: {
      bm: 'Analisis Sentimen AI & Simpan',
      en: 'AI Analyze Sentiment & Log',
    },
    runDigestBtn: {
      bm: 'Jana Laporan Sentimen AI',
      en: 'Generate AI Sentiment Digest',
    },
    exportCsvBtn: {
      bm: 'Eksport CSV Pematuhan Play',
      en: 'Export Play Compliance CSV',
    },
  },
  studio: {
    lockedTitle: { bm: 'Studio 4 Imej Dikunci (Pintu 1 Belum Lulus)', en: '4-Image Studio Locked (Gate 1 Pending)' },
    goToQc: { bm: 'Kembali ke Senarai QC', en: 'Go to QC Checklist' },
    stepIdea: { bm: '1. Cari Idea Cerita Viral (Bukan Pasal App)', en: '1. Find Viral Story Ideas (Not About the App)' },
    findIdeas: { bm: 'Cari 3 Idea Viral', en: 'Find 3 Viral Ideas' },
    findingIdeas: { bm: 'Mencari idea tontonan tinggi...', en: 'Searching high-retention ideas...' },
    useIdea: { bm: 'Bina Skrip 4 Babak Berjujukan', en: 'Build 4-Scene Script Sequentially' },
    buildingScript: { bm: 'Menjana babak secara berjujukan...', en: 'Generating sequential scenes...' },
    styleLabel: { bm: '2. Pilih Gaya Visual (4 Pilihan)', en: '2. Pick Visual Style (4 Options)' },
    ratioLabel: { bm: 'Nisbah Aspek', en: 'Aspect Ratio' },
    generateAllImages: { bm: 'Jana Semua 4 Imej', en: 'Generate All 4 Images' },
    generateOne: { bm: 'Jana Imej Ini', en: 'Generate This Image' },
    regenerate: { bm: 'Jana Semula Imej', en: 'Regenerate Image' },
    regenSceneScript: { bm: 'Jana Semula Babak', en: 'Regenerate Scene' },
    savePromptEdits: { bm: 'Simpan Skrip & Prompt', en: 'Save Script & Prompts' },
    promptsTitle: { bm: 'Prompt Dwibahasa (BM & EN)', en: 'Bilingual Prompts (BM & EN)' },
    imagePromptBmLabel: { bm: 'Prompt Imej (BM)', en: 'Image Prompt (BM)' },
    imagePromptEnLabel: { bm: 'Prompt Imej (EN · Model)', en: 'Image Prompt (EN · Model)' },
    videoPromptBmLabel: { bm: 'Prompt Gerakan Video 9s (BM)', en: '9s Video Motion Prompt (BM)' },
    videoPromptEnLabel: { bm: 'Prompt Gerakan Video 9s (EN · Model)', en: '9s Video Motion Prompt (EN · Model)' },
    renderClipInline: { bm: 'Jana Video 9s', en: 'Render 9s Video' },
    proofTitle: {
      bm: 'Bukti Ujian Dalam App (Untuk Kepercayaan Penonton Imej 3)',
      en: 'In-App Test Proof (For Viewer Trust in Image 3)',
    },
    approveImagesBtn: {
      bm: 'Sahkan 4 Imej & Bukti — Buka Studio Video 36s',
      en: 'Approve 4 Images & Proof — Open 36s Video Studio',
    },
    needAllImages: {
      bm: 'Jana keempat-empat imej dahulu dan semak bukti ujian dalam app sebelum membuka Studio Video 36s.',
      en: 'Generate all 4 images and review the in-app trust proof before unlocking the 36s Video Studio.',
    },
  },
  video: {
    lockedTitle: { bm: 'Penjana Video 36s Dikunci (Pintu 2 Belum Lulus)', en: '36s Video Generator Locked (Gate 2 Pending)' },
    goToImages: { bm: 'Kembali ke Pembina Kempen 4 Panel', en: 'Back to 4-Panel Campaign Builder' },
    qualityLabel: { bm: 'Kualiti Video (Jimat Kos)', en: 'Video Quality (Cost-Saving)' },
    draftQuality: { bm: '360p · Draf Jimat', en: '360p · Budget Draft' },
    tiktokQuality: { bm: '720p · Eksport TikTok', en: '720p · TikTok Export' },
    makeVideo: { bm: 'Jadikan Video 9s', en: 'Render 9s Video' },
    renderAllClips: { bm: 'Jana Semua 4 Klip (36s)', en: 'Render All 4 Clips (36s)' },
    renderingVideo: { bm: 'Menjana klip 9s (mungkin ambil 30–90s)...', en: 'Rendering 9s clip (30–90s)...' },
    playSequence: { bm: 'Main Turutan 36s', en: 'Play 36s Sequence' },
    stopSequence: { bm: 'Henti', en: 'Stop' },
    downloadPng: { bm: 'Muat Turun PNG', en: 'Download PNG' },
    downloadMp4: { bm: 'Muat Turun MP4', en: 'Download MP4' },
    tiktokPackTitle: {
      bm: 'Pakej Pos Media Sosial → Tarik ke 1 Domain Utama',
      en: 'Social Media Post Pack → Funnel to 1 Main Domain',
    },
    platformLabel: {
      bm: 'Platform Media Sosial (TikTok atau Lain-lain)',
      en: 'Social Media Platform (TikTok or Any Platform)',
    },
    customPlatformPlaceholder: {
      bm: 'Atau taip platform lain (cth. Threads, XiaoHongShu, WhatsApp Status)...',
      en: 'Or type any other platform (e.g. Threads, Snapchat, WhatsApp Status)...',
    },
    durationLabel: {
      bm: 'Laras Panjang Video (8s – 300s, Bebas Laras)',
      en: 'Adjust Video Duration (8s – 300s, Freely Adjustable)',
    },
    saveDurationBtn: {
      bm: 'Simpan Panjang & Platform',
      en: 'Save Duration & Platform',
    },
    audioStudioTitle: {
      bm: 'Penjana Muzik Latar AI & Skrip Suara Latar (BM & EN)',
      en: 'AI Background Music & Voiceover Script Generator (BM & EN)',
    },
    audioStudioSubtitle: {
      bm: 'Jana skrip suara latar berjadual mengikut saat, sintesis audio suara BM/EN, dan cipta muzik latar bebas hak cipta dengan Lyria.',
      en: 'Generate timed bilingual voiceover scripts, synthesize BM & EN voiceover audio, and compose royalty-free background music with Lyria.',
    },
    generateAudioPlanBtn: {
      bm: 'Jana Skrip Suara & Arah Muzik AI',
      en: 'Generate AI Voiceover & Music Plan',
    },
    generateBgmBtn: {
      bm: 'Jana Muzik Latar AI (Lyria)',
      en: 'Generate AI Background Music (Lyria)',
    },
    synthesizeVoiceBtn: {
      bm: 'Jana Audio Suara Latar (WAV)',
      en: 'Synthesize Voiceover Audio (WAV)',
    },
    waveformTitle: {
      bm: 'Pemain Pratonton Gelombang Audio Suara Latar',
      en: 'Interactive Voiceover Waveform Preview Player',
    },
    copy: { bm: 'Salin', en: 'Copy' },
    copied: { bm: 'Disalin', en: 'Copied' },
  },
  domainGuide: {
    title: {
      bm: 'Firebase untuk Semuanya & Domain Dibeli di Vercel',
      en: 'Firebase for Everything & Your Vercel Domain',
    },
    subtitle: {
      bm: 'Sambungan domain tersuai & sijil SSL di Firebase adalah PERCUMA.',
      en: 'Connecting a custom domain & SSL on Firebase is FREE.',
    },
    steps: [
      {
        bm: '1. Buka Firebase Console → Hosting atau App Hosting → tekan "Add custom domain".',
        en: '1. Open Firebase Console → Hosting or App Hosting → click "Add custom domain".',
      },
      {
        bm: '2. Masukkan domain yang anda beli di Vercel, kemudian salin rekod TXT (pengesahan) dan A/AAAA yang diberikan Firebase.',
        en: '2. Enter your Vercel-purchased domain, then copy the TXT (verification) and A/AAAA records shown by Firebase.',
      },
      {
        bm: '3. Buka Vercel Dashboard → Domains → DNS Records, tampal rekod tersebut dan buang rekod A Vercel lama yang bercanggah pada domain akar.',
        en: '3. Open Vercel Dashboard → Domains → DNS Records, paste those records, and remove conflicting Vercel root A records.',
      },
      {
        bm: '4. Jika anda kekal hos Next.js di Vercel & guna Firebase untuk Auth/Firestore sahaja, cukup tambah domain anda dalam Firebase Authentication → Authorized Domains.',
        en: '4. If hosting Next.js on Vercel and using Firebase only for Auth/Firestore, just add your domain under Firebase Authentication → Authorized Domains.',
      },
    ],
    freeNote: {
      bm: 'Firebase turut beri URL percuma *.web.app / *.firebaseapp.com. Untuk trafik TikTok jangka panjang, guna domain sendiri jauh lebih dipercayai.',
      en: 'Firebase also gives free *.web.app / *.firebaseapp.com URLs. For TikTok traffic funnels, your own custom domain builds far more trust.',
    },
  },
} as const;

export function pick(pair: { bm: string; en: string } | undefined | null, lang: UiLang): string {
  if (!pair) return '';
  return lang === 'bm' ? pair.bm : pair.en;
}
