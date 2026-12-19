# Perbaikan batas waktu Tutor Grup dan Gelanggang

Status: aktif di Worker produksi versi 4fc54fb8, dengan model utama eksplisit gemini-3.6-flash dan cadangan gemini-3.5-flash-lite. Versi awal perbaikan timeout f46594a3 dipasang pengelola dan telah diverifikasi melalui browser publik. Publikasi GitHub Pages tidak menerbitkan Worker Cloudflare secara otomatis.

Diagnosis pada situs publik: Makna Definisi Grup Bab 3 dan Ring Bab 1 berakhir dengan pesan batas waktu, sementara Petunjuk Konsep Fondasi Bilangan berhasil dalam 891 ms melalui gemini-3.5-flash-lite. Penghitung jatah dan antarmuka keduanya sudah termuat. Fallback lama hanya menangani 429 dan tidak pernah dicoba ketika model Flash menunggu sampai deadline global 25 detik.

Perubahan: percobaan model utama mempunyai anggaran 8 detik jika ada model cadangan yang berbeda. GEMINI_PRIMARY_TIMEOUT_MS opsional dapat mengubahnya, maksimum 20000 ms. Satu cadangan dicoba jika model utama terlalu lama, mengalami kesalahan jaringan, atau mengembalikan 429/500/502/503/504. AbortController tiap percobaan mengikuti deadline global yang sama: total tetap 25 detik, tanpa loop dan tanpa mengulang model sama. Jika tidak ada cadangan yang diizinkan, model utama tetap mendapat seluruh deadline. Override model eksplisit tetap dihormati.

Profil foundation/group/ring, konteks bab, riwayat dan batas keluaran sama pada kedua percobaan. Respons sukses mengurangi satu jatah D1 walaupun memakai dua model. Semua percobaan gagal mengembalikan jatah. X-Tutor-Model mencatat model yang menjawab; X-Tutor-Fallback mencatat primary_timeout, primary_quota, atau primary_unavailable. Jangan mengirim detail penyedia atau secret ke pengguna.

Validasi: 33 tes client, Worker, dan SQLite lulus. Kasus baru mencakup primary macet pada profil group/ring, pembatalan percobaan pertama, identitas payload, gangguan 500/502/503/504, deadline total saat cadangan juga macet, dan pengembalian jatah. Error input dan balasan matematis terpotong tetap tidak dipulihkan sebagai jawaban.

Aktivasi: masuk ke dashboard Cloudflare, buka tutor-fondasi-matematika > Edit code, terapkan workers/tutor-worker.mjs yang diuji lalu Deploy. Pertahankan GEMINI_API_KEY dan binding D1 TUTOR_USAGE. Setelah versi aktif, uji Makna Definisi pada Grup Bab 3 dan Gelanggang Bab 1 melalui situs publik; pastikan ada jawaban, MathJax dirender, dan satu jatah terpakai. Validasi publik selesai: Grup Bab 3 menjawab dalam 9753 ms dan Gelanggang Bab 1 dalam 9021 ms, keduanya melalui gemini-3.5-flash-lite. Rumus tampil sebagai MathJax. Sisa jatah bersama berubah 49 menjadi 48 lalu 47: satu jatah per jawaban berhasil. Sampel ini memverifikasi fungsi, bukan jaminan waktu respons semua pertanyaan.
## Pemeriksaan koneksi model utama

Batas produksi tetap 8000 ms; versi f46594a3 tidak diubah. Uji dari endpoint produksi untuk pertanyaan sintetis sederhana menghasilkan X-Tutor-Fallback=primary_timeout, model jawaban gemini-3.5-flash-lite, Gemini 8810 ms dan total Worker 8888 ms.

Pengujian lanjutan dilakukan HANYA pada pratinjau Cloudflare dengan binding secret yang sama, tanpa menerbitkan kode diagnostik. Secret tidak dibaca atau dicetak. Prompt pembanding hanya pertanyaan aritmetika sederhana, tanpa profil tutor, tanpa riwayat, dan tanpa D1:

| Model / permintaan | Hasil yang diamati |
| --- | --- |
| gemini-3.5-flash, LOW, JSON schema | HTTP upstream 503, UNAVAILABLE, 1035 ms; pada percobaan lain tidak menerima header sampai batas diagnostik 25000 ms |
| gemini-3.6-flash, LOW, JSON schema | Satu percobaan timeout 25001 ms; percobaan lain HTTP 200, STOP, 19222 ms |
| gemini-3.5-flash-lite, LOW, JSON schema yang sama | HTTP 200, STOP, 552 ms |
| gemini-3.6-flash, MINIMAL, tanpa JSON schema | HTTP upstream 503, UNAVAILABLE, 4298 ms |

Kesimpulan terbatas pada sampel saat pemeriksaan: autentikasi dan jalur umum Cloudflare-Gemini berfungsi; model Flash utama tidak stabil atau sedang tidak tersedia. Penghilangan prompt tutor, riwayat, skema JSON, dan penurunan penalaran pada pratinjau tidak menghilangkan 503. Tidak ditemukan bukti bahwa frontend Grup/Gelanggang atau format prompt menyebabkan gangguan ini. 503 tidak menentukan apakah masalah internal Google berupa kapasitas, rute model, atau faktor lain; ini bukan bukti kuota harian habis (429).

Dokumentasi resmi https://aistudio.google.com/docs/models/gemini-3.5-flash menyebut alias gemini-3.5-flash deprecated dan otomatis diarahkan ke gemini-3.6-flash. Menguji nama pengganti secara langsung tidak menghilangkan gangguan. Penggantian model produksi belum dilakukan.

Catatan editor Cloudflare: pemeriksaan tipe JavaScript menandai properti ok pada union Response dan objek sentinel status:0. Cabang sentinel selalu melewati fallback sebelum pembacaan result.ok; ini bukan penyebab timeout upstream yang teramati.

Kode diagnostik dibuang, editor dimuat ulang dari versi aktif f46594a3, dan tombol Deploy kembali nonaktif. Tidak ada perubahan produksi pada timeout, model, secret, atau binding.

## Pembaruan nama model — produksi 4fc54fb8

Default utama kini gemini-3.6-flash; cadangan tetap gemini-3.5-flash-lite. Bilangan dan Garis Bilangan tetap langsung Lite. Tidak dipasang override global GEMINI_MODEL agar rute Bilangan tidak berubah. Timeout utama tetap 8000 ms; profil dan jatah tetap sama. Seluruh 33 tes lulus.

Uji endpoint produksi setelah Deploy: foundation/Bilangan HTTP 200 dalam 1384 ms, Lite tanpa fallback; group HTTP 200 dalam 9243 ms, Lite dengan primary_timeout; ring HTTP 200 dalam 3150 ms, Lite dengan primary_unavailable. Masing-masing respons sukses memakai satu jatah. Sampel memverifikasi fungsi pemilihan/cadangan, tidak menyatakan gangguan layanan utama telah pulih.
