---
title: "Unlock Bootloader Xiaomi Pakai MiUnlockTool"
date: 2026-12-25T04:20:00+07:00
description: "Pasang MiUnlockTool lewat pip di Windows, macOS, Linux, atau Termux, terus unlock bootloader Xiaomi tanpa Mi Unlock resmi yang cuma jalan di Windows."
tags: ["android", "xiaomi", "panduan"]
cover: "cover.png"
---

[MiUnlockTool](https://github.com/MiForge/MiUnlockTool) itu alternatif Mi Unlock resmi buat unlock bootloader HP Xiaomi, Redmi, dan POCO. Tool resmi cuma jalan di Windows. MiUnlockTool ditulis pakai Python, jadi bisa dipakai di Windows, macOS, Linux, sampai Android lewat Termux. Sesi login-nya kesimpen, dan verifikasinya bisa lewat SMS atau email.

Prosesnya sama persis kayak tool resmi, jadi waktu tunggu dari Xiaomi tetap berlaku dan nggak bisa di-skip.

Unlock bootloader bakal ngehapus semua data di HP. Backup dulu sebelum mulai.

![Lima langkah: daftarin akun di HP, install Python, bikin venv, install MiUnlockTool, masuk fastboot terus jalanin miunlock](alur.png "Dari daftarin akun sampai jalanin miunlock.")

## Yang perlu disiapin

- HP Xiaomi, Redmi, atau POCO yang udah login akun Mi.
- Kabel data USB, mending yang bawaan.
- Laptop atau PC Windows, macOS, atau Linux. Bisa juga HP Android lain yang support OTG.
- Kalau HP-nya udah HyperOS, ajuin izin unlock dulu lewat aplikasi Xiaomi Community.

## 1. Daftarin akun di HP

1. Buka **Settings** > **About phone**, tap **MIUI version** (di HyperOS namanya **OS version**) 7 kali sampai Developer options kebuka.
2. Masuk **Settings** > **Additional settings** > **Developer options** > **Mi Unlock status**.
3. Tap **Add account and device**.

Biasanya langkah ini harus pakai data seluler, bukan Wi-Fi.

## 2. Install Python

```bash
# Windows
winget install python

# macOS
brew install python

# Ubuntu / Debian
sudo apt install python3 python3-venv

# Fedora
sudo dnf install python3

# Arch Linux
sudo pacman -S python
```

Di Windows bisa juga pakai installer dari [python.org](https://www.python.org/downloads/). Jangan lupa centang **Add Python to PATH**. Pengguna Windows bisa langsung loncat ke langkah 4, kecuali nanti muncul error `externally-managed-environment`.

## 3. Bikin virtual environment

Distro Linux sekarang nolak `pip install` ke Python sistem, jadi MiUnlockTool dipasang di venv sendiri:

```bash
python3 -m venv miunlock
source miunlock/bin/activate
```

Perintah kedua buat bash dan zsh. Pengguna fish pakai `source miunlock/bin/activate.fish`, tcsh pakai `activate.csh`. Cek shell yang dipakai lewat `echo $SHELL`.

Di Windows, aktifinnya pakai `miunlock\Scripts\Activate.ps1` (PowerShell) atau `miunlock\Scripts\activate.bat` (CMD).

Kalau venv udah aktif, prompt-nya ada tambahan `(miunlock)` di depan.

## 4. Install MiUnlockTool

```bash
pip install miunlock
```

![Terminal: bikin venv, aktifin, pip install miunlock, keluar Successfully installed migate-1.2.0 miunlock-1.7.6](pip.png "venv aktif dan miunlock 1.7.6 udah kepasang.")

venv cuma aktif di terminal yang lagi kebuka. Kalau nanti buka terminal baru, jalanin lagi `source miunlock/bin/activate` sebelum pakai `miunlock`.

## 5. Masuk fastboot terus unlock

1. Matiin HP.
2. Tahan **Volume Down** + **Power** sampai muncul logo **FASTBOOT**.
3. Colok HP ke laptop pakai kabel data.
4. Jalanin MiUnlockTool:

```bash
miunlock
```

![HP di mode fastboot dengan tombol volume down dan power ditandai, plus empat langkah dari matiin HP sampai jalanin miunlock](fastboot.png "Volume Down + Power buat masuk fastboot.")

Login pakai akun Mi yang sama kayak yang didaftarin di langkah 1, terus ikutin perintah yang muncul. Sebelum unlock jalan, `miunlock` bakal ngasih tau data di HP bakal kehapus atau nggak. Kalau masih kena waktu tunggu dari Xiaomi, tunggu sampai lewat, terus ulang langkah ini.

## Pakai Termux di Android

HP Android lain bisa gantiin laptop, asal support OTG.

1. Install [Termux](https://github.com/termux/termux-app/releases/latest) dan [Termux:API](https://github.com/termux/termux-api/releases/latest) dari sumber yang sama. Kalau satu dari GitHub dan satunya dari Play Store, dua aplikasi ini nggak bakal nyambung.
2. Install Python sama MiUnlockTool:

```bash
pkg install python-pip
pip install miunlock
```

`termux-fastboot` kepasang otomatis pas `miunlock` pertama kali dijalanin. Colok HP Xiaomi yang udah di mode fastboot pakai kabel OTG, terus jalanin `miunlock`.

## Kalau ada masalah

- `miunlock: command not found`: venv belum aktif. Jalanin lagi `source miunlock/bin/activate`.
- `externally-managed-environment` pas `pip install`: venv belum dibikin atau belum aktif, balik ke langkah 3.
- HP nggak kedeteksi: pastiin HP-nya di mode fastboot, bukan fastbootd. Coba kabel lain (kabel jelek paling sering jadi biang masalah), cabut terus colok lagi, dan hapus ADB/fastboot lain yang udah kepasang biar `miunlock` pakai punyanya sendiri.
- Di Windows HP muncul dengan tanda seru di Device Manager: install Xiaomi USB Driver sama [Google USB Driver](https://developer.android.com/studio/run/win-usb).
- Di Termux HP nggak kedeteksi: cek HP-nya support OTG dan OTG-nya udah dinyalain.

Kode error lain ada di [daftar kode miunlock](https://github.com/MiForge/MiUnlockTool/blob/main/miunlock-codes-reference.md).
