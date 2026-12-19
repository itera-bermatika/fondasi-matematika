# Cloudflare Worker — Tutor Fondasi

Sumber produksi: `tutor-worker.mjs`. Worker bersifat standalone agar dapat dipasang lewat editor Cloudflare; tidak ada kunci API dalam repositori.

- Secret wajib: `GEMINI_API_KEY` (pertahankan secret yang sudah ada).
- Variable opsional: `GEMINI_MODEL`, default `gemini-3.5-flash-lite` untuk Bilangan dan Garis Bilangan, `gemini-3.6-flash` untuk bahasan lain. Cadangan default `gemini-3.5-flash-lite`. Nama lama utama telah diganti dengan versi eksplisit; model aktual tercatat pada header `X-Tutor-Model`.
- Variable opsional: `GEMINI_THINKING_LEVEL` (`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`). Jika tidak diatur, Bilangan dan Garis Bilangan memakai MINIMAL; bahasan lain termasuk Pangkat dan Akar memakai LOW. Override ini mengesampingkan pemilihan per bahasan.
- Profil aktif: `foundation` untuk Fondasi Matematika `group` untuk Struktur Aljabar I, dan `ring` untuk Struktur Aljabar II. Client mengirim `profile: "foundation"`; client lama tanpa field ini tetap didukung. Profil tidak dikenal ditolak agar tidak diam-diam memakai pendekatan yang salah.
- Profil `group` menghubungkan contoh, definisi, contoh penyangkal dan bukti terpandu. Ketelitian mencakup kuantor, hipotesis, operasi, domain/kodomain, normalitas dan well-definedness. Bantuan tetap adaptif bila mahasiswa bingung; tidak menuntut formalitas sebelum maknanya dipahami.

## Pemeliharaan

Jalankan `node --test tests/tutor.test.cjs tests/tutor-worker.test.mjs` dari akar repositori. CI memeriksa kode ini, tetapi publikasi GitHub Pages tidak otomatis menerbitkan Cloudflare Worker.

Untuk publikasi Worker melalui dashboard: buka layanan `tutor-fondasi-matematika`, ganti seluruh worker.js dengan isi tutor-worker.mjs, periksa No Problems/preview, lalu Deploy. Pertahankan secret dan variable yang sudah ada. Uji dari halaman website yang diizinkan; kunjungan langsung GET ke URL Worker memang bukan endpoint percakapan.

Versi yang aktif setelah penambahan profil Grup 14 Desember 2026: `822bc660` (Cloudflare). Salinan editor sudah diverifikasi melalui clipboard terhadap sumber yang diuji. Tidak ada perubahan pada secret.

## Kontrak dan batas

POST JSON berisi message (maksimal 2.000 karakter), chapterTitle, chapterContext, profile, dan history. Riwayat dipertahankan sebagai maksimal empat pasangan user/model, total maksimal 12.000 karakter; entri yang rusak atau terlalu panjang tidak dikirim. Client membatasi pesan biasa ke 1.900 karakter untuk menyediakan ruang label fokus.

Balasan sukses: mode dan reply. Jawaban harus mempunyai finishReason STOP dan JSON sah. Jawaban terpotong, terblokir, kosong atau tidak sesuai format tidak dipulihkan sebagai klaim matematika. Tidak ada pengulangan otomatis pada model yang sama. Jika model utama menolak dengan 429, tersedia satu perpindahan terbatas ke model cadangan dengan prompt, riwayat dan deadline yang sama.

Deadline Worker 25 detik, browser 30 detik. Header Server-Timing membedakan durasi Gemini dan total Worker; tidak menyimpan isi percakapan. Response tidak di-cache; hanya preflight CORS yang dapat di-cache. Pengujian terminal pada audit ditolak lapisan Cloudflare, sedangkan pengujian browser Edge berhasil.

Untuk Bilangan, prompt menyertakan contoh jawaban berformat JSON dan rumus $...$ agar tutor ringan tetap konsisten menulis notasi. Varian ringan dipilih setelah uji konsep dan koreksi langkah; Pangkat/Akar tetap memakai Flash dengan penalaran LOW.

Profil ring mengikuti konvensi gelanggang umum tanpa kewajiban satuan dan homomorfisme umum tanpa kewajiban unital. Penguatan mencakup ideal dua sisi, kuosien bebas wakil, pembagi nol, syarat koefisien polinomial, ketaktereduksian, derajat ekstensi dan lapangan hingga. Fakta akar fondasi hanya diterapkan pada profil foundation.

## Pemulihan kuota — 14 Desember 2026

Jika pemilihan model menggunakan default, 429 pada Flash memicu satu percobaan Flash Lite. Bilangan yang sudah memakai Lite tidak diulang. Error input, jawaban terpotong, dan kegagalan selain 429 tidak memicu perpindahan. Semua percobaan berbagi deadline 25 detik; jumlah maksimal dua panggilan. Header X-Tutor-Model menunjukkan model yang benar-benar menjawab.

GEMINI_FALLBACK_MODEL opsional memilih cadangan lain; nilai none menonaktifkan perpindahan. Jika GEMINI_MODEL ditentukan secara eksplisit, cadangan default tidak dipakai kecuali GEMINI_FALLBACK_MODEL juga ditentukan. Keterangan batas harian dan RetryInfo dipakai untuk pesan yang lebih sesuai, tanpa menampilkan detail proyek/provider.

AI Studio proyek Bacaan Interaktif menampilkan Free tier, Flash 20 RPD (puncak 23/20), Lite 500 RPD (puncak 22/500) pada rentang 28 hari saat diperiksa. Ini adalah snapshot akun, bukan janji kuota permanen. Panduan resmi: https://ai.google.dev/gemini-api/docs/rate-limits. Kuota berlaku per proyek dan per model; mengganti API key dalam proyek sama tidak menambah kuota.

24 tes client/Worker lulus. Uji situs publik Grup Bab 3 berhasil memakai gemini-3.5-flash-lite: Makna Definisi 1561 ms, koreksi bilangan ganjil sebagai subgrup 3028 ms. Secret, billing, profil pedagogi dan frontend tidak diubah.

## Jatah tanpa login

Binding D1 wajib TUTOR_USAGE dengan skema tutor-usage.sql. Batas default 50 pertanyaan berhasil per hari WIB per pengenal browser anonim, bersama untuk tiga profil; jeda kirim 15 detik. TUTOR_DAILY_LIMIT opsional 1–200. Simpan hanya digest ID, tanggal, jumlah dan waktu pengiriman; data lama dibersihkan setelah tujuh hari. Kegagalan layanan dikembalikan ke jatah. Endpoint action usage memeriksa sisa tanpa memanggil Gemini. Tanpa D1 atau clientId yang sah, Gemini tidak dipanggil. Ini batas anonim per browser, dapat dilewati dengan mengganti pengenal/perangkat; identitas mahasiswa yang kuat memerlukan login. Lihat docs/JATAH-TUTOR-2026-12-14.md.

## Perbaikan timeout — aktif pada f46594a3

Kode kini mendukung satu cadangan jika model utama melewati 8 detik atau gagal dengan 429/500/502/503/504/gangguan jaringan. Total deadline tetap 25 detik. GEMINI_PRIMARY_TIMEOUT_MS opsional mengatur anggaran utama. X-Tutor-Fallback menandai alasan perpindahan; profil dan isi permintaan dipertahankan. Semua 33 tes lulus. Worker produksi f46594a3 sudah aktif. Uji browser publik berhasil untuk Grup Bab 3 (9753 ms) dan Gelanggang Bab 1 (9021 ms), satu jatah per jawaban; lihat docs/PERBAIKAN-TIMEOUT-TUTOR.md.

## Penentuan model aktif — 4fc54fb8

Bilangan dan Garis Bilangan langsung memakai gemini-3.5-flash-lite (MINIMAL). Bahasan Fondasi lain, Grup, dan Gelanggang memakai gemini-3.6-flash (LOW), dengan satu cadangan gemini-3.5-flash-lite. Anggaran utama tetap 8000 ms dan deadline keseluruhan 25000 ms; jatah tetap 50 per hari WIB. Tidak ada perubahan profil pedagogi atau secret.

Pasangan ini ditentukan dalam kode default agar Bilangan tetap ringan. Tidak perlu menetapkan GEMINI_MODEL secara global. Jika memilih override global, tetapkan GEMINI_FALLBACK_MODEL secara eksplisit juga; GEMINI_MODEL global akan berlaku untuk Bilangan. Nilai none menonaktifkan cadangan. Mengganti nama tidak menjamin gangguan kapasitas model utama hilang.
