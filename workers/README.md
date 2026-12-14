# Cloudflare Worker — Tutor Fondasi

Sumber produksi: `tutor-worker.mjs`. Worker bersifat standalone agar dapat dipasang lewat editor Cloudflare; tidak ada kunci API dalam repositori.

- Secret wajib: `GEMINI_API_KEY` (pertahankan secret yang sudah ada).
- Variable opsional: `GEMINI_MODEL`, default `gemini-3.5-flash-lite` untuk Bilangan dan Garis Bilangan, `gemini-3.5-flash` untuk bahasan lain. Alias provider dapat berubah: uji Pangkat/Akar mengembalikan model aktual `gemini-3.6-flash`, yang tercatat pada header `X-Tutor-Model`.
- Variable opsional: `GEMINI_THINKING_LEVEL` (`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`). Jika tidak diatur, Bilangan dan Garis Bilangan memakai MINIMAL; bahasan lain termasuk Pangkat dan Akar memakai LOW. Override ini mengesampingkan pemilihan per bahasan.
- Profil aktif: `foundation` untuk Fondasi Matematika `group` untuk Struktur Aljabar I, dan `ring` untuk Struktur Aljabar II. Client mengirim `profile: "foundation"`; client lama tanpa field ini tetap didukung. Profil tidak dikenal ditolak agar tidak diam-diam memakai pendekatan yang salah.
- Profil `group` menghubungkan contoh, definisi, contoh penyangkal dan bukti terpandu. Ketelitian mencakup kuantor, hipotesis, operasi, domain/kodomain, normalitas dan well-definedness. Bantuan tetap adaptif bila mahasiswa bingung; tidak menuntut formalitas sebelum maknanya dipahami.

## Pemeliharaan

Jalankan `node --test tests/tutor.test.cjs tests/tutor-worker.test.mjs` dari akar repositori. CI memeriksa kode ini, tetapi publikasi GitHub Pages tidak otomatis menerbitkan Cloudflare Worker.

Untuk publikasi Worker melalui dashboard: buka layanan `tutor-fondasi-matematika`, ganti seluruh worker.js dengan isi tutor-worker.mjs, periksa No Problems/preview, lalu Deploy. Pertahankan secret dan variable yang sudah ada. Uji dari halaman website yang diizinkan; kunjungan langsung GET ke URL Worker memang bukan endpoint percakapan.

Versi yang aktif setelah penambahan profil Grup 14 Desember 2026: `efc56808` (Cloudflare). Salinan editor sudah diverifikasi melalui clipboard terhadap sumber yang diuji. Tidak ada perubahan pada secret.

## Kontrak dan batas

POST JSON berisi message (maksimal 2.000 karakter), chapterTitle, chapterContext, profile, dan history. Riwayat dipertahankan sebagai maksimal empat pasangan user/model, total maksimal 12.000 karakter; entri yang rusak atau terlalu panjang tidak dikirim. Client membatasi pesan biasa ke 1.900 karakter untuk menyediakan ruang label fokus.

Balasan sukses: mode dan reply. Jawaban harus mempunyai finishReason STOP dan JSON sah. Jawaban terpotong, terblokir, kosong atau tidak sesuai format tidak dipulihkan sebagai klaim matematika. Tidak ada percobaan ulang otomatis yang menggandakan panggilan model.

Deadline Worker 25 detik, browser 30 detik. Header Server-Timing membedakan durasi Gemini dan total Worker; tidak menyimpan isi percakapan. Response tidak di-cache; hanya preflight CORS yang dapat di-cache. Pengujian terminal pada audit ditolak lapisan Cloudflare, sedangkan pengujian browser Edge berhasil.

Untuk Bilangan, prompt menyertakan contoh jawaban berformat JSON dan rumus $...$ agar tutor ringan tetap konsisten menulis notasi. Varian ringan dipilih setelah uji konsep dan koreksi langkah; Pangkat/Akar tetap memakai Flash dengan penalaran LOW.

Profil ring mengikuti konvensi gelanggang umum tanpa kewajiban satuan dan homomorfisme umum tanpa kewajiban unital. Penguatan mencakup ideal dua sisi, kuosien bebas wakil, pembagi nol, syarat koefisien polinomial, ketaktereduksian, derajat ekstensi dan lapangan hingga. Fakta akar fondasi hanya diterapkan pada profil foundation.
