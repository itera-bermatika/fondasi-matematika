# Audit Tutor AI — 14 Desember 2026

Lingkup: bilangan.html, tutor.js, tutor.css, konfigurasi MathJax, kode Worker yang diberikan pengguna, dan tiga pertanyaan sintetis melalui Edge. Tidak ada kunci API atau percakapan mahasiswa yang digunakan/disimpan. Tidak ada perubahan pada frontend atau Worker selama audit. Checkout diselaraskan ke origin/main a2a64c0 sebelum pemeriksaan.

## Bukti uji langsung

Sesi Edge baru, tiga giliran berurutan pada endpoint produksi melalui antarmuka halaman:

| Kasus | Waktu perkiraan sampai balon jawaban muncul |
| --- | ---: |
| Mengapa -5 lebih kecil daripada -2? | 3,851 detik |
| Koreksi 2 - (-3) = -1 dan arah gerak yang salah | 3,497 detik |
| Meminta contoh sederhana setelah bingung dengan istilah | 5,046 detik |

Ini tiga sampel satu percakapan, bukan median populasi, persentil performa, atau perbandingan konfigurasi model. Waktu memakai jam proses pengujian sebelum klik Kirim hingga isi balon tersedia, sehingga mengandung overhead interaksi browser. Tidak memisahkan waktu jaringan, Worker, Gemini, dan penyelesaian render MathJax. Pemeriksaan sesudahnya menemukan 26 container MathJax pada chat, tanpa data-mjx-error atau container MathJax bersarang.

Tutor membetulkan ide bergerak ke kiri pada pengurangan bilangan negatif; setelah diminta menyederhanakan, tutor memakai contoh menghapus utang dan berjalan ke kanan. Balasan pertama masih diawali definisi formal dengan variabel a dan b, meskipun pertanyaan mahasiswa memakai dua bilangan konkret.

Uji terminal awal ditolak Cloudflare (HTTP 403, kode 1010) sebelum jawaban aplikasi, sehingga waktunya tidak dipakai sebagai ukuran performa tutor. Uji kemudian dilakukan melalui browser biasa tanpa mengubah proteksi Cloudflare.

## Temuan dan prioritas

1. **Tinggi — sesuaikan pedagogi dengan fondasi yang belum kuat.** Prompt Worker menekankan definisi formal, aksioma, kuantor, syarat perlu/cukup dan pembuktian; itu terlalu luas untuk Bilangan. Mulai dari contoh bilangan dan gambar mental garis bilangan, baru simbol jika diperlukan. Jika mahasiswa tetap bingung, berikan penjelasan singkat beserta contoh terselesaikan sebelum satu pertanyaan kecil; larangan mutlak jawaban akhir dapat menciptakan lingkaran pertanyaan.
2. **Tinggi — pengaturan thinking tidak mengikuti panduan model.** Kode Worker menggunakan gemini-3.5-flash dengan thinkingBudget: 0. Panduan resmi menyarankan thinkingLevel, dan tidak lagi mendukung parameter budget numerik pada seluruh model Gemini 3. Mulai evaluasi dengan LOW untuk bab dasar, bandingkan MINIMAL hanya jika akurasi tetap terjaga. Tiga sampel produksi berhasil, jadi audit tidak menyimpulkan layanan sedang gagal atau membuktikan konfigurasi produksi identik dengan salinan kode.
3. **Tinggi — batas waktu tunggu dan reset.** Fetch browser maupun fetch Gemini di Worker tidak mempunyai deadline. AbortController browser hanya dibatalkan saat reset. Tambahkan timeout Worker di bawah timeout browser, pesan coba ulang, dan identitas permintaan. Catch/finally permintaan lama saat reset tidak boleh membatalkan keadaan permintaan baru.
4. **Tinggi — jangan pulihkan JSON matematika yang terpotong sebagai jawaban sah.** Fallback parseTutorResponse dapat menampilkan klaim atau TeX yang belum lengkap. Periksa finishReason dan validasi mode/reply secara ketat; hasil terpotong atau tidak sah harus menghasilkan pesan kegagalan yang dapat dicoba ulang, bukan penjelasan parsial.
5. **Sedang — batasi panjang konteks, bukan hanya jumlah giliran.** Browser mengirim 12 entri terakhir, tetapi tiap entri tak dibatasi dan session history tumbuh terus. Worker membatasi pesan baru namun tidak teks tiap entri history. Batasi panjang per entri, total konteks, dan riwayat tersimpan; validasi hasil JSON sessionStorage sebelum restore. Pertahankan pasangan user/model agar konteks tidak putus.
6. **Sedang — prewarm belum memanaskan Gemini.** OPTIONS hanya menjalankan cabang CORS lalu berhenti; tidak menghubungi model. Tambahkan cache preflight yang sesuai pada Worker dan ukur dampaknya; jangan menganggap OPTIONS akan mengurangi waktu generasi jawaban.
7. **Sedang — tampilkan status menunggu yang faktual.** Pesan “Memverifikasi ketepatan notasi” dan tahap berikutnya hanya dipicu timer, tidak dilaporkan Worker. Ganti dengan status menunggu dan durasi; hindari memberi kesan verifikasi matematika terpisah sudah dilakukan.
8. **Sedang — satu pengelola render MathJax.** tutor.js memanggil typesetPromise sementara equations.js mengamati perubahan seluruh body dan juga memproses TeX chat. Pada sampel tidak ditemukan kesalahan render; namun ada pekerjaan ganda dan risiko dua antrean menyentuh elemen sama. Tetapkan satu pengelola untuk area tutor dan antrekan hanya balon yang baru.
9. **Sedang — Cek Langkah belum menerima langkah dari halaman.** Tombol mengirim permintaan generik; Worker hanya menerima judul, ringkasan bab, history, dan pesan. Ia tidak otomatis mengetahui jawaban latihan atau posisi penggeser. Minta mahasiswa menuliskan soal/langkah yang ingin dicek atau sediakan pemilihan soal yang jelas.

## Pengukuran yang disarankan sesudah perbaikan

Catat durasi total Worker dan durasi permintaan Gemini secara terpisah (misalnya Server-Timing), token input/output, model yang digunakan, finishReason, dan kode kegagalan tanpa merekam isi percakapan. Uji kumpulan pertanyaan dasar dan miskonsepsi yang sama, beberapa pengulangan dengan/ tanpa history, lalu bandingkan kualitas dan median/persentil waktunya. Jangan mengklaim peningkatan sebelum pengukuran berpasangan selesai.

Streaming dapat dipertimbangkan kemudian, tetapi JSON terstruktur saat ini harus selesai dihasilkan sebelum dapat diurai. Untuk baseline sekitar beberapa detik ini, konfigurasi thinking, prompt, deadline, dan render lebih layak diperbaiki dahulu. Menurunkan maxOutputTokens secara agresif bukan jaminan lebih cepat dan bisa memotong rumus/JSON.

Referensi resmi: https://docs.cloud.google.com/gemini/platform/models/guides/gemini-3-5-flash?hl=en
