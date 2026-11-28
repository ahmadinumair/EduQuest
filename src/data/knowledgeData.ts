import type {
  BadgeDefinition,
  ClueCrystalDefinition,
  CosmeticItem,
  NpcDefinition,
  QuestDefinition,
  QuizQuestion,
  RegionInfo,
} from '../types/game';

export const REGIONS: RegionInfo[] = [
  {
    id: 'alun_alun',
    name: 'Alun-Alun Pengetahuan',
    subtitle: 'Pusat Pulau & Titik Pertemuan',
    subject: 'Orientasi & Kerja Sama',
    description:
      'Tempat petualang mendarat dan berkumpul. Di sini terdapat Tugu Kompas Pulau dan Pilar Kerja Sama Multipemain.',
    requiredKp: 0,
    center: { x: 0, z: 12 },
    radius: 28,
    accentColor: '#38bdf8',
  },
  {
    id: 'hutan_pengetahuan',
    name: 'Hutan Pengetahuan',
    subtitle: 'Wilayah Ilmu Pengetahuan Alam',
    subject: 'IPA · Ekosistem & Tata Surya',
    description:
      'Hutan pinus rindang dengan pos penjaga hutan, altar rantai makanan, dan model tata surya 3D yang berputar.',
    requiredKp: 0,
    center: { x: -48, z: 0 },
    radius: 30,
    accentColor: '#22c55e',
  },
  {
    id: 'kota_matematika',
    name: 'Kota Matematika',
    subtitle: 'Wilayah Angka & Geometri',
    subject: 'Matematika · Hitung & Pecahan',
    description:
      'Kota batu cerah dengan menara jam beroda gigi, pasar cerdas, jembatan timbangan pecahan, dan monumen bangun ruang.',
    requiredKp: 40,
    center: { x: 48, z: 0 },
    radius: 30,
    gatePos: { x: 24, z: 4, rotY: Math.PI / 2 },
    accentColor: '#f59e0b',
  },
  {
    id: 'desa_bahasa',
    name: 'Desa Bahasa',
    subtitle: 'Wilayah Sastra & Komunikasi',
    subject: 'Bahasa Indonesia & Inggris Dasar',
    description:
      'Desa pendopo Nusantara dengan papan susun kalimat, taman kosakata, dan pemandu percakapan dwibahasa.',
    requiredKp: 90,
    center: { x: -32, z: -55 },
    radius: 28,
    gatePos: { x: -19, z: -31, rotY: -Math.PI / 4 },
    accentColor: '#ec4899',
  },
  {
    id: 'museum_sejarah',
    name: 'Museum Sejarah',
    subtitle: 'Wilayah Sejarah & Budaya Nusantara',
    subject: 'IPS · Sejarah & Geografi Indonesia',
    description:
      'Kompleks museum megah dengan miniatur Candi, monumen proklamasi, serta pameran pahlawan dan budaya Indonesia.',
    requiredKp: 140,
    center: { x: 32, z: -55 },
    radius: 28,
    gatePos: { x: 19, z: -31, rotY: Math.PI / 4 },
    accentColor: '#a855f7',
  },
  {
    id: 'puncak_kebijaksanaan',
    name: 'Puncak Kebijaksanaan',
    subtitle: 'Menara Observatorium Pulau',
    subject: 'Tantangan Terpadu',
    description:
      'Puncak tertinggi Knowledge Island yang memadukan seluruh ilmu pengetahuan di pulau ini.',
    requiredKp: 180,
    center: { x: 0, z: -88 },
    radius: 24,
    gatePos: { x: 0, z: -66, rotY: 0 },
    accentColor: '#06b6d4',
  },
];

export const NPCS: NpcDefinition[] = [
  {
    id: 'npc_banyu',
    name: 'Pak Banyu',
    role: 'Penjaga Hutan Rimba',
    regionId: 'hutan_pengetahuan',
    position: { x: -42, z: 6 },
    rotY: Math.PI * 0.75,
    outfitColor: '#15803d',
    hat: 'penjaga_hutan',
    questId: 'quest_rantai_makanan',
    greeting:
      'Selamat datang, petualang! Hutan ini butuh bantuanmu untuk menyeimbangkan rantai makanan.',
  },
  {
    id: 'npc_sari',
    name: 'Pak Satria',
    role: 'Peneliti Alam & Astronomi',
    regionId: 'hutan_pengetahuan',
    position: { x: -55, z: -10 },
    rotY: Math.PI * 0.25,
    outfitColor: '#0d9488',
    hat: 'kacamata_ilmuwan',
    questId: 'quest_alam_surya',
    greeting:
      'Lihat model Tata Surya di sampingku! Mari pelajari planet dan tubuh manusia bersama.',
  },
  {
    id: 'npc_arya',
    name: 'Kak Arya',
    role: 'Arsitek Kota Matematika',
    regionId: 'kota_matematika',
    position: { x: 42, z: 6 },
    rotY: -Math.PI * 0.7,
    outfitColor: '#d97706',
    hat: 'kacamata_ilmuwan',
    questId: 'quest_pecahan_geometri',
    greeting:
      'Halo petualang! Menara jam dan timbangan pecahan kota kami butuh perhitungan tepat darimu.',
  },
  {
    id: 'npc_dewi',
    name: 'Pak Darma',
    role: 'Pedagang Pasar Cerdas',
    regionId: 'kota_matematika',
    position: { x: 54, z: -8 },
    rotY: -Math.PI * 0.3,
    outfitColor: '#b45309',
    hat: 'petualang',
    questId: 'quest_belanja_hitung',
    greeting:
      'Ayo berlatih berhitung cepat dengan contoh belanja buah dan kue di pasar kota!',
  },
  {
    id: 'npc_nara',
    name: 'Kak Bagas',
    role: 'Pustakawan Desa Bahasa',
    regionId: 'desa_bahasa',
    position: { x: -27, z: -48 },
    rotY: Math.PI * 0.8,
    outfitColor: '#be185d',
    hat: 'baret_seniman',
    questId: 'quest_kalimat_kosakata',
    greeting:
      'Selamat datang di Pendopo Bahasa! Mari merangkai kalimat yang baik dan memperkaya kosakata.',
  },
  {
    id: 'npc_budi',
    name: 'Mr. Budi',
    role: 'Pemandu Percakapan Global',
    regionId: 'desa_bahasa',
    position: { x: -38, z: -61 },
    rotY: Math.PI * 0.2,
    outfitColor: '#0369a1',
    hat: 'petualang',
    questId: 'quest_bahasa_inggris',
    greeting:
      'Good morning, explorer! Ayo berlatih percakapan Bahasa Inggris sehari-hari bersama.',
  },
  {
    id: 'npc_wira',
    name: 'Prof. Wira',
    role: 'Kurator Museum Sejarah',
    regionId: 'museum_sejarah',
    position: { x: 28, z: -48 },
    rotY: -Math.PI * 0.8,
    outfitColor: '#6d28d9',
    hat: 'mahkota_cendekia',
    questId: 'quest_sejarah_pahlawan',
    greeting:
      'Bangsa yang besar adalah bangsa yang menghargai sejarahnya. Mari jelajahi lorong waktu Nusantara!',
  },
  {
    id: 'npc_ratna',
    name: 'Pak Raka',
    role: 'Penjaga Budaya & Geografi',
    regionId: 'museum_sejarah',
    position: { x: 39, z: -61 },
    rotY: -Math.PI * 0.2,
    outfitColor: '#7e22ce',
    hat: 'baret_seniman',
    questId: 'quest_budaya_geografi',
    greeting:
      'Indonesia kaya akan budaya, tarian, dan ribuan pulau. Mari uji wawasanmu di sini!',
  },
  {
    id: 'npc_candra',
    name: 'Mahaguru Candra',
    role: 'Penjaga Menara Kebijaksanaan',
    regionId: 'puncak_kebijaksanaan',
    position: { x: 0, z: -84 },
    rotY: 0,
    outfitColor: '#0284c7',
    hat: 'mahkota_cendekia',
    questId: 'quest_puncak_pulau',
    greeting:
      'Selamat telah mendaki hingga Puncak Kebijaksanaan! Buktikan penguasaan ilmumu dari seluruh wilayah.',
  },
];

export const QUESTS: QuestDefinition[] = [
  {
    id: 'quest_rantai_makanan',
    regionId: 'hutan_pengetahuan',
    npcId: 'npc_banyu',
    npcName: 'Pak Banyu',
    npcRole: 'Penjaga Hutan Rimba',
    title: 'Menyeimbangkan Rantai Makanan Hutan',
    difficulty: 'Pemula',
    introDialogue:
      'Selamat datang, petualang! Bisakah kamu membantuku memahami rantai makanan di hutan ini agar ekosistem tetap lestari?',
    completionDialogue:
      'Luar biasa! Kamu sudah memahami bagaimana energi mengalir dari produsen hingga predator puncak di hutan ini.',
    xpReward: 120,
    kpReward: 30,
    badgeId: 'badge_penjaga_ekosistem',
    unlockHat: 'penjaga_hutan',
    steps: [
      {
        type: 'sequence',
        id: 'seq_rantai_makanan',
        prompt:
          'Susun urutan rantai makanan di padang rumput dan hutan dari produsen (penghasil makanan) hingga konsumen puncak:',
        hint: 'Mulailah dari tumbuhan hijau yang membuat makanan sendiri melalui fotosintesis.',
        items: [
          { id: 'elang', label: 'Elang', detail: 'Konsumen puncak (burung pemangsa)' },
          { id: 'rumput', label: 'Rumput', detail: 'Produsen (membuat makanan dari cahaya matahari)' },
          { id: 'ular', label: 'Ular', detail: 'Konsumen tingkat III (memakan katak)' },
          { id: 'belalang', label: 'Belalang', detail: 'Konsumen tingkat I (pemakan tumbuhan)' },
          { id: 'katak', label: 'Katak', detail: 'Konsumen tingkat II (memakan serangga)' },
        ],
        correctOrder: ['rumput', 'belalang', 'katak', 'ular', 'elang'],
        explanation:
          'Rumput sebagai produsen dimakan oleh belalang (herbivora), belalang dimakan katak, katak dimakan ular, dan ular dimakan elang sebagai konsumen puncak.',
        kpReward: 15,
      },
      {
        type: 'multiple_choice',
        id: 'mc_fotosintesis',
        prompt:
          'Tumbuhan di Hutan Pengetahuan membuat makanannya sendiri menggunakan cahaya matahari. Gas apa yang dilepaskan tumbuhan saat proses tersebut sehingga kita bisa bernapas?',
        hint: 'Manusia dan hewan sangat membutuhkan gas ini untuk bernapas setiap hari.',
        options: ['Karbon dioksida', 'Oksigen', 'Nitrogen', 'Uap air saja'],
        correctIndex: 1,
        explanation:
          'Saat berfotosintesis, tumbuhan menyerap karbon dioksida dan air dengan bantuan cahaya matahari, lalu menghasilkan glukosa serta melepaskan gas Oksigen ke udara.',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_alam_surya',
    regionId: 'hutan_pengetahuan',
    npcId: 'npc_sari',
    npcName: 'Pak Satria',
    npcRole: 'Peneliti Alam & Astronomi',
    title: 'Rahasia Tata Surya & Tubuh Manusia',
    difficulty: 'Menengah',
    introDialogue:
      'Coba perhatikan model Tata Surya di dekat pos peneliti! Mari kita pelajari planet tetangga Bumi sekaligus bagian tubuh kita sendiri.',
    completionDialogue:
      'Hebat! Pemahamanmu tentang planet dan organ tubuh manusia sudah sangat baik. Gerbang Kota Matematika kini semakin dekat!',
    xpReward: 140,
    kpReward: 30,
    unlockOutfit: 'hijau_rimba',
    steps: [
      {
        type: 'multiple_choice',
        id: 'mc_mars',
        prompt: 'Planet apakah yang dikenal sebagai Planet Merah di Tata Surya kita?',
        hint: 'Warnanya kemerahan seperti karat besi dan letaknya tepat setelah orbit Bumi.',
        options: ['Venus', 'Mars', 'Jupiter', 'Saturnus'],
        correctIndex: 1,
        explanation:
          'Mars disebut Planet Merah karena permukaannya mengandung banyak debu yang kaya akan zat besi oksida (seperti karat) sehingga tampak kemerahan.',
        kpReward: 10,
      },
      {
        type: 'multiple_choice',
        id: 'mc_jantung',
        prompt:
          'Saat kamu berlari menjelajahi hutan, detak dadamu terasa lebih cepat. Organ tubuh manusia manakah yang bertugas memompa darah ke seluruh tubuh?',
        hint: 'Organ ini terletak di rongga dada sebelah kiri dan berdetak terus-menerus.',
        options: ['Paru-paru', 'Lambung', 'Jantung', 'Ginjal'],
        correctIndex: 2,
        explanation:
          'Jantung bertugas memompa darah berisi oksigen dan sari makanan ke seluruh tubuh. Saat kita berlari, otot butuh lebih banyak oksigen sehingga jantung memompa lebih cepat.',
        kpReward: 10,
      },
      {
        type: 'multiple_choice',
        id: 'mc_metamorfosis',
        prompt:
          'Di dekat kolam hutan ada kupu-kupu cantik. Urutan daur hidup kupu-kupu yang benar adalah...',
        hint: 'Sebelum menjadi kupu-kupu yang bisa terbang, ulat akan berdiam diri di dalam kepompong.',
        options: [
          'Telur → Kepompong → Ulat → Kupu-kupu',
          'Telur → Ulat → Kepompong → Kupu-kupu',
          'Ulat → Telur → Kupu-kupu → Kepompong',
          'Telur → Berudu → Katak → Kupu-kupu',
        ],
        correctIndex: 1,
        explanation:
          'Kupu-kupu mengalami metamorfosis sempurna dengan urutan: Telur menetas menjadi Ulat (larva), lalu menjadi Kepompong (pupa), dan akhirnya keluar menjadi Kupu-kupu dewasa.',
        kpReward: 10,
      },
    ],
  },
  {
    id: 'quest_pecahan_geometri',
    regionId: 'kota_matematika',
    npcId: 'npc_arya',
    npcName: 'Kak Arya',
    npcRole: 'Arsitek Kota Matematika',
    title: 'Menyeimbangkan Timbangan Pecahan & Geometri',
    difficulty: 'Pemula',
    introDialogue:
      'Selamat datang di Kota Matematika! Aku sedang merancang taman kota dan jembatan batu, tapi butuh bantuanmu menyeimbangkan pecahan dan mengukur bidang.',
    completionDialogue:
      'Perhitunganmu tepat sekali! Timbangan pecahan kembali seimbang dan pembangunan taman berjalan lancar.',
    xpReward: 150,
    kpReward: 35,
    badgeId: 'badge_ahli_hitung',
    unlockHat: 'kacamata_ilmuwan',
    steps: [
      {
        type: 'fraction_balance',
        id: 'frac_balance_1',
        prompt:
          'Seimbangkan Timbangan Pecahan! Pilih balok-balok pecahan di bawah sehingga jumlah totalnya tepat sama dengan 1 utuh (4/4):',
        hint: 'Ingat bahwa 1/2 sama dengan 2/4. Kamu bisa menggabungkan 1/2 dengan dua potong 1/4!',
        targetNumerator: 4,
        targetDenominator: 4,
        availableBlocks: [
          { id: 'b_half', label: '1/2', value: 0.5 },
          { id: 'b_quarter1', label: '1/4', value: 0.25 },
          { id: 'b_quarter2', label: '1/4', value: 0.25 },
          { id: 'b_third', label: '1/3', value: 1 / 3 },
          { id: 'b_eighth', label: '1/8', value: 0.125 },
        ],
        explanation:
          '1/2 + 1/4 + 1/4 = 2/4 + 1/4 + 1/4 = 4/4 = 1 utuh! Seperti memotong 1 loyang martabak menjadi 4 bagian sama besar.',
        kpReward: 15,
      },
      {
        type: 'multiple_choice',
        id: 'mc_luas_taman',
        prompt:
          'Taman Kota Matematika berbentuk persegi panjang dengan panjang 8 meter dan lebar 5 meter. Berapakah luas taman tersebut?',
        hint: 'Luas persegi panjang dihitung dengan mengalikan panjang × lebar.',
        options: ['13 meter persegi', '26 meter persegi', '40 meter persegi', '45 meter persegi'],
        correctIndex: 2,
        explanation:
          'Rumus luas persegi panjang = panjang × lebar = 8 m × 5 m = 40 meter persegi. Sedangkan 26 m adalah kelilingnya (2 × (8 + 5)).',
        kpReward: 10,
      },
      {
        type: 'multiple_choice',
        id: 'mc_kubus',
        prompt:
          'Lihat monumen kubus di alun-alun kota! Jika berbentuk kubus sempurna seperti dadu, ada berapa banyak sisi datar yang dimiliki kubus?',
        hint: 'Bayangkan sebuah dadu atau kotak kado persegi: ada alas, tutup, depan, belakang, kiri, dan kanan.',
        options: ['4 sisi', '6 sisi', '8 sisi', '12 sisi'],
        correctIndex: 1,
        explanation:
          'Kubus memiliki 6 sisi berbentuk persegi yang sama besar (atas, bawah, depan, belakang, kiri, kanan), 8 titik sudut, dan 12 rusuk.',
        kpReward: 10,
      },
    ],
  },
  {
    id: 'quest_belanja_hitung',
    regionId: 'kota_matematika',
    npcId: 'npc_dewi',
    npcName: 'Pak Darma',
    npcRole: 'Pedagang Pasar Cerdas',
    title: 'Tantangan Berhitung di Pasar Kota',
    difficulty: 'Menengah',
    introDialogue:
      'Di pasar ini banyak siswa belajar berhitung dari kegiatan sehari-hari. Yuk bantu aku menghitung pesanan buah dan pembagian kotak kue!',
    completionDialogue:
      'Cerdas sekali! Dengan matematika, transaksi sehari-hari menjadi cepat, adil, dan bebas keliru.',
    xpReward: 150,
    kpReward: 30,
    unlockOutfit: 'emas_surya',
    steps: [
      {
        type: 'multiple_choice',
        id: 'mc_pasar_apel',
        prompt:
          'Rani membeli 4 kantong jeruk. Setiap kantong berisi 6 buah jeruk. Jika Rani memberikan 5 buah jeruk kepada adiknya, berapa sisa jeruk Rani sekarang?',
        hint: 'Hitung dulu total jeruk dengan perkalian (4 × 6), lalu kurangi 5.',
        options: ['15 buah', '19 buah', '24 buah', '29 buah'],
        correctIndex: 1,
        explanation:
          'Total jeruk mula-mula = 4 × 6 = 24 buah. Setelah diberikan 5 buah kepada adiknya, sisanya = 24 - 5 = 19 buah jeruk.',
        kpReward: 15,
      },
      {
        type: 'multiple_choice',
        id: 'mc_bagi_kue',
        prompt:
          'Ada 36 potong kue bolu yang akan dibagikan sama rata ke dalam 4 kotak untuk teman-teman sekelas. Berapa isi kue di setiap kotak?',
        hint: 'Gunakan operasi pembagian: 36 dibagi 4.',
        options: ['8 potong', '9 potong', '10 potong', '12 potong'],
        correctIndex: 1,
        explanation:
          '36 ÷ 4 = 9 potong kue per kotak. Kita bisa memeriksanya dengan perkalian balik: 4 × 9 = 36.',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_kalimat_kosakata',
    regionId: 'desa_bahasa',
    npcId: 'npc_nara',
    npcName: 'Kak Bagas',
    npcRole: 'Pustakawan Desa Bahasa',
    title: 'Merangkai Kalimat & Makna Kata',
    difficulty: 'Pemula',
    introDialogue:
      'Selamat datang di Desa Bahasa! Kata-kata yang tersusun rapi bisa menyampaikan ide dengan jelas. Bantu aku menyusun kalimat di Papan Sastra ini!',
    completionDialogue:
      'Susunan kalimatmu indah dan tepat! Teruslah membaca agar kosakatamu semakin luas.',
    xpReward: 150,
    kpReward: 30,
    badgeId: 'badge_duta_bahasa',
    unlockHat: 'baret_seniman',
    steps: [
      {
        type: 'sentence_builder',
        id: 'sb_kalimat_1',
        prompt: 'Susun kata-kata berikut menjadi kalimat Bahasa Indonesia yang benar (Subjek - Predikat - Objek - Keterangan):',
        hint: 'Mulai dengan subjek pelaku ("Siswa"), diikuti kegiatan ("membaca"), objek ("buku"), dan tempatnya.',
        words: ['perpustakaan', 'di', 'membaca', 'Siswa', 'cerita', 'buku'],
        correctSentence: 'Siswa membaca buku cerita di perpustakaan',
        explanation:
          'Pola kalimat efektif adalah Subjek (Siswa) + Predikat (membaca) + Objek (buku cerita) + Keterangan tempat (di perpustakaan).',
        kpReward: 15,
      },
      {
        type: 'multiple_choice',
        id: 'mc_antonim',
        prompt:
          'Dalam kalimat "Jalan menuju puncak gunung terasa terjal, tetapi pemandangan di atas sangat indah", apakah lawan kata (antonim) dari kata "indah"?',
        hint: 'Lawan kata dari sesuatu yang sedap dipandang.',
        options: ['Cantik', 'Buruk', 'Tinggi', 'Luas'],
        correctIndex: 1,
        explanation:
          'Antonim adalah kata yang maknanya berlawanan. Lawan kata "indah" adalah "buruk" atau "jelek", sedangkan "cantik" adalah persamaan katanya (sinonim).',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_bahasa_inggris',
    regionId: 'desa_bahasa',
    npcId: 'npc_budi',
    npcName: 'Mr. Budi',
    npcRole: 'Pemandu Percakapan Global',
    title: 'Percakapan Bahasa Inggris Sehari-hari',
    difficulty: 'Menengah',
    introDialogue:
      'Hello! Bahasa Inggris membantu kita berteman dengan siapa saja di dunia. Yuk berlatih menyapa dan mengenal kosakata benda sekitar!',
    completionDialogue:
      'Excellent! Kamu sudah percaya diri menggunakan ungkapan sopan dalam Bahasa Inggris.',
    xpReward: 150,
    kpReward: 30,
    unlockOutfit: 'merah_nusantara',
    steps: [
      {
        type: 'multiple_choice',
        id: 'mc_eng_greet',
        prompt:
          'Jika temanmu menyapamu di pagi hari dengan berkata "Good morning! How are you?", jawaban yang paling tepat dan sopan adalah...',
        hint: 'Balas sapaan pagi dan kabarkan bahwa keadaanmu baik.',
        options: [
          'Good night, see you!',
          "Good morning! I am fine, thank you.",
          'My name is book.',
          'Happy birthday to you.',
        ],
        correctIndex: 1,
        explanation:
          '"Good morning! I am fine, thank you." artinya "Selamat pagi! Kabarku baik, terima kasih." Ini adalah balasan sopan untuk menanyakan kabar.',
        kpReward: 15,
      },
      {
        type: 'sentence_builder',
        id: 'sb_eng_1',
        prompt: 'Susun kata Bahasa Inggris ini menjadi kalimat yang berarti "Saya suka belajar sains":',
        hint: 'Dalam Bahasa Inggris, urutannya: Saya (I) + suka (like) + belajar (studying) + sains (science).',
        words: ['science', 'like', 'I', 'studying'],
        correctSentence: 'I like studying science',
        explanation:
          '"I like studying science" berarti "Saya suka belajar sains". Kata kerja setelah "like" sering memakai akhiran -ing atau "to study".',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_sejarah_pahlawan',
    regionId: 'museum_sejarah',
    npcId: 'npc_wira',
    npcName: 'Prof. Wira',
    npcRole: 'Kurator Museum Sejarah',
    title: 'Jejak Pahlawan & Peristiwa Bersejarah',
    difficulty: 'Menengah',
    introDialogue:
      'Selamat datang di Museum Sejarah! Di ruangan ini tersimpan kisah perjuangan para pahlawan dan tonggak persatuan bangsa Indonesia.',
    completionDialogue:
      'Mengagumkan! Memahami sejarah membuat kita semakin menghargai kemerdekaan dan persatuan hari ini.',
    xpReward: 180,
    kpReward: 35,
    badgeId: 'badge_penjaga_sejarah',
    unlockHat: 'mahkota_cendekia',
    steps: [
      {
        type: 'sequence',
        id: 'seq_sejarah',
        prompt:
          'Urutkan peristiwa bersejarah penting Indonesia berikut ini dari yang paling awal terjadi hingga yang paling baru:',
        hint: 'Persatuan pemuda terjadi tahun 1928, kemerdekaan tahun 1945, dan konferensi internasional di Bandung tahun 1955.',
        items: [
          { id: 'kaa', label: 'Konferensi Asia Afrika (1955)', detail: 'Pertemuan negara Asia-Afrika di Bandung' },
          { id: 'sumpah', label: 'Sumpah Pemuda (1928)', detail: 'Ikrar satu tanah air, satu bangsa, satu bahasa' },
          { id: 'proklamasi', label: 'Proklamasi Kemerdekaan (1945)', detail: '17 Agustus 1945 oleh Soekarno-Hatta' },
        ],
        correctOrder: ['sumpah', 'proklamasi', 'kaa'],
        explanation:
          'Urutan kronologisnya: Sumpah Pemuda (28 Oktober 1928), Proklamasi Kemerdekaan RI (17 Agustus 1945), lalu Konferensi Asia Afrika di Bandung (April 1955).',
        kpReward: 20,
      },
      {
        type: 'multiple_choice',
        id: 'mc_ki_hajar',
        prompt:
          'Pahlawan nasional manakah yang dijuluki Bapak Pendidikan Nasional Indonesia dan mendirikan Perguruan Taman Siswa?',
        hint: 'Hari lahirnya pada 2 Mei diperingati sebagai Hari Pendidikan Nasional.',
        options: [
          'Pangeran Diponegoro',
          'Ki Hajar Dewantara',
          'Cut Nyak Dien',
          'Jenderal Sudirman',
        ],
        correctIndex: 1,
        explanation:
          'Ki Hajar Dewantara adalah tokoh pendidikan Indonesia yang terkenal dengan semboyan "Ing Ngarsa Sung Tulada, Ing Madya Mangun Karsa, Tut Wuri Handayani".',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_budaya_geografi',
    regionId: 'museum_sejarah',
    npcId: 'npc_ratna',
    npcName: 'Pak Raka',
    npcRole: 'Penjaga Budaya & Geografi',
    title: 'Ragam Budaya & Geografi Nusantara',
    difficulty: 'Menengah',
    introDialogue:
      'Lihat bola dunia dan miniatur Candi di pelataran museum! Ayo uji pengetahuanmu tentang kekayaan budaya dan letak geografis Indonesia.',
    completionDialogue:
      'Sempurna! Kamu benar-benar mengenal keindahan budaya dan geografi tanah air kita.',
    xpReward: 160,
    kpReward: 30,
    unlockOutfit: 'ungu_galaksi',
    steps: [
      {
        type: 'multiple_choice',
        id: 'mc_borobudur',
        prompt:
          'Candi Buddha terbesar di dunia yang dibangun pada masa Dinasti Syailendra terletak di Provinsi Jawa Tengah. Nama candi tersebut adalah...',
        hint: 'Miniaturnya ada di halaman museum ini dan terletak di Kabupaten Magelang.',
        options: ['Candi Prambanan', 'Candi Borobudur', 'Candi Muara Takus', 'Candi Penataran'],
        correctIndex: 1,
        explanation:
          'Candi Borobudur di Magelang, Jawa Tengah adalah candi Buddha terbesar di dunia dan termasuk Situs Warisan Dunia UNESCO.',
        kpReward: 15,
      },
      {
        type: 'multiple_choice',
        id: 'mc_khatulistiwa',
        prompt:
          'Indonesia beriklim tropis dan hanya memiliki dua musim utama (hujan dan kemarau) karena wilayahnya dilalui oleh garis khayal bumi yang disebut...',
        hint: 'Kota Pontianak di Kalimantan Barat terkenal memiliki tugu untuk garis ini.',
        options: ['Garis Kutub', 'Garis Khatulistiwa (Ekuator)', 'Garis Bujur Timur', 'Garis Lintang Selatan'],
        correctIndex: 1,
        explanation:
          'Garis Khatulistiwa (0° lintang) membelah bumi menjadi belahan utara dan selatan, membuat wilayah Indonesia menerima sinar matahari sepanjang tahun.',
        kpReward: 15,
      },
    ],
  },
  {
    id: 'quest_puncak_pulau',
    regionId: 'puncak_kebijaksanaan',
    npcId: 'npc_candra',
    npcName: 'Mahaguru Candra',
    npcRole: 'Penjaga Menara Kebijaksanaan',
    title: 'Ujian Terpadu Puncak Kebijaksanaan',
    difficulty: 'Mahir',
    introDialogue:
      'Dari puncak ini kamu dapat memandang seluruh Knowledge Island. Mari uji bagaimana sains, matematika, bahasa, dan sejarah saling terhubung!',
    completionDialogue:
      'Selamat! Kamu telah membuktikan diri sebagai Penjelajah Cendekia sejati di Knowledge Island!',
    xpReward: 250,
    kpReward: 50,
    badgeId: 'badge_cendekia_pulau',
    steps: [
      {
        type: 'multiple_choice',
        id: 'mc_puncak_1',
        prompt:
          'Seorang petani menanam padi di sawah seluas 120 meter persegi. Jika separuh (1/2) sawah dipanen hari ini, lalu sisanya dipanen besok, berapa luas sawah yang dipanen besok?',
        hint: 'Separuh atau 1/2 berarti membagi luas total menjadi 2 bagian yang sama.',
        options: ['40 meter persegi', '60 meter persegi', '80 meter persegi', '100 meter persegi'],
        correctIndex: 1,
        explanation:
          '1/2 × 120 = 60 meter persegi dipanen hari ini, sehingga sisanya yang dipanen besok juga 120 - 60 = 60 meter persegi.',
        kpReward: 25,
      },
      {
        type: 'multiple_choice',
        id: 'mc_puncak_2',
        prompt:
          'Mengapa kita harus menjaga hutan mangrove di pesisir pantai pulau? Apa manfaat utamanya bagi lingkungan dan manusia?',
        hint: 'Akar bakau yang rapat menahan ombak laut dan menjadi rumah bagi ikan kecil serta kepiting.',
        options: [
          'Membuat air laut menjadi tawar',
          'Mencegah pengikisan pantai (abrasi) dan menjadi habitat biota laut',
          'Menghilangkan semua angin di pantai',
          'Mengubah pasir menjadi batu bara',
        ],
        correctIndex: 1,
        explanation:
          'Hutan mangrove melindungi garis pantai dari abrasi ombak, menyerap karbon dioksida, dan menyediakan tempat berlindung bagi ikan serta kepiting muda.',
        kpReward: 25,
      },
    ],
  },
];

export const CLUE_CRYSTALS: ClueCrystalDefinition[] = [
  {
    id: 'clue_kompas',
    regionId: 'alun_alun',
    title: 'Prasasti Kedatangan',
    category: 'Orientasi Pulau',
    position: { x: 0, z: 24 },
    fact: 'Setiap wilayah di Knowledge Island terhubung oleh jalan batu. Kumpulkan Knowledge Points (KP) dari misi dan kristal ilmu untuk membuka gerbang wilayah baru!',
    kpReward: 10,
    xpReward: 30,
  },
  {
    id: 'clue_hutan_1',
    regionId: 'hutan_pengetahuan',
    title: 'Kristal Ekosistem',
    category: 'IPA · Ekosistem',
    position: { x: -38, z: -12 },
    fact: 'Dalam ekosistem, komponen biotik adalah makhluk hidup (tumbuhan, hewan, jamur), sedangkan komponen abiotik adalah benda tak hidup (air, tanah, cahaya matahari, udara).',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_hutan_2',
    regionId: 'hutan_pengetahuan',
    title: 'Prasasti Tata Surya',
    category: 'IPA · Astronomi',
    position: { x: -60, z: 4 },
    fact: 'Urutan 8 planet dari yang terdekat dengan Matahari: Merkurius, Venus, Bumi, Mars, Jupiter, Saturnus, Uranus, dan Neptunus.',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_math_1',
    regionId: 'kota_matematika',
    title: 'Kristal Geometri',
    category: 'Matematika · Bangun Datar',
    position: { x: 40, z: -11 },
    fact: 'Segitiga memiliki jumlah ketiga sudut yang selalu sama dengan 180 derajat, sedangkan persegi dan persegi panjang memiliki 4 sudut siku-siku (90 derajat).',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_math_2',
    regionId: 'kota_matematika',
    title: 'Prasasti Satuan Ukur',
    category: 'Matematika · Pengukuran',
    position: { x: 58, z: 6 },
    fact: 'Dalam pengukuran panjang sehari-hari: 1 kilometer = 1.000 meter, dan 1 meter = 100 sentimeter. Sedangkan 1 kilogram = 1.000 gram.',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_bahasa_1',
    regionId: 'desa_bahasa',
    title: 'Kristal Kata Baku',
    category: 'Bahasa Indonesia',
    position: { x: -23, z: -62 },
    fact: 'Contoh kata baku yang sering keliru: "apotek" (bukan apotik), "praktik" (bukan praktek), "nasihat" (bukan nasehat), dan "aktivitas" (bukan aktifitas).',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_bahasa_2',
    regionId: 'desa_bahasa',
    title: 'Prasasti Kosakata Inggris',
    category: 'Bahasa Inggris Dasar',
    position: { x: -42, z: -47 },
    fact: 'Kata tanya penting dalam Bahasa Inggris: What (Apa), Who (Siapa), Where (Di mana), When (Kapan), Why (Mengapa), dan How (Bagaimana).',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_sejarah_1',
    regionId: 'museum_sejarah',
    title: 'Kristal Bhinneka Tunggal Ika',
    category: 'Kebudayaan Indonesia',
    position: { x: 23, z: -62 },
    fact: 'Semboyan "Bhinneka Tunggal Ika" berasal dari Kitab Sutasoma karya Mpu Tantular, yang berarti "Berbeda-beda tetapi tetap satu jua".',
    kpReward: 10,
    xpReward: 35,
  },
  {
    id: 'clue_sejarah_2',
    regionId: 'museum_sejarah',
    title: 'Prasasti Garuda Pancasila',
    category: 'Sejarah & Dasar Negara',
    position: { x: 42, z: -47 },
    fact: 'Jumlah bulu pada Garuda Pancasila melambangkan hari kemerdekaan: 17 helai pada sayap, 8 helai pada ekor, 19 pada pangkal ekor, dan 45 pada leher (17-8-1945).',
    kpReward: 10,
    xpReward: 35,
  },
];

export const BADGES: BadgeDefinition[] = [
  {
    id: 'badge_penjaga_ekosistem',
    name: 'Penjaga Ekosistem',
    description: 'Menyelesaikan misi rantai makanan di Hutan Pengetahuan.',
    regionId: 'hutan_pengetahuan',
  },
  {
    id: 'badge_ahli_hitung',
    name: 'Ahli Hitung & Pecahan',
    description: 'Menyeimbangkan timbangan pecahan dan geometri di Kota Matematika.',
    regionId: 'kota_matematika',
  },
  {
    id: 'badge_duta_bahasa',
    name: 'Duta Bahasa',
    description: 'Merangkai kalimat efektif dan kosakata di Desa Bahasa.',
    regionId: 'desa_bahasa',
  },
  {
    id: 'badge_penjaga_sejarah',
    name: 'Penjaga Sejarah',
    description: 'Menuntaskan lorong waktu peristiwa dan pahlawan di Museum Sejarah.',
    regionId: 'museum_sejarah',
  },
  {
    id: 'badge_cendekia_pulau',
    name: 'Cendekia Pulau',
    description: 'Menaklukkan ujian terpadu di Puncak Kebijaksanaan.',
    regionId: 'puncak_kebijaksanaan',
  },
  {
    id: 'badge_kolaborator',
    name: 'Mitra Kolaborasi',
    description: 'Menyelesaikan misi kerja sama multipemain bersama teman.',
    regionId: 'alun_alun',
  },
];

export const COSMETICS: CosmeticItem[] = [
  {
    id: 'petualang',
    category: 'hat',
    name: 'Topi Petualang',
    description: 'Topi kanvas tangguh bawaan penjelajah Knowledge Island.',
    unlockRequirement: 'Tersedia sejak awal',
  },
  {
    id: 'penjaga_hutan',
    category: 'hat',
    name: 'Topi Penjaga Hutan',
    description: 'Topi rimba berhias daun dari Pak Banyu.',
    unlockRequirement: 'Selesaikan Misi Rantai Makanan',
  },
  {
    id: 'kacamata_ilmuwan',
    category: 'hat',
    name: 'Kacamata Ilmuwan',
    description: 'Lensa presisi untuk pengamat matematika dan sains.',
    unlockRequirement: 'Selesaikan Misi Pecahan & Geometri',
  },
  {
    id: 'baret_seniman',
    category: 'hat',
    name: 'Baret Pujangga',
    description: 'Baret klasik para penulis dan perangkai kata.',
    unlockRequirement: 'Selesaikan Misi Kalimat & Kosakata',
  },
  {
    id: 'mahkota_cendekia',
    category: 'hat',
    name: 'Mahkota Cendekia',
    description: 'Mahkota emas kehormatan dari Museum Sejarah.',
    unlockRequirement: 'Selesaikan Misi Sejarah & Pahlawan',
  },
  {
    id: 'biru_samudra',
    category: 'outfit',
    name: 'Rompi Biru Samudra',
    description: 'Seragam petualang biru cerah.',
    colorHex: '#2563eb',
    unlockRequirement: 'Tersedia sejak awal',
  },
  {
    id: 'hijau_rimba',
    category: 'outfit',
    name: 'Rompi Hijau Rimba',
    description: 'Terinspirasi dari dedaunan Hutan Pengetahuan.',
    colorHex: '#16a34a',
    unlockRequirement: 'Selesaikan Misi Tata Surya & Tubuh Manusia',
  },
  {
    id: 'emas_surya',
    category: 'outfit',
    name: 'Rompi Emas Surya',
    description: 'Warna hangat dari menara jam Kota Matematika.',
    colorHex: '#d97706',
    unlockRequirement: 'Selesaikan Misi Pasar Cerdas',
  },
  {
    id: 'merah_nusantara',
    category: 'outfit',
    name: 'Rompi Merah Nusantara',
    description: 'Semangat berani dari Desa Bahasa.',
    colorHex: '#dc2626',
    unlockRequirement: 'Selesaikan Misi Bahasa Inggris',
  },
  {
    id: 'ungu_galaksi',
    category: 'outfit',
    name: 'Rompi Ungu Kebijaksanaan',
    description: 'Jubah kehormatan penjaga budaya Nusantara.',
    colorHex: '#7c3aed',
    unlockRequirement: 'Selesaikan Misi Budaya & Geografi',
  },
];

export const MULTIPLAYER_QUIZ_DECK: QuizQuestion[] = [
  {
    id: 'mq_1',
    category: 'IPA · Tata Surya',
    prompt: 'Planet terbesar di dalam Tata Surya kita adalah...',
    options: ['Bumi', 'Saturnus', 'Jupiter', 'Neptunus'],
    correctIndex: 2,
    explanation: 'Jupiter adalah planet terbesar di Tata Surya dengan diameter lebih dari 11 kali diameter Bumi.',
  },
  {
    id: 'mq_2',
    category: 'Matematika · Hitung Cepat',
    prompt: 'Berapakah hasil dari 12 × 5 + 15?',
    options: ['65', '75', '85', '90'],
    correctIndex: 1,
    explanation: 'Kerjakan perkalian lebih dulu: 12 × 5 = 60, lalu ditambah 15 menjadi 75.',
  },
  {
    id: 'mq_3',
    category: 'Bahasa · Kosakata',
    prompt: 'Arti kata "library" dalam Bahasa Indonesia adalah...',
    options: ['Laboratorium', 'Perpustakaan', 'Kantin sekolah', 'Taman bermain'],
    correctIndex: 1,
    explanation: '"Library" berarti perpustakaan, tempat siswa meminjam dan membaca buku.',
  },
  {
    id: 'mq_4',
    category: 'Sejarah · Nusantara',
    prompt: 'Tanggal berapakah Sumpah Pemuda diikrarkan?',
    options: ['17 Agustus 1945', '28 Oktober 1928', '10 November 1945', '20 Mei 1908'],
    correctIndex: 1,
    explanation: 'Sumpah Pemuda diikrarkan pada Kongres Pemuda II tanggal 28 Oktober 1928.',
  },
  {
    id: 'mq_5',
    category: 'IPA · Makhluk Hidup',
    prompt: 'Hewan pemakan tumbuhan saja disebut...',
    options: ['Karnivora', 'Omnivora', 'Herbivora', 'Insektivora'],
    correctIndex: 2,
    explanation: 'Herbivora adalah hewan pemakan tumbuhan seperti sapi, kambing, kelinci, dan belalang.',
  },
  {
    id: 'mq_6',
    category: 'Matematika · Pecahan',
    prompt: 'Manakah pecahan yang nilainya paling besar?',
    options: ['1/4', '1/2', '1/8', '1/6'],
    correctIndex: 1,
    explanation: 'Jika pembilangnya sama (1), semakin kecil penyebutnya maka bagiannya semakin besar. 1/2 adalah setengah bagian utuh.',
  },
];

export function getKnowledgeRank(kp: number): string {
  if (kp >= 220) return 'Mahaguru Pulau';
  if (kp >= 150) return 'Cendekia Utama';
  if (kp >= 90) return 'Peneliti Muda';
  if (kp >= 40) return 'Penjelajah Cerdas';
  return 'Petualang Pemula';
}

export function getLevelFromXp(xp: number): { level: number; currentXp: number; nextLevelXp: number } {
  let level = 1;
  let remaining = xp;
  let threshold = 100;
  while (remaining >= threshold) {
    remaining -= threshold;
    level += 1;
    threshold = 100 + (level - 1) * 50;
  }
  return { level, currentXp: remaining, nextLevelXp: threshold };
}
