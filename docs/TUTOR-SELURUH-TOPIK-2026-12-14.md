# Tutor seluruh topik — 14 Desember 2026

Tutor foundation kini terpasang pada 51 bacaan dan Pengayaan Buku dengan 18 konteks bab terpisah. Konteks mencakup konsep, batasan, dan kekeliruan umum tiap topik. Prinsip Socratic adaptif dipertahankan: contoh konkret, bantuan bertahap, dan satu pertanyaan pemandu; mahasiswa yang bingung tetap memperoleh penjelasan.

Registry tutor-topics.json mengikuti reading-order.json. sync-tutors.py menghasilkan konfigurasi halaman secara idempoten. tutor-ui.js menyediakan antarmuka bersama, pemilihan bab pengayaan, pengelolaan draf, dan penghentian sesi lama saat berganti bab. Percakapan tersimpan terbatas di sessionStorage per topik. Membuka panel tidak mengirim permintaan API.

Tutor tidak otomatis membaca jawaban latihan atau posisi slider. Mahasiswa perlu mengirim soal dan langkahnya. Pada pengayaan, hash bab memilih konteks awal; pilihan bab tetap tersedia agar menggulir halaman tidak mengubah percakapan tanpa sengaja. Worker dan secret Cloudflare tidak diubah.

Validasi: 18 tes Node tutor/Worker, 3 tes cakupan rollout, 13 tes navigasi, pemeriksa tautan/aset 54 halaman, dan pemeriksa sinkronisasi tutor/navigasi. Browser lokal: fungsi invers, bantuan Cek Langkah tanpa pesan, panel smartphone 320px, pilihan pengayaan bab 8/17 dan pemulihan draf, serta aktivasi tutor pada bacaan tanda sama dengan.
