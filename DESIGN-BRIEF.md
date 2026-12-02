# DESIGN BRIEF — best-racing-game-20261202-2000 ("COMET RING GRAND PRIX")

# Builder: tulis SEMUA kode dari nol di sesi ini, dari brief ini + kit.
# JANGAN baca kode entry make.fun lama mana pun. JANGAN salin-tempel kode dari mana pun.
# Yang boleh disalin tanpa ubah: vendor/makefun-game.ts (kit) dan LICENSE MIT (kit).
# main.ts / serve.ts ditulis fresh di sesi (pola kit, bukan salinan starter).

## Bounty (terverifikasi dari requirements + RULES kit)
- Resmi make.fun, $100 total (juara 1 $20; 50 tempat dibayar), escrow terdanai penuh, fee $0, 0 entry saat ditemukan.
- BUKA: 2026-12-02T20:00:00Z = 03:00 WIB 3 Des 2026. Tutup 2026-12-03T20:00:00Z (03:00 WIB 4 Des). Hasil 18 Des 2026.
- Blind rounds x4; ronde 1 cutoff: 2026-12-03T02:00:00Z (09:00 WIB 3 Des). Target: entry selesai + siap finisher JAUH sebelum 09:00 WIB.
- Harness program/v1: main.ts (root) + game/ statis + screenshots/ (3-4) + dossier.json via vendor/makefun-game.ts.
- Judge AI pairwise: screenshot + outline source. Kriteria: (1) game balap LENGKAP di screenshot (trek yang dikenali dari satu screenshot, mobil di atasnya, lap counter, speed readout, finish line yang berarti); (2) fun/depth (tikungan yang menghargai rem lebih awal, mobil dan trek yang bermain berbeda, field yang tetap rapat sepanjang balapan); (3) feel/polish (kecepatan terlihat di frame, drift/goresan terbaca tanpa suara, start yang terasa seperti start); (4) look/orisinalitas (trek berbentuk mudah diingat, mobil dibedakan siluetnya, antarmuka tidak menutupi jalan); (5) struktur source (file terpisah per job, nama deskriptif).
- transcripts_witnessed applies FALSE — bundle/loose transcripts, tanpa live recording.
- Kit: ~/workspace/makefun/kits/best-racing-game-20261202-2000-kit/best-racing-game-20261202-2000-kit/ (RULES.txt dibaca sampai habis).
- Direktori kerja: ~/workspace/makefun/best-racing-game-20261202-2000-ours/ (BARU).
- Cervus: TIDAK ditemukan repo cervus-snoopy untuk bounty ini (pencarian web 2x). Leaderboard BLIND — rank 1-3 tidak terlihat; benchmark: pemenang best-game-01 "AETHER RUSH" (3D hover-racer, three.js) dan entry arcade "EMBER ORBIT" (scored 26/29, reproduces 99,4%).

## Game: COMET RING GRAND PRIX (orisinal)
Balapan sirkuit top-down 6 mobil, 3 lap di "Comet Ring" — trek berbentuk komet: straight utama panjang, esses "Comet Tail", hairpin "The Hook", dan tikungan cepat "Slingshot".
- Pemain (Vermilion Comet, merah) vs 5 rival AI dengan warna + gaya beda: Azure Bolt (biru, cepat di straight), Golden Wasp (kuning, agresif menyalip), Emerald Viper (hijau, stabil di tikungan), Violet Phantom (ungu, licin), Ivory Ghost (putih, konsisten).
- Start: grid 6 mobil + lampu gantry 3-2-1-GO (start terasa seperti start).
- Fisika arcade: akselerasi, rem/mundur, steering yang melemah di kecepatan tinggi, drift (Space/handbrake atau steer keras di kecepatan tinggi) dengan asap ban + poin drift, off-track (rumput) = melambat berat + getar, boost pad di straight utama, tabrakan antar mobil (dorong + kehilangan kecepatan).
- Checkpoint di sepanjang centerline: lap hanya sah bila semua checkpoint dilewati; peringatan WRONG WAY bila mundur jauh.
- AI: ikuti racing line dengan lookahead, target speed dari kelokan di depan + skill per pembalap, rubber-band ringan (±8%) supaya field tetap rapat sepanjang balapan.
- HUD: posisi besar (P3/6) kiri atas, LAP 2/3 tengah atas, kecepatan km/h besar kanan bawah, waktu balapan + lap time (current/last/best), minimap sirkuit kanan atas (bentuk trek + titik mobil + garis finish), popup DRIFT/OVERTAKE.
- State: title (nama, tujuan, kontrol, best lap sesi) → countdown lampu → racing → paused → finish/results (klasemen, lap times, total time, skor, restart).
- Skor: poin posisi + poin drift + bonus best lap. Menang = finis P1.
- Suara: synth WebAudio saja (engine hum ikut kecepatan, skid noise saat drift, beep countdown, chime lap, blip overtake, fanfare finish). Tanpa file audio.
- Determinisme: RNG mulberry32 seed tetap untuk penempatan decor; TIDAK ADA Math.random / Date.now di source game (waktu frame dari performance.now saja). Loop fixed-step 60 Hz.
- Visual: aspal gelap + curb merah-putih, rumput hijau dengan pohon/bunga/grandstand, gantry start/finish, jejak ban saat drift, partikel asap, speed lines di straight saat boost.

## Struktur file (satu job per file, tulis sendiri)
- game/index.html — canvas 1280x800 + favicon data-URI, tanpa request network
- game/src/config.js — konstanta fisika, trek, scoring, palet
- game/src/random.js — RNG seed deterministik (mulberry32)
- game/src/track.js — centerline Catmull-Rom, sampling, checkpoint, decor, jarak ke centerline
- game/src/car.js — pabrik mobil + step fisika (player & AI sama)
- game/src/ai.js — logika pembalap rival (racing line, skill, rubber-band)
- game/src/race.js — state balapan, lap, posisi, timing, skor drift, wrong-way
- game/src/input.js — keyboard + klik mouse (tombol title/results)
- game/src/audio.js — synth WebAudio
- game/src/render.js — gambar trek + mobil + partikel + HUD + title/results
- game/src/shots.js — mode ?shot=start|race|drift|finish&seed=N (deterministik untuk screenshot)
- game/src/main.js — loop fixed-step, state machine, wiring
- main.ts, serve.ts (tulis fresh di sesi), vendor/makefun-game.ts (salin kit tanpa ubah), LICENSE MIT (dari kit)
- README.md (kata-kata sendiri), shots.json, screenshots/ (4 JPEG nyata)

## Invarian PENTING
- Lap HANYA bertambah bila semua checkpoint dilewati berurutan (anti potong jalur).
- Cek off-track pakai jarak ke centerline (sampel terdekat), bukan posisi mentah.
- main.ts deterministik: 2x run = output byte-identik.
- Tanpa request network: grep http://|https://|fetch|WebSocket|localStorage|cookie|eval|new Function harus kosong di game/.
- Tidak ada Math.random / Date.now di game/src (cek dengan grep).
- Screenshot: 4 file JPEG nyata dari kode ini, 1280x800, masing-masing ≤256 KiB.

## Screenshot (4, render NYATA headless Chrome dari kode ini, tanpa edit isi)
- 1-start.jpg cover: grid start + lampu merah + HUD lengkap (posisi, LAP 1/3, speed 0, minimap).
- 2-race.jpg: balapan rapat di esses, mobil-mobil berdekatan, HUD lengkap, speed tinggi.
- 3-drift.jpg: pemain drift di hairpin "The Hook", asap ban + popup "DRIFT +120".
- 4-finish.jpg: layar RESULTS + klasemen + lap times + skor akhir.

## Test wajib sebelum lapor
1. Tes logika Node (tests/logic.mjs): checkpoint/lap sah, potong jalur tidak sah, off-track melambat, drift memberi poin, AI menyelesaikan lap, tabrakan, determinisme (world + scene sama untuk seed sama).
2. Tes interaktif headless Chrome CDP (tests/browser.mjs): title → Enter mulai → countdown → akselerasi (speed naik, posisi berubah) → P pause/resume → finis → R restart; 0 page error, 0 console error.
3. `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`; cek out/ = game/ + screenshots/ + dossier.json; main.ts 2x diff byte-identik.
4. Kit check dari kit dir; target 0 failed (yang terkait repo/transkrip urusan parent/finisher).
5. Batas: game/ ≤993 entri & ≤48 MiB; dossier.json ≤1,5 MiB; tiap screenshot ≤256 KiB, sisi panjang ≤1280, sisi pendek ≥480 px.

## Larangan builder
- JANGAN baca kode entry make.fun lama mana pun (termasuk best-game-01-ours, best-arcade-game-ours). JANGAN salin-tempel kode dari mana pun.
- JANGAN baca file game starter kit (starter/game/src/*.js) — tulis game dari brief ini saja.
- JANGAN buat repo GitHub / bundle / submit (urusan finisher/parent).
- Semua file entry ditulis/di-edit lewat tool call di sesi ini, minimal 1 file direvisi dalam ≥2 pesan assistant terpisah; tiap balasan sertakan teks penjelasan (≥5 turn berteks).
