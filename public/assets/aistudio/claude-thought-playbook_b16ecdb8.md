# Playbook: Cara Membedah Referensi dan Membuat Kinetic Mograph di Remotion ("Claude Thought")

Ini rekonstruksi lengkap cara kerja sistematis untuk membedah referensi video menjadi aturan gerak berkode dan membangun kinetic motion graphics di Remotion tanpa hasil kaku ala slide PowerPoint.

---

## 0. Prinsip Inti

1. **Mograph adalah sistem gerak, bukan kumpulan elemen.** PowerPoint menjawab "elemen apa yang muncul". Mograph menjawab "apa yang bergerak di setiap frame, dan apa yang terbawa dari scene sebelumnya".
2. **Storyboard hanya menentukan isi. Gerakan harus dirancang terpisah.** Storyboard 100% akurat tapi tanpa desain gerak hasilnya tetap slide.
3. **Referensi harus diubah menjadi aturan yang bisa dikodekan**, bukan kesan ("keren", "smooth").
4. **Tidak ada frame yang boleh mati.** Ini bisa diukur, jadi jangan dipercayakan ke perasaan.

---

## 1. Membedah Video Referensi

### 1a. Cara Melihat
- **Lapis 1, gambaran besar:** contact sheet 2 fps. Tujuannya struktur: berapa scene, urutan, ritme, di mana ada pergantian suasana.
- **Lapis 2, detail:** contact sheet 6 fps pada momen penting (pembuka, transisi, momen objek berubah bentuk). Tujuannya mekanisme: apa yang berubah dari frame ke frame.
- **Jangan menilai dari satu frame diam.** Gerak hanya terlihat dari selisih antar frame.

### 1b. Pertanyaan Wajib untuk Setiap Momen
Untuk setiap peristiwa visual, catat:

| Pertanyaan | Contoh jawaban dari referensi |
|---|---|
| Apa yang bergerak? | Teks, tile logo, garis, kamera, latar |
| Gerak apa? | Posisi, skala, blur, opacity, rotasi, jalur digambar |
| Berapa lama? | ±14 frame untuk blur-in kata |
| Bagaimana kurvanya? | Cepat di awal lalu melambat (ease-out), atau overshoot, atau S-curve ease-in-out |
| Urutannya? | Kata 1, jeda ±7 frame, kata 2 |
| Apa yang terbawa ke scene berikutnya? | Logo di-zoom sampai isinya jadi latar scene baru |
| Apa yang terjadi di lapisan lain? | Latar bergeser pelan, bayangan bergerak |

### 1c. Hal yang Harus Dicari
- **Transisi:** blur-whip, zoom-through, match-cut, wipe. Mana yang dipakai dan berapa frame.
- **Cara teks muncul:** per huruf, per kata, per baris, dari mask, dari blur.
- **Perilaku layout:** apakah baris teks re-center saat kata bertambah, apakah logo menggeser teks.
- **Kamera:** apakah ada pan, zoom, atau perspektif, dan seberapa cepat (serta titik overlap-nya).
- **Kedalaman:** blur, bayangan, lapisan parallax.
- **Ritme:** kapan cepat, kapan menahan, kapan ada "beat" kontras (misalnya satu scene gelap di antara scene terang).
- **Palet dan tipografi:** jumlah warna, bobot huruf, ukuran relatif teks terhadap layar.
- **Apa yang sengaja tidak ada.** Referensi yang bagus sering tanpa dekorasi, hanya satu objek yang digerakkan dengan sangat baik.

---

## 2. Dari Pengamatan Menjadi "Kosakata Gerak"

Ubah catatan menjadi aturan konkret. Contoh:

- Teks masuk per kata: blur 14px menjadi 0, naik 18px, skala 0,94 menjadi 1, selama ±16 frame, ease-out.
- Kata baru muncul, baris menggeser dan re-center secara halus.
- Logo muncul dari blur, lalu di-zoom eksponensial sampai warna isinya memenuhi layar (match-cut).
- Garis digambar progresif, kamera mengikuti ujung garis, blur proporsional dengan kecepatan kamera.
- Antar scene ada tumpang tindih ±8 frame dengan crossfade yang disertai blur.
- Satu scene gelap bergaris scanline sebagai kontras ritme.

Aturan seperti ini bisa langsung dikodekan. "Gerakannya mulus dan elegan" tidak bisa.

---

## 3. Mendesain Sistem Sebelum Menulis Kode

1. **Durasi dan fps.** Hitung dalam frame. Contoh 15 dtk × 30 fps = 450 frame.
2. **Pecah jadi scene.** Beri tiap scene satu "pekerjaan" (hook, brand reveal, penjelasan, kontras, bukti, CTA) dan jatah frame.
3. **Rancang jembatan antar scene.** Tentukan elemen apa yang terbawa. Ini dilakukan sebelum desain isi scene.
4. **Batasi palet** (4–5 warna) dan **tipografi** (satu keluarga, 2–3 bobot).
5. **Satu hal paling berkesan per scene.** Sisanya tenang. Jangan semua elemen berteriak.
6. **Isi storyboard** (teks, data) dimasukkan terakhir, ke dalam sistem gerak yang sudah ada.

---

## 4. Arsitektur Kode (Remotion)

- **Satu file atau folder dengan komponen reusable**, bukan salin-tempel per scene:
  - `Row`: baris kata dengan blur-in dan re-center otomatis
  - `Tile`: kartu/ikon dengan bayangan berlapis
  - `LightBG` / `BlueBG` / `DarkBG`: latar gradien yang bergeser pelan
  - `Trans`: pembungkus transisi antar scene
- **Frame lokal per scene.** Hook `useF()` = frame global dikurangi offset scene, supaya setiap scene bisa ditulis dari frame 0.
- **Scene saling tumpang.** Scene baru mulai N frame sebelum scene lama selesai. Scene baru di atas, fade-in + blur. Scene lama di bawah, blur + sedikit membesar.
- **`spring()` untuk gerak organik** (pop, overshoot, kartu masuk). **`interpolate()` + easing bezier** untuk gerak terkontrol (kamera, wipe, progress). Bungkus spring dengan `Math.max(0, frame - delay)` agar aman untuk frame negatif.
- **Ukur teks, jangan menebak.** Lebar kata diukur lewat canvas agar layout re-center akurat.
- **Turunkan efek dari data.** Contoh: blur kamera = kecepatan kamera × konstanta. Ini terasa nyata karena benar-benar berhubungan dengan gerakannya.
- **Hanya pakai `remotion` core** kalau bisa, supaya tidak ada dependency yang gagal.

---

## 5. Resep Teknik

| Efek | Cara |
|---|---|
| Blur-in kata | opacity 0→1, `filter: blur(14px→0)`, translateY 18→0, scale .94→1, ±16 frame, ease-out |
| Re-center otomatis | Hitung total lebar kata yang sudah muncul (dikali progres tiap kata), mulai dari `(W − total)/2` |
| Teks raksasa "ditarik mundur" | scale 7→1, ease-out kuat, origin di pusat teks, sapuan warna satu huruf |
| Zoom-through logo | Skala eksponensial `60^t` dengan ease-in; titik zoom digeser ke area berwarna solid agar akhirnya layar penuh warna itu |
| Kamera dunia | Satu wrapper `translate(pusat) scale(z) translate(-kamera)`; kamera di-interpolate antar keyframe tile dengan **Additive Keyframe Overlapping** |
| Garis digambar | SVG path dengan `pathLength=1`, `strokeDasharray`, `strokeDashoffset` dianimasikan |
| Parallax | Pola titik di dalam "world" yang ikut bergerak bersama kamera |
| Ring progress | Lingkaran SVG, dashoffset dari progres, ganti jadi centang saat selesai |
| Glitch RGB | Tiga salinan teks (merah, cyan, putih) dengan `mix-blend-mode: screen`, offset meluruh dalam ±16 frame |
| Scanline | `repeating-linear-gradient` tipis + vignette |
| Latar hidup | Gradien radial yang posisinya bergeser pelan pakai sin/cos |

---

## 6. Daftar "Anti-PowerPoint"

Setiap elemen harus punya tiga fase:
1. **Gerak masuk** (blur-in, spring, digambar)
2. **Gerak hidup** (drift, float, kamera push-in, latar bergeser)
3. **Gerak keluar** (blur-out, tergantikan lewat transisi)

Aturan keras:
- Tidak ada lebih dari ±6 frame berturut-turut tanpa perubahan visual.
- Tidak ada layar kosong atau hard cut antar scene.
- Setiap scene membawa minimal satu elemen dari scene sebelumnya.
- Tidak ada pola "fade-in lalu diam".
- Tidak ada satu jenis gerakan dipakai terus untuk semua elemen.
- Ritme bervariasi: ada bagian cepat, ada bagian menahan, ada satu beat kontras.

---

## 7. QA: Bagian yang Paling Sering Dilewati Agent

1. **Render lalu lihat hasilnya.** Ambil contact sheet 2 fps dari output sendiri.
2. **Ukur gerak.** Hitung selisih rata-rata antar frame. Targetnya: persentase waktu hampir diam mendekati 0%.
3. **Bandingkan dengan referensi** pada momen yang sama (transisi, pembuka).
4. **Periksa tepi:** teks terpotong, elemen keluar layar, font fallback melebarkan teks.
5. **Revisi berdasarkan temuan terukur**, bukan "kayaknya kurang hidup".

---

## 8. Template Instruksi untuk Agent di Context Window Baru

> Kamu membuat kinetic motion graphics di Remotion. Sebelum menulis kode:
> 1. Bedah referensi: tulis tabel per momen (apa yang bergerak, jenis gerak, durasi frame, easing, overlap %, apa yang terbawa ke scene berikutnya).
> 2. Ringkas jadi 8–12 aturan gerak yang bisa dikodekan.
> 3. Rancang scene, durasi (dalam frame), dan jembatan antar scene.
> 4. Bangun komponen reusable (teks per kata dengan blur-in dan re-center, tile, latar hidup, pembungkus transisi, serta `evalCamChain` untuk kamera estafet overlapping). Jangan menyalin kode per scene.
>
> Aturan keras: tidak ada >6 frame tanpa perubahan visual; seluruh pergerakan kamera memakai Additive Keyframe Overlapping (overlap 65%–85% dengan `cubicBezier(0.42, 0, 0.36..0.58, 1)`); scene tumpang tindih ±8 frame dengan blur-crossfade; tiap scene membawa satu elemen dari scene sebelumnya; tiap elemen punya gerak masuk, hidup, dan keluar; gunakan kamera ("world" yang di-translate dan di-scale).
>
> Setelah render: buat contact sheet 2 fps, ukur selisih antar frame (`near_static %` dan `mean_jerk`), perbaiki segmen yang hampir diam atau kaku, bandingkan dengan referensi.

---

## 9. Kesalahan Umum yang Bikin Hasil Jadi Slide

- Menulis scene sebagai layout statis lalu memberi fade-in.
- Menganggap "sudah lihat referensi" cukup tanpa menuliskan aturan geraknya.
- Satu transisi (fade) dipakai di mana-mana.
- Menaruh semua elemen sejajar di satu bidang tanpa kamera atau kedalaman.
- Memakai keyframe kamera sekuensial tanpa overlapping sehingga kamera berhenti total (`V = 0`) di tiap sambungan.
- Tidak pernah melihat hasil render sendiri.
- Revisi acak berulang di konteks panjang. Lebih baik berhenti, tulis ulang aturan geraknya, lalu bangun ulang.
- Terlalu banyak elemen dengan bobot sama, sehingga tidak ada fokus.
