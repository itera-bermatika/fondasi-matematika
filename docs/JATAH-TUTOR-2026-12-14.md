# Jatah tutor tanpa login — 14 Desember 2026

Pilihan pengelola: 50 pertanyaan per hari per browser/perangkat, digabung untuk Fondasi Matematika dan kedua jilid Struktur Aljabar. Reset harian pukul 00.00 WIB. Ini bukan identitas mahasiswa terverifikasi: browser/perangkat lain atau penghapusan pengenal penyimpanan dapat dianggap pengguna baru. Batas ini membantu pemerataan penggunaan normal, bukan pengganti autentikasi atau perlindungan terhadap pelaku yang sengaja mengganti identitas.

ID acak UUID v4 disimpan pada localStorage dengan kunci itera-tutor-browser-id, sama pada ketiga bacaan di origin GitHub Pages. Server menyimpan hanya SHA-256 ID, tanggal WIB, jumlah pemakaian dan waktu kirim terakhir di D1 TUTOR_USAGE (itera-tutor-usage). Tidak menyimpan NIM, IP, pesan atau jawaban dalam tabel penghitung. Data lebih tua dari tujuh hari dibersihkan saat klaim berikutnya.

Klaim jatah dilakukan dengan satu INSERT/UPSERT bersyarat yang atomik. Tab paralel tidak dapat melewati batas melalui race. Ada jeda 15 detik antar pengiriman untuk browser yang sama; membuka panel memeriksa jatah tanpa Gemini. Satu pertanyaan yang berhasil mengurangi satu jatah, termasuk jika memakai model cadangan. Kegagalan layanan mengembalikan jatah; jeda pengiriman tetap berlaku. Reset percakapan dan muat ulang tidak mengembalikan jatah. Jatah yang tersedia bukan jaminan ketersediaan Gemini; batas proyek bersama tetap berlaku.

Endpoint POST action usage memerlukan clientId dan tidak mengirim pertanyaan ke Gemini. Semua permintaan pertanyaan perlu clientId sah; client lama diminta memuat ulang. Penyimpanan yang tidak tersedia menutup akses pemanggilan Gemini sementara, agar batas tidak dilewati. Sisa jatah ditampilkan pada tutor dan diperbarui bersama lewat localStorage antar tab. Server selalu menjadi acuan meski tampilan cache dimodifikasi.

Binding: TUTOR_USAGE ke D1 465f10e1-6ca2-48c3-bb79-b61c16438d6f; skema workers/tutor-usage.sql. Batas default 50; TUTOR_DAILY_LIMIT opsional bilangan 1–200. D1 memakai paket gratis yang sudah tersedia, tanpa mengaktifkan billing. Kuota D1 dan Gemini tetap berlaku.

Validasi: 31 tes client/Worker/SQLite: permintaan ke-51 ditolak, browser berbeda terpisah, tengah malam WIB, tab paralel, pengembalian jatah gagal, cadangan satu jatah, status tanpa API, tanpa penyimpanan ditolak, dan pembersihan data lama. Pemeriksaan navigasi, cakupan dan manifest frontend tetap dijalankan sebelum publikasi.

Publikasi terverifikasi: Worker 822bc660 aktif dengan binding D1; 50/50 menjadi 49/50 setelah satu jawaban di Grup Bab 3. Reset percakapan tidak mengubah 49/50. Perpindahan ke Ring Bab 1 dan Fondasi Bilangan menampilkan 49/50 yang sama. Tampilan 320px diperiksa. GitHub Pages dan seluruh pemeriksaan CI berhasil.
