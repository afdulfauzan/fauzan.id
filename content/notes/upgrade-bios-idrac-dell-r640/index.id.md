---
title: "Cara Upgrade BIOS dan iDRAC di Dell PowerEdge R640"
date: 2026-12-06T19:00:00+07:00
description: "Update firmware iDRAC9 dan BIOS Dell R640 lewat web iDRAC, tanpa perlu ke ruang server. Plus cara lewat racadm dan Linux."
tags: ["dell", "server", "panduan"]
cover: "cover.png"
---

Dell R640 itu server generasi ke-14 dengan iDRAC9. BIOS sama iDRAC-nya bisa di-upgrade langsung dari web iDRAC, jadi nggak perlu colok USB atau datang ke ruang server.

Per KB Dell [000227230](https://www.dell.com/support/kbdoc/en-us/000227230/minimum-recommended-and-latest-code-versions-for-dell-technologies-poweredge) (update 1 Desember 2026), versi terbaru buat R640 itu BIOS `2.29.3` dan iDRAC `7.00.00.185`. Pengembangan fitur iDRAC9 di server generasi 14 udah stop sejak Juni 2023, jadi rilis 7.00.00.x sekarang isinya fix keamanan.

![Lima langkah: cek versi, download dari Dell, update iDRAC, update BIOS, cek lagi versinya](alur.png "Urutannya: iDRAC dulu, baru BIOS.")

## Yang perlu disiapin

- Akses ke web iDRAC (IP iDRAC plus user dengan hak admin).
- Service Tag server. Ada di label fisik server atau di halaman Dashboard iDRAC.
- Jadwal downtime. Update iDRAC nggak bikin server restart, tapi update BIOS wajib reboot.

## 1. Cek versi sekarang

Catat dulu versi yang kepasang sekarang. Paling cepat lewat SSH ke IP iDRAC:

```bash
ssh root@IP_IDRAC
racadm getversion
```

![Output racadm getversion: Bios Version 2.21.2, iDRAC Version 7.00.00.173, Lifecycle Controller Version 7.00.00.173](getversion.png "Versi BIOS, iDRAC, dan Lifecycle Controller dalam satu perintah.")

Buat cek satu komponen aja, pakai `racadm getversion -f bios` atau `racadm getversion -f idrac`. Kalau versinya udah sama kayak yang terbaru, langkah itu bisa diskip.

## 2. Download firmware

1. Buka [dell.com/support](https://www.dell.com/support), masukin Service Tag, terus buka **Drivers & Downloads**.
2. Cari dua file ini:
   - Kategori **iDRAC with Lifecycle controller**: `iDRAC-with-Lifecycle-Controller_Firmware_..._WN64_7.00.00.185_A00.EXE`
   - Kategori BIOS: file BIOS R640 versi `2.29.3` yang `WN64` dan `.EXE`
3. Download dua-duanya ke laptop yang dipakai buka web iDRAC.

Ambil yang `.EXE` (WN64) walaupun server-nya pakai Linux atau VMware. Menurut Dell, file DUP Windows x64 bisa dipasang lewat iDRAC apa pun OS-nya. File `.BIN` cuma buat dijalanin dari dalam Linux.

Nama file jangan diubah sampai ada spasinya. iDRAC nolak file yang namanya ada spasi.

## 3. Update iDRAC

1. Login ke web iDRAC.
2. Buka **Maintenance** > **System Update**, tab **Manual Update**.
3. **Location Type** pilih **Local**.
4. Klik **Choose File**, pilih file iDRAC tadi, terus klik **Upload**.
5. Di tabel yang muncul, cek kolom **Current** sama **Available**, centang file-nya, terus klik **Install**.

![Halaman System Update iDRAC9: file iDRAC di-upload, versi current 7.00.00.173 dan available 7.00.00.185, tombol Install](manual-update.png "Update iDRAC cukup pakai tombol Install, server nggak perlu reboot.")

Update iDRAC nggak nge-reboot server, jadi aplikasi di server tetap jalan. iDRAC-nya sendiri bakal restart pas selesai, jadi halaman web bakal putus beberapa menit. Tunggu aja, terus login lagi.

## 4. Update BIOS

1. Balik ke **Maintenance** > **System Update** > **Manual Update**.
2. Upload file BIOS kayak langkah 3.
3. Centang file-nya, terus pilih:
   - **Install and Reboot** buat langsung restart server dan pasang BIOS sekarang.
   - **Install Next Reboot** kalau mau nunggu jadwal maintenance. BIOS kepasang pas server di-restart nanti.
4. Pantau prosesnya di **Maintenance** > **Job Queue**.

![Job Queue iDRAC9: job BIOS berstatus Scheduled, job iDRAC berstatus Completed 100%](job-queue.png "Job BIOS nunggu reboot, job iDRAC udah beres.")

Job BIOS bakal `Scheduled` dulu, terus jalan pas server reboot. Selama proses itu jangan matiin server atau cabut listriknya.

## 5. Cek hasilnya

Kalau semua job di Job Queue udah `Completed`, cek lagi versinya:

```bash
racadm getversion
```

BIOS harusnya udah `2.29.3` dan iDRAC `7.00.00.185`.

## Cara lain

**Pakai racadm dari OS server.** Kalau racadm udah kepasang di OS, update bisa dari terminal. Opsi `--reboot` langsung restart server buat komponen yang butuh reboot kayak BIOS:

```bash
racadm update -f BIOS_R640.EXE --reboot
racadm jobqueue view
```

Ganti `BIOS_R640.EXE` sama nama file aslinya. `jobqueue view` buat mantau status job-nya.

**Dari Linux di server.** Download file `.BIN`, terus jalanin:

```bash
chmod +x BIOS_R640.BIN
sudo ./BIOS_R640.BIN --version
sudo ./BIOS_R640.BIN
```

`--version` nampilin info rilis dulu. Perintah terakhir yang masang, tinggal ikutin prompt-nya, terus reboot.

**Lifecycle Controller.** Tekan **F10** pas server booting, masuk **Firmware Update** > **Launch Firmware Update**. Sumbernya bisa langsung dari Dell, network share, FTP, atau USB (format FAT32). Kalau pilih langsung dari Dell, iDRAC harus udah versi terbaru dulu. Cara ini butuh akses layar server, bisa lewat Virtual Console di iDRAC.

## Kalau ada masalah

- Upload ditolak: cek nama file, pastiin nggak ada spasi.
- Update iDRAC pakai `.EXE` gagal terus: download paket self-extracting iDRAC (namanya kayak `iDRAC_7.00.00.xxx_A00.exe`), ekstrak, terus upload file `.d9` di dalamnya. Ini saran Dell sendiri.
- Job BIOS nyangkut di `Scheduled`: server belum reboot. Restart dari menu power iDRAC atau dari OS.
