# Perbaikan batas waktu Tutor Grup dan Gelanggang

Status: kode dan pengujian siap; belum diterapkan ke Worker produksi karena dashboard Cloudflare meminta login ulang. Publikasi GitHub Pages tidak menerbitkan Worker Cloudflare secara otomatis. Jangan menganggap perbaikan aktif sebelum versi Worker dan uji kedua bacaan diverifikasi.

Diagnosis pada situs publik: Makna Definisi Grup Bab 3 dan Ring Bab 1 berakhir dengan pesan batas waktu, sementara Petunjuk Konsep Fondasi Bilangan berhasil dalam 891 ms melalui gemini-3.5-flash-lite. Penghitung jatah dan antarmuka keduanya sudah termuat. Fallback lama hanya menangani 429 dan tidak pernah dicoba ketika model Flash menunggu sampai deadline global 25 detik.

Perubahan: percobaan model utama mempunyai anggaran 8 detik jika ada model cadangan yang berbeda. GEMINI_PRIMARY_TIMEOUT_MS opsional dapat mengubahnya, maksimum 20000 ms. Satu cadangan dicoba jika model utama terlalu lama, mengalami kesalahan jaringan, atau mengembalikan 429/500/502/503/504. AbortController tiap percobaan mengikuti deadline global yang sama: total tetap 25 detik, tanpa loop dan tanpa mengulang model sama. Jika tidak ada cadangan yang diizinkan, model utama tetap mendapat seluruh deadline. Override model eksplisit tetap dihormati.

Profil foundation/group/ring, konteks bab, riwayat dan batas keluaran sama pada kedua percobaan. Respons sukses mengurangi satu jatah D1 walaupun memakai dua model. Semua percobaan gagal mengembalikan jatah. X-Tutor-Model mencatat model yang menjawab; X-Tutor-Fallback mencatat primary_timeout, primary_quota, atau primary_unavailable. Jangan mengirim detail penyedia atau secret ke pengguna.

Validasi: 33 tes client, Worker, dan SQLite lulus. Kasus baru mencakup primary macet pada profil group/ring, pembatalan percobaan pertama, identitas payload, gangguan 500/502/503/504, deadline total saat cadangan juga macet, dan pengembalian jatah. Error input dan balasan matematis terpotong tetap tidak dipulihkan sebagai jawaban.

Aktivasi: masuk ke dashboard Cloudflare, buka tutor-fondasi-matematika > Edit code, terapkan workers/tutor-worker.mjs yang diuji lalu Deploy. Pertahankan GEMINI_API_KEY dan binding D1 TUTOR_USAGE. Setelah versi aktif, uji Makna Definisi pada Grup Bab 3 dan Gelanggang Bab 1 melalui situs publik; pastikan ada jawaban, MathJax dirender, dan satu jatah terpakai. Validasi ini masih menunggu akses login.
