---
name: kinetic-mograph-master
description: Master playbook & engine untuk membedah video referensi, menerapkan fisika Additive Keyframe Overlapping (Null-layer estafet ala Alight Motion), dan membangun kinetic motion graphics kelas komersial di Remotion tanpa hasil kaku ala slide PowerPoint. Gunakan SETIAP KALI membuat, meniru, mengaudit, atau memperbaiki video mograph, kinetic typography, UI mograph, lyric video, atau animasi kamera di Remotion.
---

# Kinetic Mograph Master Skill (Remotion + Alight Motion Physics)

Skill ini menggabungkan dua pilar utama agar AI di context window mana pun langsung mengerti standar produksi kinetic mograph manusia tanpa perlu diajari ulang dari nol:
1. **Claude Thought Playbook**: metodologi bedah referensi (2 fps & 6 fps), kosakata gerak berkode, arsitektur komponen reusable, daftar anti-PowerPoint, dan QA terukur.
2. **Alight Motion Keyframe Overlapping Physics** (hasil bedah `New Project 21.xml`, `New Project 22.xml`, dan `New Project 23.xml`): sistem kamera estafet (*ping-pong Null rig*) agar momentum kecepatan tidak pernah jatuh ke nol dan belokan kamera selalu melengkung organik.

> **Bundled Files**:
> - `references/claude-thought-playbook.md` — Playbook lengkap "Claude Thought" untuk bedah referensi & arsitektur Remotion.
> - `references/keyframe-overlapping-physics.md` — Bedah mendalam fisika Additive Keyframe Overlapping (`Project 21/22/23.xml`), vektor kecepatan, dan aturan kapan wajib vs tidak boleh overlap.
> - `references/remotion-pitfalls-and-pipeline.md` — Pipeline render + audio muxing, jebakan Remotion (termasuk perbaikan `Trans` anti black-flash), dan standar QA anti-curang.
> - `scripts/mograph_kit.tsx` — Library TypeScript/Remotion siap pakai (`EZ`, `add`, `evalCamChain`, `useF`, `measureTextWidth`, `Row`, `Tile`, `Trans`, `LiveWaveform`).
> - `scripts/qa_and_audio_tools.py` — Tool Python otomatis untuk contact sheet 2 fps/6 fps, ekstraksi audio RMS 30 fps JSON, serta pengukuran `near_static %` & `mean_jerk` (full-frame + center-crop, dengan sampling `--fps` eksplisit).

---

## 1. Prinsip Inti (Wajib Dipegang Sebelum Menulis Satu Baris Kode)

1. **Mograph adalah sistem gerak, bukan kumpulan elemen.** PowerPoint menjawab *"elemen apa yang muncul"*. Mograph menjawab *"apa yang bergerak di setiap frame, bagaimana kecepatannya bersambung, dan apa yang terbawa dari scene sebelumnya"*.
2. **Storyboard hanya menentukan isi; sistem gerak dirancang lebih dulu.**
3. **Referensi harus diterjemahkan ke aturan yang bisa dikodekan** (durasi frame, easing bezier, overlap %, transform), bukan kata sifat kabur seperti "smooth" atau "keren".
4. **Tidak ada jeda mati pada kamera.** Di video dengan pergerakan kamera, **hampir tidak pernah ada keyframe kamera tanpa overlapping**, kecuali pada titik tertentu yang memang sengaja harus berhenti.
5. **Tidak ada frame mati — dan ini wajib diukur secara jujur** lewat contact sheet + selisih piksel antar frame pada **area tengah (`center-crop`)** dengan **sampling FPS yang setara**.

---

## 2. Alur Kerja Wajib (End-to-End Pipeline)

### Fase A — Bedah Referensi & Audio
1. **Inspeksi video referensi** (`ffprobe` untuk resolusi, fps, durasi) dan ekstrak audio asli (`.mp3` / `.wav`) serta envelope amplitudo 30 fps (`scripts/qa_and_audio_tools.py audio`).
2. **Lapis 1 (2 fps contact sheet)**: petakan struktur global — jumlah scene, urutan, ritme, palet, dan momen kontras.
3. **Lapis 2 (6 fps contact sheet pada transisi/morph penting)**: catat tabel per momen:
   - Apa yang bergerak & jenis transform (posisi, skala, rotasi, blur, path draw)
   - Durasi dalam frame (30 fps) & kurva easing
   - Titik overlap terhadap gerak sebelumnya
   - Elemen jembatan (*bridge*) yang terbawa ke scene berikutnya
4. **Ringkas menjadi 8–12 aturan gerak berkode** sebelum membuka editor kode.

### Fase B — Desain Sistem Kamera Estafet (Continuous Keyframe Overlapping)
Pelajaran paling krusial dari Alight Motion (`New Project 21/22/23.xml`):
- **DILARANG** membuat rantai keyframe kamera sekuensial yang berhenti total (`V = 0`) di antara dua gerakan (pola Project 21 → kaku seperti robot).
- **WAJIB** menggunakan **Additive Keyframe Overlapping** (pola Project 22 & 23):
  - Setiap perpindahan kamera berikutnya **HARUS sudah mulai berakselerasi pada 65%–84% progres gerakan sebelumnya** (tumpang tindih 240–500 ms atau ±7–15 frame di 30 fps pada ekor deselerasi gerak sebelumnya).
  - Di Alight Motion ini dilakukan dengan **Ping-Pong Null Rig** (`Shapes -> Null 1 -> Null 1 Copy -> Null 1 Copy 2`, di mana dua Null terluar bergantian memegang tongkat estafet).
  - Di Remotion, representasi matematis eksaknya adalah **penjumlahan fungsi aditif** (`evalCamChain` / `add()` di `scripts/mograph_kit.tsx`):
    $$P_{\text{total}}(t) = P_0 + \sum_{i} \Delta P_i(t) \implies V_{\text{total}}(t) = \sum_{i} V_i(t)$$
  - **Hasil fisika**:
    1. Kecepatan total tidak pernah jatuh ke nol di sambungan gerak (*continuous momentum*).
    2. Saat arah gerak berubah sudut (misal kiri → atas/diagonal), sisa momentum arah lama bercampur dengan tarikan arah baru → lintasan otomatis membentuk **belokan melengkung organik (*inertia arc*)**, bukan sudut patah 90°.

**Kurva Standar Alight Motion / Mograph (30 fps):**
- `amTail`: `Easing.bezier(0.42, 0.0, 0.356, 1.0)` — masuk mantap, ekor pengereman panjang (Move 1)
- `amMid`: `Easing.bezier(0.42, 0.0, 0.439, 1.0)` — standar kamera estafet (Move 2 & 4)
- `amSym`: `Easing.bezier(0.42, 0.0, 0.58, 1.0)` — S-curve ease-in-out seimbang (Move 3)
- `amSmooth`: `Easing.bezier(0.42, 0.0, 0.498, 1.0)` — transisi/settle halus (Move 5)
- `amOut`: `Easing.bezier(0.42, 0.0, 0.0, 1.0)` — pop elemen cepat lalu melambat panjang
- `whip`: `Easing.bezier(0.68, 0.0, 0.28, 1.0)` — whip-pan / transisi cepat antar scene

**Kapan Overlapping WAJIB vs TIDAK BOLEH:**
| Kategori | Wajib Overlapping | Tidak Perlu / Jangan Di-Overlap |
| :--- | :--- | :--- |
| **Kamera** | Semua pan antar objek/lirik, zoom → pan → tilt, transisi whip antar scene | *Freeze* dramatis yang memang disengaja pada drop/hening vokal |
| **Arah Gerak** | Setiap belokan / perubahan sudut agar terbentuk lengkungan inersia | Garis patah mekanis yang memang meniru sistem digital kaku |
| **Elemen & UI** | Masuknya scene baru (mulai menarik sebelum scene lama selesai keluar), follow-through bubble/kartu | Detak jarum detik mekanis, ketikan huruf per huruf, atau momen baca teks kecil kritis (cukup *micro-drift* pelan) |

### Fase C — Arsitektur Kode Remotion & Aturan Anti-PowerPoint
- Gunakan komponen reusable di `scripts/mograph_kit.tsx`: `evalCamChain`, `Row` (ukur lebar kanvas untuk re-center otomatis), `Tile`, `Trans` (scene lama **tetap opaque `opacity = inP`** + blur + scale agar tidak ada *black flash*), `useF()`, dan `LiveWaveform`.
- **Setiap elemen wajib punya 3 fase**: Masuk (blur-in / spring / draw) → Hidup (drift / kamera / latar bergerak) → Keluar (whip / blur-out / match-cut).
- **Aturan keras**:
  - Maksimal ±6 frame tanpa perubahan visual pada subjek utama.
  - Tidak ada layar kosong atau *black flash* (`opacity = inP` pada `Trans`, dan jangan menaruh latar belakang opaque pada wrapper scene yang sedang slide-in).
  - Jangan gunakan `inset: -80` pada `<AbsoluteFill>` (menggeser pusat karena `width/height: 100%`). Gunakan `scale` overscan kontinu bila perlu guncangan.
  - Untuk audio di lingkungan sandbox/VM yang sering gagal `ECONNREFUSED ::1:3000` pada `<Audio>`, render video H.264 tanpa audio lalu mux dengan `ffmpeg -c:v copy -c:a aac -b:a 192k -shortest`.

### Fase D — QA Wajib & Anti-Curang (Tidak Boleh Dilewati!)
1. Jalankan `scripts/qa_and_audio_tools.py sheet` (2 fps) dan `scripts/qa_and_audio_tools.py metrics <video.mp4> --fps 10 --center 0.5` (serta `--fps 30` bila membandingkan di 30 fps).
2. **Jangan pernah membandingkan metrik dari sampling FPS yang berbeda** (10 fps vs 30 fps tidak setara), dan **selalu periksa metrik `CENTER (50%x50%)`** agar latar gradien bergerak pelan atau waveform bawah tidak menyamarkan subjek utama yang sebenarnya diam!
3. Inspeksi visual contact sheet untuk mengecek: black frame, teks terpotong, ghost text dari crop aset, atau kartu/scene yang diam terlalu lama.
4. Perbaiki temuan terukur lalu render ulang sebelum menyerahkan video final.
