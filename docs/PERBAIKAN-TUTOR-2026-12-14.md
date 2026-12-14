# Perbaikan Tutor Fondasi — 14 Desember 2026

## Hasil

Profil foundation diaktifkan pada Bilangan dan Pangkat/Akar. Pendekatan dimulai dari contoh konkret; mahasiswa yang tetap bingung diberi penjelasan dan contoh terselesaikan, bukan terus-menerus ditanya. Tutor tidak mengaku mengetahui isian latihan yang tidak dikirim. Struktur Aljabar sengaja belum diaktifkan: penambahan profilnya perlu tujuan dan pengujian tersendiri.

## Perubahan teknis

- Worker tersimpan di workers/tutor-worker.mjs. Prompt, validasi, bounded history, timeout, dan kontrak respons diuji lokal tanpa secret.
- Pilihan thinkingLevel sesuai API: MINIMAL untuk Bilangan; LOW untuk bahasan lain termasuk Pangkat/Akar. Override env tetap dimungkinkan. maxOutputTokens tetap 2048 agar JSON dan rumus tidak sengaja dipotong demi batas kecil.
- Perbaikan konsep khusus akar: akar kuadrat utama A adalah bilangan tidak negatif yang kuadratnya A, bukan jarak A dari nol. Khusus sqrt(x^2)=|x| menyatakan jarak x dari nol.
- Worker menolak output terpotong atau rusak; error provider diringkas tanpa rincian internal. Kunci API dikirim lewat header ke Google, tidak ditanam dalam browser atau query URL.
- Batas waktu Worker/browser 25/30 detik. Tombol Batalkan tersedia di Bilangan, error dapat dicoba ulang tanpa otomatis menggandakan request. Reset memakai identitas permintaan sehingga respons lama tidak mencemari sesi baru.
- Riwayat browser dan Worker dibatasi ke empat pasangan lengkap, total 12.000 karakter. Riwayat sessionStorage divalidasi sebelum dipulihkan. Maksimum panjang setiap entri diperiksa.
- Prewarm OPTIONS dihapus. Preflight CORS dapat di-cache. Server-Timing disediakan untuk membedakan waktu model dari waktu Worker.
- Status menunggu menyebut durasi yang benar, tidak lagi mengklaim proses verifikasi notasi yang sebenarnya hanya timer.
- Area chat dimiliki renderer tutor sendiri; pemindai persamaan global mengabaikan area ini. Rumus baru diantrekan dan dirender satu kali, dengan fallback teks saat notasi gagal.
- Cek Langkah tanpa isian meminta soal/langkah secara lokal tanpa API. Pesan sambutan, label dan catatan UI disesuaikan. Panel Bilangan yang ditutup dibuat inert, serta mendukung Escape.

## Pengujian

- 16 pengujian tutor/Worker lulus: profil, thinking per bahasan, fakta akar, validasi request/respons, secret header, preflight, history, rate-limit, timeout, reset race, dan permintaan review tanpa langkah.
- 13 pengujian navigasi lulus; pemeriksa berkas 54 halaman lulus. Pangkat/Akar yang ditambahkan pengguna disinkronkan dengan generator navigasi yang sudah ada.
- Worker diterbitkan melalui dashboard Cloudflare dan sumber editor diperiksa sama dengan salinan teruji. Versi akhir aktif 3b071159.
- Browser Edge: Cek Langkah kosong tidak mengirim API; pembatalan menghentikan status tunggu. Lebar 320 piksel tidak memperlihatkan halaman, panel atau form melebar. Rumus chat memakai renderer tutor, tanpa duplikasi pemindai situs atau kesalahan MathJax pada sampel.
- Tiga kasus Bilangan pada MINIMAL selama pengujian: 5.495, 2.606, dan 7.976 milidetik untuk fetch hingga JSON valid. Bagian Gemini sekitar 5.294, 2.519, dan 7.926 milidetik. Ini sampel kecil, bukan benchmark statistik; baseline audit lama mengukur hingga balon terlihat dan tidak identik metodenya.
- LOW sempat diuji pada Bilangan: satu respons awal sekitar 16,7 detik, berikutnya 3,9 detik. Tidak ada klaim bahwa pergantian konfigurasi menjamin percepatan.
- Pengujian Pangkat/Akar menemukan hasil benar dengan alasan yang terlalu umum tentang jarak; fakta khusus akar ditambahkan dan level LOW digunakan. Pengujian ulang sekitar 10,3 detik memberikan definisi akar utama dan identitas sqrt(x^2)=|x| tanpa alasan keliru tadi.

Kecepatan masih dipengaruhi provider; perubahan mengurangi pekerjaan yang tidak perlu dan memberi deadline yang jelas. Kualitas model tidak dijamin oleh satu prompt atau beberapa contoh, sehingga pengayaan soal evaluasi tetap diperlukan.
