# Fisika Additive Keyframe Overlapping (Bedah Alight Motion Project 21, 22, dan 23)

Dokumen ini membedah teknik kamera dan animasi paling penting yang diajarkan langsung lewat tiga proyek Alight Motion (`New Project 21.xml`, `New Project 22.xml`, dan `New Project 23.xml`).

---

## 1. Perbandingan Project 21 vs Project 22 (Dasar Overlapping)

### Project 21 — Non-Overlapping (SALAH / KAKU)
- Semua 4 keyframe ditaruh di **1 layer yang sama**:
  - Keyframe 1 → 2 (`0 ms → 1089 ms`): Gerak 1.
  - Keyframe 2 → 3 (`1089 ms → 1323 ms`): **Jeda mati 234 ms** (`V = 0`).
  - Keyframe 3 → 4 (`1323 ms → 1996 ms`): Gerak 2.
- **Efek visual**: Objek jalan, berhenti total seperti nabrak tembok, diam sepersekian detik, lalu baru jalan lagi. Sangat tidak manusiawi.

### Project 22 — Overlapping via Null Parenting (BENAR / NATURAL)
- Gerak 1 ditaruh di **Child layer**: `0 ms → 1152 ms`, kurva `cubicBezier(0.42, 0.0, 0.0, 1.0)`.
- Gerak 2 ditaruh di **Parent `Null 1`**: mulai di `521 ms` (`522 ms → 1702 ms`), kurva `cubicBezier(0.42, 0.0, 0.36..0.40, 1.0)`.
- **Efek visual**: Sebelum Gerak 1 selesai, `Null 1` sudah masuk di tengah-tengah Gerak 1. Karena posisi akhir adalah penjumlahan `Child + Null`, gerakan bersambung mulus tanpa jeda mati.

---

## 2. Bedah Mendalam Project 23 (Sistem Estafet / Ping-Pong Null Rig untuk Kamera)

Pada `New Project 23.xml` (`totalTime = 9580 ms`), 4 objek statis di 4 koordinat berbeda (`Rounded Rectangle 1` s/d `Copy 3`) semuanya di-parent ke rantai **3 Null bertingkat**:
`4 Shapes` → `Null 1` → `Null 1 Copy` → `Null 1 Copy 2`

Untuk menjalankan 5 gerakan kamera beruntun tanpa harus membuat 5 Null terpisah, `Null 1 Copy` dan `Null 1 Copy 2` dipakai **bergantian (estafet / ping-pong)**:

| Gerakan | Layer Null | Waktu Mulai → Selesai | Durasi | Overlap dengan Sebelumnya | Kurva `cubicBezier` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Move 1** | `Null 1` | `0 ms → 1500 ms` | 1500 ms | — (awal) | `(0.42, 0, 0.356, 1)` |
| **Move 2** | `Null 1 Copy` (seg. 1) | `1039 ms → 2455 ms` | 1416 ms | **461 ms** (mulai di **69%** Move 1) | `(0.42, 0, 0.439, 1)` |
| **Move 3** | `Null 1 Copy 2` (seg. 1) | `1955 ms → 3512 ms` | 1557 ms | **500 ms** (mulai di **65%** Move 2) | `(0.42, 0, 0.580, 1)` |
| **Move 4** | `Null 1 Copy` (seg. 2) | `3270 ms → 4612 ms` | 1342 ms | **242 ms** (mulai di **84%** Move 3) | `(0.42, 0, 0.403, 1)` |
| **Move 5** | `Null 1 Copy 2` (seg. 2) | `4296 ms → 5623 ms` | 1327 ms | **316 ms** (mulai di **76%** Move 4) | `(0.42, 0, 0.498, 1)` |

**Poin Kunci Estafet**:
- Jeda diam di `Null 1 Copy` (`2455 → 3270 ms`) adalah masa "istirahat" saat `Null 1 Copy 2` sedang memegang kendali Move 3.
- Sebelum Move 3 berhenti, `Null 1 Copy` langsung menyambung lagi di `3270 ms` (84% progres Move 3).
- Hasilnya: **0 ms jeda mati pada kamera** sepanjang seluruh 5.623 ms animasi.

---

## 3. Fisika di Balik Overlapping

Satu kurva `cubicBezier(0.42, 0, ~0.40..0.58, 1)` memiliki profil kecepatan berbentuk lonceng: mulai `0` → puncak di tengah → melambat ke `0` di ekor akhir.

1. **Penjumlahan Vektor Kecepatan (`V_total = V_lama + V_baru`)**:
   Saat gerak lama masuk 20%–35% ekor deselerasinya, gerak baru sudah mulai berakselerasi. Ekor perlambatan langsung ditangkap oleh akselerasi gerak baru, sehingga magnitudo kecepatan kamera tidak pernah menyentuh nol.
2. **Belokan Melengkung Organik (*Inertia Arc*)**:
   Saat arah berubah (misal ke kiri-bawah `(-1000, +194)` lalu ke kanan-bawah `(+1334, +346)` lalu ke kanan-atas `(+1271, -1084)`), sisa vektor kecepatan lama berpadu dengan vektor akselerasi baru. Resultannya otomatis membentuk lintasan busur melengkung alami seperti inersia kamera fisik — bukan belokan siku tajam 90°.

---

## 4. Aturan Praktis di Remotion

Di Remotion, jangan pakai `interpolate(f, [0, 30, 60, 90], [v0, v1, v2, v3])` untuk kamera karena bersifat piecewise/berhenti di setiap simpul. Gunakan penjumlahan aditif (`evalCamChain`) dan pastikan setiap segmen benar-benar dimulai pada **65%–84%** progres segmen sebelumnya:

```ts
const moves = [
  {s: 0,  e: 24, dx: -300, dy:  20, ds:  0.06, dr: -1.0, ez: EZ.amTail},
  {s: 16, e: 42, dx: -300, dy: -24, ds: -0.02, dr:  1.4, ez: EZ.amMid}, // (16 - 0) / 24 = 66.7% Move 1
  {s: 34, e: 60, dx: -300, dy:  18, ds:  0.04, dr: -1.2, ez: EZ.amSym}, // (34 - 16) / (42 - 16) = 69.2% Move 2
];
```

**Checklist Kapan Wajib vs Tidak Boleh Overlapping:**
- **Wajib**: Seluruh rantai kamera (pan, zoom, tilt, whip antar scene), perubahan sudut gerak, dan sambungan transisi antar scene.
- **Jangan / Hati-hati**: *Freeze frame* dramatis yang disengaja mengikuti jeda musik/vokal, animasi mekanis (detak jarum jam, mesin ketik huruf per huruf), dan momen baca teks kecil yang menuntut kestabilan visual (pakai *micro-drift* pelan saja).
