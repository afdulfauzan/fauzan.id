---
title: "Install Arch Linux dengan archinstall"
aliases: ["/notes/the-os-i-use/", "/id/catatan/os-yang-saya-gunakan/"]  # alamat lama (EN dan /id/)
date: 2026-11-27T18:00:00+07:00
description: "Cara install Arch Linux pakai archinstall, dari download ISO sampai masuk desktop."
tags: ["linux", "arch-linux", "panduan"]
cover: "cover.png"
---

Saya pakai **Arch Linux** sehari-hari. Dulu install Arch harus manual lewat banyak perintah. Sekarang ISO-nya sudah membawa **archinstall**, installer berbasis menu: kita tinggal pilih, sisanya dikerjakan otomatis.

Gambar di bawah diambil dari ISO 2026.11.01 (archinstall 4.5). Di versi yang lebih baru, tampilannya mungkin sedikit beda.

## Yang perlu disiapkan

- Komputer 64-bit. Disk yang dipakai nanti **dihapus total**, jadi backup dulu datanya.
- Flashdisk minimal 2 GB. Isinya juga ikut terhapus.
- Internet, lewat kabel atau Wi-Fi. Paket diunduh saat install.

## 1. Download ISO

Ambil ISO terbaru di [archlinux.org/download](https://archlinux.org/download/). Cek checksum-nya, hasilnya harus sama dengan yang ada di halaman download:

```bash
sha256sum archlinux-2026.11.01-x86_64.iso
```

## 2. Buat flashdisk bootable

Di Linux, cek nama flashdisk dengan `lsblk`, lalu tulis ISO-nya. Ganti `/dev/sdX` dengan flashdisk kamu. Jangan sampai salah pilih, isinya bakal ditimpa:

```bash
sudo dd bs=4M if=archlinux-2026.11.01-x86_64.iso of=/dev/sdX conv=fsync oflag=direct status=progress
```

Di Windows, pakai [Rufus](https://rufus.ie/). Pilih ISO dan flashdisk, lalu klik **START**. Kalau flashdisk-nya tidak bisa boot, ulangi dengan mode **DD Image**.

## 3. Boot dari flashdisk

Matikan **Secure Boot** dulu di BIOS/UEFI, karena ISO Arch tidak mendukungnya. Buka boot menu (biasanya F12, F11, F10, atau Esc, tergantung merek), pilih flashdisk, lalu pilih **Arch Linux install medium (x86_64, UEFI)**.

![Menu boot ISO Arch Linux](boot-menu.png "Pilih yang paling atas, lalu Enter.")

Tunggu sampai muncul prompt `root@archiso ~ #`. Kalau hurufnya terlalu kecil, jalankan `setfont ter-132b`.

## 4. Sambungkan internet

Kabel LAN langsung jalan. Kalau pakai Wi-Fi, sambungkan lewat `iwctl`. Ganti `wlan0` dengan nama perangkat yang muncul di perintah pertama:

```bash
iwctl device list
iwctl station wlan0 scan
iwctl station wlan0 get-networks
iwctl --passphrase "kata-sandi" station wlan0 connect "Nama-WiFi"
```

Cek koneksinya:

```bash
ping -c 3 ping.archlinux.org
```

## 5. Jalankan archinstall

```bash
archinstall
```

![Menu utama archinstall](archinstall-menu.png "Menu utama archinstall 4.5.")

Pakai panah untuk pindah, Enter untuk masuk, Esc untuk kembali, dan `/` untuk mencari. Kalau ISO-nya sudah lama, update dulu archinstall-nya dengan `pacman -Sy archinstall`.

## 6. Atur pilihan

Kebanyakan biarkan default. Yang perlu diubah cuma ini:

**Mirrors and repositories** → **Select regions** → tandai **Indonesia** pakai Spasi supaya download lebih cepat.

**Disk configuration** → **Partitioning** → **Use a best-effort default partition layout**. Tandai disk tujuan pakai Spasi, tekan Enter, lalu pilih filesystem. Pilih **ext4** kalau mau simpel, atau **btrfs** kalau butuh snapshot.

![Pilihan konfigurasi disk di archinstall](disk-layout.png "Pilih layout otomatis.")

![Daftar disk di archinstall](disk-select.png "Pastikan disk yang ditandai sudah benar. Semua isinya bakal dihapus.")

**Authentication** → **User account** → **Add a user**. Isi username dan password, lalu jawab **Yes** waktu ditanya superuser (sudo). **Root password** boleh dikosongkan. Akun root jadi nonaktif dan kamu pakai sudo.

**Profile** → **Type** → **Desktop**, lalu pilih desktop-nya, misalnya GNOME atau KDE Plasma. Masih di menu Profile, buka **Graphics driver**. Intel dan AMD cukup pilih **All open-source**. NVIDIA GTX 16, RTX 20, atau yang lebih baru pilih **Nvidia (open kernel module…)**.

![Daftar desktop di archinstall](desktop.png "Contoh dengan KDE Plasma. Panel kanan menampilkan paket yang akan di-install.")

**Applications** → **Audio** → **pipewire**. Kalau dibiarkan default ("No audio server"), tidak ada suara.

**Network configuration** → **Use Network Manager (default backend)**. Kalau dilewati, sistem hasil install tidak punya pengatur jaringan.

**Timezone**: tekan `/`, ketik `Jakarta`, lalu pilih **Asia/Jakarta**.

## 7. Install

Pilih **Install**. Cek ringkasan di panel kanan, harus tertulis **Ready to install** tanpa peringatan.

![Ringkasan sebelum instalasi di archinstall](ready.png "Ringkasan pilihan sebelum install.")

Tekan Enter, lalu pilih **Yes**. Lamanya tergantung kecepatan internet. Setelah muncul **Installation completed**, pilih **Reboot system** dan cabut flashdisk. Komputer akan masuk ke layar login desktop.

## Setelah login pertama

Update sistem:

```bash
sudo pacman -Syu
```

Kalau butuh referensi lain, buka [Arch Wiki](https://wiki.archlinux.org/).
