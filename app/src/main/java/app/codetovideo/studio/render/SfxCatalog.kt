package app.codetovideo.studio.render

enum class SfxCategory(val title: String) {
    EXPLAINER_POP("Explainer, Comedy & Pop"),
    LIQUID_GLASS("Liquid Glass & Micro-UI"),
    CINEMA_TRANSITION("Cinema & Transisi"),
    FOLEY_NATURE("Botanical, ASMR & Foley"),
    ACOUSTIC_MELODIC("Akustik & Nada"),
    AMBIENCE_BEDS("Ambience & Weather Beds")
}

data class SfxEntry(
    val id: String,
    val desc: String,
    val category: SfxCategory,
    val isImpact: Boolean = false,
    val isAmbience: Boolean = false
)

data class BgmPresetEntry(
    val id: String,
    val title: String,
    val desc: String,
    val bpm: Int
)

/**
 * Studio Sound Engine v4.0 ("Director's Cut OS") Catalog:
 * - 248 Studio SFX & Foley + 20 Ambience & Weather Beds (268 total in ALL)
 * - 6 Offline Procedural BGM Composer (`music.bed`) presets
 * All IDs work 100% offline via bundled core WAVs + physical-modeling DSP,
 * and every slot supports user MP3/WAV custom overrides + 3D spatial pan, pitch, and room reverb.
 */
object SfxCatalog {
    val BGM_PRESETS: List<BgmPresetEntry> = listOf(
        BgmPresetEntry("none", "Tanpa Procedural BGM", "Tidak menggunakan musik latar prosedural", 0),
        BgmPresetEntry("lofi_warm_piano", "Lo-Fi Warm Piano", "Akor Rhodes & felt piano hangat dengan ritme santai (84 BPM)", 84),
        BgmPresetEntry("editorial_minimal_pad", "Editorial Minimal Pad", "Denyut dokumenter bersih ala Vox/Apple Keynote (108 BPM)", 108),
        BgmPresetEntry("upbeat_explainer_marimba", "Upbeat Explainer Marimba", "Petikan marimba & kalimba ceria untuk video edukasi (116 BPM)", 116),
        BgmPresetEntry("dark_suspense_pulse", "Dark Suspense Pulse", "Sub-bass berdenyut & ketegangan misteri sinematik (96 BPM)", 96),
        BgmPresetEntry("cinematic_emotional_strings", "Cinematic Emotional Strings", "Harmoni cello & string sinematik menyentuh dengan resolusi akor (78 BPM)", 78),
        BgmPresetEntry("playful_toon_plucks", "Playful Toon Plucks", "Pizzicato & pantulan akustik ceria untuk animasi 3D/2D (120 BPM)", 120)
    )

    val ALL: List<SfxEntry> = listOf(
        // --- 1. EXPLAINER, COMEDY & STORYTELLING TIMING (52) ---
        SfxEntry("bubble_pop", "Gelembung pop bersih untuk ikon/bullet", SfxCategory.EXPLAINER_POP),
        SfxEntry("soft_boing", "Pantulan elastis lembut (squash & stretch)", SfxCategory.EXPLAINER_POP),
        SfxEntry("checklist_ding", "Centang selesai dua nada cerah", SfxCategory.EXPLAINER_POP),
        SfxEntry("magnifier_whoosh", "Sapuan kaca pembesar zoom-in", SfxCategory.EXPLAINER_POP),
        SfxEntry("paper_flip", "Balik kartu/kertas explainer cepat", SfxCategory.EXPLAINER_POP),
        SfxEntry("sparkle_chime", "Kilau magis penekanan poin penting", SfxCategory.EXPLAINER_POP),
        SfxEntry("pop", "Pop bulat serbaguna", SfxCategory.EXPLAINER_POP),
        SfxEntry("bubble", "Gelembung air organik", SfxCategory.EXPLAINER_POP),
        SfxEntry("boing_high", "Pantulan karakter ceria nada tinggi", SfxCategory.EXPLAINER_POP),
        SfxEntry("boing_low", "Pantulan objek berat nada rendah", SfxCategory.EXPLAINER_POP),
        SfxEntry("comic_zip", "Geseran cepat teks/karakter masuk", SfxCategory.EXPLAINER_POP),
        SfxEntry("bulb_idea", "Lampu ide menyala hangat", SfxCategory.EXPLAINER_POP),
        SfxEntry("pencil_sketch", "Goresan pensil sketsa singkat", SfxCategory.EXPLAINER_POP),
        SfxEntry("marker_swipe", "Sapuan stabilo/highlighter", SfxCategory.EXPLAINER_POP),
        SfxEntry("badge_unlock", "Lencana prestasi terbuka", SfxCategory.EXPLAINER_POP),
        SfxEntry("step_complete", "Langkah checklist selesai", SfxCategory.EXPLAINER_POP),
        SfxEntry("counter_tick", "Detik cepat angka counter naik", SfxCategory.EXPLAINER_POP),
        SfxEntry("chart_rise", "Grafik naik halus", SfxCategory.EXPLAINER_POP),
        SfxEntry("card_flip", "Kartu berbalik mulus", SfxCategory.EXPLAINER_POP),
        SfxEntry("card_deal", "Membagikan kartu cepat", SfxCategory.EXPLAINER_POP),
        SfxEntry("sticky_note", "Menempel catatan kertas", SfxCategory.EXPLAINER_POP),
        SfxEntry("stamp_hit", "Cap stempel tegas", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("chalk_write", "Goresan kapur papan tulis", SfxCategory.EXPLAINER_POP),
        SfxEntry("bell_soft", "Lonceng tipis ramah", SfxCategory.EXPLAINER_POP),
        SfxEntry("marimba_up", "Dua nada marimba naik", SfxCategory.EXPLAINER_POP),
        SfxEntry("marimba_down", "Dua nada marimba turun", SfxCategory.EXPLAINER_POP),
        // v4.0 Comedy & Storytelling Additions:
        SfxEntry("record_scratch", "Garukan piringan hitam berhenti mendadak (komedi)", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("anime_glint", "Kilatan mata/kacamata anime tajam", SfxCategory.EXPLAINER_POP),
        SfxEntry("cartoon_zip", "Lesatan kartun cepat dengan ekor frekuensi", SfxCategory.EXPLAINER_POP),
        SfxEntry("cartoon_skid", "Rem selip karakter kartun mendadak", SfxCategory.EXPLAINER_POP),
        SfxEntry("comic_bonk", "Ketukan kepala komedi kayu/kelapa bulat", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("suspense_heartbeat", "Detak jantung tegang ganda (lub-dub)", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("dramatic_sting", "Aksen dramatis pengungkapan fakta/plot twist", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("stamp_slam", "Hentakan stempel raksasa bergetar", SfxCategory.EXPLAINER_POP, isImpact = true),
        SfxEntry("notification_ping", "Ping notifikasi pesan masuk bersih", SfxCategory.EXPLAINER_POP),
        SfxEntry("slide_whistle_up", "Peluit luncur naik ekspresif", SfxCategory.EXPLAINER_POP),
        SfxEntry("slide_whistle_down", "Peluit luncur turun kecewa/jatuh", SfxCategory.EXPLAINER_POP),
        SfxEntry("plunger_pop", "Tarikan karet hisap komedi", SfxCategory.EXPLAINER_POP),
        SfxEntry("confetti_burst", "Semburan konfeti perayaan meriah", SfxCategory.EXPLAINER_POP),
        SfxEntry("party_horn_soft", "Aksen terompet perayaan hangat", SfxCategory.EXPLAINER_POP),
        SfxEntry("eye_blink", "Kedipan mata karakter kartun imut", SfxCategory.EXPLAINER_POP),
        SfxEntry("head_shake_wobble", "Goyangan kepala bingung elastis", SfxCategory.EXPLAINER_POP),
        SfxEntry("rubber_stretch", "Tarikan karet ketapel/elastis tegang", SfxCategory.EXPLAINER_POP),
        SfxEntry("spring_bounce_double", "Pantulan per ganda ceria", SfxCategory.EXPLAINER_POP),
        SfxEntry("balloon_inflate", "Tiupan balon membesar bertahap", SfxCategory.EXPLAINER_POP),
        SfxEntry("balloon_squeak", "Decitan balon karet halus", SfxCategory.EXPLAINER_POP),
        SfxEntry("quiz_correct", "Jawaban kuis benar cerah", SfxCategory.EXPLAINER_POP),
        SfxEntry("quiz_wrong_soft", "Jawaban salah rendah namun tidak kasar", SfxCategory.EXPLAINER_POP),
        SfxEntry("timer_ding", "Bel waktu habis jernih", SfxCategory.EXPLAINER_POP),
        SfxEntry("page_turn_crisp", "Balikan halaman buku cerita renyah", SfxCategory.EXPLAINER_POP),
        SfxEntry("highlighter_squeak", "Sapuan spidol di kaca/papan", SfxCategory.EXPLAINER_POP),
        SfxEntry("speech_bubble_appear", "Balon dialog komik muncul kenyal", SfxCategory.EXPLAINER_POP),

        // --- 2. LIQUID GLASS & MICRO-UI (48) ---
        SfxEntry("glass_clink", "Dentingan kaca optik jernih", SfxCategory.LIQUID_GLASS),
        SfxEntry("crystal_tap", "Ketukan kristal halus", SfxCategory.LIQUID_GLASS),
        SfxEntry("mech_key_click", "Klik tombol keyboard mekanik taktil", SfxCategory.LIQUID_GLASS),
        SfxEntry("haptic_tick", "Detik haptic mikro presisi", SfxCategory.LIQUID_GLASS),
        SfxEntry("glass_slide", "Geseran panel kaca buram", SfxCategory.LIQUID_GLASS),
        SfxEntry("taptic_thock", "Pop bulat lembut ala iOS Taptic", SfxCategory.LIQUID_GLASS),
        SfxEntry("tactile_tick", "Detik dial mekanik halus", SfxCategory.LIQUID_GLASS),
        SfxEntry("glass_tap", "Ketukan kaca frosted singkat", SfxCategory.LIQUID_GLASS),
        SfxEntry("click", "Klik antarmuka rapat", SfxCategory.LIQUID_GLASS),
        SfxEntry("type_key", "Ketikan mikro lembut", SfxCategory.LIQUID_GLASS),
        SfxEntry("snap", "Jentikan fokus tajam", SfxCategory.LIQUID_GLASS),
        SfxEntry("glass_shimmer", "Kilau harmonik kaca", SfxCategory.LIQUID_GLASS),
        SfxEntry("crystal_bloom", "Swell Cmaj9 lebar & kristalin", SfxCategory.LIQUID_GLASS),
        SfxEntry("prism_ping", "Ping prisma refraksi halus", SfxCategory.LIQUID_GLASS),
        SfxEntry("ice_chime", "Dentingan kristal es lembut", SfxCategory.LIQUID_GLASS),
        SfxEntry("lens_focus", "Motor fokus lensa optik", SfxCategory.LIQUID_GLASS),
        SfxEntry("shutter", "Rana kamera klasik", SfxCategory.LIQUID_GLASS),
        SfxEntry("camera_focus", "Kunci fokus kamera cepat", SfxCategory.LIQUID_GLASS),
        SfxEntry("dial_notch", "Putaran klik dial presisi", SfxCategory.LIQUID_GLASS),
        SfxEntry("toggle_on", "Saklar aktif naik", SfxCategory.LIQUID_GLASS),
        SfxEntry("toggle_off", "Saklar nonaktif turun", SfxCategory.LIQUID_GLASS),
        SfxEntry("drawer_open", "Panel meluncur terbuka", SfxCategory.LIQUID_GLASS),
        SfxEntry("drawer_close", "Panel meluncur tertutup", SfxCategory.LIQUID_GLASS),
        SfxEntry("frosted_brush", "Sapuan kaca es lembut", SfxCategory.LIQUID_GLASS),
        // v4.0 Apple / Keynote Micro-UI & Liquid Glass Additions:
        SfxEntry("harmonic_swell", "Swell harmoni kaca Keynote elegan", SfxCategory.LIQUID_GLASS),
        SfxEntry("chime_resolve", "Dentingan resolusi kaca premium", SfxCategory.LIQUID_GLASS),
        SfxEntry("vision_pinch", "Klik cubitan jari spasial VisionOS", SfxCategory.LIQUID_GLASS),
        SfxEntry("vision_release", "Lepasan cubitan spasial lembut", SfxCategory.LIQUID_GLASS),
        SfxEntry("airdrop_ripple", "Riak gelombang kirim data kristal", SfxCategory.LIQUID_GLASS),
        SfxEntry("faceid_confirm", "Konfirmasi biometrik dua nada mulus", SfxCategory.LIQUID_GLASS),
        SfxEntry("mag_attach", "Kunci magnetik MagSafe presisi", SfxCategory.LIQUID_GLASS),
        SfxEntry("crown_scroll_fast", "Putaran cepat Digital Crown", SfxCategory.LIQUID_GLASS),
        SfxEntry("glass_card_dock", "Kartu kaca merapat ke dock", SfxCategory.LIQUID_GLASS),
        SfxEntry("glass_card_float", "Kartu kaca melayang naik", SfxCategory.LIQUID_GLASS),
        SfxEntry("spacebar_thock", "Tombol spasi mekanik lubed dalam", SfxCategory.LIQUID_GLASS),
        SfxEntry("enter_key_clack", "Tombol Enter mekanik tegas", SfxCategory.LIQUID_GLASS),
        SfxEntry("trackpad_force_click", "Force-click trackpad dua tahap", SfxCategory.LIQUID_GLASS),
        SfxEntry("hud_radar_blip", "Blip telemetri HUD halus", SfxCategory.LIQUID_GLASS),
        SfxEntry("hud_lock_target", "Kunci target fokus optik", SfxCategory.LIQUID_GLASS),
        SfxEntry("quartz_tick", "Detik jam kuarsa ultra-bersih", SfxCategory.LIQUID_GLASS),
        SfxEntry("velvet_swipe", "Geseran kartu beludru halus", SfxCategory.LIQUID_GLASS),
        SfxEntry("dynamic_island_expand", "Ekspansi kapsul UI organik", SfxCategory.LIQUID_GLASS),
        SfxEntry("dynamic_island_collapse", "Penutupan kapsul UI rapat", SfxCategory.LIQUID_GLASS),
        SfxEntry("liquid_drop_ui", "Tetesan cairan antarmuka jernih", SfxCategory.LIQUID_GLASS),
        SfxEntry("specular_sweep", "Sapuan kilau cahaya di tepi kaca", SfxCategory.LIQUID_GLASS),
        SfxEntry("button_hover_air", "Hembusan mikro saat fokus tombol", SfxCategory.LIQUID_GLASS),
        SfxEntry("modal_chime_open", "Akor pembuka jendela kaca", SfxCategory.LIQUID_GLASS),
        SfxEntry("modal_chime_close", "Akor penutup jendela kaca", SfxCategory.LIQUID_GLASS),

        // --- 3. CINEMA & TRANSITION (52) ---
        SfxEntry("sub_drop", "Jatuhan bass sub sinematik dalam", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("silk_swoosh", "Sapuan udara sutra sinematik", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("whip_pan", "Transisi kamera whip-pan cepat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("tension_riser", "Riser ketegangan menuju klimaks", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("impact_thud", "Hentakan berat teredam tajam", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("tape_stop", "Efek pita berhenti dramatis", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("glitch_burst", "Ledakan glitch digital singkat", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("cinema_boom", "Dentuman sub trailer bioskop", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("air_whoosh", "Angin sinematik Doppler", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("whoosh", "Transisi udara standar", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("whip", "Whip-pan tajam", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("swoosh_soft", "Hembusan transisi super lembut", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("swoosh_deep", "Transisi udara rendah & dalam", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("liquid_morph", "Transisi cair organik", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("bass_hit", "Pukulan bass punchy", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("thud", "Hentakan singkat tegas", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("riser", "Sapuan naik halus", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("braam_low", "Horn bass trailer rendah", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("reverse_cymbal", "Simbal terbalik menuju drop", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("trailer_hit", "Benturan dramatis pembuka", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("metal_slam", "Hentakan logam berat", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("power_down", "Energi turun perlahan", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("power_up", "Energi menyala cepat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("warp_sweep", "Sapuan dimensi cepat", SfxCategory.CINEMA_TRANSITION),
        // v4.0 Cinema & Transitions Additions:
        SfxEntry("metallic_impact", "Benturan baja sinematik bergema", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("anamorphic_flare_swell", "Desiran cahaya lensa anamorphic", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("shutter_gate_clap", "Klep proyektor film 35mm", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("film_reel_spin", "Putaran rol proyektor analog", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("vinyl_crackle_hit", "Sentuhan jarum vinyl hangat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("cyber_data_stream", "Aliran telemetri matriks cepat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("hologram_hum_burst", "Aktivasi proyeksi hologram 3D", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("portal_open_whoosh", "Pusaran dimensi terbuka lebar", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("gravity_wave_drop", "Gelombang gravitasi sub-30Hz", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("dolly_zoom_vertigo", "Tarikan frekuensi dolly-zoom", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("rack_focus_pull", "Desiran cincin fokus kamera sinema", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("speed_ramp_in", "Akselerasi waktu time-warp masuk", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("speed_ramp_out", "Deselerasi slow-motion keluar", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("flashbulb_pop", "Kilatan lampu flash kamera vintage", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("neon_flicker_buzz", "Dengung lampu neon menyala", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("thunder_crack_distant", "Sambaran petir sinematik jauh", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("thunder_strike_close", "Sambaran petir dekat menggelegar", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("underwater_submerge", "Transisi masuk ke bawah permukaan air", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("underwater_emerge", "Transisi muncul dari dalam air", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("wind_howl_sweep", "Hembusan badai melintas stereo", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("flame_whoosh_heavy", "Semburan api obor sinematik", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("ice_freeze_crack", "Retakan pembekuan kristal es cepat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("earth_rumble_short", "Getaran tanah tektonik pendek", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("shockwave_air", "Gelombang kejut udara supersonik", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("reverse_piano_suck", "Hisapan akor piano terbalik", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("reverse_vocal_air", "Hembusan harmoni terbalik halus", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("cinema_taiko_hit", "Tabuhan drum Taiko raksasa", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("cinema_timpani_roll", "Gulungan timpani pembuka babak", SfxCategory.CINEMA_TRANSITION),
        // v5.0 Studio Craft: Editorial, Micro-Haptics, Lab & Cinema Polish Additions (48 entries -> 317 total):
        SfxEntry("cinema_riser_braam", "Riser sinematik halus ke braam tegas", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("cinema_impact_deep", "Hentakan sub-bass bioskop bersih", SfxCategory.CINEMA_TRANSITION, isImpact = true),
        SfxEntry("sub_swell_clean", "Swell sub-bass hangat pembuka judul", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("shutter_flash_snap", "Jepretan rana kamera + kilatan cahaya", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("match_cut_whoosh", "Transisi match-cut udara presisi", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("kinetic_split_slide", "Geseran tirai split-screen presisi", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("iris_portal_open", "Bukaan lensa iris lembut sinematik", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("tape_rewind", "Putaran balik pita kaset analog cepat", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("camera_shutter_pro", "Klik rana kamera mirrorless profesional", SfxCategory.LIQUID_GLASS),
        SfxEntry("apple_pay_chime", "Denting konfirmasi bersih dua nada", SfxCategory.LIQUID_GLASS),
        SfxEntry("notification_harmony", "Notifikasi harmonis lembut tanpa tajam", SfxCategory.LIQUID_GLASS),
        SfxEntry("soft_ui_focus", "Sentuhan fokus halus antar kartu", SfxCategory.LIQUID_GLASS),
        SfxEntry("haptic_confirm_double", "Ketukan haptik ganda konfirmasi", SfxCategory.LIQUID_GLASS),
        SfxEntry("haptic_subtle_tick", "Tick mikro presisi dial kontrol", SfxCategory.LIQUID_GLASS),
        SfxEntry("haptic_error_thud", "Hentakan rendah lembut sinyal gagal", SfxCategory.LIQUID_GLASS),
        SfxEntry("dial_detent_pro", "Klik presisi cincin lensa Leica", SfxCategory.LIQUID_GLASS),
        SfxEntry("editorial_paper_fold", "Lipatan kertas editorial premium", SfxCategory.FOLEY_NATURE),
        SfxEntry("blueprint_ruler_slide", "Geseran penggaris teknis di atas kertas", SfxCategory.FOLEY_NATURE),
        SfxEntry("drafting_pen_stroke", "Goresan halus pena arsitek blueprint", SfxCategory.FOLEY_NATURE),
        SfxEntry("lab_pipette_drop", "Tetesan pipet kaca laboratorium jernih", SfxCategory.FOLEY_NATURE),
        SfxEntry("microscope_dial_click", "Putaran fokus mikroskop klik halus", SfxCategory.FOLEY_NATURE),
        SfxEntry("glass_beaker_tap", "Sentuhan gelas ukur kaca laboratorium", SfxCategory.FOLEY_NATURE),
        SfxEntry("cardboard_open", "Bukaan lipatan kardus kemasan bersih", SfxCategory.FOLEY_NATURE),
        SfxEntry("scissor_cut", "Potongan gunting tajam rapi", SfxCategory.FOLEY_NATURE),
        SfxEntry("root_grow_creak", "Derit halus pertumbuhan akar tanaman", SfxCategory.FOLEY_NATURE),
        SfxEntry("dew_drop_plink", "Tetes embun jernih mengenai daun", SfxCategory.FOLEY_NATURE),
        SfxEntry("seed_pop", "Letupan kecil benih berkecambah", SfxCategory.FOLEY_NATURE),
        SfxEntry("branch_snap", "Patahan ranting kayu kering natural", SfxCategory.FOLEY_NATURE),
        SfxEntry("cat_meow_cute", "Suara meong halus ekspresif animasi", SfxCategory.EXPLAINER_POP),
        SfxEntry("cat_meow_shock", "Meong kaget naik nada cepat", SfxCategory.EXPLAINER_POP),
        SfxEntry("cat_hiss_short", "Desis kucing pendek dramatis", SfxCategory.EXPLAINER_POP),
        SfxEntry("shrimp_sonic_snap", "Jentikan kavitasi udang pistol tajam", SfxCategory.FOLEY_NATURE, isImpact = true),
        SfxEntry("sonar_ping", "Pantulan sonar bawah laut jernih", SfxCategory.CINEMA_TRANSITION),
        SfxEntry("whale_distant_call", "Gema nyanyian paus laut dalam", SfxCategory.FOLEY_NATURE),
        SfxEntry("crab_claw_click", "Jepitan capit kepiting klik organik", SfxCategory.FOLEY_NATURE),
        SfxEntry("bee_buzz_pass", "Dengung lebah melintas stereo cepat", SfxCategory.FOLEY_NATURE),
        SfxEntry("sad_trombone", "Trombon turun komedi klasik halus", SfxCategory.EXPLAINER_POP),
        SfxEntry("cricket_awkward", "Suara jangkrik momen canggung", SfxCategory.EXPLAINER_POP),
        SfxEntry("jaw_drop_slide", "Slide turun dramatis ekspresi kaget", SfxCategory.EXPLAINER_POP),
        SfxEntry("thought_cloud_puff", "Kepulan lembut awan pikiran muncul", SfxCategory.EXPLAINER_POP),
        SfxEntry("slapstick_whack", "Pukulan komedi ringan tidak kasar", SfxCategory.EXPLAINER_POP),
        SfxEntry("cartoon_tiptoe", "Langkah mengendap pizzicato lucu", SfxCategory.EXPLAINER_POP),
        SfxEntry("magic_poof", "Kilau kepulan sulap hangat", SfxCategory.EXPLAINER_POP),
        SfxEntry("stinger_clean_resolve", "Akor stinger penutup bersih modern", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("marimba_editorial_cue", "Aksen marimba hangat pembuka bab", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("felt_piano_cadence", "Kadens piano felt penutup tenang", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("acoustic_snap_clean", "Jentikan jari akustik studio bersih", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("harp_bloom_soft", "Mekar akor harpa lembut transisi", SfxCategory.ACOUSTIC_MELODIC),

        // --- 4. BOTANICAL, ASMR & ORGANIC FOLEY (58) ---
        SfxEntry("water_drop", "Satu tetes embun bersih", SfxCategory.FOLEY_NATURE),
        SfxEntry("soil_crunch", "Tekstur tanah & pasir digali", SfxCategory.FOLEY_NATURE),
        SfxEntry("soft_wind_gust", "Hembusan angin alami lembut", SfxCategory.FOLEY_NATURE),
        SfxEntry("wood_tap", "Ketukan kayu akustik hangat", SfxCategory.FOLEY_NATURE),
        SfxEntry("paper_slide", "Geseran kertas editorial", SfxCategory.FOLEY_NATURE),
        SfxEntry("page_flip", "Balik halaman buku singkat", SfxCategory.FOLEY_NATURE),
        SfxEntry("leaf_rustle", "Gemerisik dedaunan segar", SfxCategory.FOLEY_NATURE),
        SfxEntry("stone_clack", "Benturan batu kecil organik", SfxCategory.FOLEY_NATURE),
        SfxEntry("footstep_gravel", "Langkah kaki di kerikil", SfxCategory.FOLEY_NATURE),
        SfxEntry("footstep_wood", "Langkah kaki di lantai kayu", SfxCategory.FOLEY_NATURE),
        SfxEntry("rain_plip", "Tetes hujan di permukaan air", SfxCategory.FOLEY_NATURE),
        SfxEntry("stream_splash", "Cipratan air jernih singkat", SfxCategory.FOLEY_NATURE),
        SfxEntry("ceramic_clink", "Sentuhan keramik halus", SfxCategory.FOLEY_NATURE),
        SfxEntry("fabric_brush", "Gesekan kain lembut", SfxCategory.FOLEY_NATURE),
        SfxEntry("zipper_fast", "Tarikan ritsleting cepat", SfxCategory.FOLEY_NATURE),
        SfxEntry("coin_spin", "Putaran koin metalik halus", SfxCategory.FOLEY_NATURE),
        SfxEntry("match_strike", "Goresan korek api", SfxCategory.FOLEY_NATURE),
        SfxEntry("fire_crackle", "Letupan kecil api unggun", SfxCategory.FOLEY_NATURE),
        SfxEntry("heartbeat_sub", "Detak jantung rendah dramatis", SfxCategory.FOLEY_NATURE, isImpact = true),
        SfxEntry("clock_tick", "Detak jam dinding akurat", SfxCategory.FOLEY_NATURE),
        // v4.0 Botanical & ASMR Foley Additions:
        SfxEntry("pruning_snip", "Gunting pangkas ranting tanaman tajam (ASMR)", SfxCategory.FOLEY_NATURE),
        SfxEntry("mist_spray", "Semprotan kabut air sprayer daun halus", SfxCategory.FOLEY_NATURE),
        SfxEntry("soil_pour", "Menuang tanah kompos/media tanam ke pot", SfxCategory.FOLEY_NATURE),
        SfxEntry("soil_squeeze", "Meremas tanah lembab subur (ASMR)", SfxCategory.FOLEY_NATURE),
        SfxEntry("leaf_crunch_dry", "Meremas daun kering renyah", SfxCategory.FOLEY_NATURE),
        SfxEntry("dew_drop", "Tetesan embun pagi jatuh dari ujung daun", SfxCategory.FOLEY_NATURE),
        SfxEntry("root_grow", "Keriut organik akar menembus tanah", SfxCategory.FOLEY_NATURE),
        SfxEntry("cardboard_rub", "Gesekan kardus kemasan unboxing", SfxCategory.FOLEY_NATURE),
        SfxEntry("terracotta_tap", "Ketukan pot tanah liat terakota", SfxCategory.FOLEY_NATURE),
        SfxEntry("terracotta_slide", "Geseran pot keramik di meja kayu", SfxCategory.FOLEY_NATURE),
        SfxEntry("watering_can_shower", "Kucuran gemericik penyiram tanaman", SfxCategory.FOLEY_NATURE),
        SfxEntry("seed_scatter", "Taburan benih biji-bijian ke tanah", SfxCategory.FOLEY_NATURE),
        SfxEntry("trowel_dig", "Sekop kecil menggali media tanam", SfxCategory.FOLEY_NATURE),
        SfxEntry("stem_snap_fresh", "Patahan batang tanaman segar berair", SfxCategory.FOLEY_NATURE),
        SfxEntry("moss_press", "Menekan lumut basah lembut", SfxCategory.FOLEY_NATURE),
        SfxEntry("pebble_drop_soil", "Kerikil drainase jatuh ke dasar pot", SfxCategory.FOLEY_NATURE),
        SfxEntry("wood_branch_creak", "Derit dahan pohon tertiup angin", SfxCategory.FOLEY_NATURE),
        SfxEntry("bamboo_clack", "Ketukan bambu taman zen", SfxCategory.FOLEY_NATURE),
        SfxEntry("water_bubble_up", "Gelembung udara naik dari tanah basah", SfxCategory.FOLEY_NATURE),
        SfxEntry("fertilizer_fizz", "Desis larut nutrisi pupuk cair", SfxCategory.FOLEY_NATURE),
        SfxEntry("coffee_pour", "Tuangan cairan hangat ke cangkir", SfxCategory.FOLEY_NATURE),
        SfxEntry("ice_cubes_glass", "Es batu beradu di dalam gelas", SfxCategory.FOLEY_NATURE),
        SfxEntry("book_close_thump", "Menutup buku tebal bersampul kulit", SfxCategory.FOLEY_NATURE),
        SfxEntry("fountain_pen_write", "Goresan pena tinta di kertas tekstur", SfxCategory.FOLEY_NATURE),
        SfxEntry("wax_seal_press", "Menekan segel lilin surat", SfxCategory.FOLEY_NATURE),
        SfxEntry("scissors_paper_cut", "Gunting memotong kertas bersih", SfxCategory.FOLEY_NATURE),
        SfxEntry("box_tape_peel", "Menarik lakban kardus", SfxCategory.FOLEY_NATURE),
        SfxEntry("velcro_rip_soft", "Bukaan perekat velcro pendek", SfxCategory.FOLEY_NATURE),
        SfxEntry("leather_creak", "Derit kursi/tas kulit", SfxCategory.FOLEY_NATURE),
        SfxEntry("coin_drop_table", "Koin jatuh memantul di meja kayu", SfxCategory.FOLEY_NATURE),
        SfxEntry("keys_jingle_soft", "Gemerincing halus kunci saku", SfxCategory.FOLEY_NATURE),
        SfxEntry("cup_set_saucer", "Meletakkan cangkir di piring kecil", SfxCategory.FOLEY_NATURE),
        SfxEntry("brush_sweep_dust", "Kuas membersihkan debu halus", SfxCategory.FOLEY_NATURE),
        SfxEntry("sand_pour_hourglass", "Aliran pasir jam pasir", SfxCategory.FOLEY_NATURE),
        SfxEntry("shell_clink", "Kerang pantai bersentuhan", SfxCategory.FOLEY_NATURE),
        SfxEntry("bird_wing_flutter", "Kepakan sayap burung terbang", SfxCategory.FOLEY_NATURE),
        SfxEntry("cat_purr_short", "Dengkuran kucing hangat singkat", SfxCategory.FOLEY_NATURE),
        SfxEntry("shrimp_tail_flick", "Kibasan air udang/ikan di akuarium", SfxCategory.FOLEY_NATURE),

        // --- 5. ACOUSTIC & MUSICAL ACCENTS (38) ---
        SfxEntry("felt_pluck", "Petikan piano felt hangat", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("kalimba_note", "Nada kalimba organik", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("chime", "Akor harpa penutup halus", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("ding", "Aksen dua nada bersih", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("bloom", "Swell harmoni hangat", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("sparkle", "Arpeggio berkilau tinggi", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("harp_gliss", "Glissando harpa naik elegan", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("piano_warm", "Akor piano hangat sinematik", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("piano_high", "Nada piano atas jernih", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("cello_swell", "Gesekan cello rendah ekspresif", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("guitar_harmonic", "Harmonik gitar akustik bersih", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("celesta_twinkle", "Kilauan celesta dongeng", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("bell_crystal", "Lonceng kristal murni", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("chord_resolve", "Akor penutup resolusi mayor", SfxCategory.ACOUSTIC_MELODIC),
        // v4.0 Acoustic & Melodic Additions:
        SfxEntry("rhodes_chord_warm", "Akor Rhodes neo-soul hangat", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("marimba_roll_happy", "Trill marimba kayu bahagia", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("vibraphone_shimmer", "Akor vibraphone jazz lembut", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("pizzicato_pluck", "Petikan biola pizzicato ceria", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("pizzicato_walk", "Dua langkah pizzicato bercerita", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("nylon_guitar_strum", "Genjrengan lembut gitar nilon", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("ukulele_bright_chord", "Akor ukulele cerah tropis", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("kalimba_arpeggio", "Arpeggio kalimba menenangkan", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("music_box_phrase", "Frasa kotak musik nostalgia", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("singing_bowl_zen", "Dengung mangkuk Tibet meditasi", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("wind_chime_breeze", "Lonceng angin teras teduh", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("piano_mystery_minor", "Akor piano minor penuh tanda tanya", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("piano_discovery_maj9", "Akor piano pencerahan Cmaj9", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("piano_octave_drop", "Nada bass piano oktaf tegas", SfxCategory.ACOUSTIC_MELODIC, isImpact = true),
        SfxEntry("violin_harmonic_high", "Harmonik biola tinggi tegang", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("brass_warm_swell", "Swell French horn sinematik", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("flute_air_note", "Tiupan suling bambu organik", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("handpan_ding", "Ketukan nada handpan eksotis", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("glockenspiel_star", "Kilau glockenspiel bintang jatuh", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("harp_mystery_down", "Glissando harpa turun mimpi", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("acoustic_bass_slide", "Slide bass akustik hangat", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("cajon_soft_groove", "Ketukan kayu cajon akustik", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("brush_snare_swirl", "Sapuan sikat snare jazz", SfxCategory.ACOUSTIC_MELODIC),
        SfxEntry("outro_logo_mnemonic", "Akor identitas brand penutup video", SfxCategory.ACOUSTIC_MELODIC),

        // --- 6. AMBIENCE & WEATHER BEDS (20) ---
        SfxEntry("keynote_pulse", "Akor hangat berjalan + denyut lembut", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("documentary_pulse", "Petikan ritmis ala Vox / edukasi", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("botanical_air", "Angin halus + harmoni organik", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("lofi_garden", "Rhodes santai + tekstur hangat", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("ios_glass_chimes", "Pad kaca kristalin ala Keynote", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("warm_pad", "Pad Cmaj9 hangat serbaguna", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("dark_cinema", "Sub drone gelap sinematik", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("warm_editorial_hum", "Hum editorial hangat untuk narasi", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("room_tone", "Room tone studio natural halus", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("soft_wind", "Angin alam lembut & luas", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("soil_nature", "Tekstur alam bawah tanah & hutan", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("night_rain", "Hujan malam tenang teredam", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("deep_space", "Drone kosmik atmosfer dalam", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("tech_minimal", "Denyut teknologi minimalis bersih", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("acoustic_studio", "Harmoni akustik hangat organik", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        // v4.0 Weather & Atmospheric Beds Additions:
        SfxEntry("soft_rain", "Rintik hujan lembut menenangkan & atmosfer basah", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("heavy_thunder_rumble", "Gemuruh petir kejauhan & badai sinematik", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("underwater_bubbles", "Arus bawah air dalam & gelembung organik", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("night_crickets", "Suasana malam pedesaan & jangkrik harmonis", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("warm_room_tone", "Atmosfer ruangan akustik kayu hangat", SfxCategory.AMBIENCE_BEDS, isAmbience = true),
        SfxEntry("dark_cinema_drone", "Drone ketegangan bioskop IMAX sub-bass", SfxCategory.AMBIENCE_BEDS, isAmbience = true)
    )

    val SFX_ONLY: List<SfxEntry> = ALL.filter { !it.isAmbience }
    val AMBIENCE_ONLY: List<SfxEntry> = ALL.filter { it.isAmbience }
    private val ALL_IDS: Set<String> = ALL.map { it.id }.toSet()
    private val IMPACT_IDS: Set<String> = ALL.filter { it.isImpact }.map { it.id }.toSet()

    private val EXPLICIT_ALIASES: Map<String, String> = mapOf(
        "whoosh_cinematic" to "whip_pan",
        "whoosh" to "air_whoosh",
        "whoosh_soft" to "silk_swoosh",
        "whoosh_fast" to "whip_pan",
        "swoosh" to "silk_swoosh",
        "swoosh_soft" to "silk_swoosh",
        "impact_sub" to "sub_drop",
        "impact_deep" to "cinema_impact_deep",
        "impact_hit" to "impact_thud",
        "impact" to "impact_thud",
        "sub_hit" to "sub_drop",
        "bass_drop" to "sub_drop",
        "ui_pop" to "bubble_pop",
        "pop" to "bubble_pop",
        "pop_soft" to "bubble_pop",
        "riser_hit" to "cinema_riser_braam",
        "riser" to "tension_riser",
        "riser_cinematic" to "cinema_riser_braam",
        "click_soft" to "haptic_tick",
        "click" to "haptic_tick",
        "ui_click" to "haptic_tick",
        "ui_tick" to "haptic_subtle_tick",
        "tap_glass" to "glass_tap",
        "shutter_snap" to "camera_shutter_pro",
        "camera_shutter" to "camera_shutter_pro",
        "chime_resolve" to "stinger_clean_resolve",
        "chime_soft" to "chime",
        "sparkle_resolve" to "sparkle_chime",
        "paper_slide_soft" to "paper_slide",
        "key_click" to "mech_key_click",
        "typing" to "mech_key_click",
        "ding" to "checklist_ding",
        "success_chime" to "apple_pay_chime"
    )

    fun resolveAlias(rawId: String): String {
        val cleaned = rawId.trim().lowercase()
            .replace('-', '_')
            .replace(' ', '_')
            .replace(Regex("[^a-z0-9_]"), "")
        if (cleaned.isEmpty()) return "haptic_tick"
        if (cleaned in ALL_IDS) return cleaned
        EXPLICIT_ALIASES[cleaned]?.let { return it }

        return when {
            cleaned.contains("whip") || cleaned.contains("whoosh_cin") || cleaned.contains("fast_whoosh") -> "whip_pan"
            cleaned.contains("whoosh") || cleaned.contains("swoosh") || cleaned.contains("swipe") -> "silk_swoosh"
            cleaned.contains("riser") || cleaned.contains("swell") || cleaned.contains("build") -> "tension_riser"
            cleaned.contains("braam") || cleaned.contains("boom") -> "cinema_boom"
            cleaned.contains("sub") || cleaned.contains("bass") -> "sub_drop"
            cleaned.contains("impact") || cleaned.contains("thud") || cleaned.contains("slam") || cleaned.contains("hit") -> "impact_thud"
            cleaned.contains("pop") || cleaned.contains("bubble") -> "bubble_pop"
            cleaned.contains("shutter") || cleaned.contains("flash") || cleaned.contains("snap") -> "camera_shutter_pro"
            cleaned.contains("glass") || cleaned.contains("crystal") -> "glass_tap"
            cleaned.contains("paper") || cleaned.contains("page") || cleaned.contains("book") -> "paper_flip"
            cleaned.contains("key") || cleaned.contains("type") -> "mech_key_click"
            cleaned.contains("sparkle") || cleaned.contains("magic") || cleaned.contains("shimmer") -> "sparkle_chime"
            cleaned.contains("chime") || cleaned.contains("bell") || cleaned.contains("ding") -> "chime"
            cleaned.contains("resolve") || cleaned.contains("stinger") || cleaned.contains("outro") -> "stinger_clean_resolve"
            cleaned.contains("water") || cleaned.contains("drop") || cleaned.contains("liquid") -> "water_drop"
            cleaned.contains("glitch") || cleaned.contains("digital") || cleaned.contains("cyber") -> "glitch_burst"
            cleaned.contains("tick") || cleaned.contains("click") || cleaned.contains("tap") || cleaned.contains("ui") -> "haptic_tick"
            else -> "haptic_tick"
        }
    }

    fun byCategory(category: SfxCategory): List<SfxEntry> = ALL.filter { it.category == category }

    fun isImpactSfx(sfxId: String): Boolean = resolveAlias(sfxId) in IMPACT_IDS

    fun compactPromptList(): String = buildString {
        SfxCategory.entries.forEach { cat ->
            val ids = byCategory(cat).joinToString(", ") { it.id }
            appendLine("- **${cat.title}**: $ids")
        }
        val bgmIds = BGM_PRESETS.filter { it.id != "none" }.joinToString(", ") { "${it.id} (${it.bpm} BPM)" }
        appendLine("- **Procedural BGM (`music.bed`)**: $bgmIds")
    }
}
