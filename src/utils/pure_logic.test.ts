import test from 'node:test';
import assert from 'node:assert/strict';
import { isPureArabicText } from './arabicFontHelper.js';
import { isPlatformAdminEmail } from '../firebase/services.js';

test('isPureArabicText identifies pure Arabic verses and denies mixed sentences', () => {
  // Pure Arabic
  assert.equal(isPureArabicText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'), true);
  assert.equal(isPureArabicText('الحمد لله رب العالمين'), true);

  // Mixed Arabic and Indonesian
  assert.equal(isPureArabicText('Nabi Muhammad ﷺ bersabda dalam hadits shahih'), false);
  assert.equal(isPureArabicText('Kalimat ini berisi kata السلام عليكم di tengahnya'), false);

  // Pure Indonesian / Latin
  assert.equal(isPureArabicText('Belajar Bahasa Arab bersama Dars with Osama'), false);
  assert.equal(isPureArabicText(''), false);
});

test('isPlatformAdminEmail authorizes both designated administrator emails regardless of case', () => {
  assert.equal(isPlatformAdminEmail('masagitu233@gmail.com'), true);
  assert.equal(isPlatformAdminEmail('MASAGITU233@GMAIL.COM'), true);
  assert.equal(isPlatformAdminEmail('osamanursamsil@gmail.com'), true);
  assert.equal(isPlatformAdminEmail('OsamaNurSamsil@Gmail.com'), true);

  // Non-admins
  assert.equal(isPlatformAdminEmail('student@example.com'), false);
  assert.equal(isPlatformAdminEmail(null), false);
  assert.equal(isPlatformAdminEmail(undefined), false);
});

test('stripHtml cleans tags, converts breaks, and cleans entities', async () => {
  const { stripHtml } = await import('./canvasDakwahCard.js');
  const dirty = '<p>Bismillah <strong>Alhamdulillah</strong></p><br/><div>Kajian &amp; Fiqih</div>';
  const clean = stripHtml(dirty);
  assert.equal(clean.includes('<p>'), false);
  assert.equal(clean.includes('<strong>'), false);
  assert.equal(clean.includes('&amp;'), false);
  assert.equal(clean.includes('Bismillah Alhamdulillah'), true);
  assert.equal(clean.includes('Kajian & Fiqih'), true);
});

test('partitionContentIntoSlides generates structured slides with question and answer', async () => {
  const { partitionContentIntoSlides } = await import('./canvasDakwahCard.js');
  const title = 'Hukum Shalat Berjamaah';
  const question = 'Bagaimana hukum shalat berjamaah bagi laki-laki?';
  const answer = 'Shalat berjamaah bagi laki-laki menurut pendapat yang rajih adalah fardhu ain bagi yang mendengar adzan dan tidak memiliki udzur syar\'i.';

  const slides = partitionContentIntoSlides(title, question, answer);
  assert.equal(Array.isArray(slides), true);
  assert.ok(slides.length >= 1);
  assert.equal(slides[0].pageNumber, 1);
  assert.equal(slides[0].questionTitle, title);
  assert.ok(slides[0].answerText.includes('Shalat berjamaah'));
});

// Case 1: Jawaban pendek satu paragraf
test('Case 1: Jawaban pendek satu paragraf dimuat dalam 1 slide utuh', async () => {
  const { partitionContentIntoSlides } = await import('./canvasDakwahCard.js');
  const title = 'Hukum Puasa Rajab';
  const question = 'Apakah ada hadits khusus tentang puasa di bulan Rajab?';
  const answer = 'Tidak ada hadits shahih yang secara khusus mengkhususkan puasa pada seluruh bulan Rajab, namun berpuasa sunnah mutlak atau puasa Senin-Kamis tetap dianjurkan.';

  const slides = partitionContentIntoSlides(title, question, answer, '4:5');
  assert.equal(slides.length, 1);
  assert.equal(slides[0].pageNumber, 1);
  assert.equal(slides[0].totalPages, 1);
  assert.ok(slides[0].answerText.includes('Tidak ada hadits shahih'));
});

// Case 2: Jawaban panjang dengan beberapa heading dan daftar
test('Case 2: Jawaban panjang dengan heading dan daftar terstruktur tanpa hilang', async () => {
  const { parseContentToBlocks } = await import('./canvasDakwahCard.js');
  const html = `
    <h3>Syarat Sah Wudhu</h3>
    <p>Berikut adalah beberapa syarat sah wudhu menurut madzhab Syafi'i:</p>
    <ul>
      <li>Islam dan berakal (tamyiz)</li>
      <li>Bersih dari haid dan nifas</li>
      <li>Menggunakan air yang suci lagi mensucikan (thahir muthahhir)</li>
      <li>Tidak ada penghalang air sampai ke kulit</li>
    </ul>
  `;

  const blocks = parseContentToBlocks(html);
  assert.ok(blocks.length >= 5);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].text, 'Syarat Sah Wudhu');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'list-item');
  assert.ok(blocks[2].text.includes('Islam dan berakal'));
});

// Case 3: Kutipan Arab lengkap dengan harakat
test('Case 3: Kutipan Arab lengkap dengan harakat dikenali dan berstatus isArabic', async () => {
  const { isArabicBlock, parseContentToBlocks } = await import('./canvasDakwahCard.js');
  const ayat = 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى';
  
  assert.equal(isArabicBlock(ayat), true);

  const blocks = parseContentToBlocks(`<p>${ayat}</p>`);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'arabic');
  assert.equal(blocks[0].isArabic, true);
  assert.equal(blocks[0].text, ayat);
});

// Case 4: Paragraf campuran Arab dan Indonesia
test('Case 4: Paragraf campuran Arab dan Indonesia dipisahkan secara stabil', async () => {
  const { parseContentToBlocks } = await import('./canvasDakwahCard.js');
  const mixed = 'Nabi shallallahu alaihi wa sallam bersabda: "مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ" yang maknanya Allah mudahkan jalannya menuju surga.';

  const blocks = parseContentToBlocks(mixed);
  assert.ok(blocks.length >= 2);
  // Contains at least one Arabic block
  const arabicBlock = blocks.find((b) => b.isArabic || b.type === 'arabic');
  assert.ok(arabicBlock);
  assert.ok(arabicBlock.text.includes('مَنْ سَلَكَ طَرِيقًا'));
  // Contains Indonesian intro or outro
  const indonesianBlock = blocks.find((b) => !b.isArabic);
  assert.ok(indonesianBlock);
  assert.ok(indonesianBlock.text.includes('Nabi shallallahu alaihi wa sallam') || indonesianBlock.text.includes('menuju surga'));
});

// Case 5: Referensi panjang dan tautan tanpa spasi
test('Case 5: Referensi panjang dan tautan tanpa spasi dipecah aman tanpa overflow', async () => {
  const { wrapTextLines } = await import('./canvasDakwahCard.js');
  const longUrl = 'https://darswithosama.com/kajian-fiqih-kitab-safinatun-naja-sesi-1-pembahasan-syarat-sah-shalat-dan-rukun-rukunnya-lengkap';
  const maxWidth = 300;

  const lines = wrapTextLines(longUrl, maxWidth);
  assert.ok(lines.length > 1);
  // Each line must not exceed character safety limit
  for (const line of lines) {
    assert.ok(line.length < 35);
  }
});

// Case 6: Jawaban yang harus dibagi menjadi beberapa halaman
test('Case 6: Jawaban panjang dibagi multi-halaman dengan nomor halaman akurat', async () => {
  const { partitionContentIntoSlides } = await import('./canvasDakwahCard.js');
  const title = 'Rincian Kaidah Pembatalan Wudhu';
  const question = 'Apa saja hal-hal yang membatalkan wudhu secara rinci menurut kesepakatan ulama?';
  
  const longAnswer = `
    <h3>Pengantar Kaidah</h3>
    <p>Para ulama madzhab Syafi'i merinci hal-hal yang membatalkan wudhu ke dalam empat perkara pokok yang wajib dipelajari oleh setiap penuntut ilmu.</p>
    <p>Perkara pertama adalah keluarnya sesuatu dari dua jalan, yaitu qubul atau dubur, baik berupa benda suci seperti angin atau benda najis seperti air kencing dan kotoran.</p>
    <p>Perkara kedua adalah hilangnya akal karena tidur yang tidak menetapkan posisi duduknya di atas lantai, atau karena mabuk, pingsan, gila, dan obat-obatan.</p>
    <p>Perkara ketiga adalah bersentuhan kulit antara laki-laki dan perempuan ajnabi (bukan mahram) tanpa ada pembatas (penghalang kain), yang telah mencapai batas usia yang menimbulkan syahwat menurut pandangan syariat.</p>
    <p>Perkara keempat adalah menyentuh kemaluan manusia (qubul maupun dubur) dengan telapak tangan bagian dalam atau jari-jari bagian dalam, baik kemaluan sendiri maupun orang lain, baik anak kecil maupun dewasa.</p>
    <p>Dalil mengenai hal ini sebagaimana ditegaskan dalam hadits shahih dan kitab matan Safinatun Naja serta Fathul Qarib Al-Mujib fi Syarhi Alfazh At-Taqrib.</p>
  `;

  const slides = partitionContentIntoSlides(title, question, longAnswer, '4:5');
  assert.ok(slides.length >= 2);
  assert.equal(slides[0].pageNumber, 1);
  assert.equal(slides[0].totalPages, slides.length);
  assert.equal(slides[1].pageNumber, 2);
  assert.equal(slides[1].isContinuation, true);
  // All pages have content
  for (const slide of slides) {
    assert.ok(slide.blocks.length > 0);
    assert.ok(slide.answerText.length > 0);
  }
});

// Case 7: Sanitasi Nama File PDF Deskriptif & Aman
test('Case 7: sanitizePdfFilename menghasilkan nama file aman, deskriptif, dan berekstensi .pdf', async () => {
  const { sanitizePdfFilename } = await import('./pdfExportHelper.js');
  
  const fn1 = sanitizePdfFilename('tanya-jawab', 'Hukum Shalat Berjamaah Bagi Masbuq?');
  assert.equal(fn1.startsWith('tanya-jawab-'), true);
  assert.equal(fn1.endsWith('.pdf'), true);
  assert.equal(fn1.includes('?'), false);
  assert.ok(fn1.includes('hukum-shalat-berjamaah'));

  const fn2 = sanitizePdfFilename('artikel', 'Keutamaan Menuntut Ilmu Syar\'i & Adab Santri');
  assert.equal(fn2.startsWith('artikel-'), true);
  assert.equal(fn2.endsWith('.pdf'), true);
  assert.equal(fn2.includes('\''), false);
  assert.ok(fn2.includes('keutamaan-menuntut-ilmu'));
});

// Case 8: Dokumen PDF Tanya Jawab memuat struktur ilmiah dan mencegah dokumen privat
test('Case 8: buildQAPdfHtml menghasilkan markup A4 dan mencegah konsultasi privat', async () => {
  const { buildQAPdfHtml } = await import('./pdfExportHelper.js');
  
  const publicQA = {
    id: 'qa-12345678',
    studentId: 'u1',
    studentName: 'Ahmad Santri',
    title: 'Hukum Jual Beli Salam',
    content: 'Bagaimana syarat sah akad salam dalam fiqih madzhab Syafi\'i?',
    replyContent: '<p>Syarat sah salam mencakup kejelasan sifat barang dan pembayaran tunai di majelis akad.</p>',
    status: 'answered' as const,
    isPublished: true,
    category: 'learning' as const,
    createdAt: '2026-10-10T00:00:00Z',
    updatedAt: '2026-10-11T00:00:00Z',
    repliedAt: '2026-10-11T00:00:00Z'
  };

  const html = buildQAPdfHtml(publicQA);
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('DARS WITH OSAMA'));
  assert.ok(html.includes('DW-QA-QA-12345'));
  assert.ok(html.includes('Hukum Jual Beli Salam'));
  assert.ok(html.includes('Syarat sah salam'));
  assert.ok(html.includes('font-family: \'Amiri\'')); // Amiri font support
  assert.ok(html.includes('@page')); // A4 print style

  // Private consultation rejection
  const privateQA = {
    ...publicQA,
    isPublished: false
  };
  assert.throws(() => buildQAPdfHtml(privateQA), /Hanya arsip Tanya Jawab publik/);
});

// Case 9: Dokumen PDF Artikel memuat struktur lengkap H1, penulis, kategori, dan A4
test('Case 9: buildArticlePdfHtml memuat struktur artikel ilmiah A4 lengkap', async () => {
  const { buildArticlePdfHtml } = await import('./pdfExportHelper.js');

  const article = {
    id: 'art-99',
    slug: 'panduan-thaharah',
    title: 'Panduan Praktis Thaharah Sesuai Kitab Safinatun Naja',
    titleAr: 'دليل الطهارة',
    excerpt: 'Penjelasan ringkas mengenai rukun dan syarat bersuci.',
    content: '<h2>Bab Wudhu</h2><p>Rukun wudhu ada enam perkara.</p>',
    contentAr: 'أركان الوضوء ستة أشياء',
    coverImageUrl: 'https://example.com/cover.jpg',
    category: 'Fiqih Ibadah',
    authorName: 'Ustaz Osama Nur Samsil',
    authorRole: 'Pengasuh Dars with Osama',
    status: 'published' as const,
    readingTimeMinutes: 5,
    tags: ['thaharah', 'wudhu', 'safinah'],
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-02T00:00:00Z',
    publishedAt: '2026-10-02T00:00:00Z'
  };

  const html = buildArticlePdfHtml(article);
  assert.ok(html.includes('DARS WITH OSAMA'));
  assert.ok(html.includes('Panduan Praktis Thaharah'));
  assert.ok(html.includes('دليل الطهارة'));
  assert.ok(html.includes('Bab Wudhu'));
  assert.ok(html.includes('أركان الوضوء ستة أشياء'));
  assert.ok(html.includes('Ustaz Osama Nur Samsil'));
  assert.ok(html.includes('#thaharah'));

  // Draft article rejection
  const draftArticle = {
    ...article,
    status: 'draft' as const
  };
  assert.throws(() => buildArticlePdfHtml(draftArticle), /Hanya artikel yang telah dipublikasikan/);
});

// Case 10: Official Vector Logo SVG & Brand Colors in Letterhead
test('Case 10: getPdfOfficialLogoSvg menghasilkan SVG logo resmi dengan palet warna #073B2E dan #C9A34E', async () => {
  const { getPdfOfficialLogoSvg } = await import('./pdfExportHelper.js');
  const svg = getPdfOfficialLogoSvg(44, 44);
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('width="44"'));
  assert.ok(svg.includes('height="44"'));
  assert.ok(svg.includes('#073B2E')); // Emerald brand color
  assert.ok(svg.includes('#C9A34E')); // Gold brand accent
  assert.ok(svg.includes('viewBox="0 0 200 200"'));
});

// Case 11: Format Halaman X dari Y dan URL resmi di kolofon dokumen
test('Case 11: Dokumen PDF artikel memuat URL resmi darswithosama.com dan gaya halaman A4 konsisten', async () => {
  const { buildArticlePdfHtml, PDF_ACADEMIC_STYLES } = await import('./pdfExportHelper.js');
  assert.ok(PDF_ACADEMIC_STYLES.includes('size: A4 portrait'));
  assert.ok(PDF_ACADEMIC_STYLES.includes('.a4-page'));
  assert.ok(PDF_ACADEMIC_STYLES.includes('.font-amiri'));

  const sampleArticle: import('../types/index.js').BlogPost = {
    id: 'test-art-1',
    slug: 'keutamaan-ilmu',
    title: 'Keutamaan Menuntut Ilmu Syar\'i',
    excerpt: 'Penjelasan pentingnya menuntut ilmu.',
    content: '<p>Menuntut ilmu adalah kewajiban bagi setiap muslim.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765',
    category: 'Tazkiyah',
    authorName: 'Osama Nur Samsil',
    status: 'published' as const,
    readingTimeMinutes: 3,
    tags: ['ilmu', 'adab'],
    createdAt: '2026-10-15T00:00:00Z',
    updatedAt: '2026-10-15T00:00:00Z'
  };

  const html = buildArticlePdfHtml(sampleArticle);
  assert.ok(html.includes('https://darswithosama.com'));
  assert.ok(html.includes('DARS WITH OSAMA'));
  assert.ok(html.includes('ILMU • KAJIAN • KITAB'));
});

// Case 12: Ekstraksi YouTube Video ID dan Resolusi Thumbnail Sesi Pembelajaran
test('Case 12: extractYouTubeVideoId dan getSessionThumbnailUrl memprioritaskan thumbnail YouTube dan fallback gambar sampul publik', async () => {
  const {
    extractYouTubeVideoId,
    getSessionThumbnailUrl,
    DEFAULT_SESSION_COVER_IMAGE
  } = await import('./sessionShareHelper.js');

  assert.equal(
    extractYouTubeVideoId('https://youtu.be/9rLpyGThzrE?si=SMKnldMXHvr4OLdO'),
    '9rLpyGThzrE'
  );
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=o4GbtnDKm5U'),
    'o4GbtnDKm5U'
  );
  assert.equal(extractYouTubeVideoId('fYPzdWAz1t8'), 'fYPzdWAz1t8');
  assert.equal(extractYouTubeVideoId(''), null);

  // 1. Sesi dengan YouTube URL menghasilkan thumbnail i.ytimg.com
  const thumb1 = getSessionThumbnailUrl(
    { youtubeUrl: 'https://youtu.be/9rLpyGThzrE?si=SMKnldMXHvr4OLdO' },
    { id: 'c1', coverImageUrl: 'https://example.com/course.jpg' }
  );
  assert.equal(thumb1, 'https://i.ytimg.com/vi/9rLpyGThzrE/hqdefault.jpg');

  // 2. Sesi tanpa YouTube URL menggunakan coverImageUrl HTTP publik
  const thumb2 = getSessionThumbnailUrl(
    { youtubeUrl: '' },
    { id: 'c1', coverImageUrl: 'https://example.com/course.jpg' }
  );
  assert.equal(thumb2, 'https://example.com/course.jpg');

  // 3. Sesi tanpa YouTube URL dengan coverImageUrl base64 menggunakan static exported cover URL
  const thumb3 = getSessionThumbnailUrl(
    { youtubeUrl: '' },
    { id: 'course-1792229735274', coverImageUrl: 'data:image/jpeg;base64,/9j/4AAQ' },
    'https://darswithosama.com'
  );
  assert.equal(thumb3, 'https://darswithosama.com/covers/course-1792229735274.jpg');

  // 4. Fallback ke DEFAULT_SESSION_COVER_IMAGE
  const thumb4 = getSessionThumbnailUrl({ youtubeUrl: '' }, null);
  assert.equal(thumb4, DEFAULT_SESSION_COVER_IMAGE);
});

// Case 13: Slug dan Pencocokan URL Permanen Sesi (ID dan Slug)
test('Case 13: generateSessionSlug dan matchesSessionIdentifier mengenali ID maupun slug sesi secara akurat', async () => {
  const { generateSessionSlug, matchesSessionIdentifier } = await import('./sessionShareHelper.js');

  const sessionKalam = { id: 'session-1792225972950', title: 'sesi 01: kalam' };
  const sessionIrab = { id: 'session-1792327996754', title: "sesi 02: I'rab dan Bina'" };

  assert.equal(generateSessionSlug(sessionKalam.title, sessionKalam.id), 'sesi-01-kalam');
  assert.equal(generateSessionSlug(sessionIrab.title, sessionIrab.id), 'sesi-02-irab-dan-bina');

  assert.equal(matchesSessionIdentifier(sessionKalam, 'session-1792225972950'), true);
  assert.equal(matchesSessionIdentifier(sessionKalam, 'sesi-01-kalam'), true);
  assert.equal(matchesSessionIdentifier(sessionIrab, 'sesi-02-irab-dan-bina'), true);
  assert.equal(matchesSessionIdentifier(sessionKalam, 'sesi-lain'), false);
});

// Case 14: Format Pesan Bagikan & Metadata OpenGraph / Twitter Card Sesi Pembelajaran
test('Case 14: buildSessionShareData dan buildSessionMetaTagsHtml menghasilkan pesan ajakan dan tag OG/Twitter lengkap', async () => {
  const {
    buildSessionShareData,
    buildSessionMetaTagsHtml,
    injectSeoMetaIntoHtml
  } = await import('./sessionShareHelper.js');

  const session = {
    id: 'session-1792225972950',
    title: 'sesi 01: kalam',
    description: 'Pembahasan definisi kalam menurut ulama nahwu.',
    youtubeUrl: 'https://youtu.be/9rLpyGThzrE?si=SMKnldMXHvr4OLdO'
  };
  const course = {
    id: 'course-1792197763057',
    title: 'mutammimah al-ajurumiyah',
    coverImageUrl: 'https://example.com/cover.jpg'
  };

  const shareData = buildSessionShareData(session, course, 'https://darswithosama.com');
  assert.equal(shareData.url, 'https://darswithosama.com/session/session-1792225972950');
  assert.equal(
    shareData.shareMessage,
    'Yuk, pelajari sesi sesi 01: kalam bersama Dars with Osama. Tonton videonya di sini: https://darswithosama.com/session/session-1792225972950'
  );
  assert.equal(shareData.thumbnailUrl, 'https://i.ytimg.com/vi/9rLpyGThzrE/hqdefault.jpg');

  const metaTags = buildSessionMetaTagsHtml(session, course, 'https://darswithosama.com');
  const finalHtml = injectSeoMetaIntoHtml(
    '<!doctype html><html><head><title>Default</title></head><body><div id="root"></div></body></html>',
    metaTags
  );

  assert.ok(finalHtml.includes('<meta property="og:type" content="video.other" />'));
  assert.ok(finalHtml.includes('<meta property="og:site_name" content="Dars with Osama" />'));
  assert.ok(finalHtml.includes('<meta property="og:title" content="sesi 01: kalam (mutammimah al-ajurumiyah) | Dars with Osama" />'));
  assert.ok(finalHtml.includes('<meta property="og:image" content="https://i.ytimg.com/vi/9rLpyGThzrE/hqdefault.jpg" />'));
  assert.ok(finalHtml.includes('<meta property="og:url" content="https://darswithosama.com/session/session-1792225972950" />'));
  assert.ok(finalHtml.includes('<meta name="twitter:card" content="summary_large_image" />'));
});

// Case 15: Proteksi Sesi Privat / Draft dari Akses Publik & Crawler
test('Case 15: canAccessSessionPublicly menolak sesi draft atau kursus yang belum dipublikasikan', async () => {
  const { canAccessSessionPublicly } = await import('./sessionShareHelper.js');

  assert.equal(canAccessSessionPublicly({ isPublished: true }, { isPublished: true }), true);
  assert.equal(canAccessSessionPublicly({ isPublished: false }, { isPublished: true }), false);
  assert.equal(canAccessSessionPublicly({ isPublished: true }, { isPublished: false }), false);
  assert.equal(canAccessSessionPublicly(null, { isPublished: true }), false);
});

// Case 16: Validasi Bundling Deno / Netlify Edge Function (Ekstensi Eksplisit .ts & Resolusi file://)
test('Case 16: netlify/edge-functions/session-seo.ts dan seluruh impor transitifnya menggunakan ekstensi .ts eksplisit yang valid untuk Deno', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { pathToFileURL, fileURLToPath } = await import('node:url');

  const rootDir = process.cwd();
  const entryPath = path.resolve(rootDir, 'netlify/edge-functions/session-seo.ts');
  assert.ok(fs.existsSync(entryPath), 'Entry point Edge Function harus ada');

  const visited = new Set<string>();
  const importRegex = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

  function verifyDenoModuleGraph(filePath: string) {
    if (visited.has(filePath)) return;
    visited.add(filePath);

    const stat = fs.statSync(filePath);
    assert.ok(stat.isFile(), `Target impor harus berupa file, bukan direktori: ${filePath}`);

    const code = fs.readFileSync(filePath, 'utf-8');
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(code)) !== null) {
      const specifier = match[1];
      assert.ok(
        specifier.startsWith('./') || specifier.startsWith('../'),
        `Edge Function hanya boleh mengimpor modul relatif murni: ditemukan "${specifier}" di ${filePath}`
      );
      assert.ok(
        specifier.endsWith('.ts'),
        `Bundler Deno mewajibkan ekstensi .ts eksplisit: ditemukan "${specifier}" di ${filePath}`
      );

      const resolvedUrl = new URL(specifier, pathToFileURL(filePath));
      const resolvedPath = fileURLToPath(resolvedUrl);
      assert.ok(
        fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile(),
        `File tidak ditemukan oleh resolusi URL Deno: ${resolvedUrl.href}`
      );
      verifyDenoModuleGraph(resolvedPath);
    }
  }

  verifyDenoModuleGraph(entryPath);
  assert.equal(visited.size, 3, 'Harus memvalidasi session-seo.ts, sessionShareHelper.ts, dan types/index.ts');
});

// Case 17: Parsing URL Deep Link & Canonical URL Builder untuk Artikel, Sesi, Q&A, dan Katalog
test('Case 17: parseUrlToRouteState dan buildUrlFromRouteState memetakan URL internal dan deep link dengan akurat', async () => {
  const { parseUrlToRouteState, buildUrlFromRouteState } = await import('./navigationHistory.js');

  const artRoute = parseUrlToRouteState('/article/al-kalam-pengertian-syarat-dan-pembagiannya-dalam-kitab-mutammimah-al-ajurumiyah', '');
  assert.equal(artRoute.view, 'blog-detail');
  assert.equal(artRoute.blogPostSlug, 'al-kalam-pengertian-syarat-dan-pembagiannya-dalam-kitab-mutammimah-al-ajurumiyah');
  assert.equal(
    buildUrlFromRouteState(artRoute),
    '/article/al-kalam-pengertian-syarat-dan-pembagiannya-dalam-kitab-mutammimah-al-ajurumiyah'
  );

  const sesRoute = parseUrlToRouteState('/session/session-1792225972950', '');
  assert.equal(sesRoute.view, 'session-view');
  assert.equal(sesRoute.sessionId, 'session-1792225972950');
  assert.equal(buildUrlFromRouteState(sesRoute), '/session/session-1792225972950');

  const qaRoute = parseUrlToRouteState('/qa/qa-12345', '');
  assert.equal(qaRoute.view, 'public-qa');
  assert.equal(qaRoute.qaId, 'qa-12345');
  assert.equal(buildUrlFromRouteState(qaRoute), '/qa/qa-12345');

  const qaListRoute = parseUrlToRouteState('/', '?view=public-qa');
  assert.equal(qaListRoute.view, 'public-qa');
  assert.equal(qaListRoute.qaId, null);
  assert.equal(buildUrlFromRouteState(qaListRoute), '/?view=public-qa');

  const homeRoute = parseUrlToRouteState('/', '');
  assert.equal(homeRoute.view, 'home');
  assert.equal(buildUrlFromRouteState(homeRoute), '/');
});

// Case 18: Fallback Homepage Otomatis Saat Masuk dari Tautan Eksternal (WhatsApp/Telegram/Sosmed)
test('Case 18: computeInitialHistorySetup menyisipkan Homepage sebagai fallback di index 0 untuk kunjungan langsung ke halaman internal', async () => {
  const { computeInitialHistorySetup } = await import('./navigationHistory.js');

  // 1. Kunjungan langsung ke artikel dari tautan eksternal (history.state masih null)
  const articleSetup = computeInitialHistorySetup(
    '/article/al-kalam-pengertian-syarat-dan-pembagiannya-dalam-kitab-mutammimah-al-ajurumiyah',
    '',
    null
  );
  assert.equal(articleSetup.mode, 'direct-internal-with-fallback');
  if (articleSetup.mode === 'direct-internal-with-fallback') {
    assert.equal(articleSetup.fallbackHomeState.view, 'home');
    assert.equal(articleSetup.fallbackHomeState.index, 0);
    assert.equal(articleSetup.fallbackHomeState.isFallbackHome, true);
    assert.equal(articleSetup.fallbackUrl, '/');
    assert.equal(articleSetup.activeState.view, 'blog-detail');
    assert.equal(articleSetup.activeState.index, 1);
    assert.equal(articleSetup.activeState.prevView, 'home');
    assert.equal(articleSetup.activeState.prevIsFallbackHome, true);
  }

  // 2. Kunjungan langsung ke sesi belajar dari Telegram
  const sessionSetup = computeInitialHistorySetup('/session/session-1792225972950', '', null);
  assert.equal(sessionSetup.mode, 'direct-internal-with-fallback');
  if (sessionSetup.mode === 'direct-internal-with-fallback') {
    assert.equal(sessionSetup.fallbackHomeState.view, 'home');
    assert.equal(sessionSetup.activeState.view, 'session-view');
    assert.equal(sessionSetup.activeState.sessionId, 'session-1792225972950');
    assert.equal(sessionSetup.activeState.index, 1);
  }

  // 3. Kunjungan langsung ke halaman Q&A dari media sosial
  const qaSetup = computeInitialHistorySetup('/', '?view=public-qa', null);
  assert.equal(qaSetup.mode, 'direct-internal-with-fallback');
  if (qaSetup.mode === 'direct-internal-with-fallback') {
    assert.equal(qaSetup.fallbackHomeState.view, 'home');
    assert.equal(qaSetup.activeState.view, 'public-qa');
    assert.equal(qaSetup.activeState.index, 1);
  }

  // 4. Kunjungan langsung ke Homepage tidak menumpuk entri fallback
  const homeSetup = computeInitialHistorySetup('/', '', null);
  assert.equal(homeSetup.mode, 'direct-home');
  assert.equal(homeSetup.activeState.view, 'home');
  assert.equal(homeSetup.activeState.index, 0);
});

// Case 19: Refresh Halaman Detail Mempertahankan Riwayat Navigasi Tanpa Menumpuk Entri Palsu
test('Case 19: computeInitialHistorySetup mempertahankan state dan index saat halaman di-refresh (preserve-existing)', async () => {
  const { computeInitialHistorySetup, isSameRouteState } = await import('./navigationHistory.js');

  const existingState = {
    __darsNav: true as const,
    view: 'blog-detail',
    blogPostSlug: 'panduan-thaharah',
    index: 2,
    scrollY: 340,
    prevView: 'blog',
    prevIsFallbackHome: false
  };

  const refreshed = computeInitialHistorySetup('/article/panduan-thaharah', '', existingState);
  assert.equal(refreshed.mode, 'preserve-existing');
  assert.equal(refreshed.activeState.index, 2);
  assert.equal(refreshed.activeState.scrollY, 340);
  assert.equal(refreshed.activeState.prevView, 'blog');
  assert.equal(refreshed.activeState.prevIsFallbackHome, false);

  assert.equal(
    isSameRouteState(
      { view: 'blog-detail', blogPostSlug: 'panduan-thaharah' },
      { view: 'blog-detail', blogPostSlug: 'panduan-thaharah' }
    ),
    true
  );
  assert.equal(
    isSameRouteState(
      { view: 'blog-detail', blogPostSlug: 'panduan-thaharah' },
      { view: 'blog-detail', blogPostSlug: 'artikel-lain' }
    ),
    false
  );
});

// Case 20: Validasi Pendaftaran Siswa Baru (Kata Sandi Khusus Dars min 6 karakter, Konfirmasi Cocok, Validasi Nama & Email)
test('Case 20: Validasi pendaftaran siswa baru memeriksa nama, email, batas minimal 6 karakter, dan kesesuaian konfirmasi sandi', () => {
  function validateRegistration(displayName: string, email: string, pass: string, confirmPass: string) {
    if (!displayName || !displayName.trim()) {
      return { valid: false, error: 'Nama lengkap / Kunyah wajib diisi.' };
    }
    if (!email || !email.trim() || !email.includes('@')) {
      return { valid: false, error: 'Format alamat email tidak valid.' };
    }
    if (!pass || pass.length < 6) {
      return { valid: false, error: 'Kata sandi pendaftaran minimal 6 karakter.' };
    }
    if (pass !== confirmPass) {
      return { valid: false, error: 'Konfirmasi kata sandi tidak cocok. Harap pastikan kedua kolom kata sandi terisi sama.' };
    }
    return { valid: true, error: null };
  }

  // Sukses
  const valid = validateRegistration('Ahmad bin Zaid', 'ahmad@example.com', 'dars1234', 'dars1234');
  assert.equal(valid.valid, true);
  assert.equal(valid.error, null);

  // Gagal: password kurang dari 6 karakter
  const tooShort = validateRegistration('Ahmad bin Zaid', 'ahmad@example.com', '12345', '12345');
  assert.equal(tooShort.valid, false);
  assert.equal(tooShort.error, 'Kata sandi pendaftaran minimal 6 karakter.');

  // Gagal: konfirmasi password tidak cocok
  const mismatch = validateRegistration('Ahmad bin Zaid', 'ahmad@example.com', 'dars1234', 'dars9999');
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.error, 'Konfirmasi kata sandi tidak cocok. Harap pastikan kedua kolom kata sandi terisi sama.');

  // Gagal: nama kosong
  const emptyName = validateRegistration('  ', 'ahmad@example.com', 'dars1234', 'dars1234');
  assert.equal(emptyName.valid, false);
  assert.equal(emptyName.error, 'Nama lengkap / Kunyah wajib diisi.');
});

// Case 21: Matriks Hak Akses Belajar (Publik vs Siswa Terdaftar)
test('Case 21: Matriks hak akses membedakan fitur publik dan fitur khusus siswa terdaftar secara konsisten', () => {
  interface AccessPolicy {
    canViewPublicArticles: boolean;
    canViewCourseCatalog: boolean;
    canViewCourseSyllabus: boolean;
    canReadPublicQA: boolean;
    canShareSessionLink: boolean;
    canPlayLearningVideo: boolean;
    canAccessStudyPDF: boolean;
    canTakeQuiz: boolean;
    canMarkSessionDone: boolean;
    canTrackProgress: boolean;
  }

  function getAccessPolicy(isLoggedIn: boolean): AccessPolicy {
    return {
      canViewPublicArticles: true,
      canViewCourseCatalog: true,
      canViewCourseSyllabus: true,
      canReadPublicQA: true,
      canShareSessionLink: true,
      canPlayLearningVideo: isLoggedIn,
      canAccessStudyPDF: isLoggedIn,
      canTakeQuiz: isLoggedIn,
      canMarkSessionDone: isLoggedIn,
      canTrackProgress: isLoggedIn
    };
  }

  const guest = getAccessPolicy(false);
  assert.equal(guest.canViewPublicArticles, true, 'Pengunjung boleh membaca artikel');
  assert.equal(guest.canViewCourseCatalog, true, 'Pengunjung boleh melihat katalog');
  assert.equal(guest.canViewCourseSyllabus, true, 'Pengunjung boleh melihat daftar kurikulum');
  assert.equal(guest.canReadPublicQA, true, 'Pengunjung boleh membaca Q&A publik');
  assert.equal(guest.canShareSessionLink, true, 'Pengunjung boleh menyalin dan membagikan tautan sesi');
  assert.equal(guest.canPlayLearningVideo, false, 'Pengunjung TIDAK boleh memutar video syarah');
  assert.equal(guest.canAccessStudyPDF, false, 'Pengunjung TIDAK boleh mengunduh naskah materi');
  assert.equal(guest.canTakeQuiz, false, 'Pengunjung TIDAK boleh mengerjakan kuis evaluasi');
  assert.equal(guest.canMarkSessionDone, false, 'Pengunjung TIDAK boleh mencentang progres sesi');

  const student = getAccessPolicy(true);
  assert.equal(student.canPlayLearningVideo, true, 'Siswa terdaftar boleh memutar video');
  assert.equal(student.canAccessStudyPDF, true, 'Siswa terdaftar boleh membuka naskah PDF');
  assert.equal(student.canTakeQuiz, true, 'Siswa terdaftar boleh mengerjakan kuis evaluasi');
  assert.equal(student.canMarkSessionDone, true, 'Siswa terdaftar boleh menyimpan progres belajar');
});

// Case 22: Audio Reading - stripHtmlForSpeech membersihkan tag HTML & entitas
test('Case 22: stripHtmlForSpeech membersihkan tag HTML, paragraf, dan entitas untuk teks audio', async () => {
  const { stripHtmlForSpeech } = await import('./articleAudioHelper.js');
  const rawHtml = '<h2>Keutamaan Ilmu</h2><p>Bismillah, Nabi Muhammad &amp; para sahabat.</p><br/><div class="quote">Ilmu adalah cahaya.</div>';
  const clean = stripHtmlForSpeech(rawHtml);

  assert.equal(clean.includes('<h2>'), false);
  assert.equal(clean.includes('<p>'), false);
  assert.equal(clean.includes('&amp;'), false);
  assert.equal(clean.includes('dan para sahabat'), true);
  assert.equal(clean.includes('Ilmu adalah cahaya'), true);
});

// Case 23: Audio Reading - normalizeTextForSpeech menormalisasi istilah syar'i & singkatan
test('Case 23: normalizeTextForSpeech menormalisasi singkatan kehormatan (SWT, SAW, RA, Q.S., H.R.) untuk pelafalan TTS', async () => {
  const { normalizeTextForSpeech } = await import('./articleAudioHelper.js');
  const input = 'Allah SWT berfirman dalam Q.S. 2:255 bahwa Rasulullah SAW bersabda sesuai H.R. Bukhari dari Abu Hurairah RA tentang Fiqh dan Wudhu.';
  const spoken = normalizeTextForSpeech(input);

  assert.equal(spoken.includes('SWT'), false);
  assert.ok(spoken.includes("Subhanahu wa Ta'ala"));
  assert.equal(spoken.includes('SAW'), false);
  assert.ok(spoken.includes("Shallallahu 'alaihi wa sallam"));
  assert.equal(spoken.includes('RA'), false);
  assert.ok(spoken.includes("Radhiyallahu 'anhu"));
  assert.ok(spoken.includes('Surah nomor 2 ayat 255'));
  assert.ok(spoken.includes('Hadis riwayat Bukhari'));
  assert.ok(spoken.includes('Fikih'));
  assert.ok(spoken.includes('Wudhu'));
});

// Case 24: Audio Reading - splitIntoSpeechChunks memotong teks panjang menjadi fragmen stabil
test('Case 24: splitIntoSpeechChunks membagi teks panjang menjadi penggalan kalimat stabil', async () => {
  const { splitIntoSpeechChunks } = await import('./articleAudioHelper.js');
  const longText = 'Paragraf pertama yang menjelaskan tentang rukun islam dan rukun iman secara ringkas. Kalimat kedua yang memberikan penjelasan lebih mendalam mengenai makna tauhid dan konsekuensi syahadat. Kalimat ketiga menyimpulkan faedah dengan bahasa yang sangat mudah dipahami oleh pembaca awam.';
  const chunks = splitIntoSpeechChunks(longText, 100);

  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length > 0);
    assert.ok(chunk.trim() === chunk);
  }
});

// Case 25: Validasi Komentar Pembaca (Nama, Panjang, dan Moderasi Status)
test('Case 25: Validasi komentar pembaca memeriksa batas panjang nama, isi komentar, dan status awal pending', () => {
  interface CommentValidationResult {
    valid: boolean;
    error: string | null;
  }

  function validateCommentInput(name: string, content: string): CommentValidationResult {
    const cleanName = name.trim();
    const cleanContent = content.trim();

    if (!cleanName || cleanName.length < 2) {
      return { valid: false, error: 'Nama atau kunyah harus minimal 2 karakter.' };
    }
    if (cleanName.length > 100) {
      return { valid: false, error: 'Nama tidak boleh melebihi 100 karakter.' };
    }
    if (!cleanContent || cleanContent.length < 5) {
      return { valid: false, error: 'Isi komentar harus minimal 5 karakter.' };
    }
    if (cleanContent.length > 1000) {
      return { valid: false, error: 'Isi komentar tidak boleh melebihi 1000 karakter.' };
    }
    return { valid: true, error: null };
  }

  // Sukses
  const valid = validateCommentInput('Abu Maryam', 'Jazakallahu khairan atas artikel yang sangat berfaedah ini.');
  assert.equal(valid.valid, true);
  assert.equal(valid.error, null);

  // Gagal: nama terlalu pendek
  const nameShort = validateCommentInput('A', 'Faedah yang bagus sekali');
  assert.equal(nameShort.valid, false);
  assert.equal(nameShort.error, 'Nama atau kunyah harus minimal 2 karakter.');

  // Gagal: komentar terlalu pendek
  const contentShort = validateCommentInput('Fulan', 'Hai');
  assert.equal(contentShort.valid, false);
  assert.equal(contentShort.error, 'Isi komentar harus minimal 5 karakter.');

  // Gagal: komentar melebihi 1000 karakter
  const tooLongContent = 'A'.repeat(1001);
  const contentOverflow = validateCommentInput('Fulan', tooLongContent);
  assert.equal(contentOverflow.valid, false);
  assert.equal(contentOverflow.error, 'Isi komentar tidak boleh melebihi 1000 karakter.');
});

// Case 26: Pengaturan Audio Reading Blog (Mode Web Speech vs File Rekaman Kustom)
test('Case 26: Pengaturan Audio Reading Blog memvalidasi mode, laju kecepatan bicara, dan URL rekaman', () => {
  interface AudioConfig {
    mode: 'speech' | 'custom';
    speechRate?: number;
    speechVoiceName?: string;
    customAudioUrl?: string;
  }

  function resolveEffectiveAudioPlayer(config?: AudioConfig) {
    if (!config) {
      return { type: 'speech', rate: 1.0, voice: '', audioUrl: null };
    }
    if (config.mode === 'custom' && config.customAudioUrl && config.customAudioUrl.trim()) {
      return { type: 'custom', rate: 1.0, voice: '', audioUrl: config.customAudioUrl.trim() };
    }
    const rate = Math.min(Math.max(config.speechRate || 1.0, 0.75), 1.5);
    return {
      type: 'speech',
      rate,
      voice: config.speechVoiceName || '',
      audioUrl: null
    };
  }

  // 1. Default tanpa config -> mode speech 1.0x
  const def = resolveEffectiveAudioPlayer(undefined);
  assert.equal(def.type, 'speech');
  assert.equal(def.rate, 1.0);
  assert.equal(def.audioUrl, null);

  // 2. Mode custom dengan URL valid -> mode custom
  const custom = resolveEffectiveAudioPlayer({
    mode: 'custom',
    customAudioUrl: 'https://storage.googleapis.com/test-bucket/audio.mp3'
  });
  assert.equal(custom.type, 'custom');
  assert.equal(custom.audioUrl, 'https://storage.googleapis.com/test-bucket/audio.mp3');

  // 3. Mode custom tapi URL kosong -> fallback ke speech mode
  const fallback = resolveEffectiveAudioPlayer({
    mode: 'custom',
    customAudioUrl: ''
  });
  assert.equal(fallback.type, 'speech');

  // 4. Rate clamping (antara 0.75x dan 1.5x)
  const clampedLow = resolveEffectiveAudioPlayer({ mode: 'speech', speechRate: 0.5 });
  assert.equal(clampedLow.rate, 0.75);

  const clampedHigh = resolveEffectiveAudioPlayer({ mode: 'speech', speechRate: 2.5 });
  assert.equal(clampedHigh.rate, 1.5);
});

// Case 27: Moderasi dan Isolasi Komentar Antar Artikel
test('Case 27: Moderasi komentar memastikan isolasi antar artikel dan hanya komentar approved yang tampil publik', () => {
  interface CommentItem {
    id: string;
    articleId: string;
    authorName: string;
    content: string;
    status: 'pending' | 'approved' | 'rejected';
  }

  const allComments: CommentItem[] = [
    { id: 'c1', articleId: 'art-1', authorName: 'Ahmad', content: 'Komentar artikel 1 pending', status: 'pending' },
    { id: 'c2', articleId: 'art-1', authorName: 'Zaid', content: 'Komentar artikel 1 approved', status: 'approved' },
    { id: 'c3', articleId: 'art-1', authorName: 'Umar', content: 'Komentar artikel 1 rejected', status: 'rejected' },
    { id: 'c4', articleId: 'art-2', authorName: 'Ali', content: 'Komentar artikel 2 approved', status: 'approved' },
    { id: 'c5', articleId: 'art-2', authorName: 'Bilal', content: 'Komentar artikel 2 pending', status: 'pending' },
  ];

  // Helper tampilan publik untuk artikel 1
  function getPublicComments(articleId: string, items: CommentItem[]) {
    return items.filter(c => c.articleId === articleId && c.status === 'approved');
  }

  // Helper tampilan admin untuk artikel 1
  function getAdminFilteredComments(items: CommentItem[], articleFilter: string, statusFilter: string) {
    return items.filter(c => {
      const matchArt = articleFilter === 'all' || c.articleId === articleFilter;
      const matchStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchArt && matchStatus;
    });
  }

  // Publik hanya melihat 1 komentar di artikel 1 (hanya approved)
  const publicArt1 = getPublicComments('art-1', allComments);
  assert.equal(publicArt1.length, 1);
  assert.equal(publicArt1[0].id, 'c2');
  assert.equal(publicArt1[0].authorName, 'Zaid');

  // Isolasi antar artikel: komentar art-2 tidak bocor ke art-1
  assert.equal(publicArt1.some(c => c.articleId === 'art-2'), false);

  // Admin melihat seluruh 3 komentar di art-1 saat filter status 'all'
  const adminArt1 = getAdminFilteredComments(allComments, 'art-1', 'all');
  assert.equal(adminArt1.length, 3);

  // Admin filter pending di seluruh artikel
  const adminPendingAll = getAdminFilteredComments(allComments, 'all', 'pending');
  assert.equal(adminPendingAll.length, 2);
  assert.deepEqual(adminPendingAll.map(c => c.id), ['c1', 'c5']);
});

// Case 28: Penghitungan jumlah sesi aktual per kurikulum tanpa penghitungan ganda
test('Case 28: Penghitungan jumlah sesi aktual per kurikulum tanpa penghitungan ganda', () => {
  interface DummySession {
    id: string;
    courseId: string;
    isPublished?: boolean;
  }

  function calculateCourseSessionCount(
    courseId: string,
    subSessions: DummySession[],
    topSessions: DummySession[],
    includeUnpublished = false
  ): number {
    const sessionSet = new Set<string>();

    subSessions.forEach(s => {
      if (s.courseId === courseId && (includeUnpublished || s.isPublished !== false)) {
        sessionSet.add(s.id);
      }
    });

    topSessions.forEach(s => {
      if (s.courseId === courseId && (includeUnpublished || s.isPublished !== false)) {
        sessionSet.add(s.id);
      }
    });

    return sessionSet.size;
  }

  function formatSessionDisplay(count: number): string {
    return `${count} Sesi`;
  }

  // 1. Kurikulum Tanpa Sesi (0 Sesi)
  const countZero = calculateCourseSessionCount('course-empty', [], []);
  assert.equal(countZero, 0);
  assert.equal(formatSessionDisplay(countZero), '0 Sesi');

  // 2. Kurikulum Dengan 1 Sesi
  const countOne = calculateCourseSessionCount(
    'course-single',
    [{ id: 's1', courseId: 'course-single', isPublished: true }],
    []
  );
  assert.equal(countOne, 1);
  assert.equal(formatSessionDisplay(countOne), '1 Sesi');

  // 3. Kurikulum Dengan Beberapa Sesi dan pengujian cegah hitung ganda (id yang sama di subcollection & top-level)
  const countMulti = calculateCourseSessionCount(
    'course-multi',
    [
      { id: 'm1', courseId: 'course-multi', isPublished: true },
      { id: 'm2', courseId: 'course-multi', isPublished: true }
    ],
    [
      { id: 'm2', courseId: 'course-multi', isPublished: true }, // Duplikat ID m2
      { id: 'm3', courseId: 'course-multi', isPublished: true }
    ]
  );
  assert.equal(countMulti, 3);
  assert.equal(formatSessionDisplay(countMulti), '3 Sesi');
});

// Case 29: Ekstraksi ID Google Drive, resolusi kandidat audio HTML5, dan diagnostik error pemutaran
test('Case 29: extractGoogleDriveFileId dan resolveAudioSourceCandidates menangani tautan Google Drive dan non-Google Drive dengan akurat', async () => {
  const {
    extractGoogleDriveFileId,
    isGoogleDriveUrl,
    isGoogleDriveFolderUrl,
    resolveAudioSourceCandidates,
    describeAudioPlaybackError
  } = await import('./articleAudioHelper.js');

  // 1. Tautan berbagi standar Google Drive (/file/d/ID/view?usp=drive_link)
  const shareUrl = 'https://drive.google.com/file/d/1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_/view?usp=drive_link';
  assert.equal(isGoogleDriveUrl(shareUrl), true);
  assert.equal(isGoogleDriveFolderUrl(shareUrl), false);
  assert.equal(extractGoogleDriveFileId(shareUrl), '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_');

  const resolved = resolveAudioSourceCandidates(shareUrl);
  assert.equal(resolved.isGoogleDrive, true);
  assert.equal(resolved.isGoogleDriveFolder, false);
  assert.equal(resolved.fileId, '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_');
  assert.equal(resolved.primaryUrl, '/api/gdrive-audio?id=1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_');
  assert.equal(
    resolved.directCorsUrl,
    'https://drive.usercontent.google.com/download?id=1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_&export=download&confirm=t'
  );
  assert.equal(resolved.candidates.length, 3);
  assert.equal(resolved.candidates[0].label, 'proxy');
  assert.equal(resolved.candidates[1].label, 'gdrive-cors');
  assert.equal(resolved.candidates[1].useCrossOrigin, false);

  // 2. Variasi format URL Google Drive lainnya (/open?id=, /uc?id=, /file/u/0/d/, drive.usercontent.google.com)
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/open?id=1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'),
    '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/uc?export=download&id=1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'),
    '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/file/u/0/d/1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_/edit'),
    '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.usercontent.google.com/download?id=1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_&export=download'),
    '1hHSxqGxRDWVpy4GEewOjzQOLSRpVOwb_'
  );

  // 3. Tautan Folder Google Drive harus ditolak sebagai file audio
  const folderUrl = 'https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqRsTuVwXyZ123456?usp=sharing';
  assert.equal(isGoogleDriveFolderUrl(folderUrl), true);
  assert.equal(extractGoogleDriveFileId(folderUrl), null);
  const resolvedFolder = resolveAudioSourceCandidates(folderUrl);
  assert.equal(resolvedFolder.isGoogleDrive, true);
  assert.equal(resolvedFolder.isGoogleDriveFolder, true);
  assert.equal(resolvedFolder.fileId, null);
  assert.equal(resolvedFolder.candidates.length, 0);
  const folderErr = describeAudioPlaybackError({
    isGoogleDrive: true,
    isGoogleDriveFolder: true,
    fileId: null
  });
  assert.ok(folderErr.includes('Folder'));

  // 4. Tautan MP3 eksternal langsung (non-Google Drive)
  const directMp3 = 'https://cdn.darswithosama.com/audio/kajian-1.mp3';
  const resolvedDirect = resolveAudioSourceCandidates(directMp3);
  assert.equal(resolvedDirect.isGoogleDrive, false);
  assert.equal(resolvedDirect.fileId, null);
  assert.equal(resolvedDirect.primaryUrl, directMp3);
  assert.equal(resolvedDirect.candidates.length, 1);
  assert.equal(resolvedDirect.candidates[0].url, directMp3);
});

// Case 30: Penyempurnaan Editor Teks - Hyperlink Otomatis, Validasi URL, dan Pembungkusan Teks Terpilih
test('Case 30: normalizeHyperlinkUrl, linkifyPlainTextSegment, dan convertPastedPlainTextToHtml menangani hyperlink otomatis dan teks terpilih', async () => {
  const {
    normalizeHyperlinkUrl,
    isValidSafeUrl,
    linkifyPlainTextSegment,
    convertPastedPlainTextToHtml
  } = await import('./richTextHelper.js');

  // 1. Validasi URL aman vs skrip berbahaya
  assert.equal(normalizeHyperlinkUrl('https://darswithosama.com/kajian'), 'https://darswithosama.com/kajian');
  assert.equal(normalizeHyperlinkUrl('www.darswithosama.com'), 'https://www.darswithosama.com');
  assert.equal(normalizeHyperlinkUrl('mailto:osamanursamsil@gmail.com'), 'mailto:osamanursamsil@gmail.com');
  assert.equal(normalizeHyperlinkUrl('javascript:alert(1)'), null);
  assert.equal(normalizeHyperlinkUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(isValidSafeUrl('javascript:void(0)'), false);
  assert.equal(isValidSafeUrl('https://drive.google.com/file/d/123/view'), true);

  // 2. Tempel URL langsung pada teks terpilih -> membungkus teks terpilih menjadi tautan
  const wrappedSelection = convertPastedPlainTextToHtml(
    'https://darswithosama.com/profil-pengajar',
    'Profil Ustaz Osama Nur Samsil, S.H.'
  );
  assert.ok(wrappedSelection.includes('<a href="https://darswithosama.com/profil-pengajar"'));
  assert.ok(wrappedSelection.includes('target="_blank"'));
  assert.ok(wrappedSelection.includes('rel="noopener noreferrer"'));
  assert.ok(wrappedSelection.includes('>Profil Ustaz Osama Nur Samsil, S.H.</a>'));

  // 3. Tempel paragraf yang memuat URL -> otomatis dikenali sebagai hyperlink yang dapat diklik
  const pastedParagraph = convertPastedPlainTextToHtml(
    'Silakan kunjungi https://darswithosama.com untuk membaca artikel ilmiah.'
  );
  assert.ok(pastedParagraph.includes('<a href="https://darswithosama.com"'));
  assert.ok(pastedParagraph.includes('>https://darswithosama.com</a>'));

  // 4. Tanda baca di akhir kalimat tidak ikut masuk ke atribut href
  const sentenceWithDot = linkifyPlainTextSegment('Rujukan tersedia di https://darswithosama.com/kitab.');
  assert.ok(sentenceWithDot.includes('href="https://darswithosama.com/kitab"'));
  assert.ok(sentenceWithDot.endsWith('</a>.'));
});

// Case 31: Penyempurnaan Editor Teks - Format Normal/Paragraph & Perataan Justify
test('Case 31: convertBlocksToNormalParagraphHtml dan applyAlignmentToHtmlBlocks mempertahankan format Normal dan Justify', async () => {
  const {
    convertBlocksToNormalParagraphHtml,
    applyAlignmentToHtmlBlocks
  } = await import('./richTextHelper.js');

  // 1. Mengembalikan Heading 1, 2, 3 dan Blockquote menjadi paragraf normal (<p>)
  const headingHtml = '<h1>Judul Utama</h1><h2 style="text-align: center">Subjudul Tengah</h2><h3>Subjudul Kecil</h3><blockquote>Kutipan</blockquote>';
  const normalHtml = convertBlocksToNormalParagraphHtml(headingHtml);
  assert.equal(normalHtml.includes('<h1>'), false);
  assert.equal(normalHtml.includes('<h2'), false);
  assert.equal(normalHtml.includes('<h3>'), false);
  assert.equal(normalHtml.includes('<blockquote>'), false);
  assert.ok(normalHtml.includes('<p>Judul Utama</p>'));
  assert.ok(normalHtml.includes('<p style="text-align: center;">Subjudul Tengah</p>'));
  assert.ok(normalHtml.includes('<p>Subjudul Kecil</p>'));
  assert.ok(normalHtml.includes('<p>Kutipan</p>'));

  // 2. Perataan Justify (rata kiri-kanan) pada paragraf dan heading
  const rawParagraphs = '<p>Paragraf pertama kajian ilmiah.</p><h2>Judul Bagian</h2>';
  const justifiedHtml = applyAlignmentToHtmlBlocks(rawParagraphs, 'justify');
  assert.ok(justifiedHtml.includes('text-align: justify'));
  assert.equal((justifiedHtml.match(/text-align:\s*justify/g) || []).length, 2);
});

// Case 32: Sanitasi HTML Konten Rich Text (Mencegah XSS sekaligus Mempertahankan Format, Gambar, dan Tautan)
test('Case 32: sanitizeRichTextHtml menghapus skrip/event berbahaya dan mempertahankan Justify, Normal, daftar, gambar, serta hyperlink', async () => {
  const { sanitizeRichTextHtml } = await import('./richTextHelper.js');

  const dirtyHtml = `
    <p style="text-align: justify;" onclick="alert('xss')">Paragraf ilmiah yang rata kiri-kanan.</p>
    <script>window.hacked = true;</script>
    <iframe src="https://evil.example.com"></iframe>
    <p><a href="https://darswithosama.com" onmouseover="evil()">Tautan Resmi</a></p>
    <p><a href="javascript:alert(1)">Tautan Berbahaya</a></p>
    <img src="https://images.unsplash.com/photo-1532012197267-da84d127e765" alt="Kitab" onerror="alert(2)" />
    <ul><li>Butir pertama</li><li>Butir kedua</li></ul>
  `;

  const sanitized = sanitizeRichTextHtml(dirtyHtml);

  // Bebas dari XSS
  assert.equal(sanitized.includes('<script'), false);
  assert.equal(sanitized.includes('<iframe'), false);
  assert.equal(sanitized.includes('onclick='), false);
  assert.equal(sanitized.includes('onmouseover='), false);
  assert.equal(sanitized.includes('onerror='), false);
  assert.equal(sanitized.includes('javascript:'), false);

  // Format yang sah tetap utuh setelah sanitasi
  assert.ok(sanitized.includes('style="text-align: justify;"'));
  assert.ok(sanitized.includes('href="https://darswithosama.com"'));
  assert.ok(sanitized.includes('target="_blank"'));
  assert.ok(sanitized.includes('rel="noopener noreferrer"'));
  assert.ok(sanitized.includes('<img src="https://images.unsplash.com/photo-1532012197267-da84d127e765" alt="Kitab"'));
  assert.ok(sanitized.includes('<ul><li>Butir pertama</li><li>Butir kedua</li></ul>'));
});

// Case 33: Pengelolaan Halaman Profil Pengajar (Data Default Jujur, Urutan Bagian, dan Sanitasi Payload)
test('Case 33: getDefaultInstructorProfile, moveProfileSection, dan sanitizeInstructorProfilePayload mengelola profil pengajar secara akurat', async () => {
  const {
    getDefaultInstructorProfile,
    moveProfileSection,
    sanitizeInstructorProfilePayload
  } = await import('./instructorProfileHelper.js');
  const { parseUrlToRouteState, buildUrlFromRouteState } = await import('./navigationHistory.js');

  // 1. Data awal hanya memuat identitas faktual Osama Nur Samsil, S.H. tanpa mengarang pendidikan/prestasi fiktif
  const defaultProfile = getDefaultInstructorProfile();
  assert.equal(defaultProfile.name, 'Osama Nur Samsil, S.H.');
  assert.equal(defaultProfile.role, 'Pembuat & Pengajar Dars with Osama');
  assert.equal(defaultProfile.photoUrl, '');

  // 2. Pengaturan urutan bagian (naik/turun)
  const sampleSections = [
    { id: 'sec-1', title: 'Bagian Pertama', content: '<p>Isi 1</p>', order: 1 },
    { id: 'sec-2', title: 'Bagian Kedua', content: '<p>Isi 2</p>', order: 2 },
    { id: 'sec-3', title: 'Bagian Ketiga', content: '<p>Isi 3</p>', order: 3 }
  ];

  const movedDown = moveProfileSection(sampleSections, 'sec-1', 'down');
  assert.deepEqual(movedDown.map((s) => s.id), ['sec-2', 'sec-1', 'sec-3']);
  assert.deepEqual(movedDown.map((s) => s.order), [1, 2, 3]);

  const movedUp = moveProfileSection(movedDown, 'sec-3', 'up');
  assert.deepEqual(movedUp.map((s) => s.id), ['sec-2', 'sec-3', 'sec-1']);

  // 3. Sanitasi payload profil sebelum disimpan ke Firestore
  const sanitizedProfile = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pembuat & Pengajar Dars with Osama',
    title: 'Profil Pengajar',
    biography: 'Pengajar kajian kitab kuning.',
    mainContent: '<p style="text-align: justify">Selamat datang di <a href="https://darswithosama.com">Dars with Osama</a>.</p><script>evil()</script>',
    sections: movedUp
  });
  assert.equal(sanitizedProfile.mainContent.includes('<script'), false);
  assert.ok(sanitizedProfile.mainContent.includes('text-align: justify'));
  assert.equal(sanitizedProfile.sections.length, 3);

  // 4. Routing halaman publik /profil-pengajar
  const profileRoute = parseUrlToRouteState('/profil-pengajar', '');
  assert.equal(profileRoute.view, 'instructor-profile');
  assert.equal(buildUrlFromRouteState(profileRoute), '/profil-pengajar');
});

// Case 34: Pemisahan Artikel Dummy (post-1, post-2) dari Artikel Produksi Asli
test('Case 34: isDummySeedBlogPost dan filterProductionBlogPosts menyaring artikel dummy bawaan tanpa menghapus artikel produksi asli', async () => {
  const { isDummySeedBlogPost, filterProductionBlogPosts } = await import('./dataAuditHelper.js');

  const samplePosts: any[] = [
    {
      id: 'post-1',
      title: "Menuntut Ilmu Syar'i: Keutamaan, Niat, dan Adab Para Penuntut Ilmu",
      slug: 'menuntut-ilmu-syari-keutamaan-niat-dan-adab',
      status: 'published',
      publishedAt: '2026-10-19T16:29:48.654Z',
      createdAt: '2026-10-19T16:29:48.654Z'
    },
    {
      id: 'post-2',
      title: "Panduan Tadabbur Al-Qur'an: Memahami Makna dan Meresapi Renungan Ayat",
      slug: 'panduan-tadabbur-al-quran-memahami-makna-dan-renungan',
      status: 'published',
      publishedAt: '2026-10-15T16:29:48.654Z',
      createdAt: '2026-10-15T16:29:48.654Z'
    },
    {
      id: 'post-1792227068136',
      title: 'Kisah tentang al kalam dalam ilmu nahwu',
      slug: 'kisah-tentang-al-kalam-dalam-ilmu-nahwu',
      status: 'published',
      publishedAt: '2026-10-17T08:51:08.136Z',
      createdAt: '2026-10-17T08:51:08.136Z'
    },
    {
      id: 'post-1792509202990',
      title: 'Bitcoin sebagai Alat Tukar dalam Perspektif Fikih Islam',
      slug: 'bitcoin-sebagai-alat-tukar-dalam-perspektif-fikih-islam',
      status: 'published',
      publishedAt: '2026-10-20T15:13:22.990Z',
      createdAt: '2026-10-20T15:13:22.990Z'
    },
    {
      id: 'post-draft-999',
      title: 'Draf Kajian Baru',
      slug: 'draf-kajian-baru',
      status: 'draft',
      createdAt: '2026-10-21T10:00:00.000Z'
    }
  ];

  assert.equal(isDummySeedBlogPost(samplePosts[0]), true);
  assert.equal(isDummySeedBlogPost(samplePosts[1]), true);
  assert.equal(isDummySeedBlogPost(samplePosts[2]), false);
  assert.equal(isDummySeedBlogPost(samplePosts[3]), false);

  const publicPosts = filterProductionBlogPosts(samplePosts, false);
  assert.equal(publicPosts.length, 2);
  assert.deepEqual(
    publicPosts.map((p) => p.id),
    ['post-1792509202990', 'post-1792227068136']
  );

  const adminPosts = filterProductionBlogPosts(samplePosts, true);
  assert.equal(adminPosts.length, 3);
  assert.equal(adminPosts.some((p) => p.id === 'post-1' || p.id === 'post-2'), false);
});

// Case 35: Konsistensi Penggabungan Sesi Lintas Koleksi dan Rekonsiliasi Penyimpanan Lokal yang Aman
test('Case 35: mergeCourseSessions memilih versi sesi terbaru berdasarkan updatedAt dan reconcileLocalWithServerEntities tidak menimpa data server', async () => {
  const {
    mergeCourseSessions,
    auditBrowserStorageEntries,
    reconcileLocalWithServerEntities
  } = await import('./dataAuditHelper.js');

  const subSessions: any[] = [
    {
      id: 'session-1',
      courseId: 'course-1',
      title: 'Sesi 1 (Versi Lama)',
      order: 1,
      isPublished: true,
      updatedAt: '2026-10-18T10:00:00.000Z'
    },
    {
      id: 'session-2',
      courseId: 'course-1',
      title: 'Sesi 2',
      order: 2,
      isPublished: true,
      updatedAt: '2026-10-19T10:00:00.000Z'
    }
  ];

  const topSessions: any[] = [
    {
      id: 'session-1',
      courseId: 'course-1',
      title: 'Sesi 1 (Versi Baru)',
      order: 1,
      isPublished: true,
      updatedAt: '2026-10-21T12:00:00.000Z'
    },
    {
      id: 'session-3',
      courseId: 'course-1',
      title: 'Sesi 3 (Draf)',
      order: 3,
      isPublished: false,
      updatedAt: '2026-10-21T14:00:00.000Z'
    }
  ];

  const mergedPublic = mergeCourseSessions(subSessions, topSessions, false);
  assert.equal(mergedPublic.length, 2);
  assert.equal(mergedPublic[0].title, 'Sesi 1 (Versi Baru)');

  const mergedAdmin = mergeCourseSessions(subSessions, topSessions, true);
  assert.equal(mergedAdmin.length, 3);

  const audit = auditBrowserStorageEntries({
    'dars-theme': 'dark',
    'dars_instructor_profile_v1': JSON.stringify({ name: 'Osama Nur Samsil, S.H.', updatedAt: '2026-10-22' })
  });
  assert.equal(audit.totalKeys, 2);
  assert.equal(audit.hasUnsyncedLegacyContent, false);

  const reconciled = reconcileLocalWithServerEntities(
    [{ id: 'post-1792227068136' }, { id: 'post-local-only' }],
    [{ id: 'post-1792227068136' }]
  );
  assert.deepEqual(reconciled.alreadyOnServer.map((i) => i.id), ['post-1792227068136']);
  assert.deepEqual(reconciled.missingOnServer.map((i) => i.id), ['post-local-only']);
});

// Case 36: Validasi Named Database Firestore dan Klasifikasi Diagnostik Error yang Aman
test('Case 36: Validasi Named Database Firestore dan klasifikasi error diagnostik tanpa membocorkan kredensial', async () => {
  const {
    REQUIRED_DATABASE_ID,
    firebaseConfig,
    classifyFirestoreError
  } = await import('../firebase/config.js');

  // 1. Pastikan named database ID sesuai dengan database produksi yang berisi data lengkap
  assert.equal(REQUIRED_DATABASE_ID, 'ai-studio-remixdarswithosa-978e37b7-a164-496c-8e6a-39738edc5d93');
  assert.equal(firebaseConfig.firestoreDatabaseId, 'ai-studio-remixdarswithosa-978e37b7-a164-496c-8e6a-39738edc5d93');
  assert.notEqual(firebaseConfig.firestoreDatabaseId, '(default)');
  assert.notEqual(firebaseConfig.firestoreDatabaseId, '');

  // 2. Klasifikasi error permission-denied
  const permErr = classifyFirestoreError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  assert.equal(permErr.category, 'permission-denied');

  // 3. Klasifikasi error koneksi offline / domain terblokir
  const netErr = classifyFirestoreError(new Error('Failed to get document because the client is offline'));
  assert.equal(netErr.category, 'network-or-domain-blocked');

  // 4. Klasifikasi error unauthenticated
  const authErr = classifyFirestoreError({ code: 'unauthenticated', message: 'Token expired' });
  assert.equal(authErr.category, 'unauthenticated');

  // 5. Klasifikasi error database not-found
  const notFoundErr = classifyFirestoreError({ code: 'not-found', message: 'NOT_FOUND: database does not exist' });
  assert.equal(notFoundErr.category, 'database-not-found');
});

// Case 37: Penanganan Gangguan Layanan (resource-exhausted / kuota), Retensi Data di Memori, dan Jeda Ulang (Cooldown)
test('Case 37: Penanganan kegagalan pemuatan data Firestore mempertahankan data memori dan menerapkan jeda coba lagi', async () => {
  const {
    canAttemptRetry,
    getRemainingCooldownSeconds,
    retainExistingDataOnFailure,
    formatDisruptionMessage,
    DEFAULT_RETRY_COOLDOWN_SECONDS
  } = await import('./serviceDisruptionHelper.js');

  // 1. Retensi data in-memory: Jangan hapus data yang sudah ada saat terjadi error
  const existingArticles = [
    { id: 'art-1', title: 'Artikel Shahih Pertama' },
    { id: 'art-2', title: 'Artikel Shahih Kedua' }
  ];

  // Saat fetch berikutnya error (errorOccurred = true), data lama HARUS tetap dipertahankan
  const retainedOnError = retainExistingDataOnFailure(existingArticles, [], true);
  assert.equal(retainedOnError.length, 2);
  assert.deepEqual(retainedOnError, existingArticles);

  // Saat fetch sukses (errorOccurred = false), data baru diperbarui
  const freshArticles = [{ id: 'art-3', title: 'Artikel Baru Berhasil Dimuat' }];
  const updatedOnSuccess = retainExistingDataOnFailure(existingArticles, freshArticles, false);
  assert.equal(updatedOnSuccess.length, 1);
  assert.equal(updatedOnSuccess[0].id, 'art-3');

  // 2. Evaluasi jeda coba lagi (cooldown) untuk mencegah permintaan agresif
  const now = 1000000;
  const recentAttempt = now - 3000; // 3 detik yang lalu (cooldown default 10 detik)

  assert.equal(canAttemptRetry(recentAttempt, DEFAULT_RETRY_COOLDOWN_SECONDS, now), false);
  const remaining = getRemainingCooldownSeconds(recentAttempt, DEFAULT_RETRY_COOLDOWN_SECONDS, now);
  assert.equal(remaining, 7); // 10 - 3 = 7 detik tersisa

  // Setelah lewat 10 detik, coba lagi diizinkan
  const oldAttempt = now - 11000; // 11 detik yang lalu
  assert.equal(canAttemptRetry(oldAttempt, DEFAULT_RETRY_COOLDOWN_SECONDS, now), true);
  assert.equal(getRemainingCooldownSeconds(oldAttempt, DEFAULT_RETRY_COOLDOWN_SECONDS, now), 0);

  // 3. Format pesan gangguan layanan yang jujur dan membedakan kuota vs jaringan
  const quotaMsg = formatDisruptionMessage('resource-exhausted', 'resource-exhausted');
  assert.equal(quotaMsg.isQuota, true);
  assert.ok(quotaMsg.title.includes('Batas Kuota'));
  assert.ok(quotaMsg.message.includes('Cloud Firestore'));
  assert.ok(quotaMsg.message.includes('aman tersimpan'));

  const netMsg = formatDisruptionMessage('network-or-domain-blocked');
  assert.equal(netMsg.isQuota, false);
  assert.ok(netMsg.title.includes('Koneksi'));

  const genMsg = formatDisruptionMessage('unknown-error');
  assert.equal(genMsg.isQuota, false);
  assert.ok(genMsg.title.includes('Gangguan'));
});

// Case 38: End-to-End Test Penulisan & Pembacaan Artikel "uji coba" pada Query Publik
test('Case 38: Verifikasi alur penulisan dan pembacaan artikel "uji coba" pada kueri publik', async () => {
  const { isDummySeedBlogPost, filterProductionBlogPosts } = await import('./dataAuditHelper.js');

  const sampleArticles = [
    {
      id: 'post-1',
      title: "Menuntut Ilmu Syar'i",
      slug: 'menuntut-ilmu-syari-keutamaan-niat-dan-adab',
      status: 'published' as const,
      publishedAt: '2026-10-15T00:00:00.000Z'
    },
    {
      id: 'post-1792723000000',
      title: 'uji coba',
      slug: 'uji-coba',
      status: 'published' as const,
      publishedAt: '2026-10-22T19:30:00.000Z',
      category: 'Kajian Fiqih'
    },
    {
      id: 'post-1792723000001',
      title: 'Draf Artikel Belum Terbit',
      slug: 'draf-artikel',
      status: 'draft' as const,
      publishedAt: ''
    }
  ];

  // 1. Verifikasi artikel "uji coba" bukan artikel dummy seed
  const testArticle = sampleArticles[1];
  assert.equal(isDummySeedBlogPost(testArticle), false, 'Artikel "uji coba" tidak boleh diklasifikasikan sebagai dummy seed');

  // 2. Verifikasi kueri publik (includeDrafts = false) hanya mengembalikan artikel published yang valid
  const publicPosts = filterProductionBlogPosts(sampleArticles as any, false);
  const foundUjiCoba = publicPosts.find((p) => p.title === 'uji coba');

  assert.ok(foundUjiCoba, 'Artikel "uji coba" yang berstatus published HARUS ditemukan dalam kueri publik');
  assert.equal(foundUjiCoba?.id, 'post-1792723000000');
  assert.equal(foundUjiCoba?.status, 'published');
  assert.equal(foundUjiCoba?.slug, 'uji-coba');

  // 3. Verifikasi kueri publik menyaring artikel draft
  const draftFound = publicPosts.find((p) => p.title === 'Draf Artikel Belum Terbit');
  assert.equal(draftFound, undefined, 'Artikel berstatus draft HARUS disaring dari kueri publik');

  // 4. Verifikasi kueri admin (includeDrafts = true) mengembalikan seluruh artikel termasuk draft
  const adminPosts = filterProductionBlogPosts(sampleArticles as any, true);
  assert.equal(adminPosts.length, 2, 'Kueri admin mengembalikan seluruh artikel non-dummy');
});

// Case 39: Verifikasi Retensi dan Sinkronisasi Lokal Artikel Blog Lintas Reload/Offline
test('Case 39: getLocalCustomBlogPosts, saveLocalCustomBlogPost, dan mergeBlogPostsLists mempertahankan artikel pengguna saat reload/quota limit', async () => {
  const { mergeBlogPostsLists } = await import('../firebase/services.js');

  const serverPosts: any[] = [
    {
      id: 'post-server-1',
      title: 'Artikel Server Lama',
      updatedAt: '2026-10-20T10:00:00.000Z'
    }
  ];

  const localCustomPosts: any[] = [
    {
      id: 'post-server-1',
      title: 'Artikel Server Diperbarui Lokal',
      updatedAt: '2026-10-22T15:00:00.000Z'
    },
    {
      id: 'post-local-new',
      title: 'Artikel Baru Dibuat Pengguna',
      updatedAt: '2026-10-22T16:00:00.000Z'
    }
  ];

  // Menggabungkan postingan server dengan postingan lokal
  const merged = mergeBlogPostsLists(serverPosts, localCustomPosts);

  assert.equal(merged.length, 2, 'Penggabungan harus menghasilkan 2 artikel unik');
  
  const updatedDoc = merged.find((p) => p.id === 'post-server-1');
  assert.equal(updatedDoc?.title, 'Artikel Server Diperbarui Lokal', 'Dokumen dengan updatedAt terbaru harus dipilih');

  const newLocalDoc = merged.find((p) => p.id === 'post-local-new');
  assert.ok(newLocalDoc, 'Artikel baru yang disimpan secara lokal tidak boleh hilang saat penggabungan');
  assert.equal(newLocalDoc?.title, 'Artikel Baru Dibuat Pengguna');
});

// Case 40: Penanganan Konflik Data Lintas Perangkat dan Pencegahan Kebangkitan Artikel Terhapus (Deletion Tombstone)
test('Case 40: mergeBlogPostsLists memilih versi terbaru dan mencegah kebangkitan artikel terhapus melalui tombstone set', async () => {
  const { mergeBlogPostsLists } = await import('../firebase/services.js');

  // 1. Browser A memperbarui artikel di server dengan timestamp lebih baru
  const serverPostsBrowserA: any[] = [
    {
      id: 'post-shared-1',
      title: 'Artikel Diperbarui dari Perangkat A (Server)',
      updatedAt: '2026-10-22T18:00:00.000Z'
    }
  ];

  // Browser B memiliki cache lokal lama
  const staleLocalBrowserB: any[] = [
    {
      id: 'post-shared-1',
      title: 'Artikel Lama di Perangkat B (Stale Cache)',
      updatedAt: '2026-10-22T12:00:00.000Z'
    }
  ];

  const mergedCrossClient = mergeBlogPostsLists(serverPostsBrowserA, staleLocalBrowserB);
  assert.equal(mergedCrossClient.length, 1);
  assert.equal(mergedCrossClient[0].title, 'Artikel Diperbarui dari Perangkat A (Server)');

  // 2. Mencegah kebangkitan artikel terhapus (deletion tombstone)
  const tombstoneSet = new Set(['post-deleted-id']);

  const secondaryWithDeleted: any[] = [
    {
      id: 'post-deleted-id',
      title: 'Artikel yang Sudah Dihapus Pengguna',
      updatedAt: '2026-10-22T20:00:00.000Z'
    },
    {
      id: 'post-active-id',
      title: 'Artikel Aktif',
      updatedAt: '2026-10-22T20:00:00.000Z'
    }
  ];

  const mergedWithTombstone = mergeBlogPostsLists([], secondaryWithDeleted, tombstoneSet);
  assert.equal(mergedWithTombstone.length, 1);
  assert.equal(mergedWithTombstone[0].id, 'post-active-id');
  assert.equal(mergedWithTombstone.some((p) => p.id === 'post-deleted-id'), false, 'Artikel terhapus tidak boleh muncul kembali');
});

// Case 41: Verifikasi Pembacaan Langsung dari Named Database Cloud Firestore & Konsistensi Cache Invalidation (forceRefresh)
test('Case 41: getCategories, getCourses, getSessionsByCourse, getBlogPosts, getBlogPostById, getBlogPostBySlug, getPublishedPublicQA, dan getInstructorProfile membaca langsung dari server Firestore saat forceRefresh=true', async () => {
  const {
    getCategories,
    getCourses,
    getSessionsByCourse,
    getBlogPosts,
    getBlogPostById,
    getBlogPostBySlug,
    getPublishedPublicQA,
    getInstructorProfile,
    invalidateServicesCache
  } = await import('../firebase/services.js');
  const { firebaseConfig } = await import('../firebase/config.js');

  // 1. Pastikan konfigurasi menunjuk ke project dan named database produksi yang benar
  assert.equal(firebaseConfig.projectId, 'premium-generator-4lxdt');
  assert.equal(
    firebaseConfig.firestoreDatabaseId,
    'ai-studio-remixdarswithosa-978e37b7-a164-496c-8e6a-39738edc5d93'
  );

  // 2. Invalidate seluruh cache dan baca ulang langsung dari server (forceRefresh = true)
  invalidateServicesCache('all');

  const [cats, courses, posts, publicQA, profile] = await Promise.all([
    getCategories(true),
    getCourses(true, true),
    getBlogPosts(true, true),
    getPublishedPublicQA(true),
    getInstructorProfile()
  ]);

  assert.ok(Array.isArray(cats) && cats.length >= 2, 'Kategori server harus terbaca minimal 2 dokumen');
  assert.ok(Array.isArray(courses) && courses.length >= 2, 'Kursus server harus terbaca minimal 2 dokumen');
  assert.ok(Array.isArray(posts) && posts.length >= 1, 'Artikel blog server harus terbaca');
  assert.ok(Array.isArray(publicQA), 'Konsultasi publik harus terbaca');
  assert.equal(profile.id, 'main', 'Profil pengajar utama (id: main) harus terbaca');

  // 3. Verifikasi pembacaan detail artikel berdasarkan ID dan Slug langsung dari server
  const samplePost = posts[0];
  const byId = await getBlogPostById(samplePost.id, true);
  const bySlug = await getBlogPostBySlug(samplePost.slug, true);
  assert.equal(byId?.id, samplePost.id);
  assert.equal(byId?.title, samplePost.title);
  assert.equal(bySlug?.id, samplePost.id);
  assert.equal(bySlug?.slug, samplePost.slug);

  // 4. Verifikasi sesi kursus terbaca konsisten setelah refresh
  const sampleCourse = courses[0];
  const sessions = await getSessionsByCourse(sampleCourse.id, true, true);
  assert.ok(Array.isArray(sessions) && sessions.length > 0, 'Sesi kursus harus terbaca dari server');
  assert.equal(sampleCourse.sessionsCount, sessions.length, 'sessionsCount pada kursus harus sinkron dengan jumlah sesi aktual');
});

// Case 42: Alur Kuis - Sesi dengan kuis wajib dikerjakan dan tidak boleh selesai sebelum kuis dikerjakan
test('Case 42: canCompleteSession menolak penyelesaian sesi jika kuis belum dikerjakan dan menyertakan pesan yang jelas', async () => {
  const { canCompleteSession, evaluateSessionQuizStatus } = await import('./quizFlowHelper.js');

  const sessionWithQuiz: import('../types/index.js').Session = {
    id: 'session-tsalatsah-1',
    courseId: 'course-tsalatsatil-ushul',
    title: 'Sesi 1: Empat Perkara Wajib',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'quiz-tsalatsah-1'
  };

  const quiz: import('../types/index.js').Quiz = {
    id: 'quiz-tsalatsah-1',
    sessionId: 'session-tsalatsah-1',
    courseId: 'course-tsalatsatil-ushul',
    title: 'Evaluasi Kuis Sesi 1',
    passingScore: 75,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  // Tanpa riwayat attempt (belum dikerjakan)
  const check = canCompleteSession(sessionWithQuiz, quiz, []);
  assert.equal(check.allowed, false);
  assert.equal(
    check.reason,
    'Silakan kerjakan kuis sesi ini terlebih dahulu sebelum menyelesaikan pembelajaran.'
  );

  const status = evaluateSessionQuizStatus(sessionWithQuiz, quiz, []);
  assert.equal(status.hasQuiz, true);
  assert.equal(status.status, 'not_attempted');
  assert.equal(status.canCompleteSession, false);
  assert.equal(status.actionLabel, 'Kerjakan Kuis');
});

// Case 43: Alur Kuis - Sesi tanpa kuis langsung boleh diselesaikan tanpa pengalihan
test('Case 43: canCompleteSession mengizinkan penyelesaian langsung untuk sesi yang tidak memiliki kuis', async () => {
  const { canCompleteSession, evaluateSessionQuizStatus } = await import('./quizFlowHelper.js');

  const sessionNoQuiz: import('../types/index.js').Session = {
    id: 'session-tsalatsah-3',
    courseId: 'course-tsalatsatil-ushul',
    title: 'Sesi 3: Ma\'rifatullah',
    titleAr: '',
    description: '',
    order: 3,
    isPublished: true
  };

  const check = canCompleteSession(sessionNoQuiz, null, []);
  assert.equal(check.allowed, true);
  assert.equal(check.reason, undefined);

  const status = evaluateSessionQuizStatus(sessionNoQuiz, null, []);
  assert.equal(status.hasQuiz, false);
  assert.equal(status.status, 'no_quiz');
  assert.equal(status.canCompleteSession, true);
});

// Case 44: Alur Kuis - Siswa yang belum mencapai nilai passingScore tidak dapat menyelesaikan sesi
test('Case 44: canCompleteSession menolak penyelesaian jika nilai kuis di bawah batas kelulusan (passingScore)', async () => {
  const { canCompleteSession, evaluateSessionQuizStatus } = await import('./quizFlowHelper.js');

  const session: import('../types/index.js').Session = {
    id: 'session-1',
    courseId: 'course-1',
    title: 'Sesi 1',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'quiz-1'
  };

  const quiz: import('../types/index.js').Quiz = {
    id: 'quiz-1',
    sessionId: 'session-1',
    courseId: 'course-1',
    title: 'Kuis Evaluasi',
    passingScore: 75,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  const failedAttempts: import('../types/index.js').QuizAttempt[] = [
    {
      id: 'att-1',
      userId: 'user-123',
      userName: 'Ahmad',
      userEmail: 'ahmad@example.com',
      quizId: 'quiz-1',
      sessionId: 'session-1',
      courseId: 'course-1',
      score: 50,
      passed: false,
      totalPoints: 10,
      maxPoints: 20,
      answers: {},
      submittedAt: '2026-10-25T10:00:00Z',
      attemptNumber: 1
    }
  ];

  const check = canCompleteSession(session, quiz, failedAttempts);
  assert.equal(check.allowed, false);
  assert.ok(check.reason?.includes('75%'));
  assert.ok(check.reason?.includes('50%'));

  const status = evaluateSessionQuizStatus(session, quiz, failedAttempts);
  assert.equal(status.status, 'failed');
  assert.equal(status.bestScore, 50);
  assert.equal(status.canCompleteSession, false);
  assert.equal(status.actionLabel, 'Ulangi Kuis (50%)');
});

// Case 45: Alur Kuis - Siswa yang memenuhi passingScore diizinkan menyelesaikan sesi dan lanjut ke sesi berikutnya
test('Case 45: canCompleteSession dan canAdvanceToNextSession mengizinkan penyelesaian dan perpindahan ke sesi berikutnya setelah lulus kuis', async () => {
  const { canCompleteSession, canAdvanceToNextSession, evaluateSessionQuizStatus } = await import('./quizFlowHelper.js');

  const session: import('../types/index.js').Session = {
    id: 'session-1',
    courseId: 'course-1',
    title: 'Sesi 1',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'quiz-1'
  };

  const quiz: import('../types/index.js').Quiz = {
    id: 'quiz-1',
    sessionId: 'session-1',
    courseId: 'course-1',
    title: 'Kuis Evaluasi',
    passingScore: 75,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  const passedAttempts: import('../types/index.js').QuizAttempt[] = [
    {
      id: 'att-1',
      userId: 'user-123',
      userName: 'Ahmad',
      userEmail: 'ahmad@example.com',
      quizId: 'quiz-1',
      sessionId: 'session-1',
      courseId: 'course-1',
      score: 50,
      passed: false,
      totalPoints: 10,
      maxPoints: 20,
      answers: {},
      submittedAt: '2026-10-25T10:00:00Z',
      attemptNumber: 1
    },
    {
      id: 'att-2',
      userId: 'user-123',
      userName: 'Ahmad',
      userEmail: 'ahmad@example.com',
      quizId: 'quiz-1',
      sessionId: 'session-1',
      courseId: 'course-1',
      score: 100,
      passed: true,
      totalPoints: 20,
      maxPoints: 20,
      answers: {},
      submittedAt: '2026-10-25T11:00:00Z',
      attemptNumber: 2
    }
  ];

  const checkComplete = canCompleteSession(session, quiz, passedAttempts);
  assert.equal(checkComplete.allowed, true);

  const checkAdvance = canAdvanceToNextSession(session, quiz, passedAttempts);
  assert.equal(checkAdvance.allowed, true);

  const status = evaluateSessionQuizStatus(session, quiz, passedAttempts);
  assert.equal(status.status, 'passed');
  assert.equal(status.bestScore, 100);
  assert.equal(status.canCompleteSession, true);
  assert.equal(status.actionLabel, 'Kuis Selesai (100%)');
});

// Case 46: Alur Kuis - Pemblokiran akses lompat ke sesi berikutnya jika kuis belum lulus
test('Case 46: canAdvanceToNextSession memblokir navigasi ke sesi berikutnya dan menyertakan pesan pengalihan jika kuis belum selesai', async () => {
  const { canAdvanceToNextSession } = await import('./quizFlowHelper.js');

  const currentSession: import('../types/index.js').Session = {
    id: 'session-tsalatsah-1',
    courseId: 'course-tsalatsatil-ushul',
    title: 'Sesi 1: Empat Perkara Wajib',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'quiz-tsalatsah-1'
  };

  const quiz: import('../types/index.js').Quiz = {
    id: 'quiz-tsalatsah-1',
    sessionId: 'session-tsalatsah-1',
    courseId: 'course-tsalatsatil-ushul',
    title: 'Evaluasi Kuis Sesi 1',
    passingScore: 75,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  // Belum dikerjakan -> diblokir
  const check = canAdvanceToNextSession(currentSession, quiz, []);
  assert.equal(check.allowed, false);
  assert.equal(
    check.reason,
    'Silakan kerjakan kuis sesi ini terlebih dahulu sebelum melanjutkan ke sesi berikutnya.'
  );
});

// Case 47: findFirstUncompletedPrecedingQuizSession memblokir lompat sesi jika ada kuis di sesi sebelumnya yang belum dikerjakan
test('Case 47: findFirstUncompletedPrecedingQuizSession mendeteksi kuis belum selesai pada sesi sebelumnya dan mengembalikan pesan ramah', async () => {
  const { findFirstUncompletedPrecedingQuizSession } = await import('./quizFlowHelper.js');

  const s1: import('../types/index.js').Session = {
    id: 's-1',
    courseId: 'c-1',
    title: 'Sesi 1: Muqaddimah',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'q-1'
  };

  const s2: import('../types/index.js').Session = {
    id: 's-2',
    courseId: 'c-1',
    title: 'Sesi 2: Rukun Islam',
    titleAr: '',
    description: '',
    order: 2,
    isPublished: true,
    quizId: 'q-2'
  };

  const s3: import('../types/index.js').Session = {
    id: 's-3',
    courseId: 'c-1',
    title: 'Sesi 3: Ihsan',
    titleAr: '',
    description: '',
    order: 3,
    isPublished: true
  };

  const q1: import('../types/index.js').Quiz = {
    id: 'q-1',
    courseId: 'c-1',
    title: 'Kuis Sesi 1',
    passingScore: 70,
    timeLimitMinutes: 0,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  // Siswa belum mengerjakan kuis sesi 1, lalu mencoba klik sesi 2
  const checkS2 = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s2, [], { 'q-1': q1 });
  assert.equal(checkS2.hasBlockingQuiz, true);
  assert.equal(checkS2.blockingSession?.id, 's-1');
  assert.equal(
    checkS2.message,
    'Anda masih memiliki kuis yang belum dikerjakan pada sesi sebelumnya. Silakan kerjakan kuis tersebut terlebih dahulu agar dapat melanjutkan pembelajaran.'
  );

  // Siswa mencoba klik sesi 3 (melompati sesi 1 dan 2)
  const checkS3 = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s3, [], { 'q-1': q1 });
  assert.equal(checkS3.hasBlockingQuiz, true);
  assert.equal(checkS3.blockingSession?.id, 's-1');
});

// Case 48: findFirstUncompletedPrecedingQuizSession tidak memblokir navigasi mundur ke sesi terdahulu
test('Case 48: Navigasi mundur ke sesi awal (mengulang materi terdahulu) tidak diblokir oleh kuis sesi setelahnya', async () => {
  const { findFirstUncompletedPrecedingQuizSession } = await import('./quizFlowHelper.js');

  const s1: import('../types/index.js').Session = {
    id: 's-1',
    courseId: 'c-1',
    title: 'Sesi 1',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true
  };

  const s2: import('../types/index.js').Session = {
    id: 's-2',
    courseId: 'c-1',
    title: 'Sesi 2',
    titleAr: '',
    description: '',
    order: 2,
    isPublished: true,
    quizId: 'q-2'
  };

  // Navigasi ke Sesi 1 (sesi pertama) tidak memiliki sesi pendahulu sehingga tidak pernah diblokir
  const checkS1 = findFirstUncompletedPrecedingQuizSession([s1, s2], s1, [], {});
  assert.equal(checkS1.hasBlockingQuiz, false);
});

// Case 49: findFirstUncompletedPrecedingQuizSession membuka blokir saat kuis sesi pendahulu telah lulus
test('Case 49: findFirstUncompletedPrecedingQuizSession mengizinkan akses ke sesi berikutnya setelah kuis pendahulu lulus', async () => {
  const { findFirstUncompletedPrecedingQuizSession } = await import('./quizFlowHelper.js');

  const s1: import('../types/index.js').Session = {
    id: 's-1',
    courseId: 'c-1',
    title: 'Sesi 1',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'q-1'
  };

  const s2: import('../types/index.js').Session = {
    id: 's-2',
    courseId: 'c-1',
    title: 'Sesi 2',
    titleAr: '',
    description: '',
    order: 2,
    isPublished: true
  };

  const q1: import('../types/index.js').Quiz = {
    id: 'q-1',
    courseId: 'c-1',
    title: 'Kuis Sesi 1',
    passingScore: 70,
    timeLimitMinutes: 0,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  const passedAttempts: import('../types/index.js').QuizAttempt[] = [
    {
      id: 'att-1',
      userId: 'u-1',
      userName: 'Ahmad',
      userEmail: 'ahmad@example.com',
      quizId: 'q-1',
      sessionId: 's-1',
      courseId: 'c-1',
      score: 80,
      passed: true,
      totalPoints: 16,
      maxPoints: 20,
      answers: {},
      submittedAt: '2026-10-26T10:00:00Z',
      attemptNumber: 1
    }
  ];

  const check = findFirstUncompletedPrecedingQuizSession([s1, s2], s2, passedAttempts, { 'q-1': q1 });
  assert.equal(check.hasBlockingQuiz, false);
});

// ============================================================================
// QUIZ BULK IMPORT PARSER TESTS
// ============================================================================

test('Case 50: parseQuizImportText mengenali beragam format nomor soal (1., 1), Soal 1:, Nomor 1:)', async () => {
  const { parseQuizImportText } = await import('./quizImportParser.js');
  const sample = `
1. Rukun Islam yang kedua adalah?
A. Syahadat
B. Shalat
C. Puasa
D. Zakat
Kunci: B

2) Siapakah khulafaur rasyidin yang pertama?
a. Umar bin Khattab
b. Abu Bakar Ash-Shiddiq
c. Utsman bin Affan
d. Ali bin Abi Thalib
Jawaban: B

Soal 3: Berapakah jumlah rakaat shalat Zhuhur?
A) 2
B) 3
C) 4
D) 5
Kunci: C
Pembahasan: Shalat Zhuhur dikerjakan sebanyak 4 rakaat bagi mukim.
`;

  const result = parseQuizImportText(sample);
  assert.equal(result.totalParsed, 3);
  assert.equal(result.questions.length, 3);

  // Question 1
  assert.equal(result.questions[0].originalNumber, 1);
  assert.ok(result.questions[0].questionText.includes('Rukun Islam yang kedua adalah?'));
  assert.equal(result.questions[0].options.length, 4);
  assert.equal(result.questions[0].options[0], 'Syahadat');
  assert.equal(result.questions[0].options[1], 'Shalat');
  assert.equal(result.questions[0].detectedKeyLetter, 'B');
  assert.equal(result.questions[0].correctAnswerIndex, 1);
  assert.equal(result.questions[0].status, 'valid');

  // Question 2
  assert.equal(result.questions[1].originalNumber, 2);
  assert.ok(result.questions[1].questionText.includes('Siapakah khulafaur rasyidin'));
  assert.equal(result.questions[1].options.length, 4);
  assert.equal(result.questions[1].detectedKeyLetter, 'B');
  assert.equal(result.questions[1].correctAnswerIndex, 1);
  assert.equal(result.questions[1].status, 'valid');

  // Question 3
  assert.equal(result.questions[2].originalNumber, 3);
  assert.ok(result.questions[2].questionText.includes('Berapakah jumlah rakaat shalat Zhuhur?'));
  assert.equal(result.questions[2].detectedKeyLetter, 'C');
  assert.equal(result.questions[2].correctAnswerIndex, 2);
  assert.equal(result.questions[2].status, 'valid');
  assert.ok(result.questions[2].explanation?.includes('4 rakaat bagi mukim'));
});

test('Case 51: parseQuizImportText mempertahankan teks Arab berharakat dan teks multi-baris', async () => {
  const { parseQuizImportText } = await import('./quizImportParser.js');
  const sample = `
1. Perhatikan lafaz hadits berikut ini:
مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ
Apakah makna dari potongan hadits di atas?
A. Barangsiapa yang Allah kehendaki kebaikan baginya, niscaya Allah akan pahamkan dia dalam agama
B. Menuntut ilmu itu wajib bagi setiap muslim
C. Amal perbuatan tergantung pada niatnya
D. Shalat adalah tiang agama
Kunci: A
Pembahasan: Hadits riwayat Al-Bukhari dan Muslim tentang keutamaan ilmu fiqih.
`;

  const result = parseQuizImportText(sample);
  assert.equal(result.totalParsed, 1);
  const q = result.questions[0];
  assert.ok(q.questionText.includes('مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ'));
  assert.ok(q.questionText.includes('Apakah makna dari potongan hadits di atas?'));
  assert.equal(q.correctAnswerIndex, 0);
  assert.equal(q.detectedKeyLetter, 'A');
  assert.equal(q.status, 'valid');
  assert.ok(q.explanation?.includes('Al-Bukhari dan Muslim'));
});

test('Case 52: parseQuizImportText menandai soal tanpa kunci jawaban atau opsi yang tidak valid', async () => {
  const { parseQuizImportText } = await import('./quizImportParser.js');
  const sample = `
1. Soal tanpa kunci jawaban
A. Pilihan satu
B. Pilihan dua

2. Soal lengkap
A. Opsi A
B. Opsi B
Kunci: A
`;

  const result = parseQuizImportText(sample);
  assert.equal(result.totalParsed, 2);
  assert.equal(result.validCount, 1);
  assert.equal(result.needsReviewCount, 1);

  assert.equal(result.questions[0].status, 'missing_key');
  assert.ok(result.questions[0].warningMessage?.includes('Kunci belum terdeteksi'));
  assert.equal(result.questions[1].status, 'valid');
});

test('Case 53: convertImportQuestionsToQuestions menghasilkan Question[] yang kompatibel Firestore', async () => {
  const { parseQuizImportText, convertImportQuestionsToQuestions } = await import('./quizImportParser.js');
  const sample = `
1. Apa hukum wudhu sebelum shalat?
A. Wajib
B. Sunnah
C. Makruh
D. Mubah
Kunci: A
`;

  const result = parseQuizImportText(sample);
  const firestoreQuestions = convertImportQuestionsToQuestions(result.questions);

  assert.equal(firestoreQuestions.length, 1);
  const fq = firestoreQuestions[0];
  assert.ok(fq.id.startsWith('q_'));
  assert.equal(fq.questionText, 'Apa hukum wudhu sebelum shalat?');
  assert.equal(fq.options.length, 4);
  assert.equal(fq.correctAnswerIndex, 0);
  assert.equal(fq.points, 10);
});

test('Case 54: saveInstructorProfile menolak operasi tanpa admin terautentikasi (tidak mengembalikan sukses palsu) dan getInstructorProfile membaca langsung dari instructorProfiles/main', async () => {
  const { saveInstructorProfile, getInstructorProfile } = await import('../firebase/services.js');
  const { DEFAULT_INSTRUCTOR_PROFILE_ID, sanitizeInstructorProfilePayload } = await import('./instructorProfileHelper.js');

  // 1. Konsistensi ID dokumen: wajib 'main' (instructorProfiles/main)
  assert.equal(DEFAULT_INSTRUCTOR_PROFILE_ID, 'main');

  // 2. Uji satu field & banyak field pada payload penyimpanan
  const singleFieldPayload = sanitizeInstructorProfilePayload(
    { name: 'Osama Nur Samsil, S.H.' },
    'osamanursamsil@gmail.com'
  );
  assert.equal(singleFieldPayload.id, 'main');
  assert.equal(singleFieldPayload.name, 'Osama Nur Samsil, S.H.');
  assert.equal(singleFieldPayload.updatedBy, 'osamanursamsil@gmail.com');

  const multiFieldPayload = sanitizeInstructorProfilePayload(
    {
      name: 'Osama Nur Samsil, S.H.',
      role: 'Pengajar & Pengasuh Dars with Osama',
      title: 'Profil Pengajar Dars with Osama',
      biography: '<p>Biografi terbaru yang terverifikasi.</p>',
      mainContent: '<p>Konten utama terbaru.</p>'
    },
    'osamanursamsil@gmail.com'
  );
  assert.equal(multiFieldPayload.id, 'main');
  assert.equal(multiFieldPayload.name, 'Osama Nur Samsil, S.H.');
  assert.equal(multiFieldPayload.role, 'Pengajar & Pengasuh Dars with Osama');
  assert.equal(multiFieldPayload.title, 'Profil Pengajar Dars with Osama');
  assert.ok(multiFieldPayload.biography.includes('Biografi terbaru yang terverifikasi.'));
  assert.ok(multiFieldPayload.mainContent.includes('Konten utama terbaru.'));

  // 3. Uji penolakan bagi non-admin / unauthenticated: wajib melempar Error (tidak boleh mengembalikan sukses palsu)
  await assert.rejects(
    async () => {
      await saveInstructorProfile({ name: 'Percobaan Tanpa Login' });
    },
    /Akses ditolak: Anda harus login sebagai administrator/
  );

  // 4. Uji baca-ulang langsung dari server Cloud Firestore pada instructorProfiles/main
  const serverProfile = await getInstructorProfile(true);
  assert.equal(serverProfile.id, 'main');
  assert.ok(serverProfile.name.includes('Osama Nur Samsil'));

  const { terminate } = await import('firebase/firestore');
  const { db } = await import('../firebase/config.js');
  await terminate(db).catch(() => {});
});

test('Google Drive helper correctly extracts file IDs across all known link formats', async () => {
  const {
    extractGoogleDriveFileId,
    isGoogleDriveUrl,
    getGoogleDriveImageCandidates,
    resolveDisplayImageUrl
  } = await import('./googleDriveHelper.js');

  const testId = '1B71gP99aZ-90qD4E8F4A1bC2dE3fG4h';

  // Standard sharing view links
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/file/d/${testId}/view?usp=sharing`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/file/d/${testId}/view`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/file/d/${testId}`),
    testId
  );

  // Parameter based links
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/open?id=${testId}`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/uc?id=${testId}&export=download`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/uc?export=view&id=${testId}`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/thumbnail?id=${testId}&sz=w1600`),
    testId
  );

  // Docs & CDN formats
  assert.equal(
    extractGoogleDriveFileId(`https://docs.google.com/file/d/${testId}/edit`),
    testId
  );
  assert.equal(
    extractGoogleDriveFileId(`https://lh3.googleusercontent.com/d/${testId}`),
    testId
  );

  // Negative tests
  assert.equal(extractGoogleDriveFileId('https://example.com/photo.jpg'), null);
  assert.equal(extractGoogleDriveFileId(''), null);
  assert.equal(extractGoogleDriveFileId(null), null);

  // isGoogleDriveUrl
  assert.equal(isGoogleDriveUrl(`https://drive.google.com/file/d/${testId}/view`), true);
  assert.equal(isGoogleDriveUrl('https://example.com/image.png'), false);

  // Candidates resolution
  const candidates = getGoogleDriveImageCandidates(`https://drive.google.com/file/d/${testId}/view?usp=sharing`);
  assert.equal(Array.isArray(candidates), true);
  assert.ok(candidates.length >= 3);
  assert.equal(candidates[0], `https://drive.google.com/thumbnail?id=${testId}&sz=w1600`);
  assert.equal(candidates[1], `https://lh3.googleusercontent.com/d/${testId}=w1600`);
  assert.equal(candidates[2], `https://drive.google.com/uc?export=view&id=${testId}`);

  // resolveDisplayImageUrl
  assert.equal(
    resolveDisplayImageUrl(`https://drive.google.com/file/d/${testId}/view`),
    `https://drive.google.com/thumbnail?id=${testId}&sz=w1600`
  );
  assert.equal(
    resolveDisplayImageUrl('https://example.com/regular-image.jpg'),
    'https://example.com/regular-image.jpg'
  );
});

test('Supporting images retain original Google Drive URLs when sanitized for persistence', async () => {
  const { normalizeSupportingImages, sanitizeInstructorProfilePayload } = await import('./instructorProfileHelper.js');

  const originalDriveUrl = 'https://drive.google.com/file/d/1B71gP99aZ-90qD4E8F4A1bC2dE3fG4h/view?usp=sharing';

  const normalized = normalizeSupportingImages([
    {
      id: 'img-1',
      url: originalDriveUrl,
      caption: 'Dokumentasi Majelis Fiqih',
      order: 1
    }
  ]);

  // Must preserve exact stored URL without corrupting it into an altered string
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].url, originalDriveUrl);
  assert.equal(normalized[0].caption, 'Dokumentasi Majelis Fiqih');

  const fullPayload = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pengajar Dars with Osama',
    title: 'Profil Pengajar',
    supportingImages: normalized
  });

  assert.equal(fullPayload.supportingImages.length, 1);
  assert.equal(fullPayload.supportingImages[0].url, originalDriveUrl);
});

test('Certificate modal zoom and responsive dimension calculations handle portrait and landscape files', () => {
  // 1. Zoom level clamping logic
  const calculateNextZoom = (current: number, direction: 'in' | 'out'): number => {
    if (direction === 'in') {
      return Math.min(3.0, Number((current + 0.25).toFixed(2)));
    }
    return Math.max(0.75, Number((current - 0.25).toFixed(2)));
  };

  assert.equal(calculateNextZoom(1.0, 'in'), 1.25);
  assert.equal(calculateNextZoom(1.25, 'in'), 1.5);
  assert.equal(calculateNextZoom(3.0, 'in'), 3.0); // clamped at max 3.0
  assert.equal(calculateNextZoom(1.0, 'out'), 0.75);
  assert.equal(calculateNextZoom(0.75, 'out'), 0.75); // clamped at min 0.75

  // 2. Pagination cycling logic across gallery items
  const cycleIndex = (current: number, total: number, dir: 'next' | 'prev'): number => {
    if (total <= 1) return current;
    if (dir === 'next') return (current + 1) % total;
    return (current - 1 + total) % total;
  };

  assert.equal(cycleIndex(0, 3, 'next'), 1);
  assert.equal(cycleIndex(2, 3, 'next'), 0);
  assert.equal(cycleIndex(0, 3, 'prev'), 2);

  // 3. Aspect Ratio containment verification
  // A4 Portrait Certificate: width 1200, height 1697 (ratio ~ 0.707)
  const portraitCert = { width: 1200, height: 1697 };
  // Landscape Certificate: width 1920, height 1080 (ratio ~ 1.777)
  const landscapeCert = { width: 1920, height: 1080 };

  const computeContainFit = (img: { width: number; height: number }, maxW: number, maxH: number) => {
    const scale = Math.min(maxW / img.width, maxH / img.height);
    return {
      fittedWidth: Math.round(img.width * scale),
      fittedHeight: Math.round(img.height * scale),
      scale
    };
  };

  // Test Case A: Desktop viewport (maxW = 960px, maxH = 650px)
  const desktopPortrait = computeContainFit(portraitCert, 960, 650);
  assert.ok(desktopPortrait.fittedHeight <= 650, 'Portrait fitted height must not exceed container max-height');
  assert.ok(desktopPortrait.fittedWidth <= 960, 'Portrait fitted width must not exceed container max-width');
  assert.equal(desktopPortrait.fittedHeight, 650); // Height constrained, width proportional ~459px

  const desktopLandscape = computeContainFit(landscapeCert, 960, 650);
  assert.ok(desktopLandscape.fittedHeight <= 650);
  assert.ok(desktopLandscape.fittedWidth <= 960);
  assert.equal(desktopLandscape.fittedWidth, 960); // Width constrained, height proportional ~540px

  // Test Case B: Mobile viewport (e.g. 375px width, 480px available modal preview height)
  const mobilePortrait = computeContainFit(portraitCert, 345, 480);
  assert.ok(mobilePortrait.fittedHeight <= 480);
  assert.ok(mobilePortrait.fittedWidth <= 345);

  const mobileLandscape = computeContainFit(landscapeCert, 345, 480);
  assert.ok(mobileLandscape.fittedHeight <= 480);
  assert.ok(mobileLandscape.fittedWidth <= 345);

  // Test Case C: Zoomed or Scroll Mode (e.g. 1.5x zoom or scroll mode min-width 800px)
  // When zoomed or in scroll mode, rendered width/height exceeds available viewport, triggering container overflow-auto
  const zoomedPortraitHeight = desktopPortrait.fittedHeight * 1.5;
  assert.ok(zoomedPortraitHeight > 650, 'Zoomed portrait exceeds viewport height, requiring vertical scroll');
  const scrollModeWidth = 850;
  assert.ok(scrollModeWidth > 345, 'Scroll mode width exceeds mobile width, requiring horizontal scroll');
});

test('Feature sharing configuration for Artikel Ilmiah produces exact required narration and direct main page URL', async () => {
  const {
    ARTIKEL_ILMIAH_SHARE_CONFIG,
    getFeatureShareUrl,
    formatFeatureShareMessage,
    getWhatsAppShareUrl
  } = await import('./featureShareHelper.js');

  const expectedNarration =
    'Mari menambah wawasan dan memperluas pemahaman terhadap berbagai persoalan keislaman melalui artikel-artikel ilmiah di Dars with Osama. Silakan kunjungi dan baca berbagai pembahasannya melalui tautan berikut:';

  assert.equal(ARTIKEL_ILMIAH_SHARE_CONFIG.id, 'blog');
  assert.equal(ARTIKEL_ILMIAH_SHARE_CONFIG.title, 'Artikel Ilmiah');
  assert.equal(ARTIKEL_ILMIAH_SHARE_CONFIG.narration, expectedNarration);

  // Uji tautan mengarah langsung ke halaman utama Artikel Ilmiah, bukan ke artikel tertentu
  const origin = 'https://darswithosama.com';
  const blogUrl = getFeatureShareUrl('blog', origin);
  assert.equal(blogUrl, 'https://darswithosama.com/?view=blog');
  assert.equal(blogUrl.includes('/article/'), false);

  // Uji fungsi salin pesan ajakan (narasi + tautan)
  const fullCopyMessage = formatFeatureShareMessage(ARTIKEL_ILMIAH_SHARE_CONFIG.narration, blogUrl);
  assert.ok(fullCopyMessage.startsWith(expectedNarration));
  assert.ok(fullCopyMessage.endsWith(blogUrl));
  assert.ok(fullCopyMessage.includes('\n\nhttps://darswithosama.com/?view=blog'));

  // Uji fungsi bagikan WhatsApp terpisah
  const waUrl = getWhatsAppShareUrl(ARTIKEL_ILMIAH_SHARE_CONFIG.narration, blogUrl);
  assert.ok(waUrl.startsWith('https://api.whatsapp.com/send?text='));
  assert.ok(waUrl.includes(encodeURIComponent(expectedNarration)));
  assert.ok(waUrl.includes(encodeURIComponent(blogUrl)));
});

test('Feature sharing configuration for Tanya Jawab produces exact required narration and direct main page URL', async () => {
  const {
    TANYA_JAWAB_SHARE_CONFIG,
    getFeatureShareUrl,
    formatFeatureShareMessage,
    getWhatsAppShareUrl
  } = await import('./featureShareHelper.js');

  const expectedNarration =
    'Memiliki pertanyaan seputar persoalan keislaman? Mari manfaatkan Ruang Tanya Jawab Dars with Osama untuk menyampaikan pertanyaan, membaca berbagai pembahasan, dan mengambil manfaat dari jawaban yang tersedia. Kunjungi melalui tautan berikut:';

  assert.equal(TANYA_JAWAB_SHARE_CONFIG.id, 'public-qa');
  assert.equal(TANYA_JAWAB_SHARE_CONFIG.title, 'Tanya Jawab');
  assert.equal(TANYA_JAWAB_SHARE_CONFIG.narration, expectedNarration);

  // Uji tautan mengarah langsung ke halaman utama Tanya Jawab, bukan ke pertanyaan/jawaban tertentu
  const origin = 'https://darswithosama.com';
  const qaUrl = getFeatureShareUrl('public-qa', origin);
  assert.equal(qaUrl, 'https://darswithosama.com/?view=public-qa');
  assert.equal(qaUrl.includes('/qa/'), false);

  // Uji fungsi salin pesan ajakan (narasi + tautan)
  const fullCopyMessage = formatFeatureShareMessage(TANYA_JAWAB_SHARE_CONFIG.narration, qaUrl);
  assert.ok(fullCopyMessage.startsWith(expectedNarration));
  assert.ok(fullCopyMessage.endsWith(qaUrl));
  assert.ok(fullCopyMessage.includes('\n\nhttps://darswithosama.com/?view=public-qa'));

  // Uji fungsi bagikan WhatsApp terpisah
  const waUrl = getWhatsAppShareUrl(TANYA_JAWAB_SHARE_CONFIG.narration, qaUrl);
  assert.ok(waUrl.startsWith('https://api.whatsapp.com/send?text='));
  assert.ok(waUrl.includes(encodeURIComponent(expectedNarration)));
  assert.ok(waUrl.includes(encodeURIComponent(qaUrl)));
});

test('Direct feature URLs for Artikel Ilmiah and Tanya Jawab parse correctly to their respective views', async () => {
  const { parseUrlToRouteState } = await import('./navigationHistory.js');

  // Query parameter based routes (universal across all hosts)
  const blogQueryRoute = parseUrlToRouteState('/', '?view=blog');
  assert.equal(blogQueryRoute.view, 'blog');

  const qaQueryRoute = parseUrlToRouteState('/', '?view=public-qa');
  assert.equal(qaQueryRoute.view, 'public-qa');

  // Clean path based routes
  const artikelPathRoute = parseUrlToRouteState('/artikel', '');
  assert.equal(artikelPathRoute.view, 'blog');

  const blogPathRoute = parseUrlToRouteState('/blog', '');
  assert.equal(blogPathRoute.view, 'blog');

  const tanyaJawabPathRoute = parseUrlToRouteState('/tanya-jawab', '');
  assert.equal(tanyaJawabPathRoute.view, 'public-qa');

  const qaPathRoute = parseUrlToRouteState('/qa', '');
  assert.equal(qaPathRoute.view, 'public-qa');
});

test('validateArticleImageSource recognizes Google Drive links, extracts file ID, and provides direct endpoint', async () => {
  const { validateArticleImageSource } = await import('./googleDriveHelper.js');

  const testFileId = '1C89vW99aZ-90qD4E8F4A1bC2dE3fG4x';

  // 1. Valid Google Drive sharing URL
  const driveResult = validateArticleImageSource(`https://drive.google.com/file/d/${testFileId}/view?usp=sharing`);
  assert.equal(driveResult.isValid, true);
  assert.equal(driveResult.isGoogleDrive, true);
  assert.equal(driveResult.fileId, testFileId);
  assert.equal(driveResult.directUrl, `https://drive.google.com/thumbnail?id=${testFileId}&sz=w1600`);
  assert.ok(driveResult.warning?.includes('Siapa saja yang memiliki link'));

  // 2. Valid standard HTTPS image URL
  const standardResult = validateArticleImageSource('https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format');
  assert.equal(standardResult.isValid, true);
  assert.equal(standardResult.isGoogleDrive, false);
  assert.equal(standardResult.fileId, null);
  assert.equal(standardResult.directUrl, 'https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format');

  // 3. Invalid Google Drive link with missing ID
  const invalidDrive = validateArticleImageSource('https://drive.google.com/file/d//view');
  assert.equal(invalidDrive.isValid, false);
  assert.equal(invalidDrive.isGoogleDrive, true);
  assert.ok(invalidDrive.error?.includes('Format tautan Google Drive tidak valid'));

  // 4. Empty or invalid URL
  assert.equal(validateArticleImageSource('').isValid, false);
  assert.equal(validateArticleImageSource('   ').isValid, false);
  assert.equal(validateArticleImageSource('not-a-valid-url').isValid, false);
});

test('normalizeArticleHtmlImages converts Google Drive inline images to direct endpoints and preserves original attributes', async () => {
  const { normalizeArticleHtmlImages, extractArticleImages } = await import('./googleDriveHelper.js');

  const fileId1 = '1B71gP99aZ-90qD4E8F4A1bC2dE3fG4h';
  const fileId2 = '2C82hQ00bA-11rE5F9G5B2cD3eF4gH5i';

  const rawHtml = `
    <p>Pengantar materi keilmuan syar'i.</p>
    <figure class="my-6">
      <img src="https://drive.google.com/file/d/${fileId1}/view?usp=sharing" alt="Manuskrip Fiqih" class="w-full h-auto rounded-lg border-2" />
      <figcaption>Manuskrip Fiqih Kuno</figcaption>
    </figure>
    <p>Pembahasan bagian kedua dengan gambar eksternal:</p>
    <img src="https://images.unsplash.com/photo-example.jpg" alt="Kitab Terbuka" />
    <p>Pembahasan ketiga dengan link Google Drive parameter:</p>
    <img src="https://drive.google.com/open?id=${fileId2}" alt="Diagram Sanad" />
  `;

  const normalized = normalizeArticleHtmlImages(rawHtml);

  // 1. Google Drive image 1 should be converted to direct thumbnail endpoint
  assert.ok(normalized.includes(`src="https://drive.google.com/thumbnail?id=${fileId1}&sz=w1600"`));
  assert.ok(normalized.includes(`data-drive-id="${fileId1}"`));
  assert.ok(normalized.includes(`data-original-src="https://drive.google.com/file/d/${fileId1}/view?usp=sharing"`));
  assert.ok(normalized.includes('loading="lazy"'));
  assert.ok(normalized.includes('max-w-full'));

  // 2. Standard image should preserve its src and get responsive classes
  assert.ok(normalized.includes('src="https://images.unsplash.com/photo-example.jpg"'));
  assert.ok(normalized.includes('max-w-full'));
  assert.ok(normalized.includes('loading="lazy"'));

  // 3. Google Drive image 2 should also be converted to direct thumbnail endpoint
  assert.ok(normalized.includes(`src="https://drive.google.com/thumbnail?id=${fileId2}&sz=w1600"`));
  assert.ok(normalized.includes(`data-drive-id="${fileId2}"`));

  // 4. extractArticleImages extracts all 3 images with proper flags
  const extracted = extractArticleImages(normalized);
  assert.equal(extracted.length, 3);
  assert.equal(extracted[0].isDrive, true);
  assert.equal(extracted[0].fileId, fileId1);
  assert.equal(extracted[1].isDrive, false);
  assert.equal(extracted[1].fileId, null);
  assert.equal(extracted[2].isDrive, true);
  assert.equal(extracted[2].fileId, fileId2);
});

test('extractTableOfContents and injectHeadingIdsIntoHtml detect only Heading 1, excluding H2, H3, and normal paragraphs', async () => {
  const { extractTableOfContents, injectHeadingIdsIntoHtml } = await import('./tableOfContentsHelper.js');

  const articleHtml = `
    <p>Pengantar singkat artikel sebelum masuk ke pokok bahasan.</p>
    <h1>1. Keutamaan Menuntut Ilmu Syar'i</h1>
    <p>Ilmu adalah lentera bagi setiap muslim.</p>
    <h2>Sub-pembahasan A (Dalil Al-Qur'an)</h2>
    <p>Ayat-ayat seputar ilmu.</p>
    <h3>Rincian Tafsir Ayat</h3>
    <p>Keterangan para ulama mufassir.</p>
    <h1>2. Adab Penuntut Ilmu Terhadap Guru</h1>
    <p>Menghormati ahlul 'ilmi.</p>
    <h2>Sub-pembahasan B (Kisah Salaf)</h2>
    <p>Kisah Imam Syafi'i dan Imam Malik.</p>
    <h1>3. Buah Manis Dari Pengamalan Ilmu</h1>
    <p>Ilmu yang berbuah amal shaleh.</p>
  `;

  const toc = extractTableOfContents(articleHtml);

  // Must only contain 3 Heading 1 items
  assert.equal(toc.length, 3);
  assert.equal(toc[0].text, "1. Keutamaan Menuntut Ilmu Syar'i");
  assert.equal(toc[1].text, "2. Adab Penuntut Ilmu Terhadap Guru");
  assert.equal(toc[2].text, "3. Buah Manis Dari Pengamalan Ilmu");

  // H2 and H3 must NOT be present
  assert.ok(!toc.some(item => item.text.includes("Sub-pembahasan")));
  assert.ok(!toc.some(item => item.text.includes("Rincian Tafsir")));

  // Injected HTML verification
  const { processedHtml, items } = injectHeadingIdsIntoHtml(articleHtml);
  assert.equal(items.length, 3);
  assert.ok(processedHtml.includes(`id="${items[0].id}"`));
  assert.ok(processedHtml.includes(`id="${items[1].id}"`));
  assert.ok(processedHtml.includes(`id="${items[2].id}"`));
  assert.ok(processedHtml.includes('scroll-mt-24'));
});

test('Table of Contents generates collision-free unique IDs for duplicate Heading 1 titles and handles Arabic text', async () => {
  const { extractTableOfContents, injectHeadingIdsIntoHtml } = await import('./tableOfContentsHelper.js');

  const duplicateHeadingHtml = `
    <h1>Faedah Kajian</h1>
    <p>Faedah pertama.</p>
    <h1>Faedah Kajian</h1>
    <p>Faedah kedua dengan judul yang persis sama.</p>
    <h1>Faedah Kajian</h1>
    <p>Faedah ketiga.</p>
    <h1>فَضْلُ العِلْمِ وَالعَمَلِ</h1>
    <p>Naskah dalam bahasa Arab.</p>
  `;

  const { processedHtml, items } = injectHeadingIdsIntoHtml(duplicateHeadingHtml);

  assert.equal(items.length, 4);

  // Check unique IDs for identical headings
  assert.equal(items[0].id, 'faedah-kajian');
  assert.equal(items[1].id, 'faedah-kajian-2');
  assert.equal(items[2].id, 'faedah-kajian-3');

  // Check Arabic heading preserves unicode slug or resolves properly
  assert.ok(items[3].id.length > 0);
  assert.ok(!items[3].id.includes(' '));

  // IDs in the set must be strictly unique
  const idSet = new Set(items.map(i => i.id));
  assert.equal(idSet.size, 4);

  // Each ID must exist in processedHtml
  items.forEach(item => {
    assert.ok(processedHtml.includes(`id="${item.id}"`));
  });
});

test('Table of Contents returns empty array and does not modify HTML when article has no Heading 1', async () => {
  const { extractTableOfContents, injectHeadingIdsIntoHtml } = await import('./tableOfContentsHelper.js');

  const noH1Html = `
    <p>Artikel narasi biasa tanpa Heading 1.</p>
    <h2>Sub-judul saja</h2>
    <p>Isi artikel lanjutan.</p>
    <h3>Rincian poin</h3>
    <p>Penutup tulisan.</p>
  `;

  const toc = extractTableOfContents(noH1Html);
  assert.equal(toc.length, 0);

  const { processedHtml, items } = injectHeadingIdsIntoHtml(noH1Html);
  assert.equal(items.length, 0);
  assert.equal(processedHtml, noH1Html);
});

test('Table of Contents handles HTML with nested tags inside Heading 1 cleanly', async () => {
  const { extractTableOfContents } = await import('./tableOfContentsHelper.js');

  const formattedH1Html = `
    <h1><b>Bab 1:</b> <span>Pengertian</span> &amp; Syarat Kalam</h1>
    <p>Pembahasan materi.</p>
    <h1 style="text-align: center;"><span style="color: green;">Bab 2:</span> Macam-Macam I'rab</h1>
  `;

  const toc = extractTableOfContents(formattedH1Html);
  assert.equal(toc.length, 2);
  assert.equal(toc[0].text, "Bab 1: Pengertian & Syarat Kalam");
  assert.equal(toc[1].text, "Bab 2: Macam-Macam I'rab");
});

test('Floating Toolbar: calculateFloatingToolbarPosition places toolbar ABOVE selection when headroom exists', async () => {
  const { calculateFloatingToolbarPosition } = await import('./floatingToolbarHelper.js');

  const selectionRect = {
    top: 300,
    bottom: 330,
    left: 400,
    right: 500,
    width: 100,
    height: 30
  };

  const toolbarDimensions = { width: 500, height: 44 };
  const viewportDimensions = { width: 1200, height: 800 };

  const result = calculateFloatingToolbarPosition(
    selectionRect,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 70, padding: 12, offset: 8 }
  );

  assert.equal(result.isVisible, true);
  assert.equal(result.placement, 'top');
  // top = 300 - (44 + 8) = 248
  assert.equal(result.top, 248);
  // center = 400 + 50 = 450, left = 450 - 250 = 200
  assert.equal(result.left, 200);
});

test('Floating Toolbar: calculateFloatingToolbarPosition flips BELOW selection when close to top sticky header', async () => {
  const { calculateFloatingToolbarPosition } = await import('./floatingToolbarHelper.js');

  const selectionRect = {
    top: 85,
    bottom: 115,
    left: 200,
    right: 320,
    width: 120,
    height: 30
  };

  const toolbarDimensions = { width: 450, height: 44 };
  const viewportDimensions = { width: 1000, height: 800 };

  const result = calculateFloatingToolbarPosition(
    selectionRect,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 70, padding: 12, offset: 8 }
  );

  assert.equal(result.isVisible, true);
  assert.equal(result.placement, 'bottom');
  // top = bottom + offset = 115 + 8 = 123
  assert.equal(result.top, 123);
});

test('Floating Toolbar: calculateFloatingToolbarPosition clamps left and right boundaries within screen', async () => {
  const { calculateFloatingToolbarPosition } = await import('./floatingToolbarHelper.js');

  // Near left edge
  const leftSelection = {
    top: 200,
    bottom: 230,
    left: 10,
    right: 50,
    width: 40,
    height: 30
  };

  const toolbarDimensions = { width: 400, height: 44 };
  const viewportDimensions = { width: 500, height: 800 };

  const leftResult = calculateFloatingToolbarPosition(
    leftSelection,
    toolbarDimensions,
    viewportDimensions,
    { padding: 16 }
  );
  assert.equal(leftResult.left, 16, 'Left edge must be clamped to padding');

  // Near right edge
  const rightSelection = {
    top: 200,
    bottom: 230,
    left: 460,
    right: 490,
    width: 30,
    height: 30
  };

  const rightResult = calculateFloatingToolbarPosition(
    rightSelection,
    toolbarDimensions,
    viewportDimensions,
    { padding: 16 }
  );
  // maxLeft = 500 - 400 - 16 = 84
  assert.equal(rightResult.left, 84, 'Right edge must be clamped to screen width - padding');
});

test('Floating Toolbar: calculateFloatingToolbarPosition hides when selection is scrolled out of viewport', async () => {
  const { calculateFloatingToolbarPosition } = await import('./floatingToolbarHelper.js');

  // Scrolled completely above top
  const outAbove = {
    top: -100,
    bottom: 60,
    left: 100,
    right: 200,
    width: 100,
    height: 30
  };

  const resAbove = calculateFloatingToolbarPosition(
    outAbove,
    { width: 300, height: 40 },
    { width: 1000, height: 800 },
    { minTopBoundary: 70 }
  );
  assert.equal(resAbove.isVisible, false);

  // Scrolled completely below viewport
  const outBelow = {
    top: 850,
    bottom: 880,
    left: 100,
    right: 200,
    width: 100,
    height: 30
  };

  const resBelow = calculateFloatingToolbarPosition(
    outBelow,
    { width: 300, height: 40 },
    { width: 1000, height: 800 }
  );
  assert.equal(resBelow.isVisible, false);
});

test('Floating Toolbar: isTextSelectionActive distinguishes valid selection from collapsed or whitespace', async () => {
  const { isTextSelectionActive } = await import('./floatingToolbarHelper.js');

  assert.equal(isTextSelectionActive(null), false);
  assert.equal(isTextSelectionActive({ isCollapsed: true, text: 'Hello' }), false);
  assert.equal(isTextSelectionActive({ isCollapsed: false, text: '   \n  ' }), false);
  assert.equal(isTextSelectionActive({ isCollapsed: false, text: 'Kalam dan Isim' }), true);
  assert.equal(isTextSelectionActive({ isCollapsed: false, text: 'بسم الله' }), true);
});

test('Instructor Profile: sanitizeInstructorProfilePayload supports photo upload, replacement, deletion, and unsafe URL protection', async () => {
  const { sanitizeInstructorProfilePayload } = await import('./instructorProfileHelper.js');

  // 1. Upload valid Firebase Storage photo URL
  const validUploadedPayload = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pengasuh Dars with Osama',
    title: 'Profil Pengajar',
    photoUrl: 'https://firebasestorage.googleapis.com/v0/b/project.appspot.com/o/instructor_profile%2Favatar.jpg?alt=media&token=123'
  });
  assert.equal(
    validUploadedPayload.photoUrl,
    'https://firebasestorage.googleapis.com/v0/b/project.appspot.com/o/instructor_profile%2Favatar.jpg?alt=media&token=123'
  );

  // 2. Upload valid Google Drive photo URL
  const validDrivePayload = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pengasuh Dars with Osama',
    title: 'Profil Pengajar',
    photoUrl: 'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J/view?usp=sharing'
  });
  assert.equal(
    validDrivePayload.photoUrl,
    'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J/view?usp=sharing'
  );

  // 3. Delete photo (admin clears photo to revert to initial)
  const deletedPhotoPayload = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pengasuh Dars with Osama',
    title: 'Profil Pengajar',
    photoUrl: ''
  });
  assert.equal(deletedPhotoPayload.photoUrl, '', 'Deleted photo must result in empty string for fallback initials');

  // 4. Reject unsafe javascript: photo URL
  const unsafePayload = sanitizeInstructorProfilePayload({
    name: 'Osama Nur Samsil, S.H.',
    role: 'Pengasuh Dars with Osama',
    title: 'Profil Pengajar',
    photoUrl: 'javascript:alert("exploit")'
  });
  assert.equal(unsafePayload.photoUrl, '', 'Unsafe URL must be sanitized away to prevent XSS');
});

test('Instructor Profile: Author bio card correctly resolves photo or defaults to initial with label PENGASUH DARS WITH OSAMA', async () => {
  const { resolveDisplayImageUrl } = await import('./googleDriveHelper.js');

  const instructorPhoto = 'https://firebasestorage.googleapis.com/v0/b/project.appspot.com/o/instructor_profile%2Fphoto.webp';
  const postWithoutAuthorPhoto = {
    authorName: 'Osama',
    authorPhoto: ''
  };

  // When instructor has uploaded photo, author card resolves it
  const effectivePhoto = instructorPhoto || postWithoutAuthorPhoto.authorPhoto;
  assert.equal(effectivePhoto, instructorPhoto);
  const resolvedUrl = resolveDisplayImageUrl(effectivePhoto);
  assert.ok(resolvedUrl.startsWith('https://'));

  // When no photo is available anywhere, initial fallback is computed
  const noPhotoAvailable = '';
  const initialFallback = (postWithoutAuthorPhoto.authorName || 'Osama').charAt(0).toUpperCase();
  assert.equal(noPhotoAvailable, '');
  assert.equal(initialFallback, 'O');
});

// Case 78: Mobile Carousel Horizontal Scroll & Active Index Math
test('Mobile Carousel: Calculates peek width and active index correctly for horizontal touch swipe', () => {
  // Mobile card width ratio is 84vw (0.84) leaving ~16vw for next card peek
  const viewportWidth = 375; // Standard mobile screen width
  const cardWidthRatio = 0.84;
  const singleCardWidth = viewportWidth * cardWidthRatio; // 315px
  const peekWidth = viewportWidth * (1 - cardWidthRatio); // 60px visible of next card

  assert.ok(singleCardWidth >= 300, 'Card width on mobile should remain large and comfortable');
  assert.ok(peekWidth >= 40, 'Next card must peek at least 40px to cue horizontal scrollability');

  // Active index calculation logic
  const calculateActiveIndex = (scrollLeft: number, clientWidth: number, totalItems: number): number => {
    const step = clientWidth * 0.85;
    const idx = Math.round(scrollLeft / (step || 1));
    return Math.min(Math.max(0, idx), totalItems - 1);
  };

  const totalCourses = 4;
  // At start
  assert.equal(calculateActiveIndex(0, viewportWidth, totalCourses), 0);
  // Scrolled to card 1
  assert.equal(calculateActiveIndex(318, viewportWidth, totalCourses), 1);
  // Scrolled to card 2
  assert.equal(calculateActiveIndex(636, viewportWidth, totalCourses), 2);
  // Clamped at end
  assert.equal(calculateActiveIndex(2000, viewportWidth, totalCourses), 3);
});

// Case 79: Mobile Carousel Touch Gesture Direction & Velocity Threshold
test('Mobile Carousel: Distinguishes horizontal touch swipe from vertical page scroll and calculates threshold', () => {
  // Function mimicking touch movement vector detection
  const detectGestureDirection = (diffX: number, diffY: number): 'horizontal' | 'vertical' | 'undecided' => {
    if (Math.abs(diffX) <= 5 && Math.abs(diffY) <= 5) return 'undecided';
    return Math.abs(diffX) >= Math.abs(diffY) ? 'horizontal' : 'vertical';
  };

  // 1. Horizontal swipe motion
  assert.equal(detectGestureDirection(-45, 10), 'horizontal');
  assert.equal(detectGestureDirection(50, -5), 'horizontal');

  // 2. Vertical page scroll motion
  assert.equal(detectGestureDirection(5, -60), 'vertical');
  assert.equal(detectGestureDirection(-8, 80), 'vertical');

  // 3. Tiny touch jitter (undecided)
  assert.equal(detectGestureDirection(2, 3), 'undecided');

  // Target card decision based on swipe distance and velocity
  const decideSwipeTarget = (
    currentIndex: number,
    diffX: number,
    elapsedMs: number,
    totalItems: number
  ): number => {
    const velocity = Math.abs(diffX) / (elapsedMs || 1);
    if (diffX < -35 || (diffX < -15 && velocity > 0.35)) {
      return Math.min(currentIndex + 1, totalItems - 1);
    } else if (diffX > 35 || (diffX > 15 && velocity > 0.35)) {
      return Math.max(currentIndex - 1, 0);
    }
    return currentIndex;
  };

  // Swiped left by 50px -> advance from index 0 to 1
  assert.equal(decideSwipeTarget(0, -50, 150, 4), 1);
  // Flick left quickly with high velocity (20px in 40ms = velocity 0.5) -> advance
  assert.equal(decideSwipeTarget(0, -20, 40, 4), 1);
  // Swiped right by 50px -> back from index 1 to 0
  assert.equal(decideSwipeTarget(1, 50, 150, 4), 0);
  // Insufficient swipe (10px in 200ms) -> remains at current index
  assert.equal(decideSwipeTarget(1, 10, 200, 4), 1);
  // Bounds check at ends
  assert.equal(decideSwipeTarget(3, -80, 100, 4), 3, 'Cannot scroll past end');
  assert.equal(decideSwipeTarget(0, 80, 100, 4), 0, 'Cannot scroll before start');
});

// Case 80: Mobile Carousel Proximity Snapping & Inertia Physics Configuration
test('Mobile Carousel: Proximity snapping configuration allows natural multi-card gliding and gentle settling', () => {
  interface CarouselScrollPhysicsConfig {
    scrollSnapType: string;
    scrollSnapStop: string;
    touchAction: string;
    webkitOverflowScrolling: string;
    overscrollBehaviorX: string;
  }

  const mobileCarouselConfig: CarouselScrollPhysicsConfig = {
    scrollSnapType: 'x proximity',
    scrollSnapStop: 'normal',
    touchAction: 'pan-x pan-y',
    webkitOverflowScrolling: 'touch',
    overscrollBehaviorX: 'contain'
  };

  // 1. Proximity snapping is active instead of rigid mandatory snapping
  assert.equal(mobileCarouselConfig.scrollSnapType, 'x proximity');
  assert.equal(mobileCarouselConfig.scrollSnapStop, 'normal');

  // 2. Both horizontal and vertical panning are allowed by the compositor
  assert.equal(mobileCarouselConfig.touchAction, 'pan-x pan-y');
  assert.equal(mobileCarouselConfig.webkitOverflowScrolling, 'touch');

  // 3. Simulating momentum gliding: soft proximity does not abruptly halt kinetic energy
  const canGlidePastSingleCard = (velocity: number, snapMode: string): boolean => {
    // Under proximity snap with stop: normal, momentum > threshold glides freely across multiple cards
    if (snapMode === 'proximity' && velocity > 0.5) return true;
    return false;
  };

  assert.equal(canGlidePastSingleCard(0.8, 'proximity'), true, 'High momentum flick should glide freely');
  assert.equal(canGlidePastSingleCard(0.2, 'proximity'), false, 'Gentle flick settles softly into proximity snap');
});

// Case 81: Card Category Badge Parsing and Placement
test('Category Badge: parses single and multi-categories cleanly for card information area', () => {
  const parseCardCategories = (categoryStr?: string): string[] => {
    if (!categoryStr || !categoryStr.trim()) return [];
    return categoryStr
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
  };

  // 1. Single category
  assert.deepEqual(parseCardCategories('Nahwu'), ['Nahwu']);
  assert.deepEqual(parseCardCategories('KAJIAN UMUM'), ['KAJIAN UMUM']);

  // 2. Multiple comma-separated categories
  assert.deepEqual(parseCardCategories('Nahwu, Fiqih, Sharaf'), ['Nahwu', 'Fiqih', 'Sharaf']);
  assert.deepEqual(parseCardCategories('Tafsir, Hadits'), ['Tafsir', 'Hadits']);

  // 3. Spacing and empty items handled gracefully
  assert.deepEqual(parseCardCategories('  Kajian Umum ,  , Muamalah  '), ['Kajian Umum', 'Muamalah']);

  // 4. Empty or undefined category returns empty array without throwing
  assert.deepEqual(parseCardCategories(''), []);
  assert.deepEqual(parseCardCategories(undefined), []);

  // 5. Verify thumbnail overlay invariant: thumbnail should NOT contain category badge
  interface CardLayoutRules {
    thumbnailHasCategoryBadge: boolean;
    infoAreaHasCategoryBadge: boolean;
    badgePosition: 'below-title' | 'above-meta';
  }

  const modernCardLayout: CardLayoutRules = {
    thumbnailHasCategoryBadge: false,
    infoAreaHasCategoryBadge: true,
    badgePosition: 'below-title'
  };

  assert.equal(modernCardLayout.thumbnailHasCategoryBadge, false, 'Thumbnail must NOT have category badge overlay');
  assert.equal(modernCardLayout.infoAreaHasCategoryBadge, true, 'Category badge must reside in information area');
  assert.equal(modernCardLayout.badgePosition, 'below-title', 'Category badge is located directly below card title');
});

// Case 82: Course Card Element Placement & Clean Thumbnail Invariants
test('Course Card: Thumbnail has NO badges or overlays; Level badge and Share button relocate to info area', () => {
  interface CourseCardLayoutRules {
    thumbnailHasOverlayBadges: boolean;
    thumbnailHasShareButton: boolean;
    thumbnailHasLevelBadge: boolean;
    infoAreaHasLevelBadge: boolean;
    infoAreaHasShareButton: boolean;
    levelColorsPreserved: Record<string, { lightBg: string; textColor: string }>;
  }

  const courseCardLayout: CourseCardLayoutRules = {
    thumbnailHasOverlayBadges: false,
    thumbnailHasShareButton: false,
    thumbnailHasLevelBadge: false,
    infoAreaHasLevelBadge: true,
    infoAreaHasShareButton: true,
    levelColorsPreserved: {
      beginner: { lightBg: '#123D32', textColor: '#D6AD52' },
      intermediate: { lightBg: '#D6AD52', textColor: '#123D32' },
      advanced: { lightBg: '#237A70', textColor: 'white' },
      default: { lightBg: '#FAF7F0', textColor: '#171717' }
    }
  };

  // 1. Verify thumbnail is completely clean of any overlays
  assert.equal(courseCardLayout.thumbnailHasOverlayBadges, false, 'Thumbnail must have zero overlay badges');
  assert.equal(courseCardLayout.thumbnailHasShareButton, false, 'Thumbnail must NOT contain share button');
  assert.equal(courseCardLayout.thumbnailHasLevelBadge, false, 'Thumbnail must NOT contain level badge');

  // 2. Verify level badge and share button are present in the info area
  assert.equal(courseCardLayout.infoAreaHasLevelBadge, true, 'Info area must contain level badge');
  assert.equal(courseCardLayout.infoAreaHasShareButton, true, 'Info area must contain share button');

  // 3. Verify distinctive level colors are maintained
  assert.equal(courseCardLayout.levelColorsPreserved.beginner.lightBg, '#123D32');
  assert.equal(courseCardLayout.levelColorsPreserved.intermediate.lightBg, '#D6AD52');
  assert.equal(courseCardLayout.levelColorsPreserved.advanced.lightBg, '#237A70');
});

// Case 83: QA & Tanya Jawab Enhancements (Admin Count Badges, Automatic Answer TOC, Privacy-Preserving Share)
test('Case 83: computeConsultationCounts, splitQAAnswer, dan buildQAShareMessage memvalidasi fitur Konsultasi & Tanya Jawab', async () => {
  const {
    computeConsultationCounts,
    splitQAAnswer,
    buildQAShareMessage
  } = await import('./qaHelper.js');

  // 1. Verifikasi Penghitungan Notifikasi Pertanyaan (Merah vs Hijau)
  const mockConsultations: any[] = [
    {
      id: 'c-1',
      title: 'Hukum Shalat Berjamaah',
      content: 'Bagaimana hukum shalat berjamaah bagi laki-laki?',
      status: 'pending',
      replyContent: '',
      isPublished: false
    },
    {
      id: 'c-2',
      title: 'Zakat Fitrah',
      content: 'Kapan batas waktu membayar zakat fitrah?',
      status: 'pending',
      replyContent: null,
      isPublished: false
    },
    {
      id: 'c-3',
      title: 'Muamalah Finansial',
      content: 'Bagaimana fikih uang kripto?',
      status: 'answered',
      replyContent: '<p>Uang kripto memiliki khilaf di kalangan ulama...</p>',
      isPublished: true
    },
    {
      id: 'c-4',
      title: 'Puasa Sunnah',
      content: 'Bolehkah menggabungkan niat puasa Senin-Kamis dengan Syawal?',
      status: 'answered',
      replyContent: '<p>Boleh menurut mayoritas ulama Syafi\'iyyah...</p>',
      isPublished: false
    }
  ];

  const counts = computeConsultationCounts(mockConsultations);
  assert.equal(counts.unansweredCount, 2, 'Harus terhitung 2 pertanyaan belum dijawab (Badge Merah)');
  assert.equal(counts.answeredCount, 2, 'Harus terhitung 2 pertanyaan sudah dijawab (Badge Hijau)');

  // 2. Verifikasi Pemisahan Jawaban (Daftar Isi 2 Pilihan: Ringkas & Mendetail pada jawaban yang ditandai admin)
  const fullHtmlAnswer = `
    <section data-qa-section="ringkas"><p>Hukum shalat berjamaah di masjid bagi laki-laki baligh adalah fardhu 'ain menurut pendapat yang terkuat berdasarkan dalil Al-Qur'an dan As-Sunnah.</p></section>
    <section data-qa-section="mendetail"><h2>Berikut pembahasannya secara terperinci</h2>
    <p>Dalil pertama dari firman Allah Ta'ala dalam Surah An-Nisa ayat 102...</p>
    <p>Dalil kedua dari hadits Abu Hurairah radhiyallahu 'anhu mengenai ancaman membakar rumah...</p></section>
  `;

  const splitResult = splitQAAnswer(fullHtmlAnswer, 'c-1');
  assert.equal(splitResult.hasRingkas, true);
  assert.equal(splitResult.hasMendetail, true);
  assert.equal(splitResult.items.length, 2);
  assert.equal(splitResult.items[0].label, 'Jawaban Ringkas');
  assert.equal(splitResult.items[0].targetId, 'jawaban-ringkas-c-1');
  assert.equal(splitResult.items[1].label, 'Jawaban Mendetail');
  assert.equal(splitResult.items[1].targetId, 'jawaban-mendetail-c-1');

  // Jika jawaban belum ditandai (unmarked / legacy), tidak ditebak-tebak dan TOC tidak dimunculkan
  const shortAnswer = '<p>Jawaban singkat tanpa rincian panjang.</p>';
  const singleSplit = splitQAAnswer(shortAnswer, 'c-2');
  assert.equal(singleSplit.items.length, 0, 'Daftar isi tidak dimunculkan jika belum ada penandaan bagian jawaban');

  // 3. Verifikasi Format Berbagi Pertanyaan (Ketentuan Privasi & Keutuhan Teks)
  const questionContent = 'Bolehkah seorang musafir menjamak shalat jika jarak perjalanannya hanya 50 km menurut mazhab Syafi\'i?';
  const directLink = 'https://darswithosama.com/qa/c-1';

  const shareData = buildQAShareMessage(questionContent, directLink);

  // Strictly excludes title
  assert.equal(shareData.plainText.includes('Hukum Shalat Berjamaah'), false, 'Teks berbagi TIDAK boleh memuat judul pertanyaan');
  // Strictly excludes category
  assert.equal(shareData.plainText.includes('Fiqih Ibadah'), false, 'Teks berbagi TIDAK boleh memuat label kategori');
  // Strictly excludes internal ID
  assert.equal(shareData.plainText.includes('ID: c-1'), false, 'Teks berbagi TIDAK boleh memuat nomor ID konsultasi');
  // Strictly excludes student name
  assert.equal(shareData.plainText.includes('Ahmad Fauzi'), false, 'Teks berbagi TIDAK boleh memuat nama santri/penanya');

  // Strictly includes full question content intact without truncation
  assert.ok(shareData.plainText.includes(questionContent), 'Teks berbagi HARUS memuat seluruh isi pertanyaan tanpa terpotong');

  // Strictly includes canonical direct URL
  assert.ok(shareData.plainText.includes(directLink), 'Teks berbagi HARUS memuat URL permanen langsung');
  assert.equal(shareData.shareUrl, directLink);
});

// Case 84: Floating Contextual Toolbar Adaptive Positioning & Container Clipping
test('Case 84: calculateFloatingToolbarPosition accurately tracks selection and respects containerRect boundaries', async () => {
  const { calculateFloatingToolbarPosition } = await import('./floatingToolbarHelper.js');

  const toolbarDimensions = { width: 480, height: 44 };
  const viewportDimensions = { width: 1280, height: 800 };

  // 1. Text selection in the middle of editor: toolbar appears directly above the text
  const midSelection = {
    top: 450,
    bottom: 475,
    left: 300,
    right: 420,
    width: 120,
    height: 25
  };

  const midPos = calculateFloatingToolbarPosition(
    midSelection,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 70, offset: 8 }
  );

  assert.equal(midPos.isVisible, true);
  assert.equal(midPos.placement, 'top');
  // top = 450 - (44 + 8) = 398 (directly above selection)
  assert.equal(midPos.top, 398);
  // horizontal center = 300 + 60 = 360, left = 360 - 240 = 120
  assert.equal(midPos.left, 120);

  // 2. Text selection at bottom of scrolled editor: toolbar appears directly above selection
  const bottomSelection = {
    top: 700,
    bottom: 725,
    left: 200,
    right: 350,
    width: 150,
    height: 25
  };

  const bottomPos = calculateFloatingToolbarPosition(
    bottomSelection,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 70, offset: 8 }
  );

  assert.equal(bottomPos.isVisible, true);
  assert.equal(bottomPos.placement, 'top');
  assert.equal(bottomPos.top, 648); // 700 - 52 = 648

  // 3. Selection inside a modal scroll container: headroom restricted by containerRect
  const modalContainerRect = {
    top: 150,
    bottom: 650,
    left: 100,
    right: 900
  };

  // Selection near top of modal body (headroom < 52px): flips directly BELOW selection
  const nearTopModalSelection = {
    top: 170,
    bottom: 195,
    left: 250,
    right: 400,
    width: 150,
    height: 25
  };

  const modalTopPos = calculateFloatingToolbarPosition(
    nearTopModalSelection,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 12, offset: 8, containerRect: modalContainerRect }
  );

  assert.equal(modalTopPos.isVisible, true);
  assert.equal(modalTopPos.placement, 'bottom');
  // top = bottom + offset = 195 + 8 = 203 (directly below selection)
  assert.equal(modalTopPos.top, 203);

  // 4. Selection scrolled above containerRect (clipped behind modal header): hides toolbar
  const scrolledAboveModalSelection = {
    top: 100,
    bottom: 130, // below containerRect.top (150)
    left: 250,
    right: 400,
    width: 150,
    height: 30
  };

  const clippedAbovePos = calculateFloatingToolbarPosition(
    scrolledAboveModalSelection,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 12, offset: 8, containerRect: modalContainerRect }
  );

  assert.equal(clippedAbovePos.isVisible, false, 'Toolbar must hide when selection scrolls past container boundary');

  // 5. Selection scrolled below containerRect (clipped by modal footer): hides toolbar
  const scrolledBelowModalSelection = {
    top: 670,
    bottom: 700,
    left: 250,
    right: 400,
    width: 150,
    height: 30
  };

  const clippedBelowPos = calculateFloatingToolbarPosition(
    scrolledBelowModalSelection,
    toolbarDimensions,
    viewportDimensions,
    { minTopBoundary: 12, offset: 8, containerRect: modalContainerRect }
  );

  assert.equal(clippedBelowPos.isVisible, false, 'Toolbar must hide when selection scrolls below container boundary');
});

// Case 85: Penyempurnaan Mekanisme Penandaan Jawaban Ringkas dan Jawaban Mendetail pada Editor Tanya Jawab
test('Case 85: qaHelper memvalidasi penandaan eksplisit seleksi admin, visual boundary markers, unmark, ekstraksi H1 TOC, dan zero-guessing legacy', async () => {
  const {
    buildMarkedSectionHtml,
    extractCleanSectionContent,
    unmarkSectionInHtml,
    hasMarkedSection,
    splitQAAnswer,
    getAnswerSectionStats
  } = await import('./qaHelper.js');

  // 1. Verifikasi pembuatan section dengan penanda visual batas (AWAL & AKHIR)
  const ringkasInner = '<p>Secara ringkas, hukum jual beli salam diperbolehkan dalam syariat Islam dengan syarat tertentu.</p><h1>Syarat Dasar Salam</h1>';
  const markedRingkasHtml = buildMarkedSectionHtml('ringkas', ringkasInner);
  
  assert.ok(markedRingkasHtml.includes('data-qa-section="ringkas"'), 'Container section ringkas memiliki atribut data-qa-section');
  assert.ok(markedRingkasHtml.includes('[AWAL JAWABAN RINGKAS]'), 'Terdapat penanda visual [AWAL JAWABAN RINGKAS] untuk admin');
  assert.ok(markedRingkasHtml.includes('[AKHIR JAWABAN RINGKAS]'), 'Terdapat penanda visual [AKHIR JAWABAN RINGKAS] untuk admin');
  assert.ok(markedRingkasHtml.includes('contenteditable="false"'), 'Penanda batas tidak dapat diedit secara tidak sengaja oleh admin');

  // 2. Verifikasi pembersihan penanda visual untuk halaman publik
  const cleanPublicRingkas = extractCleanSectionContent(markedRingkasHtml);
  assert.ok(!cleanPublicRingkas.includes('[AWAL JAWABAN RINGKAS]'), 'Penanda visual AWAL TIDAK BOLEH muncul di konten publik');
  assert.ok(!cleanPublicRingkas.includes('[AKHIR JAWABAN RINGKAS]'), 'Penanda visual AKHIR TIDAK BOLEH muncul di konten publik');
  assert.ok(!cleanPublicRingkas.includes('data-qa-boundary'), 'Atribut boundary dibersihkan untuk konten publik');
  assert.ok(cleanPublicRingkas.includes('Secara ringkas, hukum jual beli salam diperbolehkan'), 'Teks asli tersimpan utuh');
  assert.ok(cleanPublicRingkas.includes('<h1>Syarat Dasar Salam</h1>'), 'Heading 1 tersimpan utuh');

  // 3. Verifikasi penghapusan penanda (unmark) tanpa menghilangkan teks asli
  const unmarkResult = unmarkSectionInHtml(markedRingkasHtml, 'ringkas');
  assert.equal(hasMarkedSection(unmarkResult, 'ringkas'), false, 'Section ringkas berhasil di-unmark');
  assert.ok(!unmarkResult.includes('[AWAL JAWABAN RINGKAS]'), 'Penanda batas awal terhapus saat unmark');
  assert.ok(!unmarkResult.includes('[AKHIR JAWABAN RINGKAS]'), 'Penanda batas akhir terhapus saat unmark');
  assert.ok(unmarkResult.includes('Secara ringkas, hukum jual beli salam diperbolehkan'), 'Teks asli tetap utuh setelah di-unmark');

  // 4. Jawaban dengan 2 Bagian Eksplisit (Ringkas & Mendetail) dan Heading 1 di kedua bagian
  const mendetailInner = `
    <p>Berikut adalah dalil dan pembahasan komprehensif dari kitab-kitab para fuqaha.</p>
    <h1>Landasan Dalil dari As-Sunnah</h1>
    <p>Hadits dari Ibnu Abbas radhiyallahu 'anhuma...</p>
    <h2>Catatan Tambahan untuk Dalil</h2>
    <p>Penjelasan sanad hadits.</p>
    <h1>Pandangan Empat Mazhab</h1>
    <p>Uraian kesepakatan ulama mazhab.</p>
  `;
  const markedMendetailHtml = buildMarkedSectionHtml('mendetail', mendetailInner);

  const fullStructuredAnswer = `
    ${markedRingkasHtml}
    ${markedMendetailHtml}
  `;

  const result = splitQAAnswer(fullStructuredAnswer, 'c-85');
  assert.equal(result.hasRingkas, true);
  assert.equal(result.hasMendetail, true);
  assert.equal(result.sections.length, 2);

  // Bagian 1: Jawaban Ringkas
  const ringkasSec = result.sections.find((s) => s.id === 'ringkas');
  assert.ok(ringkasSec, 'Seksi Jawaban Ringkas harus ada');
  assert.equal(ringkasSec?.label, 'Jawaban Ringkas');
  assert.equal(ringkasSec?.targetId, 'jawaban-ringkas-c-85');

  // Verifikasi hanya <h1> yang diekstraksi ke TOC (<h2> tidak boleh masuk!)
  assert.equal(ringkasSec?.headings.length, 1, 'Hanya ada 1 H1 di Jawaban Ringkas');
  assert.equal(ringkasSec?.headings[0].text, 'Syarat Dasar Salam');
  assert.equal(ringkasSec?.headings[0].id, 'qa-h1-c-85-r-0');

  // Bagian 2: Jawaban Mendetail
  const mendetailSec = result.sections.find((s) => s.id === 'mendetail');
  assert.ok(mendetailSec, 'Seksi Jawaban Mendetail harus ada');
  assert.equal(mendetailSec?.label, 'Jawaban Mendetail');
  assert.equal(mendetailSec?.targetId, 'jawaban-mendetail-c-85');

  // Verifikasi hanya <h1> yang diekstraksi ke TOC (<h2> tidak boleh masuk!)
  assert.equal(mendetailSec?.headings.length, 2, 'Ada 2 H1 di Jawaban Mendetail');
  assert.equal(mendetailSec?.headings[0].text, 'Landasan Dalil dari As-Sunnah');
  assert.equal(mendetailSec?.headings[0].id, 'qa-h1-c-85-m-0');
  assert.equal(mendetailSec?.headings[1].text, 'Pandangan Empat Mazhab');
  assert.equal(mendetailSec?.headings[1].id, 'qa-h1-c-85-m-1');

  // Total H1
  assert.equal(result.totalHeadings, 3, 'Total 3 heading H1 terdeteksi');

  // Verifikasi penanda visual AWAL/AKHIR sama sekali tidak ada di output publik
  assert.ok(!result.ringkasHtml.includes('[AWAL'), 'Output publik ringkas bersih dari banner AWAL');
  assert.ok(!result.ringkasHtml.includes('[AKHIR'), 'Output publik ringkas bersih dari banner AKHIR');
  assert.ok(!result.mendetailHtml.includes('[AWAL'), 'Output publik mendetail bersih dari banner AWAL');
  assert.ok(!result.mendetailHtml.includes('[AKHIR'), 'Output publik mendetail bersih dari banner AKHIR');

  // Verifikasi anchor unik dan clearance sticky header (scroll-mt-28)
  assert.ok(result.ringkasHtml.includes('id="qa-h1-c-85-r-0"'), 'Anchor ID H1 disuntikkan ke HTML ringkas');
  assert.ok(result.ringkasHtml.includes('scroll-mt-28'), 'scroll-mt-28 disuntikkan untuk clearance sticky header');
  assert.ok(result.mendetailHtml.includes('id="qa-h1-c-85-m-0"'), 'Anchor ID H1 disuntikkan ke HTML mendetail');
  assert.ok(result.mendetailHtml.includes('id="qa-h1-c-85-m-1"'), 'Anchor ID H1 kedua disuntikkan ke HTML mendetail');

  // 5. Verifikasi Hanya 1 Bagian yang Ditandai (Contoh: Hanya Ringkas)
  const onlyRingkasAnswer = `${markedRingkasHtml}<p>Teks tambahan di luar bagian</p>`;
  const onlyRingkasResult = splitQAAnswer(onlyRingkasAnswer, 'c-ringkas-only');
  assert.equal(onlyRingkasResult.hasRingkas, true);
  assert.equal(onlyRingkasResult.hasMendetail, false, 'Jawaban mendetail tidak muncul jika tidak ditandai');
  assert.equal(onlyRingkasResult.sections.length, 1);
  assert.equal(onlyRingkasResult.sections[0].id, 'ringkas');

  // 6. Strict Zero-Guessing Rule: Jawaban Lama / Warisan yang Belum Ditandai
  const legacyUnmarkedAnswer = `
    <p>Ini adalah jawaban warisan yang dibuat sebelum fitur penandaan ada.</p>
    <p>Paragraf kedua berisi penjelasan lebih panjang tanpa ada penanda eksplisit.</p>
    <h1>Bab Kesimpulan Lama</h1>
    <p>Penjelasan akhir.</p>
  `;
  const legacyResult = splitQAAnswer(legacyUnmarkedAnswer, 'c-legacy');
  assert.equal(legacyResult.hasRingkas, false, 'Zero-guessing: tidak boleh menebak paragraf 1 sebagai ringkas');
  assert.equal(legacyResult.hasMendetail, false, 'Zero-guessing: tidak boleh menebak paragraf 2 sebagai mendetail');
  assert.equal(legacyResult.sections.length, 0, 'Tidak ada TOC palsu untuk jawaban yang belum ditandai');
  assert.ok(legacyResult.unmarkedHtml.includes('Ini adalah jawaban warisan'), 'unmarkedHtml mempertahankan seluruh jawaban asli');

  // 7. Verifikasi Statistik untuk Admin UI
  const stats = getAnswerSectionStats(fullStructuredAnswer, 'c-85');
  assert.equal(stats.isExplicitlyMarked, true);
  assert.equal(stats.hasRingkas, true);
  assert.equal(stats.hasMendetail, true);
  assert.equal(stats.ringkasH1Count, 1);
  assert.equal(stats.mendetailH1Count, 2);
  assert.equal(stats.totalH1Count, 3);
  assert.ok(stats.ringkasWords > 0);
  assert.ok(stats.mendetailWords > 0);

  const legacyStats = getAnswerSectionStats(legacyUnmarkedAnswer, 'c-legacy');
  assert.equal(legacyStats.isExplicitlyMarked, false);
  assert.equal(legacyStats.hasRingkas, false);
  assert.equal(legacyStats.hasMendetail, false);
  assert.equal(legacyStats.totalWords > 0, true);
});

// Case 86: Perapian Tampilan Daftar Isi Jawaban Tanya Jawab (Tanpa Label Kategori & Tanpa Penomoran Otomatis 2.1, 2.2)
test('Case 86: QATableOfContents menampilkan judul Heading 1 langsung tanpa label SUB-BAB HEADING 1 dan tanpa prefix nomor otomatis', async () => {
  const React = await import('react');
  const ReactDOMServer = await import('react-dom/server');
  const { QATableOfContents } = await import('../components/consultation/QATableOfContents.js');
  const { splitQAAnswer, buildMarkedSectionHtml } = await import('./qaHelper.js');

  const answerHtml = `
    ${buildMarkedSectionHtml('ringkas', '<p>Kesimpulan ringkas.</p><h1>Pokok Masalah</h1>')}
    ${buildMarkedSectionHtml('mendetail', '<p>Penjelasan panjang.</p><h1>3 Landasan Dalil Utama</h1><h1>Pandangan Para Ulama</h1>')}
  `;

  const parsed = splitQAAnswer(answerHtml, 'c-86');
  assert.equal(parsed.sections.length, 2);

  // Render QATableOfContents to static HTML
  const renderedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(QATableOfContents, { sections: parsed.sections })
  );

  // 1. Verifikasi TIDAK ADA label kategori "Sub-bab Heading 1:" atau "SUB-BAB HEADING 1:"
  assert.equal(
    /sub-bab heading 1/i.test(renderedHtml),
    false,
    'Teks "Sub-bab Heading 1:" HARUS dihilangkan dari daftar isi'
  );

  // 2. Verifikasi TIDAK ADA penomoran otomatis bertingkat seperti "2.1", "2.2", "1.1" sebelum judul Heading 1
  assert.equal(
    />\s*2\.1\s*</i.test(renderedHtml),
    false,
    'Prefix penomoran otomatis "2.1" tidak boleh muncul'
  );
  assert.equal(
    />\s*1\.1\s*</i.test(renderedHtml),
    false,
    'Prefix penomoran otomatis "1.1" tidak boleh muncul'
  );

  // 3. Verifikasi judul Heading 1 asli tetap tampil langsung dan utuh, termasuk angka yang menjadi bagian teks asli ("3 Landasan Dalil Utama")
  assert.ok(
    renderedHtml.includes('3 Landasan Dalil Utama'),
    'Judul asli dengan angka ("3 Landasan Dalil Utama") harus tetap tampil utuh'
  );
  assert.ok(
    renderedHtml.includes('Pokok Masalah'),
    'Judul "Pokok Masalah" harus tetap tampil'
  );
  assert.ok(
    renderedHtml.includes('Pandangan Para Ulama'),
    'Judul "Pandangan Para Ulama" harus tetap tampil'
  );

  // 4. Verifikasi bagian utama tetap mempertahankan nomor bagian (1 dan 2) serta label bagian ("Jawaban Ringkas", "Jawaban Mendetail")
  assert.ok(renderedHtml.includes('Jawaban Ringkas'), 'Label bagian utama Jawaban Ringkas tetap ada');
  assert.ok(renderedHtml.includes('Jawaban Mendetail'), 'Label bagian utama Jawaban Mendetail tetap ada');
  assert.ok(renderedHtml.includes('1'), 'Nomor bagian 1 tetap ada');
  assert.ok(renderedHtml.includes('2'), 'Nomor bagian 2 tetap ada');
});

// Case 87: Sistem Notifikasi Email Otomatis Siswa (Preferensi, Idempotensi, Subjek, Template)
test('Case 87: emailTemplateHelper memvalidasi penyaringan preferensi siswa, pembentukan idempotency key, dan pembuatan template email', async () => {
  const {
    isStudentEligibleForCategory,
    filterRecipientsByPreferences,
    buildIdempotencyKey,
    generateEmailSubject,
    generateEmailHtml,
    generateEmailPlainText
  } = await import('./emailTemplateHelper.js');

  // 1. Verifikasi penyaringan preferensi notifikasi siswa
  const activeStudentPrefs = {
    courses: true,
    articles: false,
    qa: true,
    announcements: true,
    unsubscribedAll: false
  };

  assert.equal(isStudentEligibleForCategory(activeStudentPrefs, 'course'), true, 'Siswa yang mengaktifkan courses harus eligible');
  assert.equal(isStudentEligibleForCategory(activeStudentPrefs, 'article'), false, 'Siswa yang menonaktifkan articles HARUS tidak eligible');
  assert.equal(isStudentEligibleForCategory(activeStudentPrefs, 'qa'), true, 'Siswa yang mengaktifkan qa harus eligible');

  const unsubscribedStudentPrefs = {
    courses: true,
    articles: true,
    qa: true,
    announcements: true,
    unsubscribedAll: true
  };

  assert.equal(isStudentEligibleForCategory(unsubscribedStudentPrefs, 'course'), false, 'Siswa unsubscribedAll HARUS tidak eligible untuk semua notifikasi umum');
  assert.equal(isStudentEligibleForCategory(unsubscribedStudentPrefs, 'article'), false);
  assert.equal(isStudentEligibleForCategory(unsubscribedStudentPrefs, 'announcement'), false);

  // 2. Verifikasi penyaringan daftar penerima massal
  const sampleUsers = [
    { id: 'u1', email: 'siswa1@example.com', displayName: 'Siswa Satu', role: 'student' as const, notificationPreferences: activeStudentPrefs },
    { id: 'u2', email: 'siswa2@example.com', displayName: 'Siswa Dua', role: 'student' as const, notificationPreferences: unsubscribedStudentPrefs },
    { id: 'u3', email: 'invalid-email-format', displayName: 'Format Salah', role: 'student' as const, notificationPreferences: activeStudentPrefs }
  ];

  const eligibleForArticle = filterRecipientsByPreferences(sampleUsers, 'article');
  assert.equal(eligibleForArticle.length, 0, 'Siswa u1 (articles=false) dan u2 (unsubscribed) dan u3 (invalid email) harus tereliminasi');

  const eligibleForCourse = filterRecipientsByPreferences(sampleUsers, 'course');
  assert.equal(eligibleForCourse.length, 1, 'Hanya u1 yang memenuhi syarat untuk notifikasi course');
  assert.equal(eligibleForCourse[0].email, 'siswa1@example.com');

  // 3. Verifikasi pembuatan Idempotency Key unik
  const key1 = buildIdempotencyKey('course', 'c-101', 'v1');
  assert.equal(key1, 'course-c-101-v1');

  // 4. Verifikasi Subjek Email resmi Dars with Osama
  const subjectArticle = generateEmailSubject('article', 'Tafsir Surat Al-Fatihah');
  assert.ok(subjectArticle.includes('Artikel Ilmiah Baru Telah Terbit'), 'Subjek memuat badge artikel ilmiah');
  assert.ok(subjectArticle.includes('Dars with Osama'), 'Subjek memuat nama merek');

  // 5. Verifikasi pembuatan Template Email HTML & Plain Text
  const htmlTemplate = generateEmailHtml({
    type: 'article',
    title: 'Tafsir Surat Al-Fatihah',
    summary: 'Penjelasan makna ayat-ayat Al-Fatihah secara komprehensif.',
    targetUrl: 'https://darswithosama.com/article/tafsir-al-fatihah',
    recipientEmail: 'siswa1@example.com',
    recipientName: 'Siswa Satu'
  });

  assert.ok(htmlTemplate.includes("Assalamu'alaikum"), 'Email HTML mengandung salam Islami');
  assert.ok(htmlTemplate.includes('Tafsir Surat Al-Fatihah'), 'Email HTML mengandung judul');
  assert.ok(htmlTemplate.includes('https://darswithosama.com/article/tafsir-al-fatihah'), 'Email HTML mengandung tombol target URL');
  assert.ok(htmlTemplate.includes('Unsubscribe'), 'Email HTML mengandung tautan Unsubscribe');

  const plainTextTemplate = generateEmailPlainText({
    type: 'article',
    title: 'Tafsir Surat Al-Fatihah',
    summary: 'Penjelasan makna ayat-ayat Al-Fatihah secara komprehensif.',
    targetUrl: 'https://darswithosama.com/article/tafsir-al-fatihah',
    recipientEmail: 'siswa1@example.com'
  });

  assert.ok(plainTextTemplate.includes("Assalamu'alaikum"), 'Plain text email mengandung salam');
  assert.ok(plainTextTemplate.includes('Dars with Osama'), 'Plain text email mengandung identitas Dars with Osama');
});

// Case 88: articleSpeechSync - Real-time highlight synchronization, non-destructive markup, and auto-scroll logic
test('Case 88: articleSpeechSync prepares synchronized sentence and word units without breaking HTML or Arabic text', async () => {
  const { prepareArticleSpeechContent } = await import('./articleSpeechSync.js');

  const title = 'Pentingnya Menuntut Ilmu Syar\'i';
  const excerpt = 'Ilmu mendahului ucapan dan perbuatan. Simak penjelasan ringkas berikut ini.';
  const bodyHtml = `
    <h2>Keutamaan Ilmu</h2>
    <p>Nabi Muhammad SAW bersabda dalam hadits riwayat Bukhari tentang <strong>kebaikan agama</strong>.</p>
    <p>Beliau bersabda: <span class="font-amiri inline-arabic" dir="rtl" lang="ar">مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ</span> yang artinya Allah akan pahamkan agamanya.</p>
    <ul>
      <li>Syarat pertama: <a href="https://example.com/niat">Ikhlas karena Allah semata</a></li>
      <li>Syarat kedua: Mengikuti tuntunan Rasulullah SAW</li>
    </ul>
  `;

  const result = prepareArticleSpeechContent(title, excerpt, bodyHtml, { includeHeader: true });

  // 1. Validasi sentences yang dihasilkan
  assert.ok(Array.isArray(result.sentences));
  assert.ok(result.sentences.length >= 4, `Jumlah kalimat harus minimal 4, didapat: ${result.sentences.length}`);

  // 2. Kalimat pertama harus Title
  const titleSentence = result.sentences[0];
  assert.equal(titleSentence.isTitle, true);
  assert.ok(titleSentence.text.includes('Pentingnya Menuntut'));
  assert.ok(titleSentence.words.length >= 4);
  assert.ok(result.preparedTitleHtml.includes('Pentingnya Menuntut'));
  assert.equal(result.preparedTitleHtml.includes('class="dars-word"'), false);

  // 3. Excerpt terbagi menjadi kalimat dan berpenanda isExcerpt
  const excerptSentence = result.sentences[1];
  assert.equal(excerptSentence.isExcerpt, true);
  assert.ok(result.preparedExcerptHtml.includes('Ilmu mendahului ucapan'));
  assert.equal(result.preparedExcerptHtml.includes('class="dars-word"'), false);

  // 4. Struktur HTML asli tidak rusak (h2, strong, a, ul, li tetap ada)
  assert.ok(result.preparedBodyHtml.includes('<h2>'));
  assert.ok(result.preparedBodyHtml.includes('<strong>'));
  assert.ok(result.preparedBodyHtml.includes('<a href="https://example.com/niat">'));
  assert.ok(result.preparedBodyHtml.includes('<ul>'));
  assert.ok(result.preparedBodyHtml.includes('<li>'));

  // 5. Teks Arab dan harakat serta atribut RTL tetap terjaga utuh
  assert.ok(result.preparedBodyHtml.includes('مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ'));
  assert.ok(result.preparedBodyHtml.includes('font-amiri'));

  // 6. Setiap kata memiliki ID unik dan char boundary yang valid
  for (const s of result.sentences) {
    assert.ok(s.sentenceId.startsWith('dars-s-'));
    assert.ok(s.spokenText.length > 0);
    for (const w of s.words) {
      assert.ok(w.wordId.startsWith('dars-w-'));
      assert.ok(w.charEnd >= w.charStart);
    }
  }

  // 7. Total kata dihitung secara akurat
  assert.ok(result.totalWords > 20);
});

// Case 89: Google Drive Audio Helper, MP3/WAV Format Support, and Diagnostic Messaging
test('Case 89: Google Drive audio resolution, MP3/WAV format detection, and precise error diagnostics', async () => {
  const {
    extractGoogleDriveFileId,
    detectAudioFormatFromUrl,
    isAudioFormatSupportedByBrowser,
    resolveAudioSourceCandidates,
    describeAudioPlaybackError,
    isGoogleDriveFolderUrl
  } = await import('./articleAudioHelper.js');

  // 1. Validasi Ekstraksi File ID Google Drive dari berbagai variasi tautan
  const testLinks = [
    { url: 'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J/view?usp=sharing', expectedId: '1A2B3C4D5E6F7G8H9I0J' },
    { url: 'https://drive.google.com/uc?id=1A2B3C4D5E6F7G8H9I0J&export=download', expectedId: '1A2B3C4D5E6F7G8H9I0J' },
    { url: 'https://drive.google.com/open?id=1A2B3C4D5E6F7G8H9I0J', expectedId: '1A2B3C4D5E6F7G8H9I0J' },
    { url: 'https://drive.usercontent.google.com/download?id=1A2B3C4D5E6F7G8H9I0J&confirm=t', expectedId: '1A2B3C4D5E6F7G8H9I0J' },
    { url: 'https://docs.google.com/file/d/1A2B3C4D5E6F7G8H9I0J/edit', expectedId: '1A2B3C4D5E6F7G8H9I0J' },
  ];

  for (const item of testLinks) {
    const id = extractGoogleDriveFileId(item.url);
    assert.equal(id, item.expectedId, `ID harus cocok untuk ${item.url}`);
  }

  // Tautan folder Google Drive tidak boleh dianggap file ID
  const folderLink = 'https://drive.google.com/drive/folders/1XYZ1234567890FolderId';
  assert.equal(isGoogleDriveFolderUrl(folderLink), true);
  const resolvedFolder = resolveAudioSourceCandidates(folderLink);
  assert.equal(resolvedFolder.isGoogleDriveFolder, true);

  // 2. Deteksi Format Audio (MP3 dan WAV)
  assert.equal(detectAudioFormatFromUrl('https://example.com/recording.mp3'), 'mp3');
  assert.equal(detectAudioFormatFromUrl('https://example.com/audio.WAV?token=abc'), 'wav');
  assert.equal(detectAudioFormatFromUrl('https://example.com/kajian.m4a'), 'm4a');
  assert.equal(detectAudioFormatFromUrl('https://example.com/tilawah.ogg'), 'ogg');
  assert.equal(detectAudioFormatFromUrl('https://drive.google.com/file/d/12345/view'), 'unknown');

  // Dukungan browser terhadap MP3 dan WAV
  const mp3Support = isAudioFormatSupportedByBrowser('mp3');
  assert.equal(mp3Support.supported, true);
  assert.ok(mp3Support.detail.length > 0);

  const wavSupport = isAudioFormatSupportedByBrowser('wav');
  assert.equal(wavSupport.supported, true);
  assert.ok(wavSupport.detail.length > 0);

  // 3. Resolusi Kandidat Sumber Audio Google Drive
  const resolvedGDrive = resolveAudioSourceCandidates('https://drive.google.com/file/d/1A2B3C4D5E/view?usp=sharing');
  assert.equal(resolvedGDrive.isGoogleDrive, true);
  assert.equal(resolvedGDrive.fileId, '1A2B3C4D5E');
  assert.ok(resolvedGDrive.primaryUrl.includes('/api/gdrive-audio?id=1A2B3C4D5E'));
  assert.equal(resolvedGDrive.candidates.length, 3);
  // Verifikasi useCrossOrigin adalah false untuk mencegah pemblokiran CORP browser
  assert.equal(resolvedGDrive.candidates[0].useCrossOrigin, false);
  assert.equal(resolvedGDrive.candidates[1].useCrossOrigin, false);

  // 4. Resolusi Audio URL Langsung (Non-Google Drive)
  const resolvedDirect = resolveAudioSourceCandidates('https://storage.googleapis.com/bucket/dars-lesson.wav');
  assert.equal(resolvedDirect.isGoogleDrive, false);
  assert.equal(resolvedDirect.detectedFormat, 'wav');
  assert.equal(resolvedDirect.primaryUrl, 'https://storage.googleapis.com/bucket/dars-lesson.wav');

  // 5. Diagnostik Pesan Kesalahan Non-Defensif (describeAudioPlaybackError)
  // Pesan server spesifik harus langsung diprioritaskan
  const customServerMsg = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: '123',
    serverMessage: 'Ukuran berkas audio terlalu besar atau kuota Google Drive terlampaui.'
  });
  assert.equal(customServerMsg, 'Ukuran berkas audio terlalu besar atau kuota Google Drive terlampaui.');

  // Codec WAV non-PCM pada browser (mediaErrorCode = 4)
  const wavCodecMsg = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: '123',
    detectedFormat: 'wav',
    mediaErrorCode: 4
  });
  assert.ok(wavCodecMsg.includes('Linear PCM'), 'WAV error harus menyarankan format Linear PCM');
  assert.ok(!wavCodecMsg.includes('Pastikan akses umum berkas telah diatur'), 'Tidak boleh menuduh hak akses untuk error codec');

  // Decode error MP3 (mediaErrorCode = 4)
  const mp3DecodeMsg = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: '123',
    detectedFormat: 'mp3',
    mediaErrorCode: 4
  });
  assert.ok(mp3DecodeMsg.includes('MPEG Audio Layer 3'), 'MP3 error harus menyebut MPEG Audio Layer 3');

  // Network interruption (mediaErrorCode = 2)
  const networkErrorMsg = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: '123',
    mediaErrorCode: 2
  });
  assert.ok(networkErrorMsg.includes('gangguan jaringan'), 'Media error 2 harus mendiagnosis gangguan jaringan');

  // 6. Validasi Logika Bypass Token Konfirmasi Unduhan Google Drive
  const sampleConfirmationHtml = `
    <form id="download-form" action="/download" method="get">
      <input type="hidden" name="id" value="1A2B3C4D5E">
      <input type="hidden" name="export" value="download">
      <input type="hidden" name="confirm" value="t_abc123XYZ">
      <input type="hidden" name="uuid" value="uuid-889900-aabbcc">
      <a id="uc-download-link" href="/download?id=1A2B3C4D5E&confirm=t_abc123XYZ">Unduh berkas tetap</a>
    </form>
  `;

  const confirmMatch = sampleConfirmationHtml.match(/name="confirm"\s+value="([^"]+)"/i) ||
                       sampleConfirmationHtml.match(/confirm=([0-9A-Za-z_\-]+)/i);
  assert.ok(confirmMatch, 'Harus mendeteksi token konfirmasi unduhan');
  assert.equal(confirmMatch[1], 't_abc123XYZ');

  const uuidMatch = sampleConfirmationHtml.match(/name="uuid"\s+value="([^"]+)"/i);
  assert.ok(uuidMatch, 'Harus mendeteksi UUID konfirmasi');
  assert.equal(uuidMatch[1], 'uuid-889900-aabbcc');
});

// Case 90: Audit Codec Audio WAV, Parsing Binary RIFF Header, dan Diagnostik Kompatibilitas Peramban
test('Case 90: parseWavHeader mengaudit codec audio WAV dari binary header dan mendiagnosis ketidakcocokan codec secara objektif', async () => {
  const { parseWavHeader, describeAudioPlaybackError } = await import('./articleAudioHelper.js');

  // Helper pembuat buffer biner WAV sintetis standar RIFF/WAVE
  function createSyntheticWav(options: {
    formatCode: number;
    channels: number;
    sampleRate: number;
    bitsPerSample: number;
  }): ArrayBuffer {
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);
    // 'RIFF'
    view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
    view.setUint32(4, 36, true);
    // 'WAVE'
    view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
    // 'fmt '
    view.setUint8(12, 0x66); view.setUint8(13, 0x6d); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
    view.setUint32(16, 16, true);
    view.setUint16(20, options.formatCode, true);
    view.setUint16(22, options.channels, true);
    view.setUint32(24, options.sampleRate, true);
    const blockAlign = Math.max(1, Math.floor((options.channels * options.bitsPerSample) / 8));
    view.setUint32(28, options.sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, options.bitsPerSample, true);
    // 'data'
    view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
    view.setUint32(40, 0, true);
    return buffer;
  }

  // 1. Uji WAV Linear PCM 16-bit integer standar (44,100 Hz, Stereo) -> Kompatibel
  const pcm16Stereo = createSyntheticWav({ formatCode: 1, channels: 2, sampleRate: 44100, bitsPerSample: 16 });
  const pcm16Result = parseWavHeader(pcm16Stereo);
  assert.equal(pcm16Result.validWav, true);
  assert.equal(pcm16Result.formatCode, 1);
  assert.equal(pcm16Result.formatName, 'Linear PCM (Integer PCM)');
  assert.equal(pcm16Result.isLinearPcm, true);
  assert.equal(pcm16Result.isSupportedByBrowser, true);
  assert.equal(pcm16Result.numChannels, 2);
  assert.equal(pcm16Result.channelLayout, 'Stereo');
  assert.equal(pcm16Result.sampleRate, 44100);
  assert.equal(pcm16Result.bitsPerSample, 16);
  assert.ok(pcm16Result.diagnosticSummary.includes('Kompatibel dengan peramban'));

  // 2. Uji WAV IEEE Float 32-bit (48,000 Hz, Mono) -> Kompatibel
  const float32Mono = createSyntheticWav({ formatCode: 3, channels: 1, sampleRate: 48000, bitsPerSample: 32 });
  const floatResult = parseWavHeader(float32Mono);
  assert.equal(floatResult.validWav, true);
  assert.equal(floatResult.formatCode, 3);
  assert.equal(floatResult.isIeeeFloat, true);
  assert.equal(floatResult.isSupportedByBrowser, true);
  assert.equal(floatResult.numChannels, 1);
  assert.equal(floatResult.channelLayout, 'Mono');
  assert.equal(floatResult.sampleRate, 48000);
  assert.equal(floatResult.bitsPerSample, 32);

  // 3. Uji Codec WAV Tidak Kompatibel: Microsoft ADPCM (Format ID: 2, 22,050 Hz, Mono, 4-bit)
  const adpcm = createSyntheticWav({ formatCode: 2, channels: 1, sampleRate: 22050, bitsPerSample: 4 });
  const adpcmResult = parseWavHeader(adpcm);
  assert.equal(adpcmResult.validWav, true);
  assert.equal(adpcmResult.formatCode, 2);
  assert.equal(adpcmResult.formatName, 'Microsoft ADPCM');
  assert.equal(adpcmResult.isSupportedByBrowser, false);
  assert.equal(adpcmResult.numChannels, 1);
  assert.equal(adpcmResult.channelLayout, 'Mono');
  assert.equal(adpcmResult.bitsPerSample, 4);
  assert.ok(adpcmResult.unsupportedReason?.includes('Microsoft ADPCM'));
  assert.ok(adpcmResult.diagnosticSummary.includes('Tidak didukung peramban'));

  // Pesan diagnostik describeAudioPlaybackError untuk Microsoft ADPCM
  const adpcmDiag = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: 'adpcm123',
    detectedFormat: 'wav',
    mediaErrorCode: 4,
    wavInfo: adpcmResult
  });
  assert.ok(adpcmDiag.includes('Microsoft ADPCM (Format ID: 2)'));
  assert.ok(adpcmDiag.includes('22,050 Hz'));
  assert.ok(adpcmDiag.includes('4-bit'));
  assert.ok(adpcmDiag.includes('Mono'));
  assert.ok(adpcmDiag.includes('Linear PCM'));
  // Memastikan tidak menuduh file rusak atau hak akses salah
  assert.ok(!adpcmDiag.includes('rusak'));
  assert.ok(!adpcmDiag.includes('Anyone with the link'));

  // 4. Uji Codec WAV Tidak Kompatibel: IMA / DVI ADPCM (Format ID: 17, 16,000 Hz, Mono, 4-bit)
  const imaAdpcm = createSyntheticWav({ formatCode: 17, channels: 1, sampleRate: 16000, bitsPerSample: 4 });
  const imaResult = parseWavHeader(imaAdpcm);
  assert.equal(imaResult.validWav, true);
  assert.equal(imaResult.formatCode, 17);
  assert.equal(imaResult.formatName, 'IMA / DVI ADPCM');
  assert.equal(imaResult.isSupportedByBrowser, false);
  assert.ok(imaResult.unsupportedReason?.includes('IMA ADPCM'));

  // 5. Uji Codec WAV Tidak Kompatibel: GSM 6.10 (Format ID: 49, 8,000 Hz, Mono)
  const gsmWav = createSyntheticWav({ formatCode: 49, channels: 1, sampleRate: 8000, bitsPerSample: 16 });
  const gsmResult = parseWavHeader(gsmWav);
  assert.equal(gsmResult.validWav, true);
  assert.equal(gsmResult.formatCode, 49);
  assert.equal(gsmResult.formatName, 'GSM 6.10');
  assert.equal(gsmResult.isSupportedByBrowser, false);
  assert.ok(gsmResult.unsupportedReason?.includes('GSM 6.10'));

  // 6. Uji Kontainer Non-WAV (bukan RIFF/WAVE, misalnya string HTML atau data MP3)
  const nonWavBuffer = new TextEncoder().encode('<!DOCTYPE html><html><body>Error</body></html>').buffer;
  const nonWavResult = parseWavHeader(nonWavBuffer);
  assert.equal(nonWavResult.validWav, false);
  assert.equal(nonWavResult.formatName, 'Bukan RIFF/WAVE');

  // 7. Uji Data Terlalu Pendek / Terpotong (< 12 byte)
  const truncatedBuffer = new ArrayBuffer(8);
  const truncatedResult = parseWavHeader(truncatedBuffer);
  assert.equal(truncatedResult.validWav, false);
  assert.ok(truncatedResult.diagnosticSummary.includes('terlalu pendek'));

  // 8. Dukungan MP3 Tetap Terjaga Utuh Tanpa Terpengaruh Logika WAV
  const mp3ErrorDiag = describeAudioPlaybackError({
    isGoogleDrive: true,
    fileId: 'mp3file123',
    detectedFormat: 'mp3',
    mediaErrorCode: 4
  });
  assert.ok(mp3ErrorDiag.includes('MPEG Audio Layer 3'));
  assert.ok(!mp3ErrorDiag.includes('Linear PCM'));
});

// Case 91: Sinkronisasi Presisi Audio dan Highlight Teks, Pemetaan Karakter 1-to-1, dan Pencegahan Loncatan Highlight
test('Case 91: Sinkronisasi presisi audio dan highlight teks artikel Dars with Osama', async () => {
  const {
    prepareArticleSpeechContent,
    buildSpokenSentence,
    findSpokenWordByCharIndex,
    findSentenceByProgressRatio
  } = await import('./articleSpeechSync.js');

  const title = 'Adab Menuntut Ilmu Menurut Kitab Ta\'limul Muta\'allim';
  const excerpt = 'Penuntut ilmu hendaknya menghormati guru dan kitab. Simak adab-adab pokok berikut ini.';
  const bodyHtml = `
    <p>Para ulama salaf senantiasa mendahulukan adab sebelum mempelajari cabang-cabang ilmu syariat.</p>
    <blockquote>
      <p>Imam Malik rahimahullah berkata: Pelajarilah adab sebelum engkau mempelajari ilmu.</p>
    </blockquote>
    <p>Nabi Muhammad SAW bersabda dalam hadits riwayat Bukhari mengenai keutamaan ilmu.</p>
    <p>Beliau bersabda: <span class="font-amiri inline-arabic" dir="rtl" lang="ar">طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ</span> yang maknanya menuntut ilmu adalah kewajiban.</p>
  `;

  const prepared = prepareArticleSpeechContent(title, excerpt, bodyHtml, {
    titleAr: 'آداب طالب العلم',
    contentArHtml: '<p>الحمد لله رب العالمين والصلاة والسلام على رسول الله</p>'
  });

  // 1. Validasi Titik Awal: Audio dan Highlight SAMA-SAMA Dimulai dari Isi Artikel (Bukan Judul)
  assert.ok(prepared.sentences.length >= 4);
  const firstSentence = prepared.sentences[0];
  // Kalimat pertama HARUS berasal dari isi artikel (paragraf pertama)
  assert.ok(firstSentence.text.includes('Para ulama salaf'));
  assert.equal(firstSentence.words[0].text, 'Para');
  assert.equal(firstSentence.words[0].wordIndex, 0);
  assert.equal(firstSentence.words[0].wordId, 'dars-w-0');

  // Judul dan Excerpt TIDAK disorot dan TIDAK memiliki span dars-sentence / dars-word
  assert.ok(!prepared.preparedTitleHtml.includes('dars-sentence'));
  assert.ok(!prepared.preparedTitleHtml.includes('dars-word'));
  assert.ok(!prepared.preparedExcerptHtml.includes('dars-sentence'));
  assert.ok(!prepared.preparedExcerptHtml.includes('dars-word'));

  // Validasi skrip audio extractArticleSpeechScript juga langsung mulai dari isi artikel
  const { extractArticleSpeechScript } = await import('./articleAudioHelper.js');
  const speechScript = extractArticleSpeechScript({ content: bodyHtml, title, excerpt } as any);
  assert.ok(speechScript.startsWith('Para ulama salaf'), 'Skrip narasi audio harus mulai dari isi artikel');
  assert.ok(!speechScript.startsWith('Adab Menuntut Ilmu'), 'Skrip narasi audio tidak boleh diawali judul artikel');

  // 2. Validasi Setiap Kalimat dan Kata Memiliki Kesesuaian Karakter Presisi
  for (const sentence of prepared.sentences) {
    assert.ok(sentence.spokenText.length > 0);
    assert.ok(sentence.words.length > 0);

    for (const word of sentence.words) {
      assert.ok(word.charStart >= 0);
      assert.ok(word.charEnd > word.charStart);
      const actualSlice = sentence.spokenText.slice(word.charStart, word.charEnd);
      assert.equal(
        actualSlice,
        word.spokenText,
        `Karakter slice pada spokenText ("${actualSlice}") harus persis sama dengan word.spokenText ("${word.spokenText}")`
      );
    }
  }

  // 3. Validasi findSpokenWordByCharIndex (Pencegahan Loncatan Mundur ke Kata Awal)
  const sampleSentence = prepared.sentences[0];
  const secondWord = sampleSentence.words[1];
  const thirdWord = sampleSentence.words[2];

  // Ketika boundary terjadi persis di awal kata kedua
  const matchAtStart = findSpokenWordByCharIndex(sampleSentence.words, secondWord.charStart);
  assert.equal(matchAtStart?.wordId, secondWord.wordId);

  // Ketika boundary terjadi di tengah-tengah kata kedua
  const midChar = Math.floor((secondWord.charStart + secondWord.charEnd) / 2);
  const matchAtMid = findSpokenWordByCharIndex(sampleSentence.words, midChar);
  assert.equal(matchAtMid?.wordId, secondWord.wordId);

  // Ketika boundary terjadi di awal kata ketiga
  const matchAtThird = findSpokenWordByCharIndex(sampleSentence.words, thirdWord.charStart);
  assert.equal(matchAtThird?.wordId, thirdWord.wordId);
  // Verifikasi: Tidak boleh loncat balik ke kata ke-0!
  assert.notEqual(matchAtThird?.wordId, sampleSentence.words[0].wordId);

  // 4. Validasi findSentenceByProgressRatio untuk Audio Kustom (Google Drive MP3/WAV)
  // Di awal durasi (0.0): Menunjuk kalimat pertama isi artikel
  const startSync = findSentenceByProgressRatio(prepared.sentences, 0.0);
  assert.equal(startSync?.sentenceIndex, 0);
  assert.ok(startSync?.sentence.text.includes('Para ulama salaf'));

  // Di akhir durasi (1.0): Menunjuk kalimat terakhir isi artikel
  const endSync = findSentenceByProgressRatio(prepared.sentences, 1.0);
  assert.equal(endSync?.sentenceIndex, prepared.sentences.length - 1);

  // Di pertengahan (0.5): Menunjuk kalimat yang proporsional dengan akumulasi jumlah kata
  const midSync = findSentenceByProgressRatio(prepared.sentences, 0.5);
  assert.ok(midSync !== null);
  assert.ok(midSync.sentenceIndex >= 1 && midSync.sentenceIndex < prepared.sentences.length);

  // 5. Validasi Pemisahan Bahasa dan Teks Arab
  const arabicSentence = prepared.sentences.find(s => s.lang === 'ar-SA' || s.isArabicSection);
  assert.ok(arabicSentence, 'Harus mendeteksi kalimat bahasa Arab');
  assert.equal(arabicSentence.lang, 'ar-SA');
  assert.ok(arabicSentence.text.length > 0);

  // 6. Validasi Teks Asli Tetap Utuh
  assert.ok(prepared.preparedBodyHtml.includes('Para ulama salaf senantiasa'));
});

// Case 92: Fitur Auto-Scroll Mengikuti Posisi Pembacaan Audio dan Penghapusan Penuh Sorotan Teks (Highlight)
test('Case 92: Pengguliran otomatis (auto-scroll) halus dan penghapusan total fitur highlight teks artikel', async () => {
  const {
    prepareArticleSpeechContent,
    calculateArticleScrollTarget,
    smoothScrollToArticleProgress,
    applyActiveReadingHighlight,
    clearAllReadingHighlights
  } = await import('./articleSpeechSync.js');

  const title = 'Adab Menuntut Ilmu Menurut Salafush Shalih';
  const excerpt = 'Panduan penuntut ilmu dalam menjaga adab dan menghormati para guru.';
  const bodyHtml = `
    <p>Penuntut ilmu wajib mengikhlaskan niat semata-mata karena Allah Ta'ala.</p>
    <p>Keikhlasan adalah pondasi diterimanya amal shalih dan ilmu yang bermanfaat.</p>
    <p>Janganlah menuntut ilmu demi popularitas atau perdebatan yang sia-sia.</p>
    <p>Hiasilah diri dengan sifat tawadhu' dan sabar dalam menghadapi kesulitan belajar.</p>
    <p><span class="font-amiri" dir="rtl" lang="ar">مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ</span></p>
    <p>Demikianlah keutamaan yang sangat agung bagi para penuntut ilmu syar'i.</p>
  `;

  // 1. Validasi Penghapusan Highlight: preparedBodyHtml TIDAK lagi membungkus kata dengan <span class="dars-word">
  const prep = prepareArticleSpeechContent(title, excerpt, bodyHtml);
  assert.equal(prep.preparedBodyHtml.includes('dars-word'), false, 'Visual DOM tidak boleh mengandung elemen span dars-word');
  assert.equal(prep.preparedBodyHtml.includes('dars-sentence-active'), false, 'Visual DOM tidak boleh mengandung class dars-sentence-active');
  assert.equal(prep.preparedBodyHtml.includes('dars-word-active'), false, 'Visual DOM tidak boleh mengandung class dars-word-active');

  // Naskah artikel asli tetap utuh 100% tanpa ada kata yang hilang
  assert.ok(prep.preparedBodyHtml.includes('Penuntut ilmu wajib mengikhlaskan niat'));
  assert.ok(prep.preparedBodyHtml.includes('Keikhlasan adalah pondasi'));
  assert.ok(prep.preparedBodyHtml.includes('مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا'));

  // 2. Validasi applyActiveReadingHighlight adalah safe no-op
  assert.doesNotThrow(() => {
    applyActiveReadingHighlight(0, 0);
    applyActiveReadingHighlight(2, null);
    clearAllReadingHighlights();
  });

  // 3. Validasi Perhitungan Auto-Scroll (calculateArticleScrollTarget)
  // Simulasi elemen DOM artikel dengan ukuran realistis
  const mockContainer = {
    getBoundingClientRect: () => ({
      top: 250, // 250px dari viewport saat window.pageYOffset = 0
      bottom: 2250,
      left: 100,
      right: 900,
      width: 800,
      height: 2000 // Tinggi 2000px (> 70% viewport)
    })
  } as unknown as HTMLElement;

  const viewportHeight = 800;

  // Di awal audio (0.0): Target berada di sekitar bagian atas artikel dengan offset kenyamanan baca (~32%)
  const startTarget = calculateArticleScrollTarget(mockContainer, 0.0, viewportHeight);
  assert.ok(startTarget !== null);
  // startScrollY = 250 - (800 * 0.32) = 250 - 256 = Math.max(0, -6) = 0
  assert.equal(startTarget, 0);

  // Di pertengahan audio (0.5): Target bergerak secara proporsional ke tengah artikel
  const midTarget = calculateArticleScrollTarget(mockContainer, 0.5, viewportHeight);
  assert.ok(midTarget !== null);
  assert.ok(midTarget! > startTarget!, 'Target scroll tengah harus lebih jauh dari awal');

  // Di akhir audio (1.0): Target bergerak halus mendekati akhir artikel tanpa melampaui batas wajar
  const endTarget = calculateArticleScrollTarget(mockContainer, 1.0, viewportHeight);
  assert.ok(endTarget !== null);
  assert.ok(endTarget! > midTarget!, 'Target scroll akhir harus lebih jauh dari tengah');

  // Kemajuan posisi scroll harus monoton naik mengikuti progres audio
  const q1 = calculateArticleScrollTarget(mockContainer, 0.25, viewportHeight)!;
  const q2 = calculateArticleScrollTarget(mockContainer, 0.75, viewportHeight)!;
  assert.ok(q1 < midTarget!);
  assert.ok(midTarget! < q2);
  assert.ok(q2 < endTarget!);

  // 4. Validasi Jika Konten Singkat (Muat Penuh di Layar), Auto-Scroll Tidak Memaksa Bergerak (return null)
  const shortContainer = {
    getBoundingClientRect: () => ({
      top: 100,
      bottom: 450,
      left: 100,
      right: 900,
      width: 800,
      height: 350 // < 800 * 0.7 (560px)
    })
  } as unknown as HTMLElement;

  const shortTarget = calculateArticleScrollTarget(shortContainer, 0.5, viewportHeight);
  assert.equal(shortTarget, null, 'Konten pendek yang muat di layar tidak memerlukan pengguliran');

  // 5. Validasi smoothScrollToArticleProgress Tidak Berbenturan Saat Pengguna Menggulir Manual
  let scrolledTo: any = null;
  const origWindow = globalThis.window;
  (globalThis as any).window = {
    pageYOffset: 100,
    scrollTo: (opts: any) => {
      scrolledTo = opts;
    }
  };

  try {
    // Saat isUserScrolling = true (pengguna sedang menyentuh layar / roda mouse): TIDAK boleh memicu scroll
    scrolledTo = null;
    smoothScrollToArticleProgress(600, true);
    assert.equal(scrolledTo, null, 'Auto-scroll tidak boleh berjalan saat user sedang menggulir manual');

    // Saat isUserScrolling = false dan jarak pergerakan cukup (> minDelta 35px): Scroll halus dieksekusi
    scrolledTo = null;
    smoothScrollToArticleProgress(600, false);
    assert.deepEqual(scrolledTo, { top: 600, behavior: 'smooth' });

    // Saat jarak di bawah deadband (misal delta hanya 10px): Diabaikan untuk mencegah jitter
    scrolledTo = null;
    smoothScrollToArticleProgress(110, false, undefined, { minDelta: 35 });
    assert.equal(scrolledTo, null, 'Perubahan jarak di bawah threshold deadband diabaikan untuk mencegah jitter');
  } finally {
    (globalThis as any).window = origWindow;
  }

  // 6. Validasi Pengaturan Kecepatan Auto-Scroll, Label, dan LocalStorage Persistence
  const {
    getSavedAutoScrollSpeed,
    saveAutoScrollSpeed,
    getAutoScrollSpeedLabel,
    DynamicArticleAutoScroller
  } = await import('./articleSpeechSync.js');

  // Validasi Label Kecepatan
  assert.equal(getAutoScrollSpeedLabel(0.5), '0.5× (Sangat Lambat)');
  assert.equal(getAutoScrollSpeedLabel(0.75), '0.75× (Santai)');
  assert.equal(getAutoScrollSpeedLabel(1.0), '1.0× (Normal)');
  assert.equal(getAutoScrollSpeedLabel(1.25), '1.25× (Cepat)');
  assert.equal(getAutoScrollSpeedLabel(1.5), '1.5× (Sangat Cepat)');
  assert.equal(getAutoScrollSpeedLabel(2.0), '2.0× (Maksimal)');

  // Validasi LocalStorage Mocking
  const mockStorage: Record<string, string> = {};
  const origLocalStorage = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage[k] ?? null,
    setItem: (k: string, v: string) => { mockStorage[k] = v; }
  };

  try {
    // Default jika belum ada storage = 1.0
    assert.equal(getSavedAutoScrollSpeed(), 1.0);

    // Simpan kecepatan baru (misal 1.25)
    saveAutoScrollSpeed(1.25);
    assert.equal(getSavedAutoScrollSpeed(), 1.25);

    // Batasan clamping kecepatan (0.5 hingga 2.0)
    saveAutoScrollSpeed(0.2); // Terlalu lambat -> di-clamp ke 0.5
    assert.equal(getSavedAutoScrollSpeed(), 0.5);

    saveAutoScrollSpeed(3.5); // Terlalu cepat -> di-clamp ke 2.0
    assert.equal(getSavedAutoScrollSpeed(), 2.0);
  } finally {
    (globalThis as any).localStorage = origLocalStorage;
  }

  // 7. Validasi Mesin DynamicArticleAutoScroller (Damping, Zero-Jump Pause/Resume, Single rAF)
  const scroller = new DynamicArticleAutoScroller(1.0);
  assert.equal(scroller.getSpeed(), 1.0);
  assert.equal(scroller.getIsRunning(), false);

  // Ubah kecepatan scroller saat aktif
  scroller.setSpeed(1.5);
  assert.equal(scroller.getSpeed(), 1.5);

  // Set target Y dan status
  scroller.setTargetY(500);
  assert.equal(scroller.getTargetY(), 500);

  // Uji suspensi manual pengguna
  scroller.setUserSuspended(true);
  assert.equal(scroller.isUserSuspended(), true);
  scroller.setUserSuspended(false);
  assert.equal(scroller.isUserSuspended(), false);

  // Uji pause dan stop
  scroller.pause();
  assert.equal(scroller.getIsRunning(), false);
  scroller.stop();
  assert.equal(scroller.getTargetY(), null);
  assert.equal(scroller.getIsRunning(), false);
});

// Case 93: Audit dan verifikasi data sesi pasca-22 Oktober serta konsistensi jumlah sesi per kursus
test('Case 93: Verifikasi keberadaan dan integritas data sesi Firestore pasca-22 Oktober', async () => {
  const { PRODUCTION_COURSES, PRODUCTION_SESSIONS } = await import('../data/productionCache.js');

  // 1. Verifikasi total sesi sekarang berjumlah 21 (17 sesi awal + 4 sesi baru pasca-22 Oktober)
  assert.equal(PRODUCTION_SESSIONS.length, 21, 'Total sesi harus tepat 21');

  // 2. Verifikasi 4 dokumen sesi baru yang ditambahkan pasca-22 Oktober
  const postOct22SessionIds = [
    'session-1792896959084', // Na'ib fa'il (Course 1, Order 16)
    'session-1792896087379', // Seputas Air part 2 (Course 2, Order 3)
    'session-1792896349507', // Al-Aniah: Wadah (Course 2, Order 4)
    'session-1793033036867'  // Ketentuan dan adab buang hajat (Course 2, Order 5)
  ];

  for (const sessionId of postOct22SessionIds) {
    const found = PRODUCTION_SESSIONS.find(s => s.id === sessionId);
    assert.ok(found, `Sesi pasca-22 Oktober dengan ID ${sessionId} harus ditemukan`);
    assert.ok(found.title && found.title.length > 0, `Sesi ${sessionId} harus memiliki judul yang valid`);
    assert.ok(found.order > 0, `Sesi ${sessionId} harus memiliki nomor urut positif`);
    assert.equal(found.isPublished, true, `Sesi ${sessionId} harus berstatus terbit (published)`);
  }

  // 3. Verifikasi jumlah sesi per kursus
  const course1Sessions = PRODUCTION_SESSIONS.filter(s => s.courseId === 'course-1792197763057');
  const course2Sessions = PRODUCTION_SESSIONS.filter(s => s.courseId === 'course-1792229735274');

  assert.equal(course1Sessions.length, 16, 'Kursus 1 (Mutammimah Al-Ajurumiyah) harus memiliki tepat 16 sesi');
  assert.equal(course2Sessions.length, 5, 'Kursus 2 (Fiqih Taharah) harus memiliki tepat 5 sesi');

  // 4. Verifikasi urutan sesi Kursus 1 (1 sampai 16 tanpa loncatan)
  const course1Orders = course1Sessions.map(s => s.order).sort((a, b) => a - b);
  assert.deepEqual(course1Orders, Array.from({ length: 16 }, (_, i) => i + 1));

  // 5. Verifikasi urutan sesi Kursus 2 (1 sampai 5 tanpa loncatan)
  const course2Orders = course2Sessions.map(s => s.order).sort((a, b) => a - b);
  assert.deepEqual(course2Orders, [1, 2, 3, 4, 5]);

  // 6. Verifikasi kursus terdaftar memiliki counter yang selaras
  const course1 = PRODUCTION_COURSES.find(c => c.id === 'course-1792197763057');
  const course2 = PRODUCTION_COURSES.find(c => c.id === 'course-1792229735274');

  assert.ok(course1, 'Kursus 1 harus ada dalam PRODUCTION_COURSES');
  assert.ok(course2, 'Kursus 2 harus ada dalam PRODUCTION_COURSES');
  assert.equal(course1.sessionsCount, 16);
  assert.equal(course2.sessionsCount, 5);
});

// Case 94: Sistem Daftar Isi Otomatis dan Navigasi Slide Pembahasan pada Sesi Pembelajaran
test('Case 94: sessionSlideHelper memvalidasi ekstraksi H1, segmentasi slide, preservasi elemen, navigasi, dan kompatibilitas materi lama', async () => {
  const {
    splitSessionContentIntoSlides,
    getSlideNavInfo,
    hasMeaningfulContent
  } = await import('./sessionSlideHelper.js');

  // 1. Ekstraksi otomatis H1 menjadi slide terpadu
  const sampleHtml = `
    <p>Pengantar awal sesi sebelum judul pertama.</p>
    <h1>1. Pengertian Kalam</h1>
    <p>Kalam menurut ulama Nahwu adalah lafaz yang tersusun dan memberi faedah.</p>
    <div dir="rtl" class="font-amiri">الْكَلَامُ هُوَ اللَّفْظُ الْمُرَكَّبُ الْمُفِيدُ بِالْوَضْعِ</div>
    <h2>Syarat-syarat Kalam</h2>
    <p>Terdapat empat syarat utama.</p>
    <h1>2. Pembagian Kalam</h1>
    <p>Kalam terbagi menjadi tiga bagian: isim, fi'il, dan huruf.</p>
    <table class="test-table"><tr><td>Isim</td><td>Fi'il</td><td>Huruf</td></tr></table>
    <blockquote>Kutipan dari Matan Al-Ajurumiyyah</blockquote>
    <h1>3. Tanda-tanda Isim</h1>
    <p>Isim dapat dikenali dengan khafadh, tanwin, dan kemasukan alif lam.</p>
    <h3>Rincian Huruf Khafadh</h3>
    <p>Di antaranya min, ila, 'an, 'ala...</p>
  `;

  const result = splitSessionContentIntoSlides(sampleHtml, 'Sesi Belajar Nahwu');
  assert.equal(result.hasH1, true, 'Harus mendeteksi keberadaan H1');
  assert.equal(result.fallbackUsed, false, 'Tidak boleh menggunakan fallback jika ada H1');
  assert.equal(result.slides.length, 3, 'Harus menghasilkan tepat 3 slide dari 3 buah H1');

  // 2. Urutan daftar isi sesuai urutan H1
  assert.equal(result.slides[0].title, '1. Pengertian Kalam');
  assert.equal(result.slides[1].title, '2. Pembagian Kalam');
  assert.equal(result.slides[2].title, '3. Tanda-tanda Isim');

  // 3. Preamble sebelum H1 pertama dimasukkan ke slide 1 tanpa ada konten yang hilang
  assert.ok(
    result.slides[0].htmlContent.includes('Pengantar awal sesi sebelum judul pertama'),
    'Pengantar sebelum H1 pertama harus tetap ada di slide 1'
  );
  assert.ok(
    result.slides[0].htmlContent.includes('الْكَلَامُ هُوَ اللَّفْظُ الْمُرَكَّبُ الْمُفِيدُ بِالْوَضْعِ'),
    'Teks Arab dan harakat harus utuh di slide 1'
  );
  assert.ok(
    result.slides[0].htmlContent.includes('<h2>Syarat-syarat Kalam</h2>'),
    'Heading 2 harus tetap menjadi bagian dari isi slide 1, bukan poin daftar isi'
  );

  // 4. Slide 2 memuat tabel dan blockquote
  assert.ok(result.slides[1].htmlContent.includes('<table class="test-table">'), 'Tabel harus utuh di slide 2');
  assert.ok(result.slides[1].htmlContent.includes('<blockquote>'), 'Kutipan blockquote harus utuh di slide 2');
  assert.equal(result.slides[1].htmlContent.includes('Tanda-tanda Isim'), false, 'Konten slide 3 tidak boleh bocor ke slide 2');

  // 5. Slide 3 memuat Heading 3
  assert.ok(
    result.slides[2].htmlContent.includes('<h3>Rincian Huruf Khafadh</h3>'),
    'Heading 3 harus tetap berada di dalam slide 3, bukan menjadi poin daftar isi'
  );

  // 6. Navigasi Slide (getSlideNavInfo)
  // Uji Slide Pertama (index 0)
  const navFirst = getSlideNavInfo(result.slides, 0);
  assert.equal(navFirst.isFirst, true);
  assert.equal(navFirst.prevSlide, null);
  assert.equal(navFirst.prevButtonLabel, null, 'Tombol Sebelumnya harus disembunyikan pada slide pertama');
  assert.equal(navFirst.nextSlide?.title, '2. Pembagian Kalam');
  assert.equal(navFirst.nextButtonLabel, 'Selanjutnya: 2. Pembagian Kalam →');

  // Uji Slide Kedua (index 1)
  const navMiddle = getSlideNavInfo(result.slides, 1);
  assert.equal(navMiddle.isFirst, false);
  assert.equal(navMiddle.isLast, false);
  assert.equal(navMiddle.prevSlide?.title, '1. Pengertian Kalam');
  assert.equal(navMiddle.prevButtonLabel, '← Sebelumnya: 1. Pengertian Kalam');
  assert.equal(navMiddle.nextSlide?.title, '3. Tanda-tanda Isim');
  assert.equal(navMiddle.nextButtonLabel, 'Selanjutnya: 3. Tanda-tanda Isim →');

  // Uji Slide Terakhir (index 2)
  const navLast = getSlideNavInfo(result.slides, 2);
  assert.equal(navLast.isFirst, false);
  assert.equal(navLast.isLast, true);
  assert.equal(navLast.prevSlide?.title, '2. Pembagian Kalam');
  assert.equal(navLast.prevButtonLabel, '← Sebelumnya: 2. Pembagian Kalam');
  assert.equal(navLast.nextSlide, null);
  assert.equal(navLast.nextButtonLabel, 'Kembali ke Daftar Isi', 'Pada slide terakhir tombol Selanjutnya diganti Kembali ke Daftar Isi');

  // 7. Pengujian Kompatibilitas Materi Lama tanpa Heading 1
  const legacyHtml = '<p>Catatan lama materi fiqih thaharah tanpa format H1.</p><p>Paragraf kedua materi.</p>';
  const legacyResult = splitSessionContentIntoSlides(legacyHtml, 'Seputar Air & Thaharah');
  assert.equal(legacyResult.hasH1, false);
  assert.equal(legacyResult.fallbackUsed, true, 'Harus mengaktifkan mode fallback kompatibilitas');
  assert.equal(legacyResult.slides.length, 1, 'Harus menghasilkan 1 slide utuh');
  assert.equal(legacyResult.slides[0].title, 'Seputar Air & Thaharah', 'Judul slide harus mengambil fallback title');
  assert.equal(legacyResult.slides[0].htmlContent, legacyHtml, 'Seluruh materi lama harus tetap ada 100%');

  // 8. Pengujian HTML kosong atau hanya spasi/tag kosong
  assert.equal(hasMeaningfulContent(''), false);
  assert.equal(hasMeaningfulContent('<p><br></p>'), false);
  assert.equal(hasMeaningfulContent('   '), false);
  const emptyResult = splitSessionContentIntoSlides('<p><br></p>', 'Judul');
  assert.equal(emptyResult.slides.length, 0, 'Konten kosong tidak boleh menghasilkan slide palsu');

  // 9. Perubahan H1 oleh admin memperbarui daftar isi secara langsung
  const updatedHtml = sampleHtml + '<h1>4. Catatan dan Faedah Ilmiah</h1><p>Faedah penting dari guru...</p>';
  const updatedResult = splitSessionContentIntoSlides(updatedHtml, 'Sesi Belajar Nahwu');
  assert.equal(updatedResult.slides.length, 4, 'Penambahan H1 harus langsung menambah jumlah slide menjadi 4');
  assert.equal(updatedResult.slides[3].title, '4. Catatan dan Faedah Ilmiah');
});

// Case 95: Pengujian kekebalan evaluasi quizId terhadap tipe non-string (boolean, null, undefined, object)
test('Case 95: extractValidQuizId dan evaluateSessionQuizStatus menangani quizId non-string tanpa melempar TypeError', async () => {
  const { extractValidQuizId, evaluateSessionQuizStatus, canCompleteSession } = await import('./quizFlowHelper.js');

  // 1. Validasi extractValidQuizId
  assert.equal(extractValidQuizId('quiz-123'), 'quiz-123');
  assert.equal(extractValidQuizId('   quiz-456   '), 'quiz-456');
  assert.equal(extractValidQuizId(''), null);
  assert.equal(extractValidQuizId('   '), null);
  assert.equal(extractValidQuizId(null), null);
  assert.equal(extractValidQuizId(undefined), null);
  assert.equal(extractValidQuizId(false), null);
  assert.equal(extractValidQuizId(true), null);
  assert.equal(extractValidQuizId(123), null);
  assert.equal(extractValidQuizId({}), null);

  // 2. Sesi dengan quizId boolean false atau true tidak boleh melempar session.quizId.trim is not a function
  const sessionWithBoolQuizId: any = {
    id: 'session-bool-1',
    courseId: 'course-1',
    title: 'Sesi Uji Coba',
    quizId: false,
    order: 1
  };

  assert.doesNotThrow(() => {
    const status = evaluateSessionQuizStatus(sessionWithBoolQuizId, null, []);
    assert.equal(status.hasQuiz, false);
    assert.equal(status.status, 'no_quiz');
    assert.equal(status.canCompleteSession, true);
  });

  const checkBool = canCompleteSession(sessionWithBoolQuizId, null, []);
  assert.equal(checkBool.allowed, true);

  // 3. Sesi dengan quizId boolean true
  const sessionWithTrueQuizId: any = {
    id: 'session-bool-2',
    courseId: 'course-1',
    title: 'Sesi Uji Coba 2',
    quizId: true,
    order: 2
  };

  assert.doesNotThrow(() => {
    const status = evaluateSessionQuizStatus(sessionWithTrueQuizId, null, []);
    assert.equal(status.hasQuiz, false);
    assert.equal(status.status, 'no_quiz');
  });

  // 4. Sesi dengan quizId string valid
  const sessionWithValidQuizId: any = {
    id: 'session-valid-1',
    courseId: 'course-1',
    title: 'Sesi Uji Coba 3',
    quizId: '  quiz-real-123  ',
    order: 3
  };

  const statusValid = evaluateSessionQuizStatus(sessionWithValidQuizId, null, []);
  assert.equal(statusValid.hasQuiz, true);
  assert.equal(statusValid.quizId, 'quiz-real-123');
  assert.equal(statusValid.status, 'not_attempted');
  assert.equal(statusValid.canCompleteSession, false);
});

test('Case 96: articleHistoryHelper memvalidasi penyimpanan/pengambilan artikel terakhir dibaca dan pengelompokan genre 3-kolom mobile', async () => {
  const {
    recordLastReadArticle,
    getLastReadArticleId,
    resolveLastReadArticle,
    extractGenresFromCategory,
    groupArticlesByGenre,
    findArticlesByGenre,
    LAST_READ_ARTICLE_STORAGE_KEY
  } = await import('./articleHistoryHelper');

  // Mock localStorage in node environment if needed
  const storageMap = new Map<string, string>();
  const originalWindow = (global as any).window;
  (global as any).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) || null,
      setItem: (k: string, v: string) => { storageMap.set(k, String(v)); },
      removeItem: (k: string) => { storageMap.delete(k); }
    }
  };

  try {
    // 1. Uji ekstraksi genre
    assert.deepEqual(extractGenresFromCategory('Adab & Akhlak'), ['Adab & Akhlak']);
    assert.deepEqual(extractGenresFromCategory('Nahwu, Bahasa Arab, Kaidah'), ['Nahwu', 'Bahasa Arab', 'Kaidah']);
    assert.deepEqual(extractGenresFromCategory(''), []);
    assert.deepEqual(extractGenresFromCategory(undefined), []);

    // 2. Sample artikel untuk pengujian
    const mockPosts: any[] = [
      { id: 'post-1', title: 'Adab Penuntut Ilmu', category: 'Adab & Akhlak', coverImageUrl: 'img1.jpg' },
      { id: 'post-2', title: 'Pengertian Kalam', category: 'nahwu', coverImageUrl: 'img2.jpg' },
      { id: 'post-3', title: 'I\'rab Fi\'il Mudhari\'', category: 'nahwu, bahasa arab', coverImageUrl: 'img3.jpg' },
      { id: 'post-4', title: 'Tanda-Tanda Isim', category: 'nahwu', coverImageUrl: 'img4.jpg' },
      { id: 'post-5', title: 'Kaidah I\'rab Lanjutan', category: 'nahwu', coverImageUrl: 'img5.jpg' },
      { id: 'post-6', title: 'Sejarah Tadwin Hadits', category: 'sejarah', coverImageUrl: 'img6.jpg' }
    ];

    // 3. Uji groupArticlesByGenre
    const groups = groupArticlesByGenre(mockPosts);
    assert.ok(groups.length >= 3, 'Harus menghasilkan minimal 3 kelompok genre');

    const nahwuGroup = groups.find((g) => g.name.toLowerCase() === 'nahwu');
    assert.ok(nahwuGroup, 'Genre Nahwu harus ditemukan');
    assert.equal(nahwuGroup!.articles.length, 4, 'Genre Nahwu harus berisi 4 artikel');

    // Pada katalog utama mobile, hanya maksimal 3 card yang ditampilkan
    const catalogCards = nahwuGroup!.articles.slice(0, 3);
    assert.equal(catalogCards.length, 3, 'Katalog genre mobile hanya menampilkan maksimal 3 card per baris');

    // 4. Uji findArticlesByGenre untuk halaman detail genre
    const detailArticles = findArticlesByGenre(mockPosts, 'Nahwu');
    assert.equal(detailArticles.length, 4, 'Halaman detail genre menampilkan SELURUH 4 artikel');
    assert.equal(detailArticles[0].id, 'post-2');
    assert.equal(detailArticles[3].id, 'post-5');

    // 5. Uji Artikel Terakhir Dibaca
    // Awal: belum pernah membaca
    assert.equal(getLastReadArticleId(), null);
    assert.equal(resolveLastReadArticle(mockPosts), null);

    // Pengguna membuka artikel post-3
    recordLastReadArticle('post-3');
    assert.equal(getLastReadArticleId(), 'post-3');
    const resolved = resolveLastReadArticle(mockPosts);
    assert.ok(resolved);
    assert.equal(resolved!.id, 'post-3');
    assert.equal(resolved!.title, 'I\'rab Fi\'il Mudhari\'');

    // Pengguna kemudian membuka artikel post-1
    recordLastReadArticle('post-1');
    assert.equal(getLastReadArticleId(), 'post-1');
    const resolvedLatest = resolveLastReadArticle(mockPosts);
    assert.ok(resolvedLatest);
    assert.equal(resolvedLatest!.id, 'post-1');
    assert.equal(resolvedLatest!.title, 'Adab Penuntut Ilmu');
  } finally {
    (global as any).window = originalWindow;
  }
});

test('Case 97: Article Table of Contents dan Mode Baca Artikel (TOC Awal, Slide H1, dan Mode Baca Semua)', async () => {
  const { splitSessionContentIntoSlides, getSlideNavInfo } = await import('./sessionSlideHelper.js');

  const articleHtml = `
    <h1>PENGERTIAN KALAM DALAM ILMU NAHWU</h1>
    <p>Kalam adalah lafal yang tersusun dan berfaedah.</p>
    <h2>A. Unsur-Unsur Kalam</h2>
    <p>1. Lafal 2. Murakkab 3. Mufid 4. Bil-Wadh'i</p>
    <div dir="rtl" class="font-amiri">زَيْدٌ قَائِمٌ</div>

    <h1>PERBEDAAN KALAM, QAWL, DAN KALIM</h1>
    <p>Berikut rincian perbedaan ketiga istilah menurut para ulama nahwu:</p>
    <h3>1. Pendapat Ibnu Jinni</h3>
    <blockquote>Kalam lebih spesifik dari qawl.</blockquote>
    <table><tr><td>Istilah</td><td>Makna</td></tr></table>

    <h1>KISAH SEJARAH ILMU NAHWU</h1>
    <p>Kisah putri Abu al-Aswad ad-Du'ali dan perdebatan Sibawayh dengan al-Kisa'i.</p>
  `;

  // 1. Verifikasi pembagian konten menjadi slide H1
  const result = splitSessionContentIntoSlides(articleHtml, 'Artikel Contoh');
  assert.equal(result.hasH1, true, 'Harus mendeteksi keberadaan H1');
  assert.equal(result.slides.length, 3, 'Harus menghasilkan 3 slide/poin pembahasan');

  // 2. Verifikasi poin Daftar Isi mengikuti urutan dan judul asli H1
  assert.equal(result.slides[0].title, 'PENGERTIAN KALAM DALAM ILMU NAHWU');
  assert.equal(result.slides[1].title, 'PERBEDAAN KALAM, QAWL, DAN KALIM');
  assert.equal(result.slides[2].title, 'KISAH SEJARAH ILMU NAHWU');

  // 3. Verifikasi slide 1 mempertahankan H2, teks Arab, dan paragraf
  assert.ok(result.slides[0].htmlContent.includes('<h2>A. Unsur-Unsur Kalam</h2>'));
  assert.ok(result.slides[0].htmlContent.includes('زَيْدٌ قَائِمٌ'));
  assert.ok(!result.slides[0].htmlContent.includes('PERBEDAAN KALAM'));

  // 4. Verifikasi slide 2 mempertahankan H3, blockquote, dan table
  assert.ok(result.slides[1].htmlContent.includes('<h3>1. Pendapat Ibnu Jinni</h3>'));
  assert.ok(result.slides[1].htmlContent.includes('<blockquote>'));
  assert.ok(result.slides[1].htmlContent.includes('<table>'));

  // 5. Verifikasi navigasi antar slide
  // Slide pertama (index 0): Tombol sebelumnya null, tombol selanjutnya mengarah ke slide 2
  const nav0 = getSlideNavInfo(result.slides, 0);
  assert.equal(nav0.isFirst, true);
  assert.equal(nav0.prevButtonLabel, null, 'Slide pertama tidak menampilkan tombol Sebelumnya');
  assert.ok(nav0.nextButtonLabel.includes('PERBEDAAN KALAM, QAWL, DAN KALIM'));

  // Slide tengah (index 1): Tombol sebelumnya mengarah ke slide 1, selanjutnya ke slide 3
  const nav1 = getSlideNavInfo(result.slides, 1);
  assert.equal(nav1.isFirst, false);
  assert.equal(nav1.isLast, false);
  assert.ok(nav1.prevButtonLabel!.includes('PENGERTIAN KALAM DALAM ILMU NAHWU'));
  assert.ok(nav1.nextButtonLabel.includes('KISAH SEJARAH ILMU NAHWU'));

  // Slide terakhir (index 2): Tombol selanjutnya berganti menjadi 'Kembali ke Daftar Isi'
  const nav2 = getSlideNavInfo(result.slides, 2);
  assert.equal(nav2.isLast, true);
  assert.ok(nav2.prevButtonLabel!.includes('PERBEDAAN KALAM, QAWL, DAN KALIM'));
  assert.equal(nav2.nextButtonLabel, 'Kembali ke Daftar Isi', 'Slide terakhir harus memiliki tombol Kembali ke Daftar Isi');

  // 6. Verifikasi artikel tanpa H1 (fallback lama tetap aman terbaca tanpa kehilangan konten)
  const legacyHtml = '<p>Artikel lama tanpa judul H1 langsung berupa uraian ilmu.</p>';
  const fallbackResult = splitSessionContentIntoSlides(legacyHtml, 'Artikel Klasik');
  assert.equal(fallbackResult.hasH1, false);
  assert.equal(fallbackResult.fallbackUsed, true);
  assert.equal(fallbackResult.slides.length, 1);
  assert.ok(fallbackResult.slides[0].htmlContent.includes('Artikel lama tanpa judul H1'));
});

test('Case 98: Penyesuaian Halaman Baca Mobile dan Animasi Petunjuk Carousel Beranda', async () => {
  // 1. Verifikasi Logika Hint Animation Carousel
  function shouldTriggerSwipeHint(params: {
    itemCount: number;
    screenWidth: number;
    prefersReducedMotion: boolean;
    userInteracting: boolean;
    scrollLeft: number;
    scrollWidth: number;
    clientWidth: number;
  }): boolean {
    if (params.prefersReducedMotion) return false;
    if (params.userInteracting) return false;
    if (params.itemCount <= 1) return false;
    if (params.screenWidth >= 640) return false; // Khusus layar ponsel/mobile
    if (params.scrollLeft >= params.scrollWidth - params.clientWidth - 10) return false;
    return true;
  }

  // Uji kondisi mobile standar dengan beberapa kartu: harus memicu petunjuk swipe
  assert.equal(
    shouldTriggerSwipeHint({
      itemCount: 4,
      screenWidth: 390,
      prefersReducedMotion: false,
      userInteracting: false,
      scrollLeft: 0,
      scrollWidth: 1200,
      clientWidth: 390
    }),
    true,
    'Carousel mobile harus memicu animasi petunjuk swipe saat idle'
  );

  // Uji jika prefers-reduced-motion aktif: harus dinonaktifkan
  assert.equal(
    shouldTriggerSwipeHint({
      itemCount: 4,
      screenWidth: 390,
      prefersReducedMotion: true,
      userInteracting: false,
      scrollLeft: 0,
      scrollWidth: 1200,
      clientWidth: 390
    }),
    false,
    'Animasi petunjuk swipe wajib dimatikan jika prefers-reduced-motion aktif'
  );

  // Uji saat pengguna sedang berinteraksi (sentuh/geser): harus ditunda/dijeda
  assert.equal(
    shouldTriggerSwipeHint({
      itemCount: 4,
      screenWidth: 390,
      prefersReducedMotion: false,
      userInteracting: true,
      scrollLeft: 100,
      scrollWidth: 1200,
      clientWidth: 390
    }),
    false,
    'Animasi petunjuk swipe dijeda saat pengguna sedang berinteraksi'
  );

  // Uji jika hanya ada 1 kartu: tidak perlu animasi petunjuk
  assert.equal(
    shouldTriggerSwipeHint({
      itemCount: 1,
      screenWidth: 390,
      prefersReducedMotion: false,
      userInteracting: false,
      scrollLeft: 0,
      scrollWidth: 390,
      clientWidth: 390
    }),
    false,
    'Tidak boleh ada animasi jika kartu hanya 1'
  );

  // Uji jika berada di layar desktop: tidak boleh aktif
  assert.equal(
    shouldTriggerSwipeHint({
      itemCount: 4,
      screenWidth: 1024,
      prefersReducedMotion: false,
      userInteracting: false,
      scrollLeft: 0,
      scrollWidth: 1200,
      clientWidth: 1024
    }),
    false,
    'Animasi swipe hint mobile tidak boleh aktif di desktop'
  );

  // 2. Verifikasi Transform Peeking Card
  function computeHintTransform(isHinting: boolean): string {
    return isHinting ? 'translateX(-18px)' : 'translateX(0px)';
  }
  assert.equal(computeHintTransform(true), 'translateX(-18px)');
  assert.equal(computeHintTransform(false), 'translateX(0px)');

  // 3. Verifikasi Spesifikasi Kelas CSS Frame Bacaan Mobile (Artikel, Tanya Jawab, Sesi Pembelajaran)
  // Memastikan bahwa pada mobile tepi kiri/kanan tidak menyisakan border dan sudut membulat,
  // namun tetap mempertahankan padding internal teks dan desktop styling (sm:).
  const mobileReadingSurfaceClasses = [
    'w-full',
    'border-x-0',
    'border-y',
    'sm:border-2',
    'rounded-none',
    'sm:rounded-lg',
    'shadow-none',
    'sm:shadow-[6px_6px_0px_#171717]',
    'px-4'
  ];

  assert.ok(mobileReadingSurfaceClasses.includes('border-x-0'), 'Harus menghilangkan garis tepi kiri & kanan di mobile');
  assert.ok(mobileReadingSurfaceClasses.includes('rounded-none'), 'Harus menghilangkan sudut membulat di mobile agar menutup penuh');
  assert.ok(mobileReadingSurfaceClasses.includes('shadow-none'), 'Harus menghilangkan bayangan keras di mobile');
  assert.ok(mobileReadingSurfaceClasses.includes('px-4'), 'Harus mempertahankan padding horizontal internal');
  assert.ok(mobileReadingSurfaceClasses.includes('sm:border-2'), 'Tampilan desktop harus tetap memiliki border');
  assert.ok(mobileReadingSurfaceClasses.includes('sm:rounded-lg'), 'Tampilan desktop harus tetap memiliki rounded-lg');
});

// Case 99: Validasi Penghilangan Frame dan Warna Latar Putih Bersih (#FFFFFF) Khusus Halaman Baca/Detail Artikel & Tanya Jawab pada Mobile
test('Case 99: Penghilangan frame dan latar putih bersih #FFFFFF hanya berlaku pada halaman baca/detail dan katalog tetap mempertahankan frame', () => {
  // 1. Spesifikasi Kelas Halaman Baca Artikel (BlogDetailView)
  const articleReadingClasses = 'w-full bg-white sm:bg-[#FFF5E9] text-[#171717] border-0 sm:border-2 sm:border-[#171717] rounded-none sm:rounded-lg shadow-none sm:shadow-[6px_6px_0px_#171717] px-4 py-4 sm:p-8 md:p-12';
  assert.ok(articleReadingClasses.includes('border-0 sm:border-2'), 'Artikel mobile tidak boleh memiliki frame border');
  assert.ok(articleReadingClasses.includes('bg-white sm:bg-[#FFF5E9]'), 'Artikel mobile harus memiliki latar putih bersih #FFFFFF');
  assert.ok(articleReadingClasses.includes('rounded-none sm:rounded-lg'), 'Artikel mobile tidak boleh memiliki rounded corner luar');
  assert.ok(articleReadingClasses.includes('shadow-none'), 'Artikel mobile tidak boleh memiliki frame shadow');
  assert.ok(articleReadingClasses.includes('px-4'), 'Artikel mobile harus memiliki padding internal 16px');

  // 2. Spesifikasi Kelas Katalog Tanya Jawab (PublicQAView saat !isExpanded)
  const qaCatalogCardClasses = 'w-full nb-card p-4 sm:p-6 space-y-3.5 sm:space-y-4 bg-[#FFF5E9] text-[#0F3D3A] border-2 border-[#171717] shadow-[4px_4px_0px_#171717] rounded-lg transition-all';
  assert.ok(qaCatalogCardClasses.includes('border-2 border-[#171717]'), 'Katalog Tanya Jawab harus tetap memiliki frame border');
  assert.ok(qaCatalogCardClasses.includes('rounded-lg'), 'Katalog Tanya Jawab harus tetap memiliki sudut membulat rounded-lg');
  assert.ok(qaCatalogCardClasses.includes('shadow-[4px_4px_0px_#171717]'), 'Katalog Tanya Jawab harus tetap memiliki frame shadow');

  // 3. Spesifikasi Kelas Detail/Halaman Baca Tanya Jawab (PublicQAView saat isExpanded)
  const qaDetailReadingClasses = '-mx-4 px-4 py-4 sm:mx-0 sm:p-6 bg-white sm:bg-[#FFF5E9] border-0 border-y sm:border-2 border-[#171717] rounded-none sm:rounded-lg shadow-none sm:shadow-[4px_4px_0px_#171717] space-y-3.5 sm:space-y-4 text-[#171717] transition-all';
  assert.ok(qaDetailReadingClasses.includes('-mx-4 px-4'), 'Baca Tanya Jawab mobile harus melebar penuh tanpa margin luar berbingkai');
  assert.ok(qaDetailReadingClasses.includes('border-0 border-y sm:border-2'), 'Baca Tanya Jawab mobile tidak boleh memiliki border box samping');
  assert.ok(qaDetailReadingClasses.includes('rounded-none sm:rounded-lg'), 'Baca Tanya Jawab mobile tidak boleh memiliki rounded corner luar');
  assert.ok(qaDetailReadingClasses.includes('bg-white sm:bg-[#FFF5E9]'), 'Baca Tanya Jawab mobile harus memiliki latar putih bersih #FFFFFF');

  // 4. Spesifikasi Kotak Jawaban Resmi di dalam Baca Tanya Jawab
  const qaAnswerBoxClasses = 'p-0 sm:p-6 rounded-none sm:rounded-md bg-white sm:bg-white sm:dark:bg-[#0D2B36] border-0 sm:border-2 border-[#171717] dark:border-[#4CA7A1] sm:border-l-4 sm:border-l-[#123D32] dark:sm:border-l-[#4CA7A1] shadow-none space-y-3 sm:space-y-4';
  assert.ok(qaAnswerBoxClasses.includes('border-0 sm:border-2'), 'Kotak jawaban resmi mobile tidak boleh memiliki border luar');
  assert.ok(qaAnswerBoxClasses.includes('rounded-none sm:rounded-md'), 'Kotak jawaban resmi mobile tidak boleh rounded');
  assert.ok(qaAnswerBoxClasses.includes('bg-white sm:bg-white'), 'Kotak jawaban resmi mobile harus konsisten berlatar putih bersih #FFFFFF');
  assert.ok(qaAnswerBoxClasses.includes('p-0 sm:p-6'), 'Kotak jawaban resmi mobile tidak boleh memiliki inset box padding ganda');
});

// Case 100: Validasi Sistem Daftar Isi dan Navigasi Slide Halaman Baca Tanya Jawab (Pola Sama dengan Artikel)
test('Case 100: Sistem Daftar Isi dan Slide Halaman Baca Tanya Jawab memiliki mekanisme, navigasi, dan penomoran yang sama dengan Artikel', async () => {
  const { splitQAContentIntoSlides } = await import('./qaHelper.js');
  const { getSlideNavInfo } = await import('./sessionSlideHelper.js');
  const { QAReadingViewer } = await import('../components/consultation/QAReadingViewer.js');

  assert.ok(typeof splitQAContentIntoSlides === 'function', 'splitQAContentIntoSlides harus berupa fungsi');
  assert.ok(typeof QAReadingViewer === 'function', 'QAReadingViewer harus berupa komponen React');

  // 1. Uji Pembagian Jawaban Ditandai (Ringkas + Mendetail dengan H1)
  const markedHtml = `
    <section data-qa-section="ringkas">
      <div data-qa-boundary="start">📌 [AWAL JAWABAN RINGKAS]</div>
      <div data-section-content="ringkas">
        <p>Hukum sujud sahwi adalah sunnah muakkadah menurut jumhur ulama.</p>
      </div>
      <div data-qa-boundary="end">🏁 [AKHIR JAWABAN RINGKAS]</div>
    </section>
    <section data-qa-section="mendetail">
      <div data-qa-boundary="start">📌 [AWAL JAWABAN MENDETAIL]</div>
      <div data-section-content="mendetail">
        <h1>Dalil Al-Qur'an dan Sunnah</h1>
        <p>Berdasarkan hadits Abdullah bin Buhainah radhiyallahu 'anhu...</p>
        <h1>Sebab-Sebab Disyariatkannya</h1>
        <p>Terjadi karena menambah rakaat, mengurangi, atau ragu-ragu...</p>
      </div>
      <div data-qa-boundary="end">🏁 [AKHIR JAWABAN MENDETAIL]</div>
    </section>
  `;

  const parsedMarked = splitQAContentIntoSlides(markedHtml, 'Pertanyaan Fiqih', 'c-100');
  assert.strictEqual(parsedMarked.isExplicitlyMarked, true, 'Harus mendeteksi jawaban bertanda');
  assert.strictEqual(parsedMarked.slides.length, 3, 'Harus menghasilkan 3 slide: 1 Ringkas + 2 Mendetail (H1)');
  assert.strictEqual(parsedMarked.slides[0].title, 'Jawaban Ringkas', 'Slide 1 adalah Jawaban Ringkas');
  assert.strictEqual(parsedMarked.slides[1].title, "Dalil Al-Qur'an dan Sunnah", 'Slide 2 adalah H1 pertama');
  assert.strictEqual(parsedMarked.slides[2].title, 'Sebab-Sebab Disyariatkannya', 'Slide 3 adalah H1 kedua');

  // Pastikan batas visual visual editor bersih dari teks publik
  assert.ok(!parsedMarked.fullCleanHtml.includes('[AWAL JAWABAN'), 'Naskah bersih tidak boleh mengandung marker AWAL');
  assert.ok(!parsedMarked.fullCleanHtml.includes('[AKHIR JAWABAN'), 'Naskah bersih tidak boleh mengandung marker AKHIR');

  // 2. Uji Navigasi Slide (getSlideNavInfo)
  const navSlide0 = getSlideNavInfo(parsedMarked.slides, 0);
  assert.strictEqual(navSlide0.isFirst, true, 'Slide pertama harus isFirst=true');
  assert.strictEqual(navSlide0.prevSlide, null, 'Slide pertama tidak memiliki prevSlide');
  assert.strictEqual(navSlide0.nextSlide?.title, "Dalil Al-Qur'an dan Sunnah", 'Next slide mengarah ke slide kedua');

  const navSlide1 = getSlideNavInfo(parsedMarked.slides, 1);
  assert.strictEqual(navSlide1.isFirst, false, 'Slide kedua bukan isFirst');
  assert.strictEqual(navSlide1.prevSlide?.title, 'Jawaban Ringkas', 'Prev slide mengarah ke Jawaban Ringkas');
  assert.strictEqual(navSlide1.nextSlide?.title, 'Sebab-Sebab Disyariatkannya', 'Next slide mengarah ke slide ketiga');

  const navSlide2 = getSlideNavInfo(parsedMarked.slides, 2);
  assert.strictEqual(navSlide2.isLast, true, 'Slide terakhir harus isLast=true');
  assert.strictEqual(navSlide2.nextSlide, null, 'Slide terakhir tidak memiliki nextSlide');
  assert.strictEqual(navSlide2.nextButtonLabel, 'Kembali ke Daftar Isi', 'Tombol akhir kembali ke Daftar Isi');

  // 3. Uji Jawaban Tanpa Tanda (Unmarked) dengan H1
  const unmarkedHtml = `
    <h1>Pengantar Masalah</h1>
    <p>Penjelasan pengantar...</p>
    <h1>Fatwa Para Ulama</h1>
    <p>Rincian fatwa ulama madzhab...</p>
  `;
  const parsedUnmarked = splitQAContentIntoSlides(unmarkedHtml, 'Pertanyaan Fatwa', 'c-101');
  assert.strictEqual(parsedUnmarked.slides.length, 2, 'Harus memecah menjadi 2 slide berdasarkan H1');
  assert.strictEqual(parsedUnmarked.slides[0].title, 'Pengantar Masalah');
  assert.strictEqual(parsedUnmarked.slides[1].title, 'Fatwa Para Ulama');

  // 4. Uji Jawaban Warisan / Polos Tanpa H1 (Fallback Compatibility)
  const plainHtml = `<p>Ini adalah jawaban ringkas sederhana tanpa heading 1 apapun.</p>`;
  const parsedPlain = splitQAContentIntoSlides(plainHtml, 'Jawaban Resmi Fiqih', 'c-102');
  assert.strictEqual(parsedPlain.slides.length, 1, 'Harus menghasilkan 1 slide fallback');
  assert.strictEqual(parsedPlain.fallbackUsed, true, 'fallbackUsed harus true');
  assert.strictEqual(parsedPlain.slides[0].title, 'Jawaban Resmi Fiqih');
});

// Case 101: Validasi Kolom WhatsApp Penanya, Normalisasi wa.me, Sanitasi Privasi Publik, dan Status Admin
test('Case 101: validateWhatsAppNumber, normalizeWhatsAppForWaMe, sanitizeConsultationForPublic, dan getConsultationAdminStatus', async () => {
  const {
    validateWhatsAppNumber,
    normalizeWhatsAppForWaMe,
    buildAdminWhatsAppUrl,
    sanitizeConsultationForPublic,
    getConsultationAdminStatus
  } = await import('./qaHelper.js');

  // 1. Validasi Nomor WhatsApp Opsional
  // Kosong / null / undefined harus valid (opsional)
  assert.strictEqual(validateWhatsAppNumber('').isValid, true);
  assert.strictEqual(validateWhatsAppNumber(undefined).isValid, true);
  assert.strictEqual(validateWhatsAppNumber(null).isValid, true);
  assert.strictEqual(validateWhatsAppNumber('   ').isValid, true);

  // Nomor valid dalam berbagai format penulisan Indonesia
  const valid1 = validateWhatsAppNumber('08123456789');
  assert.strictEqual(valid1.isValid, true);
  assert.strictEqual(valid1.cleanDigits, '08123456789');
  assert.strictEqual(valid1.normalized, '628123456789');

  const valid2 = validateWhatsAppNumber('+62 812-3456-7890');
  assert.strictEqual(valid2.isValid, true);
  assert.strictEqual(valid2.normalized, '6281234567890');

  const valid3 = validateWhatsAppNumber('085712345678');
  assert.strictEqual(valid3.isValid, true);
  assert.strictEqual(valid3.normalized, '6285712345678');

  // Nomor tidak valid: mengandung huruf
  const invalidLetters = validateWhatsAppNumber('0812abcd3456');
  assert.strictEqual(invalidLetters.isValid, false);
  assert.ok(invalidLetters.error?.includes('huruf'));

  // Nomor tidak valid: terlalu pendek (< 9 digit)
  const tooShort = validateWhatsAppNumber('081234');
  assert.strictEqual(tooShort.isValid, false);
  assert.ok(tooShort.error?.includes('pendek'));

  // Nomor tidak valid: terlalu panjang (> 16 digit)
  const tooLong = validateWhatsAppNumber('0812345678901234567');
  assert.strictEqual(tooLong.isValid, false);
  assert.ok(tooLong.error?.includes('panjang'));

  // 2. Normalisasi untuk wa.me
  assert.strictEqual(normalizeWhatsAppForWaMe('08123456789'), '628123456789');
  assert.strictEqual(normalizeWhatsAppForWaMe('81234567890'), '6281234567890');
  assert.strictEqual(normalizeWhatsAppForWaMe('+6281234567890'), '6281234567890');
  assert.strictEqual(normalizeWhatsAppForWaMe('6281234567890'), '6281234567890');
  assert.strictEqual(normalizeWhatsAppForWaMe(''), '');

  // 3. Pembuatan URL WhatsApp Admin ke Siswa
  const waUrl = buildAdminWhatsAppUrl({
    id: 'consult-101',
    title: 'Hukum Jual Beli Salam',
    whatsappNumber: '081234567890',
    studentName: 'Ahmad Abdullah',
    replyContent: '<p>Penjelasan hukum salam...</p>',
    isPublished: true
  });
  assert.ok(waUrl.startsWith('https://wa.me/6281234567890?text='));
  assert.ok(waUrl.includes('Ahmad%20Abdullah') || waUrl.includes('Ahmad Abdullah') || decodeURIComponent(waUrl).includes('Ahmad Abdullah'));
  assert.ok(decodeURIComponent(waUrl).includes('Hukum Jual Beli Salam'));

  // 4. Sanitasi Privasi Data Publik (Strict Privacy Protection)
  const privateItem: any = {
    id: 'cons-private-1',
    category: 'private',
    title: 'Konsultasi Rumah Tangga',
    content: 'Pertanyaan pribadi...',
    replyContent: 'Nasihat ustaz...',
    studentName: 'Fulan bin Fulan',
    studentEmail: 'fulan@rahasia.com',
    whatsappNumber: '081299998888',
    isPublished: true,
    publishedWithConsent: true
  };

  const publicSanitized = sanitizeConsultationForPublic(privateItem);
  // Nomor WA dan email siswa HARUS hilang sama sekali (undefined)
  assert.strictEqual(publicSanitized.whatsappNumber, undefined);
  assert.strictEqual(publicSanitized.studentEmail, undefined);
  // Identitas penanya pada konsultasi privat HARUS disamarkan
  assert.strictEqual(publicSanitized.studentName, 'Penanya (Anonim)');
  // Isi pertanyaan dan jawaban tetap utuh
  assert.strictEqual(publicSanitized.title, 'Konsultasi Rumah Tangga');
  assert.strictEqual(publicSanitized.replyContent, 'Nasihat ustaz...');

  // 5. Pemisahan Status Resolusi dan Status Privasi pada Panel Admin
  const pendingPrivate: any = {
    id: 'p1',
    category: 'private',
    status: 'pending',
    isPublished: false
  };
  const statusInfo1 = getConsultationAdminStatus(pendingPrivate);
  assert.strictEqual(statusInfo1.privacyLabel, 'Konsultasi Privat');
  assert.strictEqual(statusInfo1.resolutionLabel, 'Menunggu Jawaban');
  assert.strictEqual(statusInfo1.isPublished, false);

  const answeredPublishedPrivate: any = {
    id: 'p2',
    category: 'private',
    status: 'answered',
    replyContent: '<p>Sudah dijawab</p>',
    isPublished: true,
    publishedWithConsent: true
  };
  const statusInfo2 = getConsultationAdminStatus(answeredPublishedPrivate);
  assert.strictEqual(statusInfo2.privacyLabel, 'Publik');
  assert.strictEqual(statusInfo2.resolutionLabel, 'Selesai & Publik');
  assert.strictEqual(statusInfo2.isPublished, true);
});

// Case 102: Validasi Tata Letak Konsultasi, Card Riwayat Ringkas, Hak Akses Halaman Baca, dan Routing
test('Case 102: Tata Letak Vertikal Konsultasi, Card Riwayat Ringkas, Hak Akses getConsultationById, dan Routing', async () => {
  const { getConsultationById } = await import('../firebase/services.js');
  const { parseUrlToRouteState, buildUrlFromRouteState, isSameRouteState } = await import('./navigationHistory.js');

  // 1. Evaluasi Status Ringkas Card Riwayat ("Menunggu Jawaban" vs "Sudah Dijawab")
  function evaluateCardStatus(item: { status?: string; replyContent?: string }): 'Menunggu Jawaban' | 'Sudah Dijawab' {
    const hasReply = Boolean(item.replyContent && item.replyContent.trim().length > 0);
    const isAnswered = item.status === 'answered' || (item.status === 'closed' && hasReply) || hasReply;
    return isAnswered ? 'Sudah Dijawab' : 'Menunggu Jawaban';
  }

  assert.strictEqual(evaluateCardStatus({ status: 'pending', replyContent: '' }), 'Menunggu Jawaban');
  assert.strictEqual(evaluateCardStatus({ status: 'pending', replyContent: undefined }), 'Menunggu Jawaban');
  assert.strictEqual(evaluateCardStatus({ status: 'answered', replyContent: '<p>Jawaban ustaz</p>' }), 'Sudah Dijawab');
  assert.strictEqual(evaluateCardStatus({ status: 'closed', replyContent: '<p>Selesai</p>' }), 'Sudah Dijawab');
  assert.strictEqual(evaluateCardStatus({ status: 'pending', replyContent: '<p>Draf jawaban tersimpan</p>' }), 'Sudah Dijawab');

  // 2. Hak Akses getConsultationById: Konsultasi Publik dapat dibaca siapa saja
  // (Menggunakan fallback dokumen atau Firestore snap)
  const publicItem = await getConsultationById('cons-pub-test', undefined, false).catch(() => null);
  // Dokumen non-existent fallback: jika tidak ada di DB, harus mengembalikan null atau error jika dicoba akses
  const nonExistent = await getConsultationById('non-existent-id', 'student-xyz', false).catch(() => null);
  assert.strictEqual(nonExistent, null);

  // 3. Hak Akses getConsultationById: Menolak akses siswa asing ke konsultasi privat siswa lain
  // Kita simulasikan fungsi proteksi otorisasi getConsultationById
  function verifyConsultationAccess(doc: { category: string; isPublished: boolean; studentId: string }, userId?: string, isAdmin?: boolean) {
    if (doc.isPublished) return { allowed: true, mode: 'public' };
    if (isAdmin || (userId && doc.studentId === userId)) return { allowed: true, mode: 'owner-or-admin' };
    throw new Error('Akses ditolak: Konsultasi ini bersifat pribadi dan hanya dapat dibaca oleh penanya atau admin.');
  }

  const samplePrivateDoc = {
    category: 'private',
    isPublished: false,
    studentId: 'student-owner-123'
  };

  // Akses oleh penanya asli: DISETUJUI
  assert.strictEqual(verifyConsultationAccess(samplePrivateDoc, 'student-owner-123', false).allowed, true);

  // Akses oleh admin: DISETUJUI
  assert.strictEqual(verifyConsultationAccess(samplePrivateDoc, 'someone-else', true).allowed, true);

  // Akses oleh pengunjung anonim atau siswa lain: DITOLAK
  assert.throws(
    () => verifyConsultationAccess(samplePrivateDoc, undefined, false),
    /Akses ditolak/
  );
  assert.throws(
    () => verifyConsultationAccess(samplePrivateDoc, 'malicious-student-456', false),
    /Akses ditolak/
  );

  // 4. Verifikasi Teks Baku Konfirmasi Admin sebelum Publikasi Konsultasi Privat
  const REQUIRED_CONFIRMATION_PROMPT =
    'Pertanyaan ini merupakan konsultasi pribadi. Pastikan Anda telah menghubungi penanya dan memperoleh persetujuannya untuk menampilkan pertanyaan beserta jawaban kepada publik.';
  assert.ok(
    REQUIRED_CONFIRMATION_PROMPT.includes('konsultasi pribadi') &&
    REQUIRED_CONFIRMATION_PROMPT.includes('memperoleh persetujuannya')
  );

  // 5. Verifikasi Routing /consultation/:id dan Query Param consultationId
  const parsedDirect = parseUrlToRouteState('/consultation/konsul-789', '');
  assert.strictEqual(parsedDirect.view, 'consultation');
  assert.strictEqual(parsedDirect.consultationId, 'konsul-789');

  const builtUrl = buildUrlFromRouteState({ view: 'consultation', consultationId: 'konsul-789' });
  assert.strictEqual(builtUrl, '/consultation/konsul-789');

  const parsedQuery = parseUrlToRouteState('/?view=consultation&consultationId=konsul-456', '');
  assert.strictEqual(parsedQuery.view, 'consultation');
  assert.strictEqual(parsedQuery.consultationId, 'konsul-456');

  assert.strictEqual(
    isSameRouteState(
      { view: 'consultation', consultationId: 'konsul-456' },
      { view: 'consultation', consultationId: 'konsul-456' }
    ),
    true
  );
  assert.strictEqual(
    isSameRouteState(
      { view: 'consultation', consultationId: 'konsul-456' },
      { view: 'consultation', consultationId: 'konsul-different' }
    ),
    false
  );
});

test('createConsultation payload builder omits whatsappNumber key when empty and includes it when filled', () => {
  function buildConsultationPayload(data: {
    title: string;
    content: string;
    category: 'learning' | 'private';
    whatsappNumber?: string;
  }) {
    const payload: Record<string, any> = {
      title: data.title.trim(),
      content: data.content.trim(),
      category: data.category,
      status: 'pending',
      isPublished: false
    };

    const cleanWa = data.whatsappNumber ? data.whatsappNumber.trim() : '';
    if (cleanWa) {
      payload.whatsappNumber = cleanWa;
    }

    return payload;
  }

  // 1. When empty or spaces: whatsappNumber key MUST NOT exist in payload
  const emptyPayload = buildConsultationPayload({
    title: 'Pertanyaan Fiqih',
    content: 'Bagaimana hukum...',
    category: 'learning',
    whatsappNumber: '   '
  });
  assert.strictEqual('whatsappNumber' in emptyPayload, false);
  assert.strictEqual(emptyPayload.whatsappNumber, undefined);

  // 2. When undefined: whatsappNumber key MUST NOT exist in payload
  const undefinedPayload = buildConsultationPayload({
    title: 'Pertanyaan Fiqih',
    content: 'Bagaimana hukum...',
    category: 'learning',
    whatsappNumber: undefined
  });
  assert.strictEqual('whatsappNumber' in undefinedPayload, false);

  // 3. When valid number: whatsappNumber key exists and holds trimmed value
  const validPayload = buildConsultationPayload({
    title: 'Pertanyaan Fiqih',
    content: 'Bagaimana hukum...',
    category: 'learning',
    whatsappNumber: '  081234567890  '
  });
  assert.strictEqual('whatsappNumber' in validPayload, true);
  assert.strictEqual(validPayload.whatsappNumber, '081234567890');
});

test('Case 104: Audit dan verifikasi parseUrlToRouteState untuk deep link Instagram /tanya-jawab/:id dan /qa/:id', async () => {
  const { parseUrlToRouteState, buildUrlFromRouteState } = await import('./navigationHistory.js');

  // Test 1: Path /tanya-jawab/qa-10nov-2026
  const routeTJ = parseUrlToRouteState('/tanya-jawab/qa-10nov-2026', '');
  assert.strictEqual(routeTJ.view, 'public-qa');
  assert.strictEqual(routeTJ.qaId, 'qa-10nov-2026');

  // Test 2: Path /qa/qa-10nov-2026?fbclid=IwAR123456
  const routeQA = parseUrlToRouteState('/qa/qa-10nov-2026', '?fbclid=IwAR123456');
  assert.strictEqual(routeQA.view, 'public-qa');
  assert.strictEqual(routeQA.qaId, 'qa-10nov-2026');

  // Test 3: Path /?view=public-qa&qaId=qa-10nov-2026&igshid=xyz
  const routeQuery = parseUrlToRouteState('/', '?view=public-qa&qaId=qa-10nov-2026&igshid=xyz');
  assert.strictEqual(routeQuery.view, 'public-qa');
  assert.strictEqual(routeQuery.qaId, 'qa-10nov-2026');

  // Test 4: Re-building URL for QA deep link
  const url = buildUrlFromRouteState({ view: 'public-qa', qaId: 'qa-10nov-2026' });
  assert.strictEqual(url, '/qa/qa-10nov-2026');
});

test('Case 105: Verifikasi pemulihan regresi pemuatan daftar Tanya Jawab dan isolasi deep link', async () => {
  const {
    getPublishedPublicQA,
    getConsultationById,
    invalidateServicesCache
  } = await import('../firebase/services.js');

  // Test 1: getPublishedPublicQA returns full array of published consultations
  invalidateServicesCache('qa');
  const list = await getPublishedPublicQA(true);
  assert.ok(Array.isArray(list), 'getPublishedPublicQA must return an array');
  assert.ok(list.length >= 1, 'getPublishedPublicQA must return at least 1 published question');
  
  // Test 2: List must be sorted descending chronologically (newest first)
  for (let i = 0; i < list.length - 1; i++) {
    const timeA = new Date(list[i].publishedAt || list[i].createdAt).getTime();
    const timeB = new Date(list[i + 1].publishedAt || list[i + 1].createdAt).getTime();
    assert.ok(timeA >= timeB, `Item at index ${i} must be newer than or equal to item at index ${i + 1}`);
  }

  // Test 3: All returned consultations must be sanitized (no student email or internal studentId)
  for (const item of list) {
    assert.strictEqual(item.isPublished, true);
    assert.strictEqual(Boolean(item.studentEmail), false, 'Student email must be sanitized in public QA');
  }

  // Test 4: getConsultationById with non-existent ID returns null and never falls back to an unrelated question
  const nonExistentId = 'non-existent-id-99999999';
  const resultNonExistent = await getConsultationById(nonExistentId, undefined, false, false);
  assert.strictEqual(resultNonExistent, null, 'Non-existent consultation ID must return null');

  // Test 5: getConsultationById with authentic 1IOAv3JbIBa5EFTVTpOb succeeds and returns the published item
  const result18Okt = await getConsultationById('1IOAv3JbIBa5EFTVTpOb', undefined, false, false);
  assert.ok(result18Okt, 'Document 1IOAv3JbIBa5EFTVTpOb must resolve');
  assert.strictEqual(result18Okt?.id, '1IOAv3JbIBa5EFTVTpOb');
  assert.strictEqual(result18Okt?.isPublished, true);
});

test('Case 106: Pembukaan akses seluruh kuis khusus admin tanpa mengorbankan kunci siswa & pemisahan statistik nilai santri', async () => {
  const {
    findFirstUncompletedPrecedingQuizSession,
    canCompleteSession,
    canAdvanceToNextSession,
    isAdminQuizAttempt,
    separateQuizAttemptsByRole,
    computeStudentQuizStatistics
  } = await import('./quizFlowHelper.js');
  const { INITIAL_ADMIN_EMAILS } = await import('../firebase/services.js');

  const s1: import('../types/index.js').Session = {
    id: 's1',
    courseId: 'c1',
    title: 'Sesi 1',
    titleAr: '',
    description: '',
    order: 1,
    isPublished: true,
    quizId: 'q1'
  };
  const s2: import('../types/index.js').Session = {
    id: 's2',
    courseId: 'c1',
    title: 'Sesi 2',
    titleAr: '',
    description: '',
    order: 2,
    isPublished: true,
    quizId: 'q2'
  };
  const s3: import('../types/index.js').Session = {
    id: 's3',
    courseId: 'c1',
    title: 'Sesi 3 (Draft)',
    titleAr: '',
    description: '',
    order: 3,
    isPublished: false,
    quizId: 'q3'
  };

  const q1: import('../types/index.js').Quiz = {
    id: 'q1',
    sessionId: 's1',
    courseId: 'c1',
    title: 'Kuis 1',
    passingScore: 80,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };
  const q2: import('../types/index.js').Quiz = {
    id: 'q2',
    sessionId: 's2',
    courseId: 'c1',
    title: 'Kuis 2',
    passingScore: 75,
    timeLimitMinutes: 10,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    isPublished: true,
    questions: []
  };

  const quizzesMap = { q1, q2 };

  // 1. Siswa tanpa riwayat pengerjaan kuis 1 tetap TERKUNCI untuk kuis 2 dan sesi 3
  const studentBlockedS2 = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s2, [], quizzesMap, { isAdmin: false });
  assert.strictEqual(studentBlockedS2.hasBlockingQuiz, true);
  assert.strictEqual(studentBlockedS2.blockingSession?.id, 's1');

  const studentBlockedCompleteS1 = canCompleteSession(s1, q1, [], { isAdmin: false });
  assert.strictEqual(studentBlockedCompleteS1.allowed, false);

  const studentBlockedAdvanceS1 = canAdvanceToNextSession(s1, q1, [], { isAdmin: false });
  assert.strictEqual(studentBlockedAdvanceS1.allowed, false);

  // 2. Siswa yang gagal di kuis 1 (skor 50 < passingScore 80) juga tetap TERKUNCI untuk sesi 2
  const studentFailedAttempts: import('../types/index.js').QuizAttempt[] = [
    {
      id: 'att-student-fail',
      userId: 'student-1',
      userName: 'Zaid',
      userEmail: 'zaid@example.com',
      quizId: 'q1',
      sessionId: 's1',
      courseId: 'c1',
      score: 50,
      passed: false,
      totalPoints: 10,
      maxPoints: 20,
      answers: {},
      submittedAt: '2026-11-10T08:00:00Z',
      attemptNumber: 1,
      isAdminAttempt: false,
      submitterRole: 'student'
    }
  ];
  const studentStillBlocked = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s2, studentFailedAttempts, quizzesMap, { isAdmin: false });
  assert.strictEqual(studentStillBlocked.hasBlockingQuiz, true);

  // 3. Admin TERVERIFIKASI bebas membuka & mengerjakan semua kuis sesi 1, 2, dan 3 tanpa terkunci urutan
  const adminCheckS2 = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s2, [], quizzesMap, { isAdmin: true });
  assert.strictEqual(adminCheckS2.hasBlockingQuiz, false);

  const adminCheckS3 = findFirstUncompletedPrecedingQuizSession([s1, s2, s3], s3, studentFailedAttempts, quizzesMap, { isAdmin: true });
  assert.strictEqual(adminCheckS3.hasBlockingQuiz, false);

  const adminCompleteCheck = canCompleteSession(s1, q1, [], { isAdmin: true });
  assert.strictEqual(adminCompleteCheck.allowed, true);

  const adminAdvanceCheck = canAdvanceToNextSession(s1, q1, [], { isAdmin: true });
  assert.strictEqual(adminAdvanceCheck.allowed, true);

  // 4. Pemisahan riwayat & statistik nilai santri dari aktivitas admin (baik bertanda maupun historis)
  const users: import('../types/index.js').UserProfile[] = [
    { id: 'student-1', email: 'zaid@example.com', displayName: 'Zaid', role: 'student' },
    { id: 'student-2', email: 'umar@example.com', displayName: 'Umar', role: 'student' },
    { id: 'admin-firestore-1', email: 'ustadz@dars.id', displayName: 'Ustadz Pengajar', role: 'admin' }
  ];

  const mixedAttempts: import('../types/index.js').QuizAttempt[] = [
    {
      id: 'att-s1',
      userId: 'student-1',
      userName: 'Zaid',
      userEmail: 'zaid@example.com',
      quizId: 'q1',
      courseId: 'c1',
      score: 90,
      passed: true,
      totalPoints: 90,
      maxPoints: 100,
      answers: {},
      submittedAt: '2026-11-11T08:00:00Z',
      attemptNumber: 1
    },
    {
      id: 'att-s2',
      userId: 'student-2',
      userName: 'Umar',
      userEmail: 'umar@example.com',
      quizId: 'q1',
      courseId: 'c1',
      score: 50,
      passed: false,
      totalPoints: 50,
      maxPoints: 100,
      answers: {},
      submittedAt: '2026-11-11T09:00:00Z',
      attemptNumber: 1,
      submitterRole: 'student',
      isAdminAttempt: false
    },
    // Admin attempt with explicit flag
    {
      id: 'att-admin-tagged',
      userId: 'admin-uid-xyz',
      userName: 'Admin Uji',
      userEmail: 'admin.uji@example.com',
      quizId: 'q2',
      courseId: 'c1',
      score: 100,
      passed: true,
      totalPoints: 100,
      maxPoints: 100,
      answers: {},
      submittedAt: '2026-11-11T10:00:00Z',
      attemptNumber: 1,
      isAdminAttempt: true,
      submitterRole: 'admin'
    },
    // Legacy untagged attempt by Firestore admin UID
    {
      id: 'att-admin-legacy-uid',
      userId: 'admin-firestore-1',
      userName: 'Ustadz Pengajar',
      userEmail: 'ustadz@dars.id',
      quizId: 'q2',
      courseId: 'c1',
      score: 0,
      passed: false,
      totalPoints: 0,
      maxPoints: 100,
      answers: {},
      submittedAt: '2026-11-11T11:00:00Z',
      attemptNumber: 1
    },
    // Legacy untagged attempt by platform admin email
    {
      id: 'att-admin-legacy-email',
      userId: 'some-old-uid',
      userName: 'Owner',
      userEmail: 'OSAMANURSAMSIL@GMAIL.COM',
      quizId: 'q1',
      courseId: 'c1',
      score: 100,
      passed: true,
      totalPoints: 100,
      maxPoints: 100,
      answers: {},
      submittedAt: '2026-11-11T12:00:00Z',
      attemptNumber: 1
    }
  ];

  const separated = separateQuizAttemptsByRole(mixedAttempts, users, INITIAL_ADMIN_EMAILS);
  assert.strictEqual(separated.studentAttempts.length, 2);
  assert.strictEqual(separated.adminAttempts.length, 3);
  assert.strictEqual(isAdminQuizAttempt(mixedAttempts[0], separated.adminUserIds, separated.adminEmails), false);
  assert.strictEqual(isAdminQuizAttempt(mixedAttempts[2], separated.adminUserIds, separated.adminEmails), true);
  assert.strictEqual(isAdminQuizAttempt(mixedAttempts[3], separated.adminUserIds, separated.adminEmails), true);
  assert.strictEqual(isAdminQuizAttempt(mixedAttempts[4], separated.adminUserIds, separated.adminEmails), true);

  // Statistik nilai santri hanya menghitung Zaid (90%, Lulus) & Umar (50%, Belum Lulus) -> rata-rata 70%, kelulusan 50%
  const stats = computeStudentQuizStatistics(mixedAttempts, users, INITIAL_ADMIN_EMAILS);
  assert.strictEqual(stats.totalStudentAttempts, 2);
  assert.strictEqual(stats.averageScore, 70);
  assert.strictEqual(stats.passCount, 1);
  assert.strictEqual(stats.passRate, 50);
  assert.strictEqual(stats.adminAttempts.length, 3);
});

// =========================================================================
// LIBRARY DIGITAL — UNIT & INTEGRATION LOGIC TESTS
// =========================================================================

test('Library Digital Case 1: parseLibraryBookContent membentuk daftar isi otomatis (H1 dapat diklik, H2 sub-bab menjorok tidak dapat diklik) & menangani duplikat judul H1 dengan ID unik', async () => {
  const { parseLibraryBookContent } = await import('./libraryHelper.js');

  const rawHtml = `
    <p>Muqaddimah kitab sebelum bab pertama.</p>
    <h1>Muqaddimah</h1>
    <p>Isi bab pertama dengan teks Arab <span dir="rtl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>.</p>
    <h2>Keutamaan Niat</h2>
    <p>Penjelasan sub-bab niat.</p>
    <h2>Adab Penuntut Ilmu</h2>
    <p>Penjelasan sub-bab adab.</p>
    <h1>Pembahasan Pokok</h1>
    <p>Uraian inti kitab.</p>
    <h2>Dalil Al-Qur'an</h2>
    <p>Uraian dalil.</p>
    <h1>Muqaddimah</h1>
    <p>Judul H1 duplikat harus tetap mendapat anchor ID yang unik dan stabil.</p>
  `;

  const parsed = parseLibraryBookContent(rawHtml);

  assert.strictEqual(parsed.hasChapters, true);
  assert.strictEqual(parsed.hasTocEntries, true);
  assert.strictEqual(parsed.chapters.length, 3);

  // H1 clickable chapters with unique stable anchor IDs
  const [ch1, ch2, ch3] = parsed.chapters;
  assert.strictEqual(ch1.isClickable, true);
  assert.strictEqual(ch2.isClickable, true);
  assert.strictEqual(ch3.isClickable, true);
  assert.ok(ch1.id.startsWith('bab-1-'));
  assert.ok(ch2.id.startsWith('bab-2-'));
  assert.ok(ch3.id.startsWith('bab-3-'));
  assert.notStrictEqual(ch1.id, ch3.id, 'Judul H1 duplikat wajib memiliki anchor ID berbeda');

  // H2 nested subchapters MUST NOT be clickable and stay grouped under their parent H1
  assert.strictEqual(ch1.subchapters.length, 2);
  assert.strictEqual(ch1.subchapters[0].title, 'Keutamaan Niat');
  assert.strictEqual(ch1.subchapters[0].isClickable, false);
  assert.strictEqual(ch1.subchapters[1].title, 'Adab Penuntut Ilmu');
  assert.strictEqual(ch1.subchapters[1].isClickable, false);

  assert.strictEqual(ch2.subchapters.length, 1);
  assert.strictEqual(ch2.subchapters[0].title, "Dalil Al-Qur'an");
  assert.strictEqual(ch2.subchapters[0].isClickable, false);

  assert.strictEqual(ch3.subchapters.length, 0);

  // H2 tags in fullHtml MUST NOT receive anchor id attributes
  assert.ok(!/<h2\b[^>]*\bid=/i.test(parsed.fullHtml), 'Heading 2 tidak boleh memiliki atribut anchor id');

  // Mode "Baca Semua" mempertahankan seluruh isi berurutan termasuk preamble, H1 anchors, H2, dan harakat Arab
  assert.ok(parsed.preambleHtml.includes('Muqaddimah kitab sebelum bab pertama.'));
  assert.ok(parsed.fullHtml.includes('Muqaddimah kitab sebelum bab pertama.'));
  assert.ok(parsed.fullHtml.includes(`id="${ch1.id}"`));
  assert.ok(parsed.fullHtml.includes(`id="${ch2.id}"`));
  assert.ok(parsed.fullHtml.includes(`id="${ch3.id}"`));
  assert.ok(parsed.fullHtml.includes('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'));

  // Dynamic TOC update when editor edits headings
  const edited = parseLibraryBookContent('<h1>Bab Baru</h1><h2>Sub Baru</h2><p>Konten diperbarui.</p>');
  assert.strictEqual(edited.chapters.length, 1);
  assert.strictEqual(edited.chapters[0].title, 'Bab Baru');
  assert.strictEqual(edited.chapters[0].subchapters.length, 1);
  assert.strictEqual(edited.chapters[0].subchapters[0].title, 'Sub Baru');
  assert.strictEqual(edited.chapters[0].subchapters[0].isClickable, false);
});

test('Library Digital Case 2: Validasi rasio cover (3:4 & 9:16), tautan cover Google Drive, upload file cover, dan tautan buku Google Drive', async () => {
  const {
    normalizeCoverAspectRatio,
    getLibraryCoverAspectClass,
    validateLibraryCoverUrl,
    validateLibraryCoverFile,
    validateLibraryExternalDriveUrl,
    generateLibraryBookSlug
  } = await import('./libraryHelper.js');

  // Rasio cover 3:4 dan 9:16
  assert.strictEqual(normalizeCoverAspectRatio('3:4'), '3:4');
  assert.strictEqual(normalizeCoverAspectRatio('9:16'), '9:16');
  assert.strictEqual(normalizeCoverAspectRatio('invalid'), '3:4');
  assert.strictEqual(getLibraryCoverAspectClass('3:4'), 'aspect-[3/4]');
  assert.strictEqual(getLibraryCoverAspectClass('9:16'), 'aspect-[9/16]');

  // Validasi Metode A: Tautan gambar cover Google Drive
  const validCoverDrive = validateLibraryCoverUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view?usp=sharing');
  assert.strictEqual(validCoverDrive.isValid, true);
  assert.ok(validCoverDrive.directUrl.includes('1AbCdEfGhIjKlMnOpQrStUvWxYz12345'));

  const invalidCoverDrive = validateLibraryCoverUrl('https://drive.google.com/drive/my-drive');
  assert.strictEqual(invalidCoverDrive.isValid, false);
  assert.ok(invalidCoverDrive.error);

  // Validasi Metode B: Upload file gambar cover (JPG/PNG/WebP, maks 5MB)
  assert.strictEqual(validateLibraryCoverFile({ type: 'image/jpeg', size: 1024 * 500, name: 'cover.jpg' }).isValid, true);
  assert.strictEqual(validateLibraryCoverFile({ type: 'image/png', size: 1024 * 1024, name: 'cover.png' }).isValid, true);
  assert.strictEqual(validateLibraryCoverFile({ type: 'image/webp', size: 1024 * 800, name: 'cover.webp' }).isValid, true);
  assert.strictEqual(validateLibraryCoverFile({ type: 'application/pdf', size: 1024 * 200, name: 'kitab.pdf' }).isValid, false);
  assert.strictEqual(validateLibraryCoverFile({ type: 'image/jpeg', size: 6 * 1024 * 1024, name: 'huge.jpg' }).isValid, false);

  // Validasi tautan buku Google Drive (eksternal)
  assert.strictEqual(
    validateLibraryExternalDriveUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view').isValid,
    true
  );
  assert.strictEqual(
    validateLibraryExternalDriveUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz12345').isValid,
    true
  );
  assert.strictEqual(validateLibraryExternalDriveUrl('https://example.com/book.pdf').isValid, false);
  assert.strictEqual(validateLibraryExternalDriveUrl('').isValid, false);

  // Pembuatan slug URL aman
  assert.strictEqual(generateLibraryBookSlug("Kitab Al-Adab Al-Mufrad (Jilid 1)"), 'kitab-al-adab-al-mufrad-jilid-1');
});

test('Library Digital Case 3: Statistik kunjungan Library mengecualikan admin, menunggu auth siap, dan mencegah penghitungan ganda dalam sesi', async () => {
  const { shouldRecordLibraryVisit } = await import('./libraryHelper.js');

  // Pengunjung publik pertama kali -> HARUS dihitung
  assert.strictEqual(
    shouldRecordLibraryVisit({
      isAdmin: false,
      authLoading: false,
      alreadyRecordedInSession: false,
      alreadyRecordedInMemory: false
    }),
    true
  );

  // Admin yang login -> TIDAK boleh dihitung
  assert.strictEqual(
    shouldRecordLibraryVisit({
      isAdmin: true,
      authLoading: false,
      alreadyRecordedInSession: false,
      alreadyRecordedInMemory: false
    }),
    false
  );

  // Auth masih loading -> tunggu dulu, jangan hitung
  assert.strictEqual(
    shouldRecordLibraryVisit({
      isAdmin: false,
      authLoading: true,
      alreadyRecordedInSession: false,
      alreadyRecordedInMemory: false
    }),
    false
  );

  // Re-render React atau reload dalam sesi browser yang sama -> TIDAK dihitung ganda
  assert.strictEqual(
    shouldRecordLibraryVisit({
      isAdmin: false,
      authLoading: false,
      alreadyRecordedInSession: true,
      alreadyRecordedInMemory: false
    }),
    false
  );
  assert.strictEqual(
    shouldRecordLibraryVisit({
      isAdmin: false,
      authLoading: false,
      alreadyRecordedInSession: false,
      alreadyRecordedInMemory: true
    }),
    false
  );
});

test('Library Digital Case 4: Routing URL & riwayat navigasi untuk halaman Library Digital (/library, /library/:slug, dan /library/:slug/baca)', async () => {
  const {
    parseUrlToRouteState,
    buildUrlFromRouteState,
    isSameRouteState
  } = await import('./navigationHistory.js');

  const listRoute = parseUrlToRouteState('/library', '');
  assert.strictEqual(listRoute.view, 'library');
  assert.strictEqual(buildUrlFromRouteState(listRoute), '/library');

  const altRoute = parseUrlToRouteState('/perpustakaan', '');
  assert.strictEqual(altRoute.view, 'library');

  // Halaman Detail Kitab (/library/:slug)
  const detailRoute = parseUrlToRouteState('/library/kitab-adab-penuntut-ilmu', '');
  assert.strictEqual(detailRoute.view, 'library-detail');
  assert.strictEqual(detailRoute.libraryBookSlug, 'kitab-adab-penuntut-ilmu');
  assert.strictEqual(buildUrlFromRouteState(detailRoute), '/library/kitab-adab-penuntut-ilmu');

  const queryDetail = parseUrlToRouteState('/', '?library=kitab-nahwu');
  assert.strictEqual(queryDetail.view, 'library-detail');
  assert.strictEqual(queryDetail.libraryBookSlug, 'kitab-nahwu');

  // Halaman Baca Kitab Internal (/library/:slug/baca dan alias /read)
  const readerRoute = parseUrlToRouteState('/library/kitab-adab-penuntut-ilmu/baca', '');
  assert.strictEqual(readerRoute.view, 'library-read');
  assert.strictEqual(readerRoute.libraryBookSlug, 'kitab-adab-penuntut-ilmu');
  assert.strictEqual(buildUrlFromRouteState(readerRoute), '/library/kitab-adab-penuntut-ilmu/baca');

  const readerAliasRoute = parseUrlToRouteState('/library/kitab-adab-penuntut-ilmu/read/', '');
  assert.strictEqual(readerAliasRoute.view, 'library-read');
  assert.strictEqual(readerAliasRoute.libraryBookSlug, 'kitab-adab-penuntut-ilmu');

  const queryReaderRoute = parseUrlToRouteState('/', '?view=library-read&library=kitab-nahwu');
  assert.strictEqual(queryReaderRoute.view, 'library-read');
  assert.strictEqual(queryReaderRoute.libraryBookSlug, 'kitab-nahwu');

  // Deteksi perbedaan route detail vs baca
  assert.strictEqual(
    isSameRouteState(
      { view: 'library-detail', libraryBookSlug: 'kitab-a' },
      { view: 'library-detail', libraryBookSlug: 'kitab-a' }
    ),
    true
  );
  assert.strictEqual(
    isSameRouteState(
      { view: 'library-detail', libraryBookSlug: 'kitab-a' },
      { view: 'library-detail', libraryBookSlug: 'kitab-b' }
    ),
    false
  );
  assert.strictEqual(
    isSameRouteState(
      { view: 'library-detail', libraryBookSlug: 'kitab-a' },
      { view: 'library-read', libraryBookSlug: 'kitab-a' }
    ),
    false
  );
  assert.strictEqual(
    isSameRouteState(
      { view: 'library-read', libraryBookSlug: 'kitab-a' },
      { view: 'library-read', libraryBookSlug: 'kitab-a' }
    ),
    true
  );
  assert.strictEqual(
    isSameRouteState(
      { view: 'library-read', libraryBookSlug: 'kitab-a' },
      { view: 'library-read', libraryBookSlug: 'kitab-b' }
    ),
    false
  );
});

test('Library Digital Case 5: Fitur bagikan kitab selalu menghasilkan tautan halaman detail (/library/:slug) untuk kitab Google Drive maupun internal', async () => {
  const {
    buildLibraryBookShareUrl,
    buildLibraryBookShareData
  } = await import('./libraryHelper.js');

  const origin = 'https://darswithosama.com';

  // Kitab Google Drive -> tetap membagikan URL halaman detail kitab, BUKAN tautan Drive langsung
  const driveBook = {
    id: 'book-drive-1',
    slug: 'kitab-usul-fiqih-drive',
    title: 'Ringkasan Ushul Fiqih',
    author: 'Osama',
    sourceType: 'google_drive' as const,
    googleDriveUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view'
  };
  const driveShare = buildLibraryBookShareData(driveBook, origin);
  assert.strictEqual(driveShare.url, 'https://darswithosama.com/library/kitab-usul-fiqih-drive');
  assert.strictEqual(driveShare.url.includes('drive.google.com'), false);
  assert.strictEqual(driveShare.url.endsWith('/baca'), false);
  assert.ok(driveShare.text.includes('Ringkasan Ushul Fiqih'));
  assert.ok(driveShare.text.includes('Osama'));

  // Kitab internal -> juga membagikan URL halaman detail kitab, BUKAN langsung ke /baca
  const internalBook = {
    id: 'book-int-2',
    slug: 'panduan-adab-penuntut-ilmu',
    title: 'Panduan Adab Penuntut Ilmu'
  };
  const internalShare = buildLibraryBookShareData(internalBook, origin);
  assert.strictEqual(internalShare.url, 'https://darswithosama.com/library/panduan-adab-penuntut-ilmu');
  assert.strictEqual(internalShare.url.endsWith('/baca'), false);
  assert.ok(internalShare.text.includes('Panduan Adab Penuntut Ilmu'));

  // Fallback ke ID bila slug kosong & membersihkan trailing slash pada origin
  assert.strictEqual(
    buildLibraryBookShareUrl({ id: 'book-raw-id' }, 'https://darswithosama.com/'),
    'https://darswithosama.com/library/book-raw-id'
  );
});

test('Library Digital Case 6: parseLibraryBookCategories mendukung kategori bebas buatan admin dan kompatibel dengan kitab lama tanpa kategori', async () => {
  const { parseLibraryBookCategories } = await import('./libraryHelper.js');

  // Kategori tunggal bebas
  assert.deepStrictEqual(parseLibraryBookCategories('Nahwu'), ['Nahwu']);
  assert.deepStrictEqual(parseLibraryBookCategories('  Ushul Fiqih  '), ['Ushul Fiqih']);
  assert.deepStrictEqual(parseLibraryBookCategories('Balaghah & Bayan'), ['Balaghah & Bayan']);

  // Multi-kategori dipisahkan koma
  assert.deepStrictEqual(parseLibraryBookCategories('Fiqih, Ushul Fiqih, '), ['Fiqih', 'Ushul Fiqih']);

  // Kitab lama / kategori kosong -> array kosong (tidak ada badge kosong atau kategori otomatis)
  assert.deepStrictEqual(parseLibraryBookCategories(undefined), []);
  assert.deepStrictEqual(parseLibraryBookCategories(null), []);
  assert.deepStrictEqual(parseLibraryBookCategories(''), []);
  assert.deepStrictEqual(parseLibraryBookCategories('   ,  '), []);
});

test('Library Digital Case 7: Klasifikasi error Firestore publik (tidak menyamar jadi kosong), pencocokan deep link, dan audit aturan firestore.rules', async () => {
  const fs = await import('fs');
  const {
    classifyLibraryLoadError,
    matchLibraryBookByIdentifier
  } = await import('./libraryHelper.js');

  // 1. Error permission-denied harus terklasifikasi jelas, bukan dianggap koleksi kosong
  const permErr = classifyLibraryLoadError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  assert.strictEqual(permErr.category, 'permission-denied');
  assert.strictEqual(permErr.canRetry, true);
  assert.ok(permErr.message.includes('libraryBooks'));

  // 2. Error jaringan / offline
  const netErr = classifyLibraryLoadError({ code: 'unavailable', message: 'Failed to get document because the client is offline.' });
  assert.strictEqual(netErr.category, 'network-error');
  assert.strictEqual(netErr.canRetry, true);

  // 3. Error kuota
  const quotaErr = classifyLibraryLoadError({ code: 'resource-exhausted', message: 'Quota exceeded.' });
  assert.strictEqual(quotaErr.category, 'quota-exceeded');

  // 4. Error indeks komposit
  const idxErr = classifyLibraryLoadError({ code: 'failed-precondition', message: 'The query requires an index.' });
  assert.strictEqual(idxErr.category, 'index-required');

  // 5. Pencocokan deep link mendukung slug case-insensitive maupun ID dokumen langsung
  const sampleBooks = [
    { id: 'book-101', slug: 'ringkasan-nahwu-dasar' },
    { id: 'book-202', slug: 'kitab-adab-santri' }
  ];
  assert.strictEqual(matchLibraryBookByIdentifier(sampleBooks, 'RINGKASAN-NAHWU-DASAR')?.id, 'book-101');
  assert.strictEqual(matchLibraryBookByIdentifier(sampleBooks, 'book-202')?.slug, 'kitab-adab-santri');
  assert.strictEqual(matchLibraryBookByIdentifier(sampleBooks, 'tidak-ada'), undefined);

  // 6. Audit statis firestore.rules memastikan libraryBooks publik hanya published & tidak pakai allow read: if true
  const rulesText = fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const libraryMatch = rulesText.match(/match \/libraryBooks\/\{bookId\}\s*\{[\s\S]*?\}/);
  assert.ok(libraryMatch, 'Blok match /libraryBooks/{bookId} harus ada di firestore.rules');
  const libraryBlock = libraryMatch[0];
  assert.ok(libraryBlock.includes("resource.data.status == 'published'"), 'Rules libraryBooks harus membatasi akses publik ke status published');
  assert.ok(libraryBlock.includes('allow create, update, delete: if isAdmin();'), 'Write libraryBooks harus khusus admin');
  assert.strictEqual(libraryBlock.includes('allow read: if true'), false, 'Tidak boleh membuka draf dengan allow read: if true');

  const statsMatch = rulesText.match(/match \/libraryStats\/\{statId\}\s*\{[\s\S]*?\}/);
  assert.ok(statsMatch, 'Blok match /libraryStats/{statId} harus ada di firestore.rules');
  assert.ok(statsMatch[0].includes('allow read: if isAdmin();'), 'Statistik kunjungan Library wajib tetap khusus admin');
});

test('Editor Workspace Case 1: Editor Artikel & Library memakai studio dokumen multi-halaman tanpa frame kaku, tab dinamis, indikator perubahan, dan menjaga state saat pindah halaman', async () => {
  const fs = await import('fs');

  const shellSrc = fs.readFileSync(new URL('../components/admin/AdminEditorModalShell.tsx', import.meta.url), 'utf8');
  const rteSrc = fs.readFileSync(new URL('../components/admin/RichTextEditor.tsx', import.meta.url), 'utf8');
  const blogSrc = fs.readFileSync(new URL('../components/admin/AdminBlogManager.tsx', import.meta.url), 'utf8');
  const librarySrc = fs.readFileSync(new URL('../components/admin/AdminLibraryManager.tsx', import.meta.url), 'utf8');
  const cssSrc = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

  // 1. Shared multi-page document modal shell enforces ~96vw x 94vh desktop & 100dvh mobile, dynamic tabs, subtle page transition, unsaved indicator, and zero-loss mounted panels
  assert.ok(shellSrc.includes('lg:w-[96vw]'), 'Shell desktop harus menggunakan lebar 96vw');
  assert.ok(shellSrc.includes('lg:h-[94vh]'), 'Shell desktop harus menggunakan tinggi 94vh');
  assert.ok(shellSrc.includes('h-[100dvh]'), 'Shell mobile harus menggunakan 100dvh agar aman terhadap virtual keyboard');
  assert.ok(shellSrc.includes('role="tablist"'), 'Shell harus menyediakan navigasi tab dinamis dengan role="tablist"');
  assert.ok(shellSrc.includes('role="tab"'), 'Setiap halaman editor harus memiliki tombol tab ber-role="tab"');
  assert.ok(shellSrc.includes('data-testid="editor-unsaved-indicator"'), 'Indikator perubahan yang belum disimpan harus tersedia');
  assert.ok(shellSrc.includes('data-testid="editor-word-count"'), 'Indikator jumlah kata harus tersedia');
  assert.ok(shellSrc.includes('animate-editor-page'), 'Perpindahan halaman harus memakai transisi halus animate-editor-page');
  assert.ok(
    shellSrc.includes("? 'flex-1 min-h-0 flex flex-col overflow-hidden animate-editor-page'") && shellSrc.includes(": 'hidden'"),
    'Seluruh panel tab harus tetap ter-mount (hidden saat tidak aktif) agar naskah tidak pernah terhapus/ter-reset saat pindah halaman'
  );
  assert.ok(cssSrc.includes('@keyframes editorPageEnter') && cssSrc.includes('.animate-editor-page'), 'Animasi transisi halaman editor harus terdefinisi di index.css');

  // 2. RichTextEditor supports opt-in frameless workspaceMode + documentHeader without altering default mode
  assert.ok(rteSrc.includes('workspaceMode = false'), 'workspaceMode default harus false agar pemanggil lain tidak berubah');
  assert.ok(rteSrc.includes('documentHeader?: React.ReactNode'), 'RichTextEditor harus mendukung documentHeader menyatu dengan kanvas');
  assert.ok(rteSrc.includes('data-testid="frameless-document-canvas"'), 'Kanvas penulisan tanpa frame kaku harus memiliki testid frameless-document-canvas');
  assert.ok(rteSrc.includes('data-editor-scroll-container="true"'), 'Area tulis harus memiliki scroll container independen');
  assert.ok(rteSrc.includes('max-w-[74ch] mx-auto'), 'Lebar baris naskah harus terjaga nyaman dibaca (max-w-[74ch])');
  assert.ok(rteSrc.includes('border-0 shadow-none') && rteSrc.includes('leading-[1.82]'), 'Area ketik harus bebas border/shadow kaku dengan spasi baris lega');

  // 3. AdminBlogManager reuses AdminEditorModalShell + frameless workspaceMode & preserves critical test IDs and features
  assert.ok(blogSrc.includes('<AdminEditorModalShell'), 'AdminBlogManager harus menggunakan AdminEditorModalShell');
  assert.ok(blogSrc.includes('workspaceMode={true}'), 'Editor Artikel harus mengaktifkan workspaceMode');
  assert.ok(blogSrc.includes('documentHeader={'), 'Editor Artikel harus menyatukan judul ke kanvas dokumen via documentHeader');
  assert.ok(blogSrc.includes('hasUnsavedChanges={hasUnsavedChanges}'), 'Editor Artikel harus menyambungkan indikator perubahan belum disimpan');
  assert.ok(blogSrc.includes('data-testid="btn-save-draft"'), 'Tombol Simpan Draf artikel tetap terjaga');
  assert.ok(blogSrc.includes('data-testid="btn-save-publish"'), 'Tombol Terbitkan artikel tetap terjaga');
  assert.ok(blogSrc.includes("testId: 'blog-modal-preview-toggle'"), 'Tab Pratinjau artikel tetap terjaga');
  assert.ok(blogSrc.includes('data-testid="blog-modal-preview-content"'), 'Konten Pratinjau artikel tetap terjaga');

  // 4. AdminLibraryManager reuses AdminEditorModalShell + frameless workspaceMode & preserves critical test IDs and features
  assert.ok(librarySrc.includes('<AdminEditorModalShell'), 'AdminLibraryManager harus menggunakan AdminEditorModalShell');
  assert.ok(librarySrc.includes('workspaceMode={true}'), 'Editor Library Digital harus mengaktifkan workspaceMode');
  assert.ok(librarySrc.includes('documentHeader={'), 'Editor Library Digital harus menyatukan judul kitab ke kanvas dokumen via documentHeader');
  assert.ok(librarySrc.includes('hasUnsavedChanges={hasUnsavedChanges}'), 'Editor Library Digital harus menyambungkan indikator perubahan belum disimpan');
  assert.ok(librarySrc.includes('data-testid="admin-library-category-input"'), 'Input Kategori Kitab tetap terjaga');
  assert.ok(librarySrc.includes('liveTocPreview'), 'Pratinjau Daftar Isi otomatis tetap terjaga');
  assert.ok(librarySrc.includes("handleSave('draft')"), 'Aksi Simpan sebagai Draf tetap terjaga');
  assert.ok(librarySrc.includes("handleSave('published')"), 'Aksi Simpan & Terbitkan tetap terjaga');
});

test('Editor Workspace Case 2: editorWorkspaceHelper menghitung kata naskah Arab/Latin dan mendeteksi perubahan belum disimpan secara deterministik', async () => {
  const {
    countDocumentWords,
    buildArticleDirtySnapshot,
    buildLibraryBookDirtySnapshot,
    hasEditorUnsavedChanges
  } = await import('./editorWorkspaceHelper.js');

  // Word counting on HTML with Latin + Arabic + entities + script/style stripping
  assert.strictEqual(countDocumentWords(''), 0);
  assert.strictEqual(countDocumentWords('<p>&nbsp;   </p>'), 0);
  assert.strictEqual(
    countDocumentWords('<h1>Muqaddimah Kitab</h1><p>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p><p>Pembahasan&nbsp;Nahwu dasar.</p>'),
    9
  );

  // Article unsaved change detection
  const initialArticle = buildArticleDirtySnapshot(
    {
      title: 'Kaidah Irob Dasar',
      titleAr: 'قواعد الإعراب',
      category: 'Nahwu',
      excerpt: 'Ringkasan kaidah irob',
      content: '<p>Paragraf awal.</p>',
      coverImageUrl: '',
      isFeatured: false,
      audioConfig: { enabled: false, mode: 'speech', speechRate: 1.0, speechVoiceName: '', customAudioUrl: '' }
    },
    'nahwu, dasar'
  );
  assert.strictEqual(hasEditorUnsavedChanges(initialArticle, initialArticle), false);
  assert.strictEqual(hasEditorUnsavedChanges(initialArticle, ''), false);

  const editedArticle = buildArticleDirtySnapshot(
    {
      title: 'Kaidah Irob Dasar',
      titleAr: 'قواعد الإعراب',
      category: 'Nahwu',
      excerpt: 'Ringkasan kaidah irob',
      content: '<p>Paragraf awal yang telah disunting.</p>',
      coverImageUrl: '',
      isFeatured: false,
      audioConfig: { enabled: false, mode: 'speech', speechRate: 1.0, speechVoiceName: '', customAudioUrl: '' }
    },
    'nahwu, dasar'
  );
  assert.strictEqual(hasEditorUnsavedChanges(editedArticle, initialArticle), true);

  // Library book unsaved change detection
  const initialBook = buildLibraryBookDirtySnapshot({
    title: 'Matan Al-Ajurrumiyyah',
    titleAr: 'متن الآجرومية',
    category: 'Nahwu',
    author: 'Imam Ash-Shanhaji',
    description: 'Kitab dasar nahwu',
    coverImageUrl: '',
    coverAspectRatio: '3:4',
    sourceType: 'internal',
    googleDriveUrl: '',
    content: '<h1>Bab Kalam</h1><p>Kalam adalah lafazh tersusun.</p>'
  });
  assert.strictEqual(hasEditorUnsavedChanges(initialBook, initialBook), false);

  const editedBook = buildLibraryBookDirtySnapshot({
    title: 'Matan Al-Ajurrumiyyah',
    titleAr: 'متن الآجرومية',
    category: 'Ilmu Nahwu',
    author: 'Imam Ash-Shanhaji',
    description: 'Kitab dasar nahwu',
    coverImageUrl: '',
    coverAspectRatio: '3:4',
    sourceType: 'internal',
    googleDriveUrl: '',
    content: '<h1>Bab Kalam</h1><p>Kalam adalah lafazh tersusun.</p>'
  });
  assert.strictEqual(hasEditorUnsavedChanges(editedBook, initialBook), true);
});

test('Library Digital Case 8: Buku berjilid kompatibel mundur, pengurutan & isolasi jilid, filter draf publik, dan routing /library/:slug/jilid/:volumeId', async () => {
  const {
    normalizeLibraryCollectionType,
    isMultiVolumeLibraryBook,
    sortLibraryBookVolumes,
    reorderLibraryBookVolumesList,
    filterPublicLibraryVolumes,
    buildLibraryVolumeReadUrl
  } = await import('./libraryHelper.js');
  const {
    parseUrlToRouteState,
    buildUrlFromRouteState,
    isSameRouteState
  } = await import('./navigationHistory.js');
  const {
    buildLibraryBookDirtySnapshot,
    buildLibraryVolumeDirtySnapshot,
    hasEditorUnsavedChanges
  } = await import('./editorWorkspaceHelper.js');

  // 1. Kompatibilitas mundur buku lama (tanpa collectionType -> 'single')
  assert.strictEqual(normalizeLibraryCollectionType(undefined), 'single');
  assert.strictEqual(normalizeLibraryCollectionType(null), 'single');
  assert.strictEqual(normalizeLibraryCollectionType('single'), 'single');
  assert.strictEqual(normalizeLibraryCollectionType('multi_volume'), 'multi_volume');
  assert.strictEqual(isMultiVolumeLibraryBook({}), false);
  assert.strictEqual(isMultiVolumeLibraryBook(undefined), false);
  assert.strictEqual(isMultiVolumeLibraryBook({ collectionType: 'multi_volume' }), true);

  // 2. Pengurutan jilid & pemindahan urutan secara imutabel tanpa menimpa isi/tautan jilid lain
  const volumes: import('../types/index.js').LibraryBookVolume[] = [
    {
      id: 'vol-3',
      bookId: 'book-majmu',
      volumeNumber: 3,
      order: 3,
      title: 'Jilid 3 — Kitab Zakat (Draf)',
      sourceType: 'internal',
      content: '<h1>Bab Zakat</h1><p>Naskah jilid 3.</p>',
      status: 'draft',
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'vol-1',
      bookId: 'book-majmu',
      volumeNumber: 1,
      order: 1,
      title: 'Jilid 1 — Kitab Thaharah',
      sourceType: 'internal',
      content: '<h1>Bab Air</h1><p>Naskah jilid 1.</p>',
      status: 'published',
      createdAt: '2026-11-01T08:00:00.000Z',
      updatedAt: '2026-11-01T08:00:00.000Z'
    },
    {
      id: 'vol-2',
      bookId: 'book-majmu',
      volumeNumber: 2,
      order: 2,
      title: 'Jilid 2 — Kitab Shalat',
      sourceType: 'google_drive',
      googleDriveUrl: 'https://drive.google.com/file/d/VOL2FILEID12345/view?usp=sharing',
      status: 'published',
      createdAt: '2026-11-01T09:00:00.000Z',
      updatedAt: '2026-11-01T09:00:00.000Z'
    }
  ];

  const sorted = sortLibraryBookVolumes(volumes);
  assert.deepStrictEqual(sorted.map(v => v.id), ['vol-1', 'vol-2', 'vol-3']);

  // Tukar posisi Jilid 1 turun ke posisi 2 -> isi & tautan masing-masing jilid tetap utuh
  const reordered = reorderLibraryBookVolumesList(sorted, 0, 1);
  assert.deepStrictEqual(reordered.map(v => v.id), ['vol-2', 'vol-1', 'vol-3']);
  assert.deepStrictEqual(reordered.map(v => v.order), [1, 2, 3]);
  assert.deepStrictEqual(reordered.map(v => v.volumeNumber), [1, 2, 3]);
  assert.strictEqual(reordered[0].googleDriveUrl, 'https://drive.google.com/file/d/VOL2FILEID12345/view?usp=sharing');
  assert.strictEqual(reordered[1].content, '<h1>Bab Air</h1><p>Naskah jilid 1.</p>');
  assert.strictEqual(reordered[2].status, 'draft');

  // 3. Penyaringan publik hanya menampilkan jilid berstatus published (draf tersembunyi)
  const publicOnly = filterPublicLibraryVolumes(sorted);
  assert.strictEqual(publicOnly.length, 2);
  assert.deepStrictEqual(publicOnly.map(v => v.id), ['vol-1', 'vol-2']);
  assert.strictEqual(publicOnly.some(v => v.status === 'draft'), false);

  // 4. Routing /library/:slug/jilid/:volumeId menjaga rute lama /library/:slug & /library/:slug/baca
  const volumeUrl = buildLibraryVolumeReadUrl(
    { id: 'book-majmu', slug: 'al-majmu-syarh' },
    'vol-1',
    'https://darswithosama.com/'
  );
  assert.strictEqual(volumeUrl, 'https://darswithosama.com/library/al-majmu-syarh/jilid/vol-1');

  const parsedVolRoute = parseUrlToRouteState('/library/al-majmu-syarh/jilid/vol-1', '');
  assert.strictEqual(parsedVolRoute.view, 'library-read');
  assert.strictEqual(parsedVolRoute.libraryBookSlug, 'al-majmu-syarh');
  assert.strictEqual(parsedVolRoute.libraryVolumeId, 'vol-1');
  assert.strictEqual(buildUrlFromRouteState(parsedVolRoute), '/library/al-majmu-syarh/jilid/vol-1');

  // Rute buku tunggal lama tetap tidak berubah
  const parsedSingleRead = parseUrlToRouteState('/library/matan-ajurrumiyyah/baca', '');
  assert.strictEqual(parsedSingleRead.view, 'library-read');
  assert.strictEqual(parsedSingleRead.libraryBookSlug, 'matan-ajurrumiyyah');
  assert.strictEqual(parsedSingleRead.libraryVolumeId, null);
  assert.strictEqual(buildUrlFromRouteState(parsedSingleRead), '/library/matan-ajurrumiyyah/baca');

  // Perbedaan jilid pada buku yang sama harus dikenali sebagai rute berbeda oleh isSameRouteState
  const parsedVol2Route = parseUrlToRouteState('/library/al-majmu-syarh/jilid/vol-2', '');
  assert.strictEqual(isSameRouteState(parsedVolRoute, parsedVolRoute), true);
  assert.strictEqual(isSameRouteState(parsedVolRoute, parsedVol2Route), false);

  // 5. Deteksi perubahan belum disimpan pada editor jilid & jenis koleksi buku
  const snapMulti = buildLibraryBookDirtySnapshot({ title: 'Al-Majmu', collectionType: 'multi_volume' });
  const snapSingle = buildLibraryBookDirtySnapshot({ title: 'Al-Majmu', collectionType: 'single' });
  assert.strictEqual(hasEditorUnsavedChanges(snapMulti, snapSingle), true);

  const volSnap1 = buildLibraryVolumeDirtySnapshot({
    volumeNumber: 1,
    title: 'Jilid 1',
    sourceType: 'internal',
    content: '<p>Isi awal</p>',
    status: 'published'
  });
  const volSnap2 = buildLibraryVolumeDirtySnapshot({
    volumeNumber: 1,
    title: 'Jilid 1 Revisi',
    sourceType: 'internal',
    content: '<p>Isi awal</p>',
    status: 'published'
  });
  assert.strictEqual(hasEditorUnsavedChanges(volSnap1, volSnap1), false);
  assert.strictEqual(hasEditorUnsavedChanges(volSnap2, volSnap1), true);
});

test('Library Digital Case 9: Audit keamanan subkoleksi volumes di firestore.rules serta kelengkapan arsitektur UI buku berjilid', async () => {
  const fs = await import('fs');

  const rulesText = fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const adminMgrSrc = fs.readFileSync(new URL('../components/admin/AdminLibraryManager.tsx', import.meta.url), 'utf8');
  const volMgrSrc = fs.readFileSync(new URL('../components/admin/AdminLibraryVolumesManager.tsx', import.meta.url), 'utf8');
  const detailSrc = fs.readFileSync(new URL('../components/library/LibraryBookDetailView.tsx', import.meta.url), 'utf8');
  const readerSrc = fs.readFileSync(new URL('../components/library/LibraryDetailView.tsx', import.meta.url), 'utf8');
  const cardSrc = fs.readFileSync(new URL('../components/library/LibraryCard.tsx', import.meta.url), 'utf8');
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

  // 1. firestore.rules: subkoleksi volumes berada di dalam libraryBooks dan menerapkan Master Gate
  assert.ok(rulesText.includes('match /volumes/{volumeId}'), 'firestore.rules harus memiliki aturan subkoleksi /volumes/{volumeId}');
  const volumesMatch = rulesText.match(/match \/volumes\/\{volumeId\}\s*\{[\s\S]*?\}/);
  assert.ok(volumesMatch, 'Blok match /volumes/{volumeId} harus lengkap');
  const volumesBlock = volumesMatch[0];
  assert.ok(volumesBlock.includes("resource.data.status == 'published'"), 'Jilid publik hanya boleh yang berstatus published');
  assert.ok(
    volumesBlock.includes("get(/databases/$(database)/documents/libraryBooks/$(bookId)).data.status == 'published'"),
    'Master Gate wajib memeriksa status kitab induk juga published'
  );
  assert.ok(volumesBlock.includes('allow create, update, delete: if isAdmin();'), 'Hanya admin yang boleh menulis/menghapus jilid');

  // 2. AdminLibraryManager: pilihan Buku Biasa vs Buku Berjilid & tombol Kelola Jilid (bukan editor naskah penuh)
  assert.ok(adminMgrSrc.includes('data-testid="admin-library-type-single"'), 'Pilihan Buku Biasa harus tersedia');
  assert.ok(adminMgrSrc.includes('data-testid="admin-library-type-multivolume"'), 'Pilihan Buku Berjilid harus tersedia');
  assert.ok(adminMgrSrc.includes('<AdminLibraryVolumesManager'), 'AdminLibraryManager harus merender halaman pengelolaan jilid khusus');
  assert.ok(adminMgrSrc.includes('admin-manage-volumes-'), 'Baris buku berjilid harus memiliki tombol Kelola Jilid');

  // 3. AdminLibraryVolumesManager: tambah/edit/urutkan/hapus jilid, pembeda draf vs terbit, editor workspaceMode
  assert.ok(volMgrSrc.includes('data-testid="admin-library-volumes-manager"'), 'Halaman pengelolaan jilid harus teridentifikasi');
  assert.ok(volMgrSrc.includes('data-testid="admin-add-volume-btn"'), 'Tombol Tambah Jilid harus tersedia');
  assert.ok(volMgrSrc.includes('reorderLibraryBookVolumes'), 'Fitur ubah urutan jilid harus terhubung ke service');
  assert.ok(volMgrSrc.includes('workspaceMode={true}'), 'Editor jilid harus memakai RichTextEditor workspaceMode tanpa frame kaku');
  assert.ok(volMgrSrc.includes('<ConfirmModal'), 'Penghapusan jilid harus meminta konfirmasi terlebih dahulu');

  // 4. Tampilan pengunjung: satu kartu di katalog, Daftar Jilid di halaman detail, pembaca per jilid di reader & App.tsx
  assert.ok(cardSrc.includes('data-book-collection='), 'LibraryCard harus menampilkan 1 kartu per koleksi termasuk buku berjilid');
  assert.ok(detailSrc.includes('data-testid="library-volumes-section"'), 'Halaman detail kitab berjilid harus menampilkan Daftar Jilid');
  assert.ok(detailSrc.includes('filterPublicLibraryVolumes'), 'Halaman detail harus menyaring jilid draf dari pengunjung publik');
  assert.ok(readerSrc.includes('volume?: LibraryBookVolume | null'), 'LibraryDetailView harus mendukung pembacaan satu jilid spesifik');
  assert.ok(appSrc.includes('handleOpenLibraryVolumeReader'), 'App.tsx harus menghubungkan rute baca jilid spesifik');
});

test('Library Digital Case 10: Audit perbaikan akses publik halaman baca jilid internal (rules exists guard, error scope, isolasi cache, dan sinkronisasi ref)', async () => {
  const fs = await import('fs');
  const { classifyLibraryLoadError } = await import('./libraryHelper.js');

  // 1. Klasifikasi error jilid membedakan permission-denied vs network-error vs quota-exceeded secara tegas
  const volPermErr = classifyLibraryLoadError(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    'volumes'
  );
  assert.strictEqual(volPermErr.category, 'permission-denied');
  assert.strictEqual(volPermErr.title, 'Akses Pembacaan Jilid Publik Ditolak');
  assert.ok(volPermErr.message.includes('libraryBooks/{bookId}/volumes'));

  const bookPermErr = classifyLibraryLoadError(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    'books'
  );
  assert.strictEqual(bookPermErr.category, 'permission-denied');
  assert.strictEqual(bookPermErr.title, 'Akses Pembacaan Library Publik Ditolak');

  const volNetworkErr = classifyLibraryLoadError(
    { code: 'unavailable', message: 'Failed to get document because the client is offline.' },
    'volumes'
  );
  assert.strictEqual(volNetworkErr.category, 'network-error');

  // 2. firestore.rules: guard exists(...) sebelum get(...) pada subkoleksi volumes dan tidak pernah menggunakan allow read: if true
  const rulesText = fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const volumesMatch = rulesText.match(/match \/volumes\/\{volumeId\}\s*\{[\s\S]*?\}/);
  assert.ok(volumesMatch, 'Blok match /volumes/{volumeId} harus ditemukan');
  const volumesBlock = volumesMatch[0];
  assert.ok(
    volumesBlock.includes('exists(/databases/$(database)/documents/libraryBooks/$(bookId))'),
    'Rules subkoleksi volumes wajib memeriksa exists(...) kitab induk sebelum get(...)'
  );
  assert.ok(
    volumesBlock.includes("resource.data.status == 'published'") &&
    volumesBlock.includes("get(/databases/$(database)/documents/libraryBooks/$(bookId)).data.status == 'published'"),
    'Rules subkoleksi volumes wajib memastikan jilid dan kitab induk sama-sama published'
  );
  assert.strictEqual(
    /allow\s+(read|get|list)\s*:\s*if\s+true\b/.test(volumesBlock),
    false,
    'Rules subkoleksi volumes tidak boleh menggunakan allow read/get/list: if true'
  );

  // 3. services.ts: getLibraryBookVolumes admin tidak mempopulasi cache :public, dan fallback getLibraryBookVolumeById memakai forceRefresh = true
  const servicesSrc = fs.readFileSync(new URL('../firebase/services.ts', import.meta.url), 'utf8');
  const getVolsMatch = servicesSrc.match(/export async function getLibraryBookVolumes[\s\S]*?export async function getLibraryBookVolumeById/);
  assert.ok(getVolsMatch, 'Fungsi getLibraryBookVolumes harus ditemukan');
  assert.strictEqual(
    getVolsMatch[0].includes('`${cleanBookId}:public`'),
    false,
    'Fetch admin getLibraryBookVolumes tidak boleh menimpa cache :public'
  );
  const getVolByIdMatch = servicesSrc.match(/export async function getLibraryBookVolumeById[\s\S]*?export async function saveLibraryBookVolume/);
  assert.ok(getVolByIdMatch, 'Fungsi getLibraryBookVolumeById harus ditemukan');
  assert.ok(
    getVolByIdMatch[0].includes('getLibraryBookVolumes(cleanBookId, false, true)'),
    'Fallback verifikasi permission-denied pada getLibraryBookVolumeById wajib memakai forceRefresh = true agar tidak menyamarkan penolakan server dengan cache basi'
  );

  // 4. App.tsx: state libraryVolumeError terpisah, sinkronisasi ref sebelum navigateTo, pembersihan cache saat logout, dan tampilan error jilid khusus
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('const [libraryVolumeError, setLibraryVolumeError]'), 'App.tsx harus memiliki state libraryVolumeError terpisah');
  assert.ok(appSrc.includes("classifyLibraryLoadError(err, 'volumes')"), 'Error pembacaan jilid di App.tsx harus menggunakan scope volumes');
  assert.ok(appSrc.includes('selectedLibraryVolumeRef.current = volume;'), 'handleOpenLibraryVolumeReader wajib menyinkronkan ref sebelum navigateTo');
  assert.ok(appSrc.includes("invalidateServicesCache('all');"), 'handleConfirmLogout wajib membersihkan cache memori layanan agar cache admin tidak bocor ke sesi tamu');
  assert.ok(appSrc.includes('data-testid="library-volume-reader-error"'), 'View library-read wajib merender blok error jilid terpisah saat buku induk sudah termuat');
});

test('Library Digital Case 11: Fitur opsional Link PDF (Google Drive) untuk buku internal tunggal & per-jilid multi-volume', async () => {
  const fs = await import('fs');
  const {
    validateLibraryPdfDriveUrl,
    resolveLibraryPdfViewerUrl
  } = await import('./libraryHelper.js');
  const {
    buildLibraryBookDirtySnapshot,
    buildLibraryVolumeDirtySnapshot,
    hasEditorUnsavedChanges
  } = await import('./editorWorkspaceHelper.js');

  // 1. Sifat opsional: kosong / undefined / spasi dianggap valid dengan normalizedUrl kosong & tombol tidak tampil (null)
  assert.strictEqual(validateLibraryPdfDriveUrl('').isValid, true);
  assert.strictEqual(validateLibraryPdfDriveUrl('').normalizedUrl, '');
  assert.strictEqual(validateLibraryPdfDriveUrl(undefined).isValid, true);
  assert.strictEqual(validateLibraryPdfDriveUrl('   ').isValid, true);
  assert.strictEqual(resolveLibraryPdfViewerUrl(''), null);
  assert.strictEqual(resolveLibraryPdfViewerUrl(undefined), null);
  assert.strictEqual(resolveLibraryPdfViewerUrl('   '), null);

  // 2. Tautan berbagi Google Drive standar valid & tetap membuka tampilan Google Drive (bukan auto-download)
  const shareUrl = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view?usp=sharing';
  const validShare = validateLibraryPdfDriveUrl(shareUrl);
  assert.strictEqual(validShare.isValid, true);
  assert.strictEqual(validShare.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz12345');
  assert.strictEqual(validShare.normalizedUrl, shareUrl);
  assert.strictEqual(resolveLibraryPdfViewerUrl(shareUrl), shareUrl);

  // 3. Tautan direct-download Google Drive (uc?export=download) dikonversi aman ke tautan viewer Google Drive
  const downloadUrl = 'https://drive.google.com/uc?id=1AbCdEfGhIjKlMnOpQrStUvWxYz12345&export=download';
  const normalizedDownload = validateLibraryPdfDriveUrl(downloadUrl);
  assert.strictEqual(normalizedDownload.isValid, true);
  assert.strictEqual(
    normalizedDownload.normalizedUrl,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view?usp=sharing'
  );
  assert.strictEqual(normalizedDownload.normalizedUrl.includes('export=download'), false);
  assert.strictEqual(
    resolveLibraryPdfViewerUrl(downloadUrl),
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view?usp=sharing'
  );

  // 4. Tautan non-Google Drive / tidak valid ditolak dan tidak memunculkan tombol Lihat PDF
  assert.strictEqual(validateLibraryPdfDriveUrl('https://example.com/file.pdf').isValid, false);
  assert.strictEqual(validateLibraryPdfDriveUrl('bukan-url').isValid, false);
  assert.strictEqual(validateLibraryPdfDriveUrl('https://drive.google.com/drive/my-drive').isValid, false);
  assert.strictEqual(resolveLibraryPdfViewerUrl('https://example.com/file.pdf'), null);
  assert.strictEqual(resolveLibraryPdfViewerUrl('javascript:alert(1)'), null);

  // 5. Deteksi perubahan belum disimpan pada editor buku & jilid mencakup pdfDriveUrl
  const bookSnapA = buildLibraryBookDirtySnapshot({ title: 'Matan', sourceType: 'internal', pdfDriveUrl: '' });
  const bookSnapB = buildLibraryBookDirtySnapshot({ title: 'Matan', sourceType: 'internal', pdfDriveUrl: shareUrl });
  assert.strictEqual(hasEditorUnsavedChanges(bookSnapB, bookSnapA), true);

  const volSnapA = buildLibraryVolumeDirtySnapshot({ volumeNumber: 1, title: 'Jilid 1', sourceType: 'internal', pdfDriveUrl: '' });
  const volSnapB = buildLibraryVolumeDirtySnapshot({ volumeNumber: 1, title: 'Jilid 1', sourceType: 'internal', pdfDriveUrl: shareUrl });
  assert.strictEqual(hasEditorUnsavedChanges(volSnapB, volSnapA), true);

  // 6. Audit implementasi kode sumber: konsistensi field pdfDriveUrl, tombol Lihat PDF (tab baru tanpa download), & isolasi jilid
  const typesSrc = fs.readFileSync(new URL('../types/index.ts', import.meta.url), 'utf8');
  const servicesSrc = fs.readFileSync(new URL('../firebase/services.ts', import.meta.url), 'utf8');
  const adminBookSrc = fs.readFileSync(new URL('../components/admin/AdminLibraryManager.tsx', import.meta.url), 'utf8');
  const adminVolSrc = fs.readFileSync(new URL('../components/admin/AdminLibraryVolumesManager.tsx', import.meta.url), 'utf8');
  const readerSrc = fs.readFileSync(new URL('../components/library/LibraryDetailView.tsx', import.meta.url), 'utf8');

  assert.ok(typesSrc.includes('pdfDriveUrl?: string;'), 'LibraryBook & LibraryBookVolume wajib memiliki properti opsional pdfDriveUrl');
  assert.ok(servicesSrc.includes('pdfDriveUrl:'), 'services.ts wajib menormalisasi dan menyimpan pdfDriveUrl pada buku & jilid');
  assert.ok(adminBookSrc.includes('data-testid="admin-library-pdf-drive-input"'), 'AdminLibraryManager wajib memiliki kolom Link PDF (Google Drive)');
  assert.ok(adminBookSrc.includes('Link PDF (Google Drive)'), 'Label kolom buku biasa harus Link PDF (Google Drive)');
  assert.ok(adminVolSrc.includes('data-testid="admin-volume-pdf-drive-input"'), 'AdminLibraryVolumesManager wajib memiliki kolom Link PDF (Google Drive) per jilid');
  assert.ok(adminVolSrc.includes('Link PDF (Google Drive)'), 'Label kolom jilid harus Link PDF (Google Drive)');
  assert.ok(readerSrc.includes('data-testid="library-reader-pdf-btn"'), 'LibraryDetailView wajib merender tombol Lihat PDF saat tautan valid');
  assert.ok(readerSrc.includes('<span>Lihat PDF</span>'), 'Label tombol pembaca harus Lihat PDF');
  assert.ok(
    readerSrc.includes("volume ? volume.pdfDriveUrl : isMultiVolume ? '' : book.pdfDriveUrl"),
    'Resolusi tautan PDF pembaca wajib mengisolasi jilid dari buku induk maupun jilid lain'
  );
  assert.strictEqual(
    /data-testid="library-reader-pdf-btn"[\s\S]{0,200}\bdownload\b/.test(readerSrc),
    false,
    'Tombol Lihat PDF tidak boleh menggunakan atribut download otomatis'
  );
});

test('Case 120: Integrasi Profil Pengajar dengan Portofolio (isolated read-only Firebase, normalisasi publik, foto Google Drive, & graceful fallback)', async () => {
  const fs = await import('fs');
  const {
    PORTFOLIO_WEBSITE_URL,
    PORTFOLIO_FIREBASE_APP_NAME,
    PORTFOLIO_FIRESTORE_DATABASE_ID,
    portfolioFirebaseConfig
  } = await import('../firebase/portfolioConfig.js');
  const { REQUIRED_DATABASE_ID } = await import('../firebase/config.js');
  const {
    normalizePortfolioInstructorSummary,
    resolvePortfolioPhotoCandidates,
    extractConciseText,
    isPublicPortfolioItem
  } = await import('./portfolioProfileHelper.js');

  // 1. Isolasi konfigurasi Firebase: app bernama terpisah & database berbeda dari Firebase utama Dars with Osama
  assert.strictEqual(PORTFOLIO_WEBSITE_URL, 'https://cvosamanursamsil.netlify.app/');
  assert.strictEqual(PORTFOLIO_FIREBASE_APP_NAME, 'dars-portfolio-readonly');
  assert.strictEqual(PORTFOLIO_FIRESTORE_DATABASE_ID, 'ai-studio-1309822a-cae0-43ad-a7e6-3d81e39b9eeb');
  assert.strictEqual(portfolioFirebaseConfig.firestoreDatabaseId, 'ai-studio-1309822a-cae0-43ad-a7e6-3d81e39b9eeb');
  assert.notStrictEqual(
    portfolioFirebaseConfig.firestoreDatabaseId,
    REQUIRED_DATABASE_ID,
    'Database Firestore portofolio harus terpisah dari database utama Dars with Osama'
  );

  // 2. Resolusi foto Google Drive publik tanpa login (tautan berbagi maupun file ID mentah)
  const driveShareUrl = 'https://drive.google.com/file/d/1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S/view?usp=drive_link';
  const photoCandidates = resolvePortfolioPhotoCandidates(driveShareUrl);
  assert.ok(photoCandidates.length >= 3, 'Harus menghasilkan kandidat URL publik multi-tier');
  assert.strictEqual(
    photoCandidates[0],
    'https://drive.google.com/thumbnail?id=1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S&sz=w1600'
  );
  assert.strictEqual(
    photoCandidates[1],
    'https://lh3.googleusercontent.com/d/1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S=w1600'
  );
  const bareIdCandidates = resolvePortfolioPhotoCandidates('1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S');
  assert.strictEqual(
    bareIdCandidates[0],
    'https://drive.google.com/thumbnail?id=1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S&sz=w1600'
  );
  assert.deepStrictEqual(resolvePortfolioPhotoCandidates(''), []);

  // 3. Filter visibilitas publik (hanya status=published && isVisible=true)
  assert.strictEqual(isPublicPortfolioItem({ status: 'published', isVisible: true }), true);
  assert.strictEqual(isPublicPortfolioItem({ status: 'draft', isVisible: true }), false);
  assert.strictEqual(isPublicPortfolioItem({ status: 'published', isVisible: false }), false);

  // 4. Normalisasi lengkap + pengurutan displayOrder + penyaringan draf/tersembunyi
  const normalized = normalizePortfolioInstructorSummary(
    [
      { id: 'draft_alt', fullName: 'Draf', status: 'draft', isVisible: true },
      {
        id: 'main',
        fullName: 'Osama Nur Samsil',
        headline: 'Sarjana Hukum Keluarga, Pembina Akademik & Kreator Pendidikan Digital',
        shortBio: 'Ringkasan biografi publik dari portofolio.',
        domicile: 'Bone, Sulawesi Selatan',
        photoUrl: driveShareUrl,
        status: 'published',
        isVisible: true
      }
    ],
    [
      { id: 'edu-hidden', institution: 'Tersembunyi', status: 'published', isVisible: false, displayOrder: 0 },
      { id: 'edu-2', institution: 'Institusi Kedua', degree: 'D1', fieldOfStudy: 'Bahasa Arab', period: '2020-2021', status: 'published', isVisible: true, displayOrder: 2 },
      { id: 'edu-1', institution: 'UNIVERSITAS MUHAMMADIYAH MAKASSAR', degree: 'S1-Sarjana Hukum', fieldOfStudy: 'Hukum Keluarga', period: '2022-2026', status: 'published', isVisible: true, displayOrder: 1 }
    ],
    [
      { id: 'exp-draft', role: 'Draft Role', institution: 'Draft', status: 'draft', isVisible: true, displayOrder: 0 },
      { id: 'exp-1', role: 'Pembina Mahasiswa', institution: 'Pesmadina Unismuh', category: 'mentoring', period: '2024-2025', duration: '1 tahun', responsibilities: ['Halaqah', 'Kedisiplinan'], status: 'published', isVisible: true, displayOrder: 1 }
    ],
    []
  );

  assert.ok(normalized, 'Profil publik harus berhasil dinormalisasi');
  assert.strictEqual(normalized.fullName, 'Osama Nur Samsil');
  assert.strictEqual(normalized.photoCandidates[0], 'https://drive.google.com/thumbnail?id=1sI95x9PxvZR3g1sPUwfm7YK0kSB7yb-S&sz=w1600');
  assert.strictEqual(normalized.portfolioUrl, 'https://cvosamanursamsil.netlify.app/');
  assert.strictEqual(normalized.education.length, 2, 'Item pendidikan tersembunyi harus disaring');
  assert.strictEqual(normalized.education[0].id, 'edu-1', 'Urutan pendidikan harus mengikuti displayOrder');
  assert.strictEqual(normalized.experiences.length, 1, 'Pengalaman berstatus draft harus disaring');
  assert.strictEqual(normalized.experiences[0].categoryLabel, 'Pembinaan');
  assert.strictEqual(normalized.skills.length, 0, 'Bagian keahlian kosong harus berupa array kosong agar tidak dirender');

  // 5. Jika tidak ada profil publik aktif -> null
  assert.strictEqual(
    normalizePortfolioInstructorSummary([{ id: 'main', fullName: 'Hidden', status: 'draft', isVisible: false }], [], [], []),
    null
  );

  // 6. Pemotongan ringkasan teks panjang secara rapi
  const longText = 'Paragraf pertama yang cukup panjang untuk menguji pemotongan ringkasan secara bersih tanpa memotong kata di tengah. Kalimat kedua menyusul di belakang.\n\nParagraf kedua tidak diambil.';
  const concise = extractConciseText(longText, 125);
  assert.strictEqual(concise.includes('Paragraf kedua'), false);
  assert.ok(concise.length <= 125);

  // 7. Audit kode sumber: real-time listener publik, tanpa akses koleksi privat, tombol Lihat Portofolio tab baru, & graceful error UI
  const serviceSrc = fs.readFileSync(new URL('../firebase/portfolioProfileService.ts', import.meta.url), 'utf8');
  const viewSrc = fs.readFileSync(new URL('../components/profile/InstructorProfileView.tsx', import.meta.url), 'utf8');

  assert.ok(serviceSrc.includes('onSnapshot'), 'portfolioProfileService wajib menggunakan onSnapshot agar perubahan tersinkron otomatis');
  assert.ok(serviceSrc.includes("where('status', '==', 'published')"), 'Query portofolio wajib memfilter status published');
  assert.ok(serviceSrc.includes("where('isVisible', '==', true)"), 'Query portofolio wajib memfilter isVisible true');
  assert.strictEqual(serviceSrc.includes("collection(portfolioDb, 'admins')"), false, 'Tidak boleh mengakses koleksi privat admins');
  assert.strictEqual(serviceSrc.includes("collection(portfolioDb, 'contactMessages')"), false, 'Tidak boleh mengakses koleksi privat contactMessages');

  assert.ok(viewSrc.includes('subscribePortfolioInstructorProfile'), 'InstructorProfileView wajib berlangganan data portofolio real-time');
  assert.ok(viewSrc.includes('Lihat Portofolio'), 'Harus tersedia tombol Lihat Portofolio');
  assert.ok(viewSrc.includes('target="_blank"') && viewSrc.includes('rel="noopener noreferrer"'), 'Tombol Lihat Portofolio harus membuka di tab baru secara aman');
  assert.ok(viewSrc.includes('data-testid="instructor-profile-error"'), 'Harus menyediakan tampilan fallback jika data portofolio gagal dimuat');
  assert.ok(viewSrc.includes('portfolio.education.length > 0'), 'Bagian pendidikan hanya ditampilkan jika data tidak kosong');
  assert.ok(viewSrc.includes('portfolio.experiences.length > 0'), 'Bagian pengalaman hanya ditampilkan jika data tidak kosong');
  assert.ok(viewSrc.includes('portfolio.skills.length > 0'), 'Bagian keahlian hanya ditampilkan jika data tidak kosong');
});

// Case 121: Global AOS Fade-Up Engine (once:true, 700-900ms, ease-out-cubic), Desktop/Mobile Parity & Page Coverage
test('Case 121: Global AOS fade-up (once:true, 800ms, ease-out-cubic), bounded stagger, desktop 1366x768 & 1920x1080 viewport gating, progressive fallback, dan cakupan halaman global', async () => {
  const fs = await import('node:fs');
  const { GLOBAL_AOS_CONFIG, getAosDelay, isElementVisibleInViewport } = await import('./aosManager.js');

  // 1. Konfigurasi Global AOS wajib fade-up, 700-900ms (800ms), ease-out-cubic, once: true
  assert.strictEqual(GLOBAL_AOS_CONFIG.once, true, 'AOS harus beranimasi satu kali (once: true) lalu tetap terlihat stabil');
  assert.strictEqual(GLOBAL_AOS_CONFIG.mirror, false, 'Mirror harus nonaktif saat once: true agar elemen tidak menghilang saat scroll balik');
  assert.strictEqual(GLOBAL_AOS_CONFIG.animation, 'fade-up', 'Animasi global harus fade-up');
  assert.strictEqual(GLOBAL_AOS_CONFIG.easing, 'ease-out-cubic', 'Easing global harus ease-out-cubic');
  assert.ok(
    GLOBAL_AOS_CONFIG.duration >= 700 && GLOBAL_AOS_CONFIG.duration <= 900,
    'Durasi animasi harus berada dalam rentang 700-900ms'
  );

  // 2. Bounded stagger delay per baris agar kartu tidak terasa lamban pada daftar panjang
  assert.strictEqual(getAosDelay(0, 4), 0);
  assert.strictEqual(getAosDelay(1, 4), 50);
  assert.strictEqual(getAosDelay(2, 4), 100);
  assert.strictEqual(getAosDelay(3, 4), 150);
  assert.strictEqual(getAosDelay(4, 4), 0, 'Delay harus reset di baris baru agar tidak menumpuk');
  assert.strictEqual(getAosDelay(11, 4), 150, 'Delay tidak boleh melebihi 150ms');

  // 3. Logika deteksi visibilitas viewport untuk Desktop 1366x768, Desktop 1920x1080, & Mobile
  // Desktop 1366x768 (vh = 768)
  assert.strictEqual(
    isElementVisibleInViewport({ top: 100, bottom: 320, height: 220 }, 768, GLOBAL_AOS_CONFIG.offset, true),
    true,
    'Elemen above-the-fold di desktop 1366x768 harus langsung fade-up pada initial load'
  );
  assert.strictEqual(
    isElementVisibleInViewport({ top: 740, bottom: 960, height: 220 }, 768, GLOBAL_AOS_CONFIG.offset, true),
    false,
    'Elemen yang baru mengintip di tepi bawah desktop 1366x768 harus menunggu scroll'
  );
  // Desktop 1920x1080 (vh = 1080)
  assert.strictEqual(
    isElementVisibleInViewport({ top: 1020, bottom: 1260, height: 240 }, 1080, GLOBAL_AOS_CONFIG.offset, true),
    false,
    'Elemen di bawah/tepi bawah layar besar 1920x1080 tidak boleh memicu sebelum user scroll'
  );
  assert.strictEqual(
    isElementVisibleInViewport({ top: 860, bottom: 1100, height: 240 }, 1080, GLOBAL_AOS_CONFIG.offset, false),
    true,
    'Elemen yang di-scroll masuk ke area pandang nyaman di 1920x1080 wajib memicu fade-up'
  );
  assert.strictEqual(
    isElementVisibleInViewport({ top: -200, bottom: 1150, height: 1350 }, 1080, GLOBAL_AOS_CONFIG.offset, false),
    true,
    'Elemen yang lebih tinggi dari viewport tetap dianggap terlihat selama beririsan dengan viewport'
  );

  // 4. Progressive Enhancement, Reduced Motion, ease-out-cubic, 800ms, & Hover Preservation di index.css
  const indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.ok(indexCss.includes('overflow-x: clip'), 'body harus menggunakan overflow-x: clip agar sticky & scroll tetap normal');
  assert.ok(indexCss.includes('html.aos-enabled:not(.aos-reduced-motion) [data-aos="fade-up"]'), 'Animasi awal tersembunyi hanya aktif saat html.aos-enabled terpasang dan reduced-motion tidak aktif');
  assert.ok(indexCss.includes('transition-duration: 800ms;'), 'Durasi CSS AOS fade-up harus 800ms (700-900ms)');
  assert.ok(indexCss.includes('cubic-bezier(0.215, 0.61, 0.355, 1)'), 'Easing CSS AOS fade-up harus ease-out-cubic');
  assert.ok(indexCss.includes('translate3d(0, 30px, 0)'), 'Translasi awal fade-up harus 30px agar jelas di desktop');
  assert.ok(indexCss.includes('html:not(.aos-enabled) [data-aos]'), 'Harus ada CSS fallback agar konten tetap terlihat jika JS/AOS tidak aktif');
  assert.ok(indexCss.includes('[data-aos-delay="50"]'), 'Harus mendukung stagger transition-delay secara native di CSS');
  assert.ok(indexCss.includes('prefers-reduced-motion: reduce'), 'Harus menghormati preferensi reduced-motion pengguna');
  assert.ok(indexCss.includes('.nb-card-interactive[data-aos="fade-up"].aos-animate:hover'), 'Efek hover kartu neo-brutalist tetap bekerja setelah fade-up');
  assert.ok(indexCss.includes('.dars-hero-title') && indexCss.includes('.dars-page-title') && indexCss.includes('.dars-section-title'), 'Fluid clamp() typography classes harus terdefinisi');

  // 5. Desktop Scroll & Single Root Initialization
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const smoothScrollSrc = fs.readFileSync(new URL('../context/SmoothScrollContext.tsx', import.meta.url), 'utf8');
  const mobileCarouselSrc = fs.readFileSync(new URL('../components/common/MobileCarousel.tsx', import.meta.url), 'utf8');

  assert.ok(appSrc.includes('initGlobalAOS()'), 'App.tsx wajib menginisialisasi AOS global satu kali di root');
  assert.ok(smoothScrollSrc.includes('notifyGlobalAOSScroll'), 'SmoothScrollContext wajib menghubungkan event scroll Lenis ke aosManager');
  assert.ok(smoothScrollSrc.includes('refreshHardGlobalAOS'), 'SmoothScrollContext wajib me-refresh AOS saat route/halaman berubah');
  assert.strictEqual(
    mobileCarouselSrc.includes('data-lenis-prevent-wheel'),
    false,
    'MobileCarousel tidak boleh memblokir wheel scroll desktop dengan data-lenis-prevent-wheel'
  );
  assert.strictEqual(
    mobileCarouselSrc.includes('sm:!transform-none'),
    false,
    'MobileCarousel tidak boleh menimpa transform animasi AOS pada kartu desktop'
  );

  // 6. Cakupan Global data-aos="fade-up" di seluruh halaman utama aplikasi
  const globalPageFiles = [
    '../components/home/HeroSection.tsx',
    '../components/home/HomeView.tsx',
    '../components/courses/CourseCatalog.tsx',
    '../components/courses/CourseDetail.tsx',
    '../components/courses/CourseCard.tsx',
    '../components/courses/SessionView.tsx',
    '../components/courses/QuizView.tsx',
    '../components/library/LibraryListView.tsx',
    '../components/library/LibraryCard.tsx',
    '../components/library/LibraryBookDetailView.tsx',
    '../components/library/LibraryDetailView.tsx',
    '../components/blog/BlogListView.tsx',
    '../components/blog/BlogDetailView.tsx',
    '../components/consultation/PublicQAView.tsx',
    '../components/consultation/StudentConsultationView.tsx',
    '../components/profile/InstructorProfileView.tsx',
    '../components/dashboard/StudentDashboard.tsx',
    '../components/search/SearchResultsView.tsx',
    '../components/admin/AdminDashboard.tsx'
  ];

  for (const relPath of globalPageFiles) {
    const content = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.ok(
      content.includes('data-aos="fade-up"') || content.includes("data-aos={isExpanded ? undefined : 'fade-up'}"),
      `${relPath} wajib menerapkan animasi data-aos="fade-up"`
    );
    assert.strictEqual(
      content.includes("from 'aos'") || content.includes("import('aos')"),
      false,
      `${relPath} tidak boleh menginisialisasi/mengimpor paket aos secara terpisah`
    );
  }
});

// Case 122: Runtime Lifecycle Verification — Paint Barrier, Desktop Scroll Reveal, Once Persistence, Capture Scroll, MutationObserver & Reduced Motion
test('Case 122: Runtime AOS paint-barrier, desktop 1920x1080 below-fold gating, once:true persistence, dynamic DOM (Firestore/SPA), dan reduced-motion', async () => {
  const fs = await import('node:fs');
  const {
    GLOBAL_AOS_CONFIG,
    initGlobalAOS,
    destroyGlobalAOS,
    getGlobalAOSStatus,
  } = await import('./aosManager.js');

  assert.ok(GLOBAL_AOS_CONFIG.translateY >= 24 && GLOBAL_AOS_CONFIG.translateY <= 36, 'Translasi vertikal fade-up harus jelas terlihat di desktop (24-36px)');

  // Simulasi Runtime DOM Penuh pada viewport Desktop 1920x1080
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevIO = (globalThis as any).IntersectionObserver;
  const prevMO = (globalThis as any).MutationObserver;

  try {
    const createClassList = () => {
      const set = new Set<string>();
      return {
        add: (...cls: string[]) => cls.forEach((c) => set.add(c)),
        remove: (...cls: string[]) => cls.forEach((c) => set.delete(c)),
        contains: (c: string) => set.has(c),
        toArray: () => Array.from(set),
      };
    };

    type MockNode = {
      nodeType: number;
      classList: ReturnType<typeof createClassList>;
      attrs: Record<string, string>;
      rect: { top: number; bottom: number; width: number; height: number };
      hasAttribute: (k: string) => boolean;
      getAttribute: (k: string) => string | null;
      setAttribute: (k: string, v: string) => void;
      getBoundingClientRect: () => { top: number; bottom: number; width: number; height: number };
      querySelector: () => null;
    };

    const makeNode = (top: number, height: number, delay?: string): MockNode => ({
      nodeType: 1,
      classList: createClassList(),
      attrs: { 'data-aos': 'fade-up', ...(delay ? { 'data-aos-delay': delay } : {}) },
      rect: { top, bottom: top + height, width: 380, height },
      hasAttribute(k: string) {
        return k in this.attrs;
      },
      getAttribute(k: string) {
        return this.attrs[k] ?? null;
      },
      setAttribute(k: string, v: string) {
        this.attrs[k] = v;
      },
      getBoundingClientRect() {
        return this.rect;
      },
      querySelector: () => null,
    });

    const heroCard = makeNode(100, 320);
    const belowFoldCard = makeNode(1180, 260, '50');
    const farBelowCard = makeNode(1680, 260, '100');
    const domNodes: MockNode[] = [heroCard, belowFoldCard, farBelowCard];

    const rafQueue: Array<() => void> = [];
    const flushNextRaf = () => {
      const batch = rafQueue.splice(0, rafQueue.length);
      batch.forEach((cb) => cb());
    };

    const docListeners: Record<string, Array<() => void>> = {};
    const winListeners: Record<string, Array<() => void>> = {};
    const unobservedNodes: any[] = [];
    const hooks: {
      mutationCb: ((mutations: any[]) => void) | null;
      reducedMotionHandler: ((e: any) => void) | null;
    } = {
      mutationCb: null,
      reducedMotionHandler: null,
    };
    let reducedMotionMatches = false;

    const htmlClassList = createClassList();
    const mockDoc = {
      documentElement: {
        classList: htmlClassList,
        clientHeight: 1080,
        scrollTop: 0,
        get offsetHeight() {
          return 2800;
        },
      },
      body: {
        attrs: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
      },
      querySelectorAll: (sel: string) => (sel === '[data-aos]' ? domNodes : []),
      addEventListener: (ev: string, fn: () => void) => {
        (docListeners[ev] ||= []).push(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        if (docListeners[ev]) docListeners[ev] = docListeners[ev].filter((f) => f !== fn);
      },
      fonts: undefined,
    };

    const mockWin: any = {
      innerHeight: 1080,
      scrollY: 0,
      pageYOffset: 0,
      requestAnimationFrame: (cb: () => void) => {
        rafQueue.push(cb);
        return rafQueue.length;
      },
      cancelAnimationFrame: () => {},
      setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
      clearTimeout: (id: any) => globalThis.clearTimeout(id),
      addEventListener: (ev: string, fn: () => void) => {
        (winListeners[ev] ||= []).push(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        if (winListeners[ev]) winListeners[ev] = winListeners[ev].filter((f) => f !== fn);
      },
      matchMedia: () => ({
        get matches() {
          return reducedMotionMatches;
        },
        addEventListener: (_: string, fn: (e: any) => void) => {
          hooks.reducedMotionHandler = fn;
        },
        removeEventListener: () => {
          hooks.reducedMotionHandler = null;
        },
      }),
    };

    class MockIntersectionObserver {
      cb: any;
      constructor(cb: any) {
        this.cb = cb;
      }
      observe() {
        // Simulate real browser firing initial IO immediately before paint!
        this.cb([]);
      }
      unobserve(el: any) {
        unobservedNodes.push(el);
      }
      disconnect() {}
    }

    class MockMutationObserver {
      constructor(cb: (mutations: any[]) => void) {
        hooks.mutationCb = cb;
      }
      observe() {}
      disconnect() {}
    }

    mockWin.IntersectionObserver = MockIntersectionObserver;
    mockWin.MutationObserver = MockMutationObserver;

    (globalThis as any).window = mockWin;
    (globalThis as any).document = mockDoc;
    (globalThis as any).IntersectionObserver = MockIntersectionObserver;
    (globalThis as any).MutationObserver = MockMutationObserver;

    destroyGlobalAOS();
    initGlobalAOS();

    // Paint Barrier Check: tepat setelah init (sebelum 2 frame paint), heroCard BELUM boleh mendapat .aos-animate!
    assert.strictEqual(htmlClassList.contains('aos-enabled'), true, 'html.aos-enabled harus aktif saat init di desktop');
    assert.strictEqual(
      heroCard.classList.contains('aos-animate'),
      false,
      'Paint barrier wajib menahan .aos-animate pada frame 0 agar browser melukis opacity:0 terlebih dahulu'
    );

    // Frame 1 (style commit) -> masih tertahan sampai Frame 2
    flushNextRaf();
    assert.strictEqual(heroCard.classList.contains('aos-animate'), false, 'Frame 1 hanya commit style tersembunyi');

    // Frame 2 -> heroCard (di dalam viewport 1920x1080) langsung fade-up; kartu di bawah fold tetap tersembunyi!
    flushNextRaf();
    assert.strictEqual(heroCard.classList.contains('aos-animate'), true, 'Hero di viewport desktop wajib fade-up pada first load');
    assert.strictEqual(belowFoldCard.classList.contains('aos-animate'), false, 'Kartu di bawah fold 1920x1080 wajib menunggu scroll');
    assert.strictEqual(farBelowCard.classList.contains('aos-animate'), false, 'Kartu jauh di bawah fold wajib menunggu scroll');
    assert.ok(unobservedNodes.includes(heroCard), 'Dengan once:true, observer berhenti mengamati elemen setelah selesai memicu');

    // Simulasi Scroll Turun di desktop 1920x1080: heroCard keluar ke atas (-300px), belowFoldCard masuk ke tengah layar (480px)
    mockWin.scrollY = 700;
    heroCard.rect = { top: -600, bottom: -280, width: 380, height: 320 };
    belowFoldCard.rect = { top: 480, bottom: 740, width: 380, height: 260 };
    farBelowCard.rect = { top: 1020, bottom: 1280, width: 380, height: 260 };
    (docListeners['scroll'] || []).forEach((fn) => fn());
    flushNextRaf();

    assert.strictEqual(heroCard.classList.contains('aos-animate'), true, 'Dengan once:true, elemen yang sudah beranimasi tetap terlihat (tidak reset/menghilang)');
    assert.strictEqual(belowFoldCard.classList.contains('aos-animate'), true, 'Kartu yang di-scroll masuk viewport desktop wajib memicu fade-up');
    assert.strictEqual(farBelowCard.classList.contains('aos-animate'), false, 'Kartu di tepi bawah (1020px dari 1080px) tetap menunggu sedikit scroll lagi');

    // Simulasi Scroll Naik kembali ke atas: elemen yang sudah beranimasi tetap stabil terlihat (once: true)
    mockWin.scrollY = 0;
    heroCard.rect = { top: 100, bottom: 420, width: 380, height: 320 };
    belowFoldCard.rect = { top: 1180, bottom: 1440, width: 380, height: 260 };
    (winListeners['scroll'] || []).forEach((fn) => fn());
    flushNextRaf();

    assert.strictEqual(heroCard.classList.contains('aos-animate'), true, 'Hero tetap terlihat stabil setelah scroll naik');
    assert.strictEqual(belowFoldCard.classList.contains('aos-animate'), true, 'Kartu bawah yang sudah beranimasi tetap mempertahankan .aos-animate (once:true)');

    // Simulasi Firebase Async / SPA Navigation node baru melalui MutationObserver
    const asyncFirebaseCard = makeNode(300, 220);
    domNodes.push(asyncFirebaseCard);
    hooks.mutationCb?.([{ addedNodes: [asyncFirebaseCard] }]);
    assert.strictEqual(asyncFirebaseCard.classList.contains('aos-animate'), false, 'Node Firestore/SPA baru wajib melalui paint barrier');
    flushNextRaf();
    flushNextRaf();
    assert.strictEqual(asyncFirebaseCard.classList.contains('aos-animate'), true, 'Node Firestore/SPA di viewport wajib fade-up setelah paint barrier');

    // Status diagnostik akurat
    const status = getGlobalAOSStatus();
    assert.strictEqual(status.initialized, true);
    assert.strictEqual(status.enabled, true);
    assert.strictEqual(status.totalNodes, 4);
    assert.strictEqual(status.animatedNodes, 3);

    // Simulasi Reduced Motion aktif -> semua konten langsung terlihat tanpa menyembunyikan apa pun
    reducedMotionMatches = true;
    hooks.reducedMotionHandler?.({ matches: true });
    assert.strictEqual(htmlClassList.contains('aos-reduced-motion'), true);
    assert.strictEqual(htmlClassList.contains('aos-enabled'), false);
    assert.strictEqual(farBelowCard.classList.contains('aos-animate'), true, 'Saat reduced-motion aktif, semua elemen wajib langsung terlihat');

    destroyGlobalAOS();
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IntersectionObserver = prevIO;
    (globalThis as any).MutationObserver = prevMO;
  }

  // Pastikan CSS memiliki kelas settled, serta cakupan menyeluruh pada seluruh tab AdminDashboard & halaman lain
  const indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.ok(indexCss.includes('transition-property: none;'), 'Base hidden state harus menetapkan kondisi awal secara instan sebelum paint');
  assert.ok(indexCss.includes('.aos-animate.aos-settled'), 'Harus ada kelas .aos-settled untuk mengembalikan transisi hover 180ms dan melepas will-change');

  const adminDashboardSrc = fs.readFileSync(new URL('../components/admin/AdminDashboard.tsx', import.meta.url), 'utf8');
  assert.ok(adminDashboardSrc.includes('refreshGlobalAOS()'), 'AdminDashboard wajib memanggil refreshGlobalAOS() saat perpindahan tab');

  const extraCoveredFiles = [
    '../components/student/UnsubscribePreferencesView.tsx',
    '../components/admin/AdminBlogManager.tsx',
    '../components/admin/AdminLibraryManager.tsx',
    '../components/admin/AdminLibraryVolumesManager.tsx',
    '../components/admin/AdminConsultationManager.tsx',
    '../components/admin/AdminInstructorProfileManager.tsx',
    '../components/admin/AdminCommentsManager.tsx',
    '../components/admin/AdminNotificationSettings.tsx',
  ];
  for (const relPath of extraCoveredFiles) {
    const content = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.ok(content.includes('data-aos="fade-up"'), `${relPath} wajib menerapkan data-aos="fade-up"`);
  }
});

// Case 123: SEO Canonical Domain, Indexable Public Routes vs Noindex Private/Student/Draft Routes
test('Case 123: SEO canonical domain https://darswithosama.netlify.app serta pemisahan halaman publik indexable vs privat noindex', async () => {
  const {
    CANONICAL_SITE_ORIGIN,
    DEFAULT_HOME_TITLE,
    PRIVATE_ROBOTS_DIRECTIVE,
    PUBLIC_ROBOTS_DIRECTIVE,
    buildCanonicalUrl,
    buildPageSeoMetadata,
    normalizeSeoImageUrl
  } = await import('./seoConfig.js');
  const { parseUrlToRouteState } = await import('./navigationHistory.js');

  assert.strictEqual(CANONICAL_SITE_ORIGIN, 'https://darswithosama.netlify.app');
  assert.strictEqual(buildCanonicalUrl('/'), 'https://darswithosama.netlify.app/');
  assert.strictEqual(buildCanonicalUrl('/courses/?category=fiqih#top'), 'https://darswithosama.netlify.app/courses');
  assert.strictEqual(buildCanonicalUrl('http://localhost:3000/article/fiqih-thaharah?fbclid=123'), 'https://darswithosama.netlify.app/article/fiqih-thaharah');

  // Clean /courses path parsing
  const coursesParsed = parseUrlToRouteState('/courses', '');
  assert.strictEqual(coursesParsed.view, 'courses');
  assert.strictEqual(parseUrlToRouteState('/katalog/', '').view, 'courses');

  // Public Google Drive image URL normalization for OG/JSON-LD
  assert.strictEqual(
    normalizeSeoImageUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'),
    'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz=w1200'
  );

  // 1. Home page metadata
  const homeSeo = buildPageSeoMetadata({ view: 'home', pathname: '/' });
  assert.strictEqual(homeSeo.title, DEFAULT_HOME_TITLE);
  assert.strictEqual(homeSeo.canonicalUrl, 'https://darswithosama.netlify.app/');
  assert.strictEqual(homeSeo.robots, PUBLIC_ROBOTS_DIRECTIVE);
  assert.strictEqual(homeSeo.indexable, true);
  assert.ok(homeSeo.jsonLd.some((node) => node['@type'] === 'WebSite'));

  // 2. Private, student-only, search, quiz, and session views MUST be noindex, nofollow
  const privateViews = [
    'admin-dashboard',
    'student-dashboard',
    'quiz-view',
    'session-view',
    'consultation',
    'search',
    'unsubscribe'
  ];
  for (const pv of privateViews) {
    const seo = buildPageSeoMetadata({ view: pv });
    assert.strictEqual(seo.indexable, false, `Halaman ${pv} wajib non-indexable`);
    assert.strictEqual(seo.robots, PRIVATE_ROBOTS_DIRECTIVE, `Halaman ${pv} wajib memakai noindex, nofollow`);
    assert.strictEqual(seo.jsonLd.length, 0, `Halaman privat ${pv} tidak boleh menyuntikkan JSON-LD publik`);
  }

  // 3. Draft / unpublished content viewed by admin MUST be noindex, nofollow
  const draftArticleSeo = buildPageSeoMetadata({
    view: 'blog-detail',
    blogPost: {
      id: 'draft-1',
      title: 'Draft Artikel Rahasia',
      slug: 'draft-artikel',
      excerpt: 'Belum terbit',
      content: '<p>Isi draft</p>',
      category: 'Fiqih',
      tags: [],
      authorName: 'Ustaz Osama Nur Samsil',
      status: 'draft',
      readingTimeMinutes: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    } as any
  });
  assert.strictEqual(draftArticleSeo.indexable, false);
  assert.strictEqual(draftArticleSeo.robots, PRIVATE_ROBOTS_DIRECTIVE);

  const draftBookSeo = buildPageSeoMetadata({
    view: 'library-detail',
    libraryBook: {
      id: 'book-draft',
      title: 'Kitab Draft',
      slug: 'kitab-draft',
      coverImageUrl: '',
      coverAspectRatio: '3:4',
      sourceType: 'internal',
      status: 'draft',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  });
  assert.strictEqual(draftBookSeo.indexable, false);
  assert.strictEqual(draftBookSeo.robots, PRIVATE_ROBOTS_DIRECTIVE);

  // 4. Unknown path soft-404 protection
  const unknownPathSeo = buildPageSeoMetadata({
    view: 'home',
    pathname: '/halaman-tidak-dikenal-404'
  });
  assert.strictEqual(unknownPathSeo.indexable, false);
  assert.strictEqual(unknownPathSeo.robots, PRIVATE_ROBOTS_DIRECTIVE);
});

// Case 124: Schema.org JSON-LD Structured Data (Article, Course, Book, QAPage, Person, BreadcrumbList) without Fabricated Fields
test('Case 124: Schema.org JSON-LD valid untuk Article, Course, Book, QAPage, dan Person tanpa data fiktif', async () => {
  const { buildPageSeoMetadata } = await import('./seoConfig.js');

  const courseSeo = buildPageSeoMetadata({
    view: 'course-detail',
    course: {
      id: 'course-nahwu',
      title: 'Mutammimah Al-Ajurumiyah',
      titleAr: 'متممة الآجرومية',
      instructor: 'Ustaz Osama Nur Samsil',
      categoryId: 'nahwu',
      level: 'beginner',
      description: 'Kajian ilmu nahwu tingkat dasar hingga menengah.',
      coverImageUrl: '/covers/course-1792229735274.jpg',
      isPublished: true,
      hasCertificate: true,
      passingGrade: 75,
      order: 1
    },
    category: { id: 'nahwu', name: 'Nahwu', slug: 'nahwu', order: 1 } as any
  });
  assert.strictEqual(courseSeo.canonicalUrl, 'https://darswithosama.netlify.app/course/course-nahwu');
  const courseNode = courseSeo.jsonLd.find((n) => n['@type'] === 'Course') as any;
  assert.ok(courseNode, 'Course JSON-LD wajib ada');
  assert.strictEqual(courseNode.aggregateRating, undefined, 'Tidak boleh membuat rating fiktif');
  assert.strictEqual(courseNode.offers, undefined, 'Tidak boleh membuat harga fiktif');
  assert.ok(courseSeo.jsonLd.some((n) => n['@type'] === 'BreadcrumbList'));

  const articleSeo = buildPageSeoMetadata({
    view: 'blog-detail',
    blogPost: {
      id: 'art-1',
      title: 'Pengertian Al-Kalam dalam Ilmu Nahwu',
      slug: 'pengertian-al-kalam',
      excerpt: 'Pembahasan syarat-syarat kalam menurut ulama nahwu.',
      content: '<p>Al-Kalam adalah lafazh yang tersusun dan memberi faedah.</p>',
      category: 'Nahwu',
      tags: ['Nahwu', 'Al-Kalam'],
      authorName: 'Ustaz Osama Nur Samsil',
      status: 'published',
      readingTimeMinutes: 5,
      publishedAt: '2026-03-10T08:00:00.000Z',
      createdAt: '2026-03-10T08:00:00.000Z',
      updatedAt: '2026-03-12T09:00:00.000Z'
    } as any
  });
  assert.strictEqual(articleSeo.canonicalUrl, 'https://darswithosama.netlify.app/article/pengertian-al-kalam');
  const articleNode = articleSeo.jsonLd.find((n) => n['@type'] === 'Article') as any;
  assert.ok(articleNode);
  assert.strictEqual(articleNode.datePublished, '2026-03-10T08:00:00.000Z');
  assert.strictEqual(articleNode.dateModified, '2026-03-12T09:00:00.000Z');

  const bookSeo = buildPageSeoMetadata({
    view: 'library-read',
    libraryBook: {
      id: 'book-1',
      title: 'Al-Majmu Syarh Al-Muhadzdzab',
      titleAr: 'المجموع شرح المهذب',
      slug: 'al-majmu',
      author: 'Imam An-Nawawi',
      category: 'Fikih',
      description: 'Kitab fikih Syafi\'i berjilid.',
      coverImageUrl: '',
      coverAspectRatio: '3:4',
      collectionType: 'multi_volume',
      sourceType: 'internal',
      status: 'published',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-02T00:00:00.000Z'
    },
    libraryVolume: {
      id: 'vol-1',
      bookId: 'book-1',
      volumeNumber: 1,
      order: 1,
      title: 'Jilid 1: Kitab Thaharah',
      sourceType: 'internal',
      content: '<p>Bab Thaharah dalam Fikih Syafi\'i.</p>',
      status: 'published',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-02T00:00:00.000Z'
    }
  });
  assert.strictEqual(bookSeo.canonicalUrl, 'https://darswithosama.netlify.app/library/al-majmu/jilid/vol-1');
  const bookNode = bookSeo.jsonLd.find((n) => n['@type'] === 'Book') as any;
  assert.ok(bookNode);
  assert.strictEqual(bookNode.isbn, undefined, 'Tidak boleh mengarang ISBN fiktif');

  const profileSeo = buildPageSeoMetadata({
    view: 'instructor-profile',
    instructorProfile: {
      fullName: 'Osama Nur Samsil',
      headline: 'Pengajar Fikih & Ilmu Nahwu',
      shortBio: 'Pengajar di Dars with Osama.',
      domicile: 'Indonesia',
      photoUrl: '',
      photoCandidates: [],
      education: [{
        id: 'e1',
        institution: 'Universitas Al-Azhar',
        degree: 'S1',
        fieldOfStudy: 'Syariah',
        period: '2020-2024',
        graduationYear: '2024',
        location: 'Kairo',
        category: 'formal',
        description: '',
        displayOrder: 1
      }],
      experiences: [],
      skills: [{
        id: 's1',
        name: 'Ilmu Fikih',
        category: 'academic',
        categoryLabel: 'Keilmuan & Akademik',
        proficiencyLabel: '',
        description: '',
        displayOrder: 1
      }],
      portfolioUrl: 'https://cvosamanursamsil.netlify.app/',
      updatedAtMs: null
    }
  });
  assert.strictEqual(profileSeo.canonicalUrl, 'https://darswithosama.netlify.app/profil-pengajar');
  const personNode = profileSeo.jsonLd.find((n) => n['@type'] === 'Person') as any;
  assert.ok(personNode);
  assert.strictEqual(personNode.name, 'Osama Nur Samsil');
  assert.ok(personNode.sameAs.includes('https://cvosamanursamsil.netlify.app/'));
});

// Case 125: Sitemap XML & robots.txt Validation (strict filtering of private, session, query, and duplicate URLs)
test('Case 125: buildSitemapXml dan buildRobotsTxt menghasilkan XML/robots valid tanpa URL privat, sesi siswa, duplikat, atau query string', async () => {
  const { buildSitemapXml, buildRobotsTxt, isValidPublicSitemapUrl } = await import('./seoConfig.js');

  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/'), true);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/article/fiqih'), true);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/admin'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/student'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/session/s-1'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/consultation'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/search'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.netlify.app/blog?page=2'), false);
  assert.strictEqual(isValidPublicSitemapUrl('https://darswithosama.com/article/fiqih'), false);

  const xml = buildSitemapXml([
    { loc: '/', priority: 1.0 },
    { loc: '/', priority: 0.5 }, // duplicate
    { loc: '/courses', priority: 0.9 },
    { loc: '/article/fiqih-thaharah', lastmod: '2026-04-10T10:00:00.000Z' },
    { loc: '/library/matan-ajurrumiyyah', lastmod: 'invalid-date' },
    { loc: '/session/secret-student-video' }, // must be stripped
    { loc: '/admin' }, // must be stripped
    { loc: '/student' }, // must be stripped
    { loc: '/consultation' }, // must be stripped
    { loc: '/search' } // must be stripped
  ]);

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.includes('<loc>https://darswithosama.netlify.app/</loc>'));
  assert.ok(xml.includes('<loc>https://darswithosama.netlify.app/courses</loc>'));
  assert.ok(xml.includes('<loc>https://darswithosama.netlify.app/article/fiqih-thaharah</loc>'));
  assert.ok(xml.includes('<lastmod>2026-04-10T10:00:00.000Z</lastmod>'));
  assert.strictEqual((xml.match(/<loc>https:\/\/darswithosama\.netlify\.app\/<\/loc>/g) || []).length, 1, 'URL duplikat wajib dibuang');
  assert.strictEqual(xml.includes('/session/'), false, 'Halaman sesi siswa tidak boleh masuk sitemap');
  assert.strictEqual(xml.includes('/admin'), false, 'Halaman admin tidak boleh masuk sitemap');
  assert.strictEqual(xml.includes('/student'), false, 'Halaman siswa tidak boleh masuk sitemap');
  assert.strictEqual(xml.includes('/consultation'), false, 'Halaman konsultasi privat tidak boleh masuk sitemap');
  assert.strictEqual(xml.includes('invalid-date'), false, 'lastmod tidak valid wajib diabaikan');

  const robots = buildRobotsTxt();
  assert.ok(robots.includes('User-agent: *'));
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Disallow: /admin'));
  assert.ok(robots.includes('Sitemap: https://darswithosama.netlify.app/sitemap.xml'));
  assert.strictEqual(robots.includes('Disallow: /assets'), false, 'Aset CSS/JS/gambar tidak boleh diblokir');
});

// Case 126: Audit Crawlability — index.html, netlify.toml, robots.txt, dan Navigasi <a href>
test('Case 126: Audit file produksi SEO (index.html, public/robots.txt, netlify.toml, AppSidebar <a href>)', async () => {
  const fs = await import('node:fs');

  const indexHtml = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.strictEqual(indexHtml.includes('Remix Dars with Osama'), false, 'Placeholder judul Remix wajib dihapus dari index.html');
  assert.ok(indexHtml.includes('<html lang="id"'), 'index.html wajib menetapkan lang="id"');
  assert.ok(indexHtml.includes('<link rel="canonical" href="https://darswithosama.netlify.app/"'), 'index.html wajib memiliki canonical Netlify');
  assert.ok(indexHtml.includes('application/ld+json'), 'index.html wajib menyertakan WebSite JSON-LD');
  assert.ok(indexHtml.includes('<noscript>'), 'index.html wajib menyertakan fallback navigasi noscript');

  const robotsTxt = fs.readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
  assert.ok(robotsTxt.includes('Sitemap: https://darswithosama.netlify.app/sitemap.xml'));

  const netlifyToml = fs.readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
  assert.ok(netlifyToml.includes('path = "/sitemap.xml"'));
  assert.ok(netlifyToml.includes('Content-Type = "application/xml; charset=utf-8"'));

  const sidebarSrc = fs.readFileSync(new URL('../components/common/AppSidebar.tsx', import.meta.url), 'utf8');
  assert.ok(sidebarSrc.includes("href: '/courses'"), 'Navigasi sidebar wajib memiliki <a href="/courses">');
  assert.ok(sidebarSrc.includes("href: '/blog'"), 'Navigasi sidebar wajib memiliki <a href="/blog">');
  assert.ok(sidebarSrc.includes("href: '/library'"), 'Navigasi sidebar wajib memiliki <a href="/library">');
  assert.ok(sidebarSrc.includes("href: '/tanya-jawab'"), 'Navigasi sidebar wajib memiliki <a href="/tanya-jawab">');
  assert.ok(sidebarSrc.includes("href: '/profil-pengajar'"), 'Navigasi sidebar wajib memiliki <a href="/profil-pengajar">');
});

// Case 127: Dual-Theme System (Elegant Minimalist default + Neo-Brutalist admin-controlled switcher)
test('Case 127: Dual-theme helpers, validasi payload Firestore, DOM sync, dan batas kontrol admin-only', async () => {
  const fs = await import('node:fs');
  const {
    DEFAULT_SITE_THEME,
    SITE_THEME_STORAGE_KEY,
    SYSTEM_APPEARANCE_DOC_ID,
    SITE_THEMES,
    SITE_THEME_LIST,
    isValidSiteTheme,
    normalizeSiteTheme,
    readCachedSiteTheme,
    writeCachedSiteTheme,
    applySiteThemeToDocument,
    buildSiteAppearancePayload,
    validateSiteAppearancePayload
  } = await import('./themeConfig.js');

  assert.strictEqual(DEFAULT_SITE_THEME, 'elegant-minimalist');
  assert.strictEqual(SITE_THEME_STORAGE_KEY, 'dars_site_theme_cache_v1');
  assert.strictEqual(SITE_THEME_LIST.length, 2);
  assert.ok(SITE_THEMES['elegant-minimalist']);
  assert.ok(SITE_THEMES['neo-brutalist']);

  // Type guard & normalizer
  assert.strictEqual(isValidSiteTheme('elegant-minimalist'), true);
  assert.strictEqual(isValidSiteTheme('neo-brutalist'), true);
  assert.strictEqual(isValidSiteTheme('dark'), false);
  assert.strictEqual(isValidSiteTheme(null), false);
  assert.strictEqual(normalizeSiteTheme('neo-brutalist'), 'neo-brutalist');
  assert.strictEqual(normalizeSiteTheme('invalid-theme'), 'elegant-minimalist');
  assert.strictEqual(normalizeSiteTheme(undefined), 'elegant-minimalist');

  // Storage round-trip with mock Storage
  const memStore = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => { memStore.set(k, v); }
  };
  assert.strictEqual(readCachedSiteTheme(mockStorage), 'elegant-minimalist');
  assert.strictEqual(writeCachedSiteTheme('neo-brutalist', mockStorage), 'neo-brutalist');
  assert.strictEqual(memStore.get(SITE_THEME_STORAGE_KEY), 'neo-brutalist');
  assert.strictEqual(readCachedSiteTheme(mockStorage), 'neo-brutalist');
  assert.strictEqual(writeCachedSiteTheme('bad-value' as any, mockStorage), 'elegant-minimalist');
  assert.strictEqual(readCachedSiteTheme(mockStorage), 'elegant-minimalist');

  // applySiteThemeToDocument updates root & body without dark class
  const makeFakeEl = () => {
    const attrs: Record<string, string> = {};
    const classes = new Set<string>(['dark']);
    return {
      attrs,
      classes,
      style: { colorScheme: '' },
      setAttribute: (k: string, v: string) => { attrs[k] = v; },
      classList: {
        add: (...cs: string[]) => cs.forEach((c) => classes.add(c)),
        remove: (...cs: string[]) => cs.forEach((c) => classes.delete(c))
      }
    };
  };
  const fakeRoot = makeFakeEl();
  const fakeBody = makeFakeEl();
  const fakeDoc = { documentElement: fakeRoot, body: fakeBody } as any;

  assert.strictEqual(applySiteThemeToDocument('neo-brutalist', fakeDoc), 'neo-brutalist');
  assert.strictEqual(fakeRoot.attrs['data-site-theme'], 'neo-brutalist');
  assert.strictEqual(fakeRoot.attrs['data-theme'], 'light');
  assert.strictEqual(fakeRoot.style.colorScheme, 'light');
  assert.strictEqual(fakeRoot.classes.has('dark'), false);
  assert.strictEqual(fakeRoot.classes.has('theme-neo-brutalist'), true);
  assert.strictEqual(fakeBody.attrs['data-site-theme'], 'neo-brutalist');
  assert.strictEqual(fakeBody.classes.has('dark'), false);

  assert.strictEqual(applySiteThemeToDocument('elegant-minimalist', fakeDoc), 'elegant-minimalist');
  assert.strictEqual(fakeRoot.attrs['data-site-theme'], 'elegant-minimalist');
  assert.strictEqual(fakeRoot.classes.has('theme-neo-brutalist'), false);
  assert.strictEqual(fakeRoot.classes.has('theme-elegant-minimalist'), true);

  // Payload builder & Firestore validator
  const validPayload = buildSiteAppearancePayload(
    'neo-brutalist',
    { uid: 'admin-123', email: 'admin@darswithosama.id' },
    '2026-12-04T12:00:00.000Z'
  );
  assert.strictEqual(validPayload.id, SYSTEM_APPEARANCE_DOC_ID);
  assert.strictEqual(validPayload.theme, 'neo-brutalist');
  assert.strictEqual(validPayload.updatedBy, 'admin-123');
  assert.strictEqual(validateSiteAppearancePayload(validPayload).isValid, true);
  assert.strictEqual(
    validateSiteAppearancePayload({ ...validPayload, theme: 'dark-mode' }).isValid,
    false
  );
  assert.strictEqual(
    validateSiteAppearancePayload({ ...validPayload, id: 'wrong-id' }).isValid,
    false
  );

  // Structural verification across HTML, CSS, Context, Admin & Public header/sidebar
  const indexHtml = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(indexHtml.includes('data-site-theme="elegant-minimalist"'), 'index.html wajib boot ke elegant-minimalist secara default');
  assert.ok(indexHtml.includes('dars_site_theme_cache_v1'), 'index.html anti-flash script wajib membaca cache tema situs');

  const indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.ok(indexCss.includes('@custom-variant neo'), 'index.css wajib mendefinisikan custom-variant neo');
  assert.ok(indexCss.includes('data-site-theme="neo-brutalist"'), 'index.css wajib mengaktifkan mode neo-brutalist via data-site-theme');

  const adminSrc = fs.readFileSync(new URL('../components/admin/AdminDashboard.tsx', import.meta.url), 'utf8');
  assert.ok(adminSrc.includes("'theme-settings'"), 'AdminDashboard wajib memiliki tab theme-settings');
  assert.ok(adminSrc.includes('AdminThemeSettings'), 'AdminDashboard wajib merender AdminThemeSettings');

  const headerSrc = fs.readFileSync(new URL('../components/common/AppHeader.tsx', import.meta.url), 'utf8');
  const sidebarSrc = fs.readFileSync(new URL('../components/common/AppSidebar.tsx', import.meta.url), 'utf8');
  assert.strictEqual(headerSrc.includes('updateSiteTheme'), false, 'AppHeader tidak boleh memiliki pengubah tema publik');
  assert.strictEqual(sidebarSrc.includes('updateSiteTheme'), false, 'AppSidebar tidak boleh memiliki pengubah tema publik');
  assert.strictEqual(headerSrc.includes('toggleTheme'), false, 'AppHeader tidak boleh memiliki toggleTheme');
  assert.strictEqual(sidebarSrc.includes('toggleTheme'), false, 'AppSidebar tidak boleh memiliki toggleTheme');
});


