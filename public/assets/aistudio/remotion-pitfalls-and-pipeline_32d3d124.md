# Remotion Production Pipeline, Pitfalls & QA Standards

Catatan teknis yang sudah teruji langsung saat merender video mograph di Remotion + VM sandbox.

---

## 1. Jebakan Teknis Remotion yang Wajib Dihindari

1. **Black Flash di Tengah Transisi Crossfade (`Trans` Opacity Bug)**:
   - **Penyebab utama**: Jika pembungkus transisi memakai `opacity = inP * (1 - outP)` pada scene lama DAN scene baru, maka di titik tengah crossfade (`50%`) keduanya sama-sama semi-transparan (`0.5`), sehingga latar belakang di bawahnya (biasanya hitam/putih) tembus dan menimbulkan kedipan (*black flash*).
   - **Perbaikan wajib**: Scene lama **tetap opaque** (`const opacity = inP;` bukan `inP * (1 - outP)`). Saat keluar, scene lama cukup diberi `blur` + sedikit `scale` sementara scene baru di atasnya melakukan fade-in dari blur.
   - **Penyebab tambahan**: Menaruh `backgroundColor` gelap opaque pada wrapper terluar scene baru yang sedang slide-in dari samping di atas scene terang. Jadikan wrapper luar `transparent` sampai kartunya menutupi layar.
2. **Error `<Audio>` `ECONNREFUSED ::1:3000` di Linux/Sandbox**:
   - Komponen `<Audio src={staticFile(...)} />` sering gagal terhubung ke localhost IPv6 saat headless Chromium merender di container.
   - **Solusi paling stabil**: Render video H.264 tanpa komponen `<Audio>` terlebih dulu, lalu gabungkan audio asli dengan `ffmpeg`:
     ```bash
     ffmpeg -y -i raw_video.mp4 -i audio.mp3 \
       -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest final_output.mp4
     ```
3. **Jangan pakai `<AbsoluteFill style={{inset: -80}}>` untuk efek shake/overscan**:
   - `<AbsoluteFill>` memaksa `width: 100%; height: 100%`, sehingga `inset: -80` malah menggeser seluruh isi ke kiri-atas (off-center), bukan memperbesar kanvas.
   - **Solusi**: Gunakan `transform: scale(1.06)` + `transformOrigin: '50% 50%'` pada wrapper di dalam `<AbsoluteFill>`, dan set `backgroundColor` dinamis di root agar tepi tidak pernah bocor.
4. **Batas `--concurrency`**:
   - Selalu sesuaikan `--concurrency` dengan jumlah core VM (misal `--concurrency=2`), karena melebihi jumlah core akan langsung ditolak Remotion CLI.
5. **Sinkronisasi Audio Waveform Tanpa `<Audio>`**:
   - Ekstrak envelope RMS per frame (30 fps) menjadi file JSON menggunakan `scripts/qa_and_audio_tools.py audio`, lalu aktifkan `resolveJsonModule: true` di `tsconfig.json` agar komponen `<LiveWaveform>` bisa langsung mengimpor data amplitudo akurat per frame.
6. **Aset Visual / Meme Spesifik**:
   - Jika pencarian gambar web hanya mengembalikan foto stok generik yang tidak cocok dengan meme/referensi spesifik, ekstrak dan potong bersih dari frame referensi (pastikan area teks/UI lama di tepi dibersihkan agar tidak muncul *ghost text*).

---

## 2. Standar QA yang Jujur (Anti-Curang & Setara Sampling FPS)

Jalankan audit visual + kuantitatif sebelum menganggap render selesai:

1. **Contact Sheet 2 fps** (`qa_and_audio_tools.py sheet`):
   - Bandingkan berdampingan dengan contact sheet 2 fps milik video referensi.
   - Periksa: black frame, teks terpotong di tepi, double header, ghost text, dan kesesuaian ritme scene.
2. **Jangan Bandingkan Beda Sampling FPS & Waspadai "Curang Gradien"**:
   - Angka `near_static %` pada **10 fps** dan **30 fps** **TIDAK setara** (selisih antar frame di 10 fps 3× lebih besar daripada 30 fps). Selalu bandingkan video referensi vs hasil render pada **sampling FPS yang sama persis** (misal sama-sama `--fps 10` atau sama-sama `--fps 30`).
   - **Celah manipulasi metrik**: Latar gradien yang bergeser pelan atau waveform kecil di bawah bisa membuat `near_static` full-frame terlihat 0% padahal **elemen utama di tengah layar sedang diam mati**.
   - **Solusi wajib di `qa_and_audio_tools.py metrics`**: Tool otomatis mengukur **dua area sekaligus** — `full_frame` DAN **`center_crop` (50%×50% area tengah tempat subjek/teks utama berada)** — agar elemen utama yang diam langsung ketahuan!
