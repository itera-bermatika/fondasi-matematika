# Perbaikan Tutor Fondasi — 14 Desember 2026

## Hasil akhir

Worker dan antarmuka menggunakan profil foundation untuk Bilangan serta Pangkat/Akar. Tutor memulai dengan contoh konkret; saat mahasiswa masih bingung, ia dapat memberi penjelasan dan contoh terselesaikan, bukan terus mengulang pertanyaan. Tutor tidak mengaku melihat isian latihan yang tidak dikirim. Profil Struktur Aljabar belum diaktifkan; kebutuhan ketelitian definisi dan pembuktiannya harus dikembangkan dan diuji tersendiri.

| Bahasan | Model yang diminta | Tingkat penalaran |
| --- | --- | --- |
| Bilangan dan Garis Bilangan | gemini-3.5-flash-lite | MINIMAL |
| Pangkat/Akar dan bahasan lain | gemini-3.5-flash | LOW |

Override env tetap tersedia. Header X-Tutor-Model melaporkan versi aktual dari provider; uji akhir Pangkat/Akar melaporkan gemini-3.6-flash, meskipun alias yang diminta gemini-3.5-flash. Perubahan alias provider tidak ditutupi oleh nama konfigurasi.

## Keandalan dan efisiensi

- Source Worker standalone disimpan di workers/tutor-worker.mjs; secret Gemini tetap di Cloudflare. API key dikirim ke Google lewat header, bukan browser atau query URL.
- Deadline Worker/browser 25/30 detik. Bilangan menyediakan Batalkan, error dapat dicoba ulang tanpa retry otomatis. Identitas request mencegah respons lama mengganggu sesi yang baru di-reset.
- JSON rusak, mode tidak sah, output terpotong, terblokir atau kosong tidak dipulihkan sebagai klaim matematika.
- Riwayat sessionStorage divalidasi; browser dan Worker membatasi empat pasangan lengkap, total 12.000 karakter. Tidak memotong rumus riwayat di tengah teks.
- Prewarm OPTIONS dihapus; preflight CORS dapat di-cache. Server-Timing membedakan durasi Gemini dan total Worker. Pengukuran tidak mencatat isi percakapan.
- Status menunggu menyebut durasi, bukan proses verifikasi yang sebenarnya tidak terjadi.
- Renderer tutor memiliki area chat sendiri; pemindai persamaan situs mengabaikannya. Rumus diantrekan sekali; notasi yang gagal tetap mempunyai bentuk teks.
- Cek Langkah kosong meminta soal/langkah secara lokal tanpa API. Panel Bilangan yang ditutup dibuat inert, mendukung Escape, dan kontrol diperiksa di ponsel.
- Pangkat/Akar memperoleh penegasan bahwa akar kuadrat utama A adalah bilangan tidak negatif yang kuadratnya A, bukan jarak A dari nol. Khusus sqrt(x^2)=|x| menyatakan jarak x dari nol.

## Verifikasi dan hasil ukur

17 pengujian tutor/Worker dan 13 pengujian navigasi lulus. Pemeriksa aset, ID dan tautan 54 halaman lulus. CI menjalankan pemeriksaan tutor pada setiap publikasi. Source editor Cloudflare diverifikasi terhadap salinan teruji; versi aktif akhir 2a138a08. Secret tidak diubah.

Tiga kasus Bilangan setelah contoh format LaTeX diperjelas, pada sesi bersih dengan Flash-Lite:

| Kasus | Fetch sampai JSON valid |
| --- | ---: |
| Urutan -5 dan -2 | 1.422 ms |
| Koreksi 2 - (-3) = -1 | 998 ms |
| Meminta contoh sederhana tentang ekuivalensi | 3.200 ms |

Identitas model dikonfirmasi header sebagai gemini-3.5-flash-lite. Keempat belas rumus pada ketiga jawaban dirender sekali, tanpa kesalahan MathJax pada pemeriksaan akhir. Ini sampel kecil, bukan janji latensi atau evaluasi akurasi menyeluruh. Baseline audit lama memakai waktu hingga balon terlihat, sehingga metodenya tidak persis sama.

Flash sempat diuji untuk Bilangan: beberapa balasan sekitar 2,6–8 detik, dan satu uji produksi mencapai 22 detik dengan sekitar 21,7 detik berada di Gemini. Temuan ini mendorong pengujian varian ringan untuk materi dasar. Varian ringan sempat kurang rapi menulis rumus, lalu prompt diberi contoh JSON dan pembungkus $...$ sebelum dipertahankan.

Uji akhir Pangkat/Akar sekitar 7,1 detik menggunakan model aktual gemini-3.6-flash; jawaban membedakan akar utama dengan x negatif dan menyatakan sqrt(x^2)=|x|. Kesalahan alasan pada uji awal tentang jarak dari nol telah ditangani melalui penegasan konsep dan penalaran lebih kuat.

Pengujian UI juga mencakup Cek Langkah tanpa soal, pembatalan, pemulihan riwayat, dan lebar 320 piksel (tidak ada halaman, drawer atau form melebar). Kualitas model tetap perlu dievaluasi dengan lebih banyak contoh; instruksi dan beberapa uji tidak menjamin setiap balasan benar.

Referensi konfigurasi: https://docs.cloud.google.com/gemini/platform/models/guides/gemini-3-5-flash-lite?hl=en
