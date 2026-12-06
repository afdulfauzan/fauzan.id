---
title: "Cara Daftar dan Pasang Ubuntu Pro di Ubuntu 22.04"
date: 2026-12-06T18:00:00+07:00
description: "Ambil token Ubuntu Pro gratis buat 5 mesin, attach ke Ubuntu 22.04, terus dapet update keamanan sampai Mei 2032."
tags: ["linux", "ubuntu", "panduan"]
cover: "cover.png"
---

Update keamanan standar buat Ubuntu 22.04 bakal stop di Mei 2027, dan itu cuma buat paket di repo main. Paket di repo universe dari awal nggak dijamin dapet patch dari Canonical. Ubuntu Pro nutup dua-duanya lewat ESM (Expanded Security Maintenance) sampai Mei 2032, plus Livepatch buat nambal kernel tanpa reboot.

Buat pemakaian pribadi, Pro gratis di maksimal 5 mesin. Kalau kamu anggota resmi Ubuntu Community, jatahnya 50 mesin.

![Timeline Ubuntu 22.04: tanpa Pro update keamanan standar dari April 2022 sampai Mei 2027, pakai Pro lanjut ESM (esm-infra dan esm-apps) sampai Mei 2032](masa-support.png "Pro nambah 5 tahun update keamanan, buat main dan universe.")

## 1. Ambil token gratis

1. Buka [ubuntu.com/pro](https://ubuntu.com/pro), klik **Get Ubuntu Pro now**.
2. Login pakai akun Ubuntu One. Kalau belum punya, bikin dulu di [login.ubuntu.com](https://login.ubuntu.com).
3. Pilih langganan buat pemakaian pribadi (personal), terus konfirmasi.
4. Buka [ubuntu.com/pro/dashboard](https://ubuntu.com/pro/dashboard). Di situ ada **Free Personal Token** lengkap sama tokennya. Copy tokennya.

![Ilustrasi dashboard Ubuntu Pro: kartu Free Personal Token, gratis, 0 dari 5 mesin, token dengan tombol Copy](dashboard.png "Ilustrasi dashboard Ubuntu Pro. Token di gambar cuma contoh.")

Token gratis nggak ada tanggal kedaluwarsanya, jadi nggak perlu diperpanjang. Perlakukan token kayak password. Jangan ditaruh di repo publik atau screenshot yang kamu share, soalnya siapa aja yang pegang token itu bisa attach mesinnya ke akun kamu dan makan jatah 5 mesin.

## 2. Update Pro client

```bash
sudo apt update
sudo apt install ubuntu-pro-client
pro --version
```

Biasanya `pro` udah kepasang di Ubuntu 22.04, tapi update dulu biar dapet versi terbaru. Pas tulisan ini dibuat, versi di repo 22.04 itu `38`.

## 3. Attach mesin ke akun Pro

Ada dua cara, pilih salah satu.

**Pakai token.** Ganti `TOKEN_KAMU` sama token dari dashboard:

```bash
sudo pro attach TOKEN_KAMU
```

**Tanpa copy token.** Enak buat server yang kamu akses lewat SSH:

```bash
sudo pro attach
```

Terminal bakal nampilin link `https://ubuntu.com/pro/attach` sama kode 6 karakter. Buka link itu di HP atau laptop, login, masukin kodenya, pastiin yang kepilih **Free Personal Token**, terus klik **Submit**. Terminal di server lanjut sendiri.

![Ilustrasi output sudo pro attach: esm-apps, esm-infra, dan livepatch dinyalain otomatis, lalu mesin ter-attach ke Ubuntu Pro free personal subscription](attach.png "Ilustrasi output pro attach.")

Pas attach, `esm-apps`, `esm-infra`, dan `livepatch` langsung dinyalain. Livepatch dipasang lewat snap, jadi `snapd` ikut keinstall kalau belum ada. Kalau mau nyalain layanan satu-satu sendiri, tambahin `--no-auto-enable` di perintah attach.

Di Ubuntu 22.04 desktop, bisa juga lewat GUI. Buka **Software & Updates**, masuk tab **Ubuntu Pro**, klik **Enable Ubuntu Pro**, terus pilih mau pakai kode atau masukin token manual. Kalau tabnya belum ada (masih tab **Livepatch**), update sistemnya dulu atau pakai terminal aja.

## 4. Cek status

```bash
pro status
```

![Ilustrasi output pro status: esm-apps, esm-infra, dan livepatch berstatus enabled, layanan lain disabled](status.png "Ilustrasi pro status setelah attach.")

Kolom `STATUS` buat `esm-apps`, `esm-infra`, dan `livepatch` harusnya udah `enabled`. Di bawah tabel ada nama langganannya, `Ubuntu Pro - free personal subscription`.

## 5. Install update dari ESM

Abis attach, apt dapet dua sumber baru dari ESM. Tinggal update kayak biasa:

```bash
sudo apt update
sudo apt upgrade
```

Mau lihat berapa paket di mesin kamu yang dicover ESM:

```bash
pro security-status
```

Buat daftar paket universe yang dapet update dari ESM, pakai `pro security-status --esm-apps`.

## 6. Cek Livepatch

```bash
sudo canonical-livepatch status
```

Livepatch nambal celah kernel level critical dan high selagi sistem jalan. Di Ubuntu 22.04 cuma jalan di arsitektur amd64 dan s390x. Library kayak OpenSSL atau glibc nggak ikut ditambal, jadi tetap reboot kalau ada update kernel atau library penting.

## 7. Layanan tambahan (opsional)

Token gratis juga buka layanan lain. Ini yang muncul di `pro status` Ubuntu 22.04:

| Layanan | Isinya |
|---|---|
| `usg` | Tool audit dan hardening (CIS, DISA-STIG) |
| `fips-updates` | Paket kripto FIPS plus update keamanan |
| `fips-preview` | Paket FIPS yang masih proses sertifikasi |
| `realtime-kernel` | Kernel dengan patch PREEMPT_RT |
| `anbox-cloud` | Android di cloud |

Nyalain pakai `enable`, matiin pakai `disable`:

```bash
sudo pro enable usg
sudo pro disable usg
```

Jangan asal nyalain FIPS di laptop atau server biasa. Mesinnya harus reboot ke kernel FIPS, beberapa layanan lain bisa jadi nggak bisa dipakai, dan dokumentasi Ubuntu nggak nyaranin matiin FIPS lagi setelah nyala. Pakai cuma kalau kerjaan kamu emang wajib FIPS.

## Lepas Pro dari mesin

```bash
sudo pro detach
```

Mesin keluar dari langganan, tapi paket yang udah keinstall nggak dihapus. Jalanin ini sebelum reinstall atau matiin server, biar jatah 5 mesin nggak kepake sama mesin yang udah nggak ada.

## Kalau ada masalah

- Muncul `Cannot verify certificate of server` dan `Please install "ca-certificates"`: biasanya di image minimal atau container. Jalanin `sudo apt install ca-certificates`, terus ulang perintahnya.
- `pro attach` gagal karena mesinnya udah ke-attach (misalnya ke token lama): `sudo pro detach` dulu, baru attach lagi.
- Jatah 5 mesin penuh: jalanin `sudo pro detach` di mesin yang udah nggak kamu pakai, baru attach mesin yang baru.
