"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/audio/audioWorker.ts
var import_node_worker_threads = require("node:worker_threads");

// electron/audio/proceduralAudioEngine.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");

// src/data/generated/sfxCatalogData.ts
var BUNDLED_WAV_IDS = ["air_whoosh", "bubble_pop", "checklist_ding", "chime", "cinema_boom", "crystal_tap", "glass_clink", "glass_slide", "glass_tap", "glitch_burst", "haptic_tick", "impact_thud", "magnifier_whoosh", "mech_key_click", "paper_flip", "silk_swoosh", "soft_boing", "sparkle_chime", "sub_drop", "taptic_thock", "tension_riser", "water_drop", "whip_pan", "wood_tap"];
var SFX_CATALOG_DATA = [
  {
    "id": "bubble_pop",
    "desc": "Gelembung pop bersih untuk ikon/bullet",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_boing",
    "desc": "Pantulan elastis lembut (squash & stretch)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "checklist_ding",
    "desc": "Centang selesai dua nada cerah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "magnifier_whoosh",
    "desc": "Sapuan kaca pembesar zoom-in",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "paper_flip",
    "desc": "Balik kartu/kertas explainer cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sparkle_chime",
    "desc": "Kilau magis penekanan poin penting",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pop",
    "desc": "Pop bulat serbaguna",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bubble",
    "desc": "Gelembung air organik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "boing_high",
    "desc": "Pantulan karakter ceria nada tinggi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "boing_low",
    "desc": "Pantulan objek berat nada rendah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "comic_zip",
    "desc": "Geseran cepat teks/karakter masuk",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bulb_idea",
    "desc": "Lampu ide menyala hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pencil_sketch",
    "desc": "Goresan pensil sketsa singkat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marker_swipe",
    "desc": "Sapuan stabilo/highlighter",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "badge_unlock",
    "desc": "Lencana prestasi terbuka",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "step_complete",
    "desc": "Langkah checklist selesai",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "counter_tick",
    "desc": "Detik cepat angka counter naik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chart_rise",
    "desc": "Grafik naik halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "card_flip",
    "desc": "Kartu berbalik mulus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "card_deal",
    "desc": "Membagikan kartu cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sticky_note",
    "desc": "Menempel catatan kertas",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stamp_hit",
    "desc": "Cap stempel tegas",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "chalk_write",
    "desc": "Goresan kapur papan tulis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bell_soft",
    "desc": "Lonceng tipis ramah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_up",
    "desc": "Dua nada marimba naik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_down",
    "desc": "Dua nada marimba turun",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "record_scratch",
    "desc": "Garukan piringan hitam berhenti mendadak (komedi)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "anime_glint",
    "desc": "Kilatan mata/kacamata anime tajam",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_zip",
    "desc": "Lesatan kartun cepat dengan ekor frekuensi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_skid",
    "desc": "Rem selip karakter kartun mendadak",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "comic_bonk",
    "desc": "Ketukan kepala komedi kayu/kelapa bulat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "suspense_heartbeat",
    "desc": "Detak jantung tegang ganda (lub-dub)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "dramatic_sting",
    "desc": "Aksen dramatis pengungkapan fakta/plot twist",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "stamp_slam",
    "desc": "Hentakan stempel raksasa bergetar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "notification_ping",
    "desc": "Ping notifikasi pesan masuk bersih",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slide_whistle_up",
    "desc": "Peluit luncur naik ekspresif",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slide_whistle_down",
    "desc": "Peluit luncur turun kecewa/jatuh",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "plunger_pop",
    "desc": "Tarikan karet hisap komedi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "confetti_burst",
    "desc": "Semburan konfeti perayaan meriah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "party_horn_soft",
    "desc": "Aksen terompet perayaan hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "eye_blink",
    "desc": "Kedipan mata karakter kartun imut",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "head_shake_wobble",
    "desc": "Goyangan kepala bingung elastis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rubber_stretch",
    "desc": "Tarikan karet ketapel/elastis tegang",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "spring_bounce_double",
    "desc": "Pantulan per ganda ceria",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "balloon_inflate",
    "desc": "Tiupan balon membesar bertahap",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "balloon_squeak",
    "desc": "Decitan balon karet halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quiz_correct",
    "desc": "Jawaban kuis benar cerah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quiz_wrong_soft",
    "desc": "Jawaban salah rendah namun tidak kasar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "timer_ding",
    "desc": "Bel waktu habis jernih",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "page_turn_crisp",
    "desc": "Balikan halaman buku cerita renyah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "highlighter_squeak",
    "desc": "Sapuan spidol di kaca/papan",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speech_bubble_appear",
    "desc": "Balon dialog komik muncul kenyal",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_clink",
    "desc": "Dentingan kaca optik jernih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crystal_tap",
    "desc": "Ketukan kristal halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mech_key_click",
    "desc": "Klik tombol keyboard mekanik taktil",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_tick",
    "desc": "Detik haptic mikro presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_slide",
    "desc": "Geseran panel kaca buram",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "taptic_thock",
    "desc": "Pop bulat lembut ala iOS Taptic",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tactile_tick",
    "desc": "Detik dial mekanik halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_tap",
    "desc": "Ketukan kaca frosted singkat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "click",
    "desc": "Klik antarmuka rapat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "type_key",
    "desc": "Ketikan mikro lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "snap",
    "desc": "Jentikan fokus tajam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_shimmer",
    "desc": "Kilau harmonik kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crystal_bloom",
    "desc": "Swell Cmaj9 lebar & kristalin",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "prism_ping",
    "desc": "Ping prisma refraksi halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_chime",
    "desc": "Dentingan kristal es lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "lens_focus",
    "desc": "Motor fokus lensa optik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter",
    "desc": "Rana kamera klasik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "camera_focus",
    "desc": "Kunci fokus kamera cepat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dial_notch",
    "desc": "Putaran klik dial presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "toggle_on",
    "desc": "Saklar aktif naik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "toggle_off",
    "desc": "Saklar nonaktif turun",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drawer_open",
    "desc": "Panel meluncur terbuka",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drawer_close",
    "desc": "Panel meluncur tertutup",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "frosted_brush",
    "desc": "Sapuan kaca es lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harmonic_swell",
    "desc": "Swell harmoni kaca Keynote elegan",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chime_resolve",
    "desc": "Dentingan resolusi kaca premium",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vision_pinch",
    "desc": "Klik cubitan jari spasial VisionOS",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vision_release",
    "desc": "Lepasan cubitan spasial lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "airdrop_ripple",
    "desc": "Riak gelombang kirim data kristal",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "faceid_confirm",
    "desc": "Konfirmasi biometrik dua nada mulus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mag_attach",
    "desc": "Kunci magnetik MagSafe presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crown_scroll_fast",
    "desc": "Putaran cepat Digital Crown",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_card_dock",
    "desc": "Kartu kaca merapat ke dock",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_card_float",
    "desc": "Kartu kaca melayang naik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "spacebar_thock",
    "desc": "Tombol spasi mekanik lubed dalam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "enter_key_clack",
    "desc": "Tombol Enter mekanik tegas",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trackpad_force_click",
    "desc": "Force-click trackpad dua tahap",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hud_radar_blip",
    "desc": "Blip telemetri HUD halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hud_lock_target",
    "desc": "Kunci target fokus optik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quartz_tick",
    "desc": "Detik jam kuarsa ultra-bersih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "velvet_swipe",
    "desc": "Geseran kartu beludru halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dynamic_island_expand",
    "desc": "Ekspansi kapsul UI organik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dynamic_island_collapse",
    "desc": "Penutupan kapsul UI rapat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "liquid_drop_ui",
    "desc": "Tetesan cairan antarmuka jernih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "specular_sweep",
    "desc": "Sapuan kilau cahaya di tepi kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "button_hover_air",
    "desc": "Hembusan mikro saat fokus tombol",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "modal_chime_open",
    "desc": "Akor pembuka jendela kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "modal_chime_close",
    "desc": "Akor penutup jendela kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sub_drop",
    "desc": "Jatuhan bass sub sinematik dalam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "silk_swoosh",
    "desc": "Sapuan udara sutra sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whip_pan",
    "desc": "Transisi kamera whip-pan cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tension_riser",
    "desc": "Riser ketegangan menuju klimaks",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "impact_thud",
    "desc": "Hentakan berat teredam tajam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "tape_stop",
    "desc": "Efek pita berhenti dramatis",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glitch_burst",
    "desc": "Ledakan glitch digital singkat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "cinema_boom",
    "desc": "Dentuman sub trailer bioskop",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "air_whoosh",
    "desc": "Angin sinematik Doppler",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whoosh",
    "desc": "Transisi udara standar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whip",
    "desc": "Whip-pan tajam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "swoosh_soft",
    "desc": "Hembusan transisi super lembut",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "swoosh_deep",
    "desc": "Transisi udara rendah & dalam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "liquid_morph",
    "desc": "Transisi cair organik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bass_hit",
    "desc": "Pukulan bass punchy",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "thud",
    "desc": "Hentakan singkat tegas",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "riser",
    "desc": "Sapuan naik halus",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "braam_low",
    "desc": "Horn bass trailer rendah",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "reverse_cymbal",
    "desc": "Simbal terbalik menuju drop",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trailer_hit",
    "desc": "Benturan dramatis pembuka",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "metal_slam",
    "desc": "Hentakan logam berat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "power_down",
    "desc": "Energi turun perlahan",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "power_up",
    "desc": "Energi menyala cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "warp_sweep",
    "desc": "Sapuan dimensi cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "metallic_impact",
    "desc": "Benturan baja sinematik bergema",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "anamorphic_flare_swell",
    "desc": "Desiran cahaya lensa anamorphic",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter_gate_clap",
    "desc": "Klep proyektor film 35mm",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "film_reel_spin",
    "desc": "Putaran rol proyektor analog",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vinyl_crackle_hit",
    "desc": "Sentuhan jarum vinyl hangat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cyber_data_stream",
    "desc": "Aliran telemetri matriks cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hologram_hum_burst",
    "desc": "Aktivasi proyeksi hologram 3D",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "portal_open_whoosh",
    "desc": "Pusaran dimensi terbuka lebar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "gravity_wave_drop",
    "desc": "Gelombang gravitasi sub-30Hz",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "dolly_zoom_vertigo",
    "desc": "Tarikan frekuensi dolly-zoom",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rack_focus_pull",
    "desc": "Desiran cincin fokus kamera sinema",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speed_ramp_in",
    "desc": "Akselerasi waktu time-warp masuk",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speed_ramp_out",
    "desc": "Deselerasi slow-motion keluar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flashbulb_pop",
    "desc": "Kilatan lampu flash kamera vintage",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "neon_flicker_buzz",
    "desc": "Dengung lampu neon menyala",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "thunder_crack_distant",
    "desc": "Sambaran petir sinematik jauh",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "thunder_strike_close",
    "desc": "Sambaran petir dekat menggelegar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "underwater_submerge",
    "desc": "Transisi masuk ke bawah permukaan air",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "underwater_emerge",
    "desc": "Transisi muncul dari dalam air",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wind_howl_sweep",
    "desc": "Hembusan badai melintas stereo",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flame_whoosh_heavy",
    "desc": "Semburan api obor sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_freeze_crack",
    "desc": "Retakan pembekuan kristal es cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "earth_rumble_short",
    "desc": "Getaran tanah tektonik pendek",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "shockwave_air",
    "desc": "Gelombang kejut udara supersonik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "reverse_piano_suck",
    "desc": "Hisapan akor piano terbalik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "reverse_vocal_air",
    "desc": "Hembusan harmoni terbalik halus",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_taiko_hit",
    "desc": "Tabuhan drum Taiko raksasa",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "cinema_timpani_roll",
    "desc": "Gulungan timpani pembuka babak",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_riser_braam",
    "desc": "Riser sinematik halus ke braam tegas",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_impact_deep",
    "desc": "Hentakan sub-bass bioskop bersih",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "sub_swell_clean",
    "desc": "Swell sub-bass hangat pembuka judul",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter_flash_snap",
    "desc": "Jepretan rana kamera + kilatan cahaya",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "match_cut_whoosh",
    "desc": "Transisi match-cut udara presisi",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kinetic_split_slide",
    "desc": "Geseran tirai split-screen presisi",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "iris_portal_open",
    "desc": "Bukaan lensa iris lembut sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tape_rewind",
    "desc": "Putaran balik pita kaset analog cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "camera_shutter_pro",
    "desc": "Klik rana kamera mirrorless profesional",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "apple_pay_chime",
    "desc": "Denting konfirmasi bersih dua nada",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "notification_harmony",
    "desc": "Notifikasi harmonis lembut tanpa tajam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_ui_focus",
    "desc": "Sentuhan fokus halus antar kartu",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_confirm_double",
    "desc": "Ketukan haptik ganda konfirmasi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_subtle_tick",
    "desc": "Tick mikro presisi dial kontrol",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_error_thud",
    "desc": "Hentakan rendah lembut sinyal gagal",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dial_detent_pro",
    "desc": "Klik presisi cincin lensa Leica",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "editorial_paper_fold",
    "desc": "Lipatan kertas editorial premium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "blueprint_ruler_slide",
    "desc": "Geseran penggaris teknis di atas kertas",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drafting_pen_stroke",
    "desc": "Goresan halus pena arsitek blueprint",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "lab_pipette_drop",
    "desc": "Tetesan pipet kaca laboratorium jernih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "microscope_dial_click",
    "desc": "Putaran fokus mikroskop klik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_beaker_tap",
    "desc": "Sentuhan gelas ukur kaca laboratorium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cardboard_open",
    "desc": "Bukaan lipatan kardus kemasan bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "scissor_cut",
    "desc": "Potongan gunting tajam rapi",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "root_grow_creak",
    "desc": "Derit halus pertumbuhan akar tanaman",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dew_drop_plink",
    "desc": "Tetes embun jernih mengenai daun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "seed_pop",
    "desc": "Letupan kecil benih berkecambah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "branch_snap",
    "desc": "Patahan ranting kayu kering natural",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_meow_cute",
    "desc": "Suara meong halus ekspresif animasi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_meow_shock",
    "desc": "Meong kaget naik nada cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_hiss_short",
    "desc": "Desis kucing pendek dramatis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shrimp_sonic_snap",
    "desc": "Jentikan kavitasi udang pistol tajam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "sonar_ping",
    "desc": "Pantulan sonar bawah laut jernih",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whale_distant_call",
    "desc": "Gema nyanyian paus laut dalam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crab_claw_click",
    "desc": "Jepitan capit kepiting klik organik",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bee_buzz_pass",
    "desc": "Dengung lebah melintas stereo cepat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sad_trombone",
    "desc": "Trombon turun komedi klasik halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cricket_awkward",
    "desc": "Suara jangkrik momen canggung",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "jaw_drop_slide",
    "desc": "Slide turun dramatis ekspresi kaget",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "thought_cloud_puff",
    "desc": "Kepulan lembut awan pikiran muncul",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slapstick_whack",
    "desc": "Pukulan komedi ringan tidak kasar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_tiptoe",
    "desc": "Langkah mengendap pizzicato lucu",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "magic_poof",
    "desc": "Kilau kepulan sulap hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stinger_clean_resolve",
    "desc": "Akor stinger penutup bersih modern",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_editorial_cue",
    "desc": "Aksen marimba hangat pembuka bab",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "felt_piano_cadence",
    "desc": "Kadens piano felt penutup tenang",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "acoustic_snap_clean",
    "desc": "Jentikan jari akustik studio bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_bloom_soft",
    "desc": "Mekar akor harpa lembut transisi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "water_drop",
    "desc": "Satu tetes embun bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_crunch",
    "desc": "Tekstur tanah & pasir digali",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_wind_gust",
    "desc": "Hembusan angin alami lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wood_tap",
    "desc": "Ketukan kayu akustik hangat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "paper_slide",
    "desc": "Geseran kertas editorial",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "page_flip",
    "desc": "Balik halaman buku singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leaf_rustle",
    "desc": "Gemerisik dedaunan segar",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stone_clack",
    "desc": "Benturan batu kecil organik",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "footstep_gravel",
    "desc": "Langkah kaki di kerikil",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "footstep_wood",
    "desc": "Langkah kaki di lantai kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rain_plip",
    "desc": "Tetes hujan di permukaan air",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stream_splash",
    "desc": "Cipratan air jernih singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ceramic_clink",
    "desc": "Sentuhan keramik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fabric_brush",
    "desc": "Gesekan kain lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "zipper_fast",
    "desc": "Tarikan ritsleting cepat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coin_spin",
    "desc": "Putaran koin metalik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "match_strike",
    "desc": "Goresan korek api",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fire_crackle",
    "desc": "Letupan kecil api unggun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "heartbeat_sub",
    "desc": "Detak jantung rendah dramatis",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "clock_tick",
    "desc": "Detak jam dinding akurat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pruning_snip",
    "desc": "Gunting pangkas ranting tanaman tajam (ASMR)",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mist_spray",
    "desc": "Semprotan kabut air sprayer daun halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_pour",
    "desc": "Menuang tanah kompos/media tanam ke pot",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_squeeze",
    "desc": "Meremas tanah lembab subur (ASMR)",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leaf_crunch_dry",
    "desc": "Meremas daun kering renyah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dew_drop",
    "desc": "Tetesan embun pagi jatuh dari ujung daun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "root_grow",
    "desc": "Keriut organik akar menembus tanah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cardboard_rub",
    "desc": "Gesekan kardus kemasan unboxing",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "terracotta_tap",
    "desc": "Ketukan pot tanah liat terakota",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "terracotta_slide",
    "desc": "Geseran pot keramik di meja kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "watering_can_shower",
    "desc": "Kucuran gemericik penyiram tanaman",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "seed_scatter",
    "desc": "Taburan benih biji-bijian ke tanah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trowel_dig",
    "desc": "Sekop kecil menggali media tanam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stem_snap_fresh",
    "desc": "Patahan batang tanaman segar berair",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "moss_press",
    "desc": "Menekan lumut basah lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pebble_drop_soil",
    "desc": "Kerikil drainase jatuh ke dasar pot",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wood_branch_creak",
    "desc": "Derit dahan pohon tertiup angin",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bamboo_clack",
    "desc": "Ketukan bambu taman zen",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "water_bubble_up",
    "desc": "Gelembung udara naik dari tanah basah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fertilizer_fizz",
    "desc": "Desis larut nutrisi pupuk cair",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coffee_pour",
    "desc": "Tuangan cairan hangat ke cangkir",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_cubes_glass",
    "desc": "Es batu beradu di dalam gelas",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "book_close_thump",
    "desc": "Menutup buku tebal bersampul kulit",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fountain_pen_write",
    "desc": "Goresan pena tinta di kertas tekstur",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wax_seal_press",
    "desc": "Menekan segel lilin surat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "scissors_paper_cut",
    "desc": "Gunting memotong kertas bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "box_tape_peel",
    "desc": "Menarik lakban kardus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "velcro_rip_soft",
    "desc": "Bukaan perekat velcro pendek",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leather_creak",
    "desc": "Derit kursi/tas kulit",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coin_drop_table",
    "desc": "Koin jatuh memantul di meja kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "keys_jingle_soft",
    "desc": "Gemerincing halus kunci saku",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cup_set_saucer",
    "desc": "Meletakkan cangkir di piring kecil",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brush_sweep_dust",
    "desc": "Kuas membersihkan debu halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sand_pour_hourglass",
    "desc": "Aliran pasir jam pasir",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shell_clink",
    "desc": "Kerang pantai bersentuhan",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bird_wing_flutter",
    "desc": "Kepakan sayap burung terbang",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_purr_short",
    "desc": "Dengkuran kucing hangat singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shrimp_tail_flick",
    "desc": "Kibasan air udang/ikan di akuarium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "felt_pluck",
    "desc": "Petikan piano felt hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kalimba_note",
    "desc": "Nada kalimba organik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chime",
    "desc": "Akor harpa penutup halus",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ding",
    "desc": "Aksen dua nada bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bloom",
    "desc": "Swell harmoni hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sparkle",
    "desc": "Arpeggio berkilau tinggi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_gliss",
    "desc": "Glissando harpa naik elegan",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_warm",
    "desc": "Akor piano hangat sinematik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_high",
    "desc": "Nada piano atas jernih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cello_swell",
    "desc": "Gesekan cello rendah ekspresif",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "guitar_harmonic",
    "desc": "Harmonik gitar akustik bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "celesta_twinkle",
    "desc": "Kilauan celesta dongeng",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bell_crystal",
    "desc": "Lonceng kristal murni",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chord_resolve",
    "desc": "Akor penutup resolusi mayor",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rhodes_chord_warm",
    "desc": "Akor Rhodes neo-soul hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_roll_happy",
    "desc": "Trill marimba kayu bahagia",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vibraphone_shimmer",
    "desc": "Akor vibraphone jazz lembut",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pizzicato_pluck",
    "desc": "Petikan biola pizzicato ceria",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pizzicato_walk",
    "desc": "Dua langkah pizzicato bercerita",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "nylon_guitar_strum",
    "desc": "Genjrengan lembut gitar nilon",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ukulele_bright_chord",
    "desc": "Akor ukulele cerah tropis",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kalimba_arpeggio",
    "desc": "Arpeggio kalimba menenangkan",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "music_box_phrase",
    "desc": "Frasa kotak musik nostalgia",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "singing_bowl_zen",
    "desc": "Dengung mangkuk Tibet meditasi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wind_chime_breeze",
    "desc": "Lonceng angin teras teduh",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_mystery_minor",
    "desc": "Akor piano minor penuh tanda tanya",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_discovery_maj9",
    "desc": "Akor piano pencerahan Cmaj9",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_octave_drop",
    "desc": "Nada bass piano oktaf tegas",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "violin_harmonic_high",
    "desc": "Harmonik biola tinggi tegang",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brass_warm_swell",
    "desc": "Swell French horn sinematik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flute_air_note",
    "desc": "Tiupan suling bambu organik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "handpan_ding",
    "desc": "Ketukan nada handpan eksotis",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glockenspiel_star",
    "desc": "Kilau glockenspiel bintang jatuh",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_mystery_down",
    "desc": "Glissando harpa turun mimpi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "acoustic_bass_slide",
    "desc": "Slide bass akustik hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cajon_soft_groove",
    "desc": "Ketukan kayu cajon akustik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brush_snare_swirl",
    "desc": "Sapuan sikat snare jazz",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "outro_logo_mnemonic",
    "desc": "Akor identitas brand penutup video",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "keynote_pulse",
    "desc": "Akor hangat berjalan + denyut lembut",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "documentary_pulse",
    "desc": "Petikan ritmis ala Vox / edukasi",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "botanical_air",
    "desc": "Angin halus + harmoni organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "lofi_garden",
    "desc": "Rhodes santai + tekstur hangat",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "ios_glass_chimes",
    "desc": "Pad kaca kristalin ala Keynote",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_pad",
    "desc": "Pad Cmaj9 hangat serbaguna",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "dark_cinema",
    "desc": "Sub drone gelap sinematik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_editorial_hum",
    "desc": "Hum editorial hangat untuk narasi",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "room_tone",
    "desc": "Room tone studio natural halus",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soft_wind",
    "desc": "Angin alam lembut & luas",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soil_nature",
    "desc": "Tekstur alam bawah tanah & hutan",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "night_rain",
    "desc": "Hujan malam tenang teredam",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "deep_space",
    "desc": "Drone kosmik atmosfer dalam",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "tech_minimal",
    "desc": "Denyut teknologi minimalis bersih",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "acoustic_studio",
    "desc": "Harmoni akustik hangat organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soft_rain",
    "desc": "Rintik hujan lembut menenangkan & atmosfer basah",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "heavy_thunder_rumble",
    "desc": "Gemuruh petir kejauhan & badai sinematik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "underwater_bubbles",
    "desc": "Arus bawah air dalam & gelembung organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "night_crickets",
    "desc": "Suasana malam pedesaan & jangkrik harmonis",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_room_tone",
    "desc": "Atmosfer ruangan akustik kayu hangat",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "dark_cinema_drone",
    "desc": "Drone ketegangan bioskop IMAX sub-bass",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  }
];

// src/shared/sfxCatalog.ts
var SFX_ONLY = SFX_CATALOG_DATA.filter((e) => !e.isAmbience);
var AMBIENCE_ONLY = SFX_CATALOG_DATA.filter((e) => e.isAmbience);
var BUNDLED_WAV_SET = new Set(BUNDLED_WAV_IDS);
var IMPACT_ID_SET = new Set(
  SFX_CATALOG_DATA.filter((e) => e.isImpact).map((e) => e.id.toLowerCase())
);
var BY_ID_MAP = new Map(
  SFX_CATALOG_DATA.map((e) => [e.id.toLowerCase(), e])
);
function isImpactSfx(id) {
  return IMPACT_ID_SET.has(id.trim().toLowerCase());
}

// electron/audio/wavEncoder.ts
function encodeStereoPcm16Wav(left, right, sampleRate = 48e3) {
  const numFrames = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buf = Buffer.allocUnsafe(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(l < 0 ? Math.round(l * 32768) : Math.round(l * 32767), offset);
    buf.writeInt16LE(r < 0 ? Math.round(r * 32768) : Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  return buf;
}
function decodeWavBufferToStereo(wavBuf) {
  if (wavBuf.length < 44) return null;
  if (wavBuf.toString("ascii", 0, 4) !== "RIFF" || wavBuf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString("ascii", offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (bodyStart + chunkSize > wavBuf.length && chunkId !== "data") break;
    if (chunkId === "fmt ") {
      audioFormat = wavBuf.readUInt16LE(bodyStart);
      numChannels = wavBuf.readUInt16LE(bodyStart + 2);
      sampleRate = wavBuf.readUInt32LE(bodyStart + 4);
      bitsPerSample = wavBuf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === "data") {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, wavBuf.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + chunkSize % 2;
  }
  if (dataOffset < 0 || dataSize <= 0 || numChannels < 1) return null;
  const bytesPerSample = bitsPerSample / 8;
  const frameBytes = numChannels * bytesPerSample;
  if (frameBytes <= 0) return null;
  const totalFrames = Math.floor(dataSize / frameBytes);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    const base = dataOffset + i * frameBytes;
    const readChannel = (ch) => {
      const pos = base + ch * bytesPerSample;
      if (audioFormat === 3 && bitsPerSample === 32) {
        return wavBuf.readFloatLE(pos);
      }
      if (bitsPerSample === 16) {
        return wavBuf.readInt16LE(pos) / 32768;
      }
      if (bitsPerSample === 24) {
        const b0 = wavBuf[pos];
        const b1 = wavBuf[pos + 1];
        const b2 = wavBuf[pos + 2];
        let v = b0 | b1 << 8 | b2 << 16;
        if (v & 8388608) v |= 4278190080;
        return v / 8388608;
      }
      if (bitsPerSample === 8) {
        return (wavBuf[pos] - 128) / 128;
      }
      return 0;
    };
    const l = readChannel(0);
    const r = numChannels > 1 ? readChannel(1) : l;
    left[i] = l;
    right[i] = r;
  }
  return { sampleRate, left, right };
}
function resampleStereo(src, targetSampleRate = 48e3, pitchRatio = 1) {
  const effectiveRatio = src.sampleRate / targetSampleRate * Math.max(0.25, Math.min(4, pitchRatio));
  if (Math.abs(effectiveRatio - 1) < 1e-6) {
    return {
      sampleRate: targetSampleRate,
      left: new Float32Array(src.left),
      right: new Float32Array(src.right)
    };
  }
  const srcLen = src.left.length;
  const dstLen = Math.max(1, Math.floor(srcLen / effectiveRatio));
  const outL = new Float32Array(dstLen);
  const outR = new Float32Array(dstLen);
  for (let i = 0; i < dstLen; i++) {
    const pos = i * effectiveRatio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const idx1 = Math.min(srcLen - 1, idx + 1);
    outL[i] = src.left[idx] * (1 - frac) + src.left[idx1] * frac;
    outR[i] = src.right[idx] * (1 - frac) + src.right[idx1] * frac;
  }
  return { sampleRate: targetSampleRate, left: outL, right: outR };
}

// electron/audio/proceduralAudioEngine.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var DESKTOP_AUDIO_SAMPLE_RATE = 48e3;
var FastRng = class {
  state;
  constructor(seed) {
    this.state = (seed | 0) === 0 ? 1831565813 : seed | 0;
  }
  nextU32() {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x >>> 0;
  }
  nextFloat() {
    return this.nextU32() / 4294967296;
  }
  nextSigned() {
    return this.nextFloat() * 2 - 1;
  }
};
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}
var StateVariableFilter = class {
  ic1 = 0;
  ic2 = 0;
  process(input, cutoffHz, q, sampleRate) {
    const fc = Math.max(20, Math.min(sampleRate * 0.44, cutoffHz));
    const g = Math.tan(Math.PI * fc / sampleRate);
    const k = 1 / Math.max(0.5, q);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = input - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    const hp = input - k * v1 - v2;
    return { lp: v2, bp: v1, hp };
  }
};
var DampedComb = class {
  constructor(delaySamples, feedback, damp) {
    this.feedback = feedback;
    this.damp = damp;
    this.buf = new Float32Array(Math.max(16, Math.round(delaySamples)));
  }
  buf;
  idx = 0;
  filterStore = 0;
  process(input) {
    const output = this.buf[this.idx];
    this.filterStore = output * (1 - this.damp) + this.filterStore * this.damp;
    this.buf[this.idx] = input + this.filterStore * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
};
var AllpassFilter = class {
  constructor(delaySamples, feedback = 0.5) {
    this.feedback = feedback;
    this.buf = new Float32Array(Math.max(8, Math.round(delaySamples)));
  }
  buf;
  idx = 0;
  process(input) {
    const bufOut = this.buf[this.idx];
    const output = -input + bufOut;
    this.buf[this.idx] = input + bufOut * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
};
var StereoReverb = class {
  combsL;
  combsR;
  allpassL;
  allpassR;
  constructor(sampleRate) {
    const scale = sampleRate / 44100;
    const combLengths = [1116, 1188, 1277, 1356];
    const apLengths = [556, 441];
    this.combsL = combLengths.map((len) => new DampedComb(len * scale, 0.78, 0.28));
    this.combsR = combLengths.map((len) => new DampedComb((len + 23) * scale, 0.78, 0.28));
    this.allpassL = apLengths.map((len) => new AllpassFilter(len * scale, 0.5));
    this.allpassR = apLengths.map((len) => new AllpassFilter((len + 23) * scale, 0.5));
  }
  processSample(inL, inR) {
    const mono = (inL + inR) * 0.5;
    let outL = 0;
    let outR = 0;
    for (let i = 0; i < this.combsL.length; i++) {
      outL += this.combsL[i].process(mono);
      outR += this.combsR[i].process(mono);
    }
    outL *= 0.25;
    outR *= 0.25;
    for (let i = 0; i < this.allpassL.length; i++) {
      outL = this.allpassL[i].process(outL);
      outR = this.allpassR[i].process(outR);
    }
    return [outL, outR];
  }
};
function softLimit(x) {
  const abs = Math.abs(x);
  if (abs <= 0.85) return x;
  return Math.sign(x) * (0.85 + 0.14 * Math.tanh((abs - 0.85) / 0.14));
}
var ProceduralAudioEngineDesktop = class {
  sampleRate;
  sfxDir;
  ffmpegPath;
  wavCache = /* @__PURE__ */ new Map();
  constructor(opts) {
    this.sfxDir = opts.sfxDir;
    this.ffmpegPath = opts.ffmpegPath ?? null;
    this.sampleRate = opts.sampleRate ?? DESKTOP_AUDIO_SAMPLE_RATE;
  }
  loadBundledWav(sfxId) {
    const key = sfxId.trim().toLowerCase();
    if (this.wavCache.has(key)) return this.wavCache.get(key);
    const wavPath = import_node_path.default.join(this.sfxDir, `${key}.wav`);
    if (!import_node_fs.default.existsSync(wavPath)) return null;
    try {
      const buf = import_node_fs.default.readFileSync(wavPath);
      const decoded = decodeWavBufferToStereo(buf);
      if (decoded) {
        this.wavCache.set(key, decoded);
        return decoded;
      }
    } catch {
    }
    return null;
  }
  /**
   * Decodes any external audio file (WAV, MP3, AAC, M4A, OGG) into 48 kHz Stereo Float32.
   */
  async decodeExternalAudioFile(filePath) {
    if (!filePath || !import_node_fs.default.existsSync(filePath)) return null;
    if (filePath.toLowerCase().endsWith(".wav")) {
      try {
        const decoded = decodeWavBufferToStereo(import_node_fs.default.readFileSync(filePath));
        if (decoded) {
          return resampleStereo(decoded, this.sampleRate, 1);
        }
      } catch {
      }
    }
    if (!this.ffmpegPath) return null;
    try {
      const { stdout } = await execFileAsync(
        this.ffmpegPath,
        [
          "-v",
          "error",
          "-i",
          filePath,
          "-f",
          "s16le",
          "-acodec",
          "pcm_s16le",
          "-ac",
          "2",
          "-ar",
          String(this.sampleRate),
          "pipe:1"
        ],
        { encoding: "buffer", maxBuffer: 128 * 1024 * 1024 }
      );
      const frames = Math.floor(stdout.length / 4);
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        left[i] = stdout.readInt16LE(i * 4) / 32768;
        right[i] = stdout.readInt16LE(i * 4 + 2) / 32768;
      }
      return { sampleRate: this.sampleRate, left, right };
    } catch {
      return null;
    }
  }
  /**
   * Physical-modeling procedural synthesis covering all 296 SFX IDs in SfxCatalog.kt
   * parameterized strictly for 48 kHz sampleRate.
   */
  synthesizeProceduralSfx(sfxId, pitch = 1) {
    const id = sfxId.trim().toLowerCase();
    const sr = this.sampleRate;
    const p = Math.max(0.5, Math.min(2, pitch || 1));
    const bundled = this.loadBundledWav(id);
    if (bundled) {
      return resampleStereo(bundled, sr, p);
    }
    const rng = new FastRng(hashString(id));
    const svf = new StateVariableFilter();
    let durationSec = 0.42;
    if (/whoosh|swoosh|whip|swipe|slide|wind|sweep|riser|build|swell/.test(id)) durationSec = 0.68;
    else if (/boom|impact|sub|drop|thunder|hit|slam|thud|explosion|punch/.test(id)) durationSec = 0.92;
    else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success/.test(id))
      durationSec = 0.85;
    else if (/tick|click|tap|thock|key|snap|pop|bubble|switch|toggle|haptic|shutter|mouse/.test(id))
      durationSec = 0.22;
    else if (/water|rain|drop|splash|leaf|rustle|paper|page|pencil|sketch|footstep|wood|glass|ceramic/.test(id))
      durationSec = 0.48;
    else if (/glitch|static|digital|beep|alert|error|warning|scan|radar|laser|ui|notif/.test(id))
      durationSec = 0.36;
    const total = Math.max(256, Math.round(durationSec * sr));
    const left = new Float32Array(total);
    const right = new Float32Array(total);
    const seedFreqOffset = 0.92 + hashString(id) % 1e3 / 6e3;
    if (/boom|impact|sub|drop|thunder|slam|thud|punch/.test(id)) {
      let phase = 0;
      const startFreq = (135 + hashString(id) % 55) * p;
      const endFreq = 36 * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 4.2) * (1 - Math.exp(-t * 280));
        const freq = endFreq + (startFreq - endFreq) * Math.exp(-t * 14);
        phase += 2 * Math.PI * freq / sr;
        const body = Math.sin(phase) * 0.78 + Math.sin(phase * 2.01) * 0.16 * Math.exp(-t * 12);
        const noise = svf.process(rng.nextSigned(), 420 + 1800 * Math.exp(-t * 18), 0.9, sr).lp * Math.exp(-t * 16) * 0.45;
        const val = (body + noise) * env;
        left[i] = val;
        right[i] = val * 0.98 + noise * 0.05;
      }
    } else if (/whoosh|swoosh|whip|swipe|slide|riser|sweep|wind/.test(id)) {
      const isRiser = /riser|swell|build|up/.test(id);
      for (let i = 0; i < total; i++) {
        const u = i / total;
        const env = isRiser ? Math.pow(u, 1.5) * Math.sin(Math.min(1, (1 - u) * 8) * (Math.PI / 2)) : Math.sin(Math.PI * Math.pow(u, 0.85));
        const cutoff = isRiser ? (260 + u * u * 3800) * p : (320 + Math.sin(u * Math.PI) * 2800 * seedFreqOffset) * p;
        const nL = svf.process(rng.nextSigned(), cutoff, 2.2, sr).bp;
        const nR = svf.process(rng.nextSigned(), cutoff * 1.04, 2, sr).bp;
        left[i] = nL * env * 0.85;
        right[i] = nR * env * 0.85;
      }
    } else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success|apple|confirm/.test(id)) {
      const baseFreq = 523.25 * seedFreqOffset * p;
      const ratios = /sparkle|chime|mnemonic|unlock/.test(id) ? [1, 1.25, 1.5, 2, 2.5] : [1, 1.5, 2, 3.01];
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        let sumL = 0;
        let sumR = 0;
        for (let r = 0; r < ratios.length; r++) {
          const delay = r * 0.035;
          if (t < delay) continue;
          const lt = t - delay;
          const env = Math.exp(-lt * (3.2 + r * 1.1)) * (1 - Math.exp(-lt * 450));
          const f = baseFreq * ratios[r];
          const s = Math.sin(2 * Math.PI * f * lt);
          const stereo = r % 2 === 0 ? 0.62 : 0.38;
          sumL += s * env * stereo;
          sumR += s * env * (1 - stereo);
        }
        left[i] = sumL * 0.45;
        right[i] = sumR * 0.45;
      }
    } else if (/boing|spring|elastic|jump|bounce/.test(id)) {
      let phase = 0;
      const base = (/high/.test(id) ? 340 : /low/.test(id) ? 140 : 220) * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 6.5) * (1 - Math.exp(-t * 350));
        const freq = base * (1 + 0.45 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-t * 5));
        phase += 2 * Math.PI * freq / sr;
        const v = (Math.sin(phase) + 0.25 * Math.sin(phase * 2)) * env * 0.65;
        left[i] = v;
        right[i] = v;
      }
    } else if (/pop|bubble|water|drop/.test(id)) {
      let phase = 0;
      const f0 = 320 * seedFreqOffset * p;
      const f1 = f0 * 2.4;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 24) * (1 - Math.exp(-t * 700));
        const freq = f0 + (f1 - f0) * (1 - Math.exp(-t * 38));
        phase += 2 * Math.PI * freq / sr;
        const v = Math.sin(phase) * env * 0.85;
        left[i] = v;
        right[i] = v;
      }
    } else if (/glitch|digital|laser|scan|alert|error|warning|beep/.test(id)) {
      const base = 640 * seedFreqOffset * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 11) * (1 - Math.exp(-t * 500));
        const mod = Math.sin(2 * Math.PI * base * 0.25 * t) * 140;
        const s = Math.sin(2 * Math.PI * (base + mod) * t);
        const burst = (i >> 8 & 1) === 0 ? 1 : 0.45;
        left[i] = s * env * burst * 0.55;
        right[i] = s * env * (1.2 - burst * 0.4) * 0.55;
      }
    } else {
      const f1 = 980 * seedFreqOffset * p;
      const f2 = f1 * 2.31;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const clickEnv = Math.exp(-t * 68);
        const bodyEnv = Math.exp(-t * 22);
        const noise = svf.process(rng.nextSigned(), 2400 * p, 1.6, sr).bp * clickEnv * 0.65;
        const modal = (Math.sin(2 * Math.PI * f1 * t) * 0.5 + Math.sin(2 * Math.PI * f2 * t) * 0.28) * bodyEnv * 0.48;
        const v = noise + modal;
        left[i] = v;
        right[i] = v * 0.96 + noise * 0.08;
      }
    }
    return { sampleRate: sr, left, right };
  }
  /**
   * Renders Track 4: Offline Procedural Ambience & Weather Beds (all 21 IDs).
   */
  renderAmbienceBed(ambienceId, totalSamples, outL, outR, gain) {
    const id = ambienceId.trim().toLowerCase();
    if (!id || id === "none" || gain <= 1e-3) return;
    const sr = this.sampleRate;
    const rng = new FastRng(hashString(`amb_${id}`));
    const svfL = new StateVariableFilter();
    const svfR = new StateVariableFilter();
    const isRainOrWater = /rain|water|bubble|storm|thunder/.test(id);
    const isWindOrNature = /wind|soil|botanical|cricket|garden/.test(id);
    const isDark = /dark|space|drone/.test(id);
    const baseNote = isDark ? 65.41 : /keynote|glass|tech/.test(id) ? 130.81 : 110;
    const chordRatios = isDark ? [1, 1.5, 2] : [1, 1.25, 1.5, 1.875];
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const fadeIn = Math.min(1, t / 0.8);
      const fadeOut = Math.min(1, (totalSamples - 1 - i) / (sr * 0.8));
      const env = fadeIn * fadeOut * gain;
      let l = 0;
      let r = 0;
      if (isRainOrWater) {
        const cut = /underwater/.test(id) ? 460 : 1850 + Math.sin(t * 0.6) * 350;
        const nL = svfL.process(rng.nextSigned(), cut, 0.9, sr).lp;
        const nR = svfR.process(rng.nextSigned(), cut * 1.05, 0.9, sr).lp;
        l += nL * 0.42;
        r += nR * 0.42;
        if (/thunder/.test(id)) {
          const rumble = Math.sin(2 * Math.PI * 44 * t) * (0.25 + 0.25 * Math.sin(t * 0.9));
          l += rumble * 0.35;
          r += rumble * 0.35;
        }
      } else if (isWindOrNature) {
        const swell = 0.55 + 0.45 * Math.sin(t * 0.45);
        const cut = 520 + swell * 640;
        l += svfL.process(rng.nextSigned(), cut, 1.4, sr).bp * 0.38 * swell;
        r += svfR.process(rng.nextSigned(), cut * 1.07, 1.4, sr).bp * 0.38 * swell;
        if (/cricket/.test(id)) {
          const chirpEnv = Math.max(0, Math.sin(t * Math.PI * 6)) * Math.max(0, Math.sin(t * 1.8));
          const chirp = Math.sin(2 * Math.PI * 4250 * t) * chirpEnv * 0.08;
          l += chirp;
          r += chirp * 0.85;
        }
      }
      const padWeight = isRainOrWater ? 0.09 : isWindOrNature ? 0.14 : 0.34;
      const breathe = 0.82 + 0.18 * Math.sin(t * 0.7);
      for (let c = 0; c < chordRatios.length; c++) {
        const freq = baseNote * chordRatios[c];
        const detune = c % 2 === 0 ? 1.0018 : 0.9982;
        l += Math.sin(2 * Math.PI * freq * t) * padWeight * breathe * 0.3;
        r += Math.sin(2 * Math.PI * freq * detune * t + c * 0.4) * padWeight * breathe * 0.3;
      }
      outL[i] += l * env;
      outR[i] += r * env;
    }
  }
  /**
   * Renders Track 2: Offline Procedural BGM Composer (all 6 presets from SfxCatalog.kt).
   */
  renderProceduralBgm(presetId, totalSamples, outL, outR, gain, fadeInSec = 0.5, fadeOutSec = 1) {
    const id = presetId.trim().toLowerCase();
    if (!id || id === "none" || gain <= 1e-3) return;
    const sr = this.sampleRate;
    const presetConfig = {
      lofi_warm_piano: { bpm: 84, roots: [130.81, 146.83, 164.81, 174.61], scale: [1, 1.25, 1.5, 1.875], bright: 0.35 },
      editorial_minimal_pad: { bpm: 108, roots: [110, 130.81, 146.83, 164.81], scale: [1, 1.5, 2, 2.5], bright: 0.48 },
      upbeat_explainer_marimba: { bpm: 116, roots: [196, 220, 261.63, 293.66], scale: [1, 1.25, 1.5, 2], bright: 0.78 },
      dark_suspense_pulse: { bpm: 96, roots: [65.41, 73.42, 61.74, 65.41], scale: [1, 1.2, 1.5, 1.8], bright: 0.28 },
      cinematic_emotional_strings: { bpm: 78, roots: [98, 110, 130.81, 146.83], scale: [1, 1.25, 1.5, 2], bright: 0.42 },
      playful_toon_plucks: { bpm: 120, roots: [220, 261.63, 293.66, 329.63], scale: [1, 1.25, 1.5, 2], bright: 0.85 }
    };
    const cfg = presetConfig[id] ?? presetConfig.editorial_minimal_pad;
    const beatSec = 60 / cfg.bpm;
    const barSec = beatSec * 4;
    const stepSec = beatSec * 0.5;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const barIdx = Math.floor(t / barSec) % cfg.roots.length;
      const root = cfg.roots[barIdx];
      const beatLocal = t % beatSec;
      const stepIdx = Math.floor(t / stepSec);
      const stepLocal = t % stepSec;
      const kickEnv = Math.exp(-beatLocal * 16);
      const kickFreq = 48 + 75 * Math.exp(-beatLocal * 35);
      const kick = Math.sin(2 * Math.PI * kickFreq * beatLocal) * kickEnv * (id === "dark_suspense_pulse" ? 0.42 : 0.24);
      const noteRatio = cfg.scale[stepIdx % cfg.scale.length];
      const noteFreq = root * 2 * noteRatio;
      const pluckDecay = id.includes("strings") ? 2.4 : id.includes("marimba") || id.includes("toon") ? 9.5 : 5.2;
      const pluckEnv = Math.exp(-stepLocal * pluckDecay) * (1 - Math.exp(-stepLocal * 220));
      const pluck = (Math.sin(2 * Math.PI * noteFreq * stepLocal) + cfg.bright * 0.28 * Math.sin(2 * Math.PI * noteFreq * 2 * stepLocal)) * pluckEnv * 0.26;
      let padL = 0;
      let padR = 0;
      for (let c = 0; c < 3; c++) {
        const f = root * cfg.scale[c];
        padL += Math.sin(2 * Math.PI * f * t) * 0.09;
        padR += Math.sin(2 * Math.PI * f * (1 + (c - 1) * 2e-3) * t + c * 0.7) * 0.09;
      }
      const fadeIn = fadeInSec > 0 ? Math.min(1, t / fadeInSec) : 1;
      const remaining = (totalSamples - 1 - i) / sr;
      const fadeOut = fadeOutSec > 0 ? Math.min(1, remaining / fadeOutSec) : 1;
      const env = fadeIn * fadeOut * gain;
      const panL = stepIdx % 2 === 0 ? 0.62 : 0.38;
      const panR = 1 - panL;
      outL[i] += (kick + padL + pluck * panL) * env;
      outR[i] += (kick + padR + pluck * panR) * env;
    }
  }
  /**
   * Renders a short audition WAV buffer (48 kHz Stereo 16-bit) for SFX Studio Modal.
   */
  renderAuditionSfxWav(sfxId, opts) {
    const pitch = opts?.pitch ?? 1;
    const reverbMode = opts?.reverb ?? "none";
    const gain = opts?.gain ?? 0.9;
    const raw = this.synthesizeProceduralSfx(sfxId, pitch);
    const tailSamples = reverbMode === "none" ? 0 : Math.round(this.sampleRate * 0.9);
    const total = raw.left.length + tailSamples;
    const outL = new Float32Array(total);
    const outR = new Float32Array(total);
    const verb = reverbMode !== "none" ? new StereoReverb(this.sampleRate) : null;
    const lp = new StateVariableFilter();
    const wetAmount = reverbMode === "hall" ? 0.42 : reverbMode === "underwater" ? 0.38 : reverbMode === "room" ? 0.24 : 0;
    for (let i = 0; i < total; i++) {
      let l = i < raw.left.length ? raw.left[i] * gain : 0;
      let r = i < raw.right.length ? raw.right[i] * gain : 0;
      if (reverbMode === "underwater") {
        l = lp.process(l, 720, 0.8, this.sampleRate).lp;
        r = lp.process(r, 720, 0.8, this.sampleRate).lp;
      }
      if (verb) {
        const [wl, wr] = verb.processSample(l, r);
        l += wl * wetAmount;
        r += wr * wetAmount;
      }
      outL[i] = softLimit(l);
      outR[i] = softLimit(r);
    }
    return encodeStereoPcm16Wav(outL, outR, this.sampleRate);
  }
  renderAuditionBgmWav(presetId, durationSec = 5) {
    const total = Math.max(1024, Math.round(Math.max(1, Math.min(15, durationSec)) * this.sampleRate));
    const l = new Float32Array(total);
    const r = new Float32Array(total);
    this.renderProceduralBgm(presetId, total, l, r, 0.85, 0.25, 0.5);
    for (let i = 0; i < total; i++) {
      l[i] = softLimit(l[i]);
      r[i] = softLimit(r[i]);
    }
    return encodeStereoPcm16Wav(l, r, this.sampleRate);
  }
  /**
   * Full 4-Track Offline Mastering Pipeline (48 kHz Stereo 16-bit PCM WAV):
   * Track 1: Voice Over (VO)
   * Track 2: BGM (External file OR 6 Procedural BGM presets)
   * Track 3: SFX Timeline Cues (up to 256 cues, pan/pitch/reverb/gain)
   * Track 4: Ambience Bed (21 procedural atmosphere beds)
   * + Dynamic Sidechain Ducking + Stereo Freeverb + Soft Brickwall Limiter
   */
  async renderFullProjectMix(audio, durationSeconds) {
    const sr = this.sampleRate;
    const safeDuration = Math.max(0.5, Math.min(180, durationSeconds));
    const totalSamples = Math.max(1024, Math.round(safeDuration * sr));
    const voL = new Float32Array(totalSamples);
    const voR = new Float32Array(totalSamples);
    const bgmL = new Float32Array(totalSamples);
    const bgmR = new Float32Array(totalSamples);
    const sfxDryL = new Float32Array(totalSamples);
    const sfxDryR = new Float32Array(totalSamples);
    const sfxWetSendL = new Float32Array(totalSamples);
    const sfxWetSendR = new Float32Array(totalSamples);
    const ambL = new Float32Array(totalSamples);
    const ambR = new Float32Array(totalSamples);
    const impactMask = new Float32Array(totalSamples);
    if (!audio.enabled) {
      const masterLeft2 = new Float32Array(totalSamples);
      const masterRight2 = new Float32Array(totalSamples);
      return {
        sampleRate: sr,
        totalSamples,
        durationSeconds: safeDuration,
        masterLeft: masterLeft2,
        masterRight: masterRight2,
        voLeft: voL,
        voRight: voR,
        bgmLeft: bgmL,
        bgmRight: bgmR,
        wavBuffer: encodeStereoPcm16Wav(masterLeft2, masterRight2, sr)
      };
    }
    if (audio.voFilePath) {
      const decodedVo = await this.decodeExternalAudioFile(audio.voFilePath);
      if (decodedVo) {
        const startOffset = Math.max(0, Math.round(audio.voTrimStartSec * sr));
        const copyLen = Math.min(totalSamples, Math.max(0, decodedVo.left.length - startOffset));
        for (let i = 0; i < copyLen; i++) {
          voL[i] = decodedVo.left[startOffset + i] * audio.voGain;
          voR[i] = decodedVo.right[startOffset + i] * audio.voGain;
        }
      }
    }
    if (audio.bgmFilePath) {
      const decodedBgm = await this.decodeExternalAudioFile(audio.bgmFilePath);
      if (decodedBgm && decodedBgm.left.length > 0) {
        const startOffset = Math.max(0, Math.round(audio.bgmTrimStartSec * sr)) % decodedBgm.left.length;
        for (let i = 0; i < totalSamples; i++) {
          const srcIdx = (startOffset + i) % decodedBgm.left.length;
          const t = i / sr;
          const fadeIn = audio.bgmFadeInSec > 0 ? Math.min(1, t / audio.bgmFadeInSec) : 1;
          const rem = (totalSamples - 1 - i) / sr;
          const fadeOut = audio.bgmFadeOutSec > 0 ? Math.min(1, rem / audio.bgmFadeOutSec) : 1;
          const g = audio.bgmGain * fadeIn * fadeOut;
          bgmL[i] = decodedBgm.left[srcIdx] * g;
          bgmR[i] = decodedBgm.right[srcIdx] * g;
        }
      }
    } else if (audio.musicBed && audio.musicBed !== "none") {
      this.renderProceduralBgm(
        audio.musicBed,
        totalSamples,
        bgmL,
        bgmR,
        audio.bgmGain,
        audio.bgmFadeInSec,
        audio.bgmFadeOutSec
      );
    }
    if (audio.ambienceType && audio.ambienceType !== "none") {
      this.renderAmbienceBed(audio.ambienceType, totalSamples, ambL, ambR, audio.ambienceGain);
    }
    const cues = audio.sfxCues.slice(0, 256);
    for (const cue of cues) {
      const startSample = Math.round(cue.atSec * sr);
      if (startSample >= totalSamples || startSample < 0) continue;
      const sample = this.synthesizeProceduralSfx(cue.type, cue.pitch);
      const pan = Math.max(-1, Math.min(1, cue.pan));
      const panAngle = (pan + 1) * Math.PI / 4;
      const gainL = Math.cos(panAngle) * cue.gain;
      const gainR = Math.sin(panAngle) * cue.gain;
      const reverbSend = cue.reverb === "hall" ? 0.58 : cue.reverb === "underwater" ? 0.48 : cue.reverb === "room" ? 0.3 : 0;
      const isUnderwater = cue.reverb === "underwater";
      const uwFilterL = isUnderwater ? new StateVariableFilter() : null;
      const uwFilterR = isUnderwater ? new StateVariableFilter() : null;
      const impact = isImpactSfx(cue.type);
      const len = Math.min(sample.left.length, totalSamples - startSample);
      for (let i = 0; i < len; i++) {
        let sl = sample.left[i] * gainL;
        let srVal = sample.right[i] * gainR;
        if (uwFilterL && uwFilterR) {
          sl = uwFilterL.process(sl, 720, 0.8, sr).lp;
          srVal = uwFilterR.process(srVal, 720, 0.8, sr).lp;
        }
        const idx = startSample + i;
        sfxDryL[idx] += sl;
        sfxDryR[idx] += srVal;
        if (reverbSend > 0) {
          sfxWetSendL[idx] += sl * reverbSend;
          sfxWetSendR[idx] += srVal * reverbSend;
        }
        if (impact) {
          impactMask[idx] = Math.min(1, impactMask[idx] + Math.max(Math.abs(sl), Math.abs(srVal)));
        }
      }
    }
    const reverb = new StereoReverb(sr);
    const masterLeft = new Float32Array(totalSamples);
    const masterRight = new Float32Array(totalSamples);
    const attackCoeff = 8e-3 * (44100 / sr);
    const releaseCoeff = 22e-5 * (44100 / sr);
    const maxDuck = Math.max(0, Math.min(0.85, audio.duckingDepth || 0.72));
    let sidechainEnv = 0;
    for (let i = 0; i < totalSamples; i++) {
      const voLevel = Math.max(Math.abs(voL[i]), Math.abs(voR[i]));
      const trigger = Math.min(1, voLevel * 2.4 + impactMask[i] * 0.75);
      const coeff = trigger > sidechainEnv ? attackCoeff : releaseCoeff;
      sidechainEnv += (trigger - sidechainEnv) * coeff;
      const duckGain = audio.sidechainDucking ? 1 - Math.min(maxDuck, sidechainEnv * maxDuck * 1.35) : 1;
      const [wetL, wetR] = reverb.processSample(sfxWetSendL[i], sfxWetSendR[i]);
      const sumL = (voL[i] + sfxDryL[i] + wetL * 0.42 + (bgmL[i] + ambL[i]) * duckGain) * audio.masterGain;
      const sumR = (voR[i] + sfxDryR[i] + wetR * 0.42 + (bgmR[i] + ambR[i]) * duckGain) * audio.masterGain;
      masterLeft[i] = softLimit(sumL);
      masterRight[i] = softLimit(sumR);
    }
    const wavBuffer = encodeStereoPcm16Wav(masterLeft, masterRight, sr);
    return {
      sampleRate: sr,
      totalSamples,
      durationSeconds: safeDuration,
      masterLeft,
      masterRight,
      voLeft: voL,
      voRight: voR,
      bgmLeft: bgmL,
      bgmRight: bgmR,
      wavBuffer
    };
  }
};

// electron/audio/envelopeAnalyzer.ts
function analyzeAudioEnvelopesAoS(opts) {
  const { sampleRate, fps, totalFrames, voLeft, voRight, bgmLeft, bgmRight } = opts;
  const safeFrames = Math.max(1, Math.round(totalFrames));
  const samplesPerFrame = sampleRate / Math.max(1, fps);
  const vo = new Array(safeFrames);
  const bgm = new Array(safeFrames);
  const energy = new Array(safeFrames);
  const alphaBass = 1 - Math.exp(-2 * Math.PI * 220 / sampleRate);
  const alphaMid = 1 - Math.exp(-2 * Math.PI * 2400 / sampleRate);
  let lpBass = 0;
  let lpMid = 0;
  let prevVoRms = 0;
  let smoothMouth = 0;
  let rollingBassAvg = 0.05;
  let prevBgmRms = 0;
  for (let f = 0; f < safeFrames; f++) {
    const s0 = Math.floor(f * samplesPerFrame);
    const s1 = Math.min(Math.max(voLeft.length, bgmLeft.length), Math.floor((f + 1) * samplesPerFrame));
    const count = Math.max(1, s1 - s0);
    let voSq = 0;
    let voPeak = 0;
    let bgmSq = 0;
    let bassSq = 0;
    let midSq = 0;
    let trebSq = 0;
    for (let i = s0; i < s1; i++) {
      const vl = i < voLeft.length ? (voLeft[i] + voRight[i]) * 0.5 : 0;
      const va = Math.abs(vl);
      voSq += vl * vl;
      if (va > voPeak) voPeak = va;
      const bl = i < bgmLeft.length ? (bgmLeft[i] + bgmRight[i]) * 0.5 : 0;
      bgmSq += bl * bl;
      lpBass += alphaBass * (bl - lpBass);
      lpMid += alphaMid * (bl - lpMid);
      const bassSample = lpBass;
      const midSample = lpMid - lpBass;
      const trebSample = bl - lpMid;
      bassSq += bassSample * bassSample;
      midSq += midSample * midSample;
      trebSq += trebSample * trebSample;
    }
    const voRms = Math.min(1, Math.sqrt(voSq / count) * 2.6);
    const voActive = voRms > 0.045;
    const targetMouth = voActive ? Math.min(1, Math.pow(voRms, 0.72) * 1.25) : 0;
    smoothMouth = smoothMouth * 0.45 + targetMouth * 0.55;
    const syllablePulse = Math.max(0, Math.min(1, (voRms - prevVoRms) * 3.8));
    prevVoRms = voRms;
    vo[f] = {
      rms: Number(voRms.toFixed(4)),
      peak: Number(Math.min(1, voPeak).toFixed(4)),
      active: voActive,
      mouthOpen: Number(smoothMouth.toFixed(4)),
      syllablePulse: Number(syllablePulse.toFixed(4))
    };
    const bgmRms = Math.min(1, Math.sqrt(bgmSq / count) * 2.8);
    const bass = Math.min(1, Math.sqrt(bassSq / count) * 3.8);
    const mid = Math.min(1, Math.sqrt(midSq / count) * 3.4);
    const treble = Math.min(1, Math.sqrt(trebSq / count) * 4.2);
    rollingBassAvg = rollingBassAvg * 0.92 + bass * 0.08;
    const beatIntensity = Math.max(0, Math.min(1, (bass - rollingBassAvg * 1.15) * 3.2));
    const beat = beatIntensity > 0.22;
    const onset = Math.max(0, Math.min(1, (bgmRms - prevBgmRms) * 4.5));
    prevBgmRms = bgmRms;
    bgm[f] = {
      rms: Number(bgmRms.toFixed(4)),
      bass: Number(bass.toFixed(4)),
      mid: Number(mid.toFixed(4)),
      treble: Number(treble.toFixed(4)),
      beat,
      beatIntensity: Number(beatIntensity.toFixed(4)),
      onset: Number(onset.toFixed(4))
    };
    energy[f] = Number(Math.min(1, Math.max(voRms, bgmRms)).toFixed(4));
  }
  return {
    fps,
    totalFrames: safeFrames,
    vo,
    bgm,
    energy
  };
}

// electron/audio/audioWorker.ts
async function run() {
  if (!import_node_worker_threads.parentPort) return;
  try {
    const data = import_node_worker_threads.workerData;
    const engine = new ProceduralAudioEngineDesktop({
      sfxDir: data.sfxDir,
      ffmpegPath: data.ffmpegPath,
      sampleRate: 48e3
    });
    const mix = await engine.renderFullProjectMix(data.audio, data.durationSeconds);
    const totalFrames = Math.max(1, Math.round(data.durationSeconds * data.fps));
    const envelope = analyzeAudioEnvelopesAoS({
      sampleRate: mix.sampleRate,
      fps: data.fps,
      totalFrames,
      voLeft: mix.voLeft,
      voRight: mix.voRight,
      bgmLeft: mix.bgmLeft,
      bgmRight: mix.bgmRight
    });
    if (data.outWavPath) {
      const fs2 = await import("node:fs");
      fs2.writeFileSync(data.outWavPath, mix.wavBuffer);
      import_node_worker_threads.parentPort.postMessage({ ok: true, wavPath: data.outWavPath, wavBytes: mix.wavBuffer.length, envelope });
    } else {
      import_node_worker_threads.parentPort.postMessage({ ok: true, wavBuffer: mix.wavBuffer, envelope });
    }
  } catch (err) {
    import_node_worker_threads.parentPort.postMessage({ ok: false, error: err.message });
  }
}
void run();
