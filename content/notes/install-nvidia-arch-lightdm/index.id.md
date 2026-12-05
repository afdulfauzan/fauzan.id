---
title: "Install Driver NVIDIA di Laptop Arch Linux dengan LightDM"
aliases: ["/install-nvidia-archlinux-lightdm/"]  # alamat tulisan lama
date: 2026-12-05T06:30:00+07:00
description: "Bikin GPU NVIDIA yang ngerender semua tampilan di laptop Arch Linux yang punya Intel + NVIDIA, pakai Xorg dan LightDM."
tags: ["linux", "arch-linux", "nvidia", "panduan"]
cover: "cover.png"
---

Laptop yang punya GPU Intel sama NVIDIA (biasa disebut Optimus) defaultnya pakai GPU Intel buat nampilin desktop, jadi NVIDIA-nya nganggur. Di panduan ini kita bikin NVIDIA yang ngerender semuanya, di Xorg dengan display manager LightDM.

Layar laptop biasanya nyambung ke GPU Intel, bukan ke NVIDIA. Makanya NVIDIA yang ngerender gambar, terus hasilnya dioper ke Intel buat ditampilin ke layar. Yang ngatur oper-operan ini dua baris `xrandr` di langkah 4.

![Diagram: GPU NVIDIA ngerender gambar, GPU Intel lewat driver modesetting nerusin gambar itu ke layar laptop](alur.png "NVIDIA ngerender, Intel cuma nerusin gambar ke layar.")

Efek sampingnya baterai jadi lebih boros, soalnya NVIDIA nyala terus. Kalau maunya NVIDIA cuma nyala pas dibutuhin, pakai [PRIME render offload](https://wiki.archlinux.org/title/PRIME#PRIME_render_offload) aja.

## 1. Cek GPU kamu

```bash
lspci -k -d ::03xx
```

![Ilustrasi output lspci: GPU Intel UHD Graphics pakai driver i915, GPU NVIDIA GeForce GTX 1650 Mobile masih pakai nouveau](lspci.png "Ilustrasi output lspci di laptop Intel + GTX 1650.")

Lihat nama GPU NVIDIA-nya, terus pilih paket driver sesuai serinya:

| Seri GPU | Paket |
|---|---|
| GTX 16xx, RTX 20xx, dan yang lebih baru | `nvidia-open` |
| GTX 750, 9xx, 10xx | `nvidia-580xx-dkms` (AUR) |
| Lebih lama lagi | cek [Arch Wiki](https://wiki.archlinux.org/title/NVIDIA#Installation) |

Kode chip di output `lspci` juga nunjukin generasinya. `TU`, `GA`, `AD`, dan `GB` (Turing ke atas) pakai `nvidia-open`. `GM` dan `GP` (Maxwell dan Pascal) pakai `nvidia-580xx-dkms`.

Kalau kernelnya `linux-lts`, ganti `nvidia-open` jadi `nvidia-open-lts`. Buat kernel lain kayak `linux-zen`, pakai `nvidia-open-dkms` plus paket header kernelnya.

## 2. Install driver

```bash
sudo pacman -S nvidia-open nvidia-utils nvidia-settings xorg-xrandr
```

Tambahin `opencl-nvidia` kalau butuh OpenCL. Kalau main game lewat Steam, tambahin juga `lib32-nvidia-utils` (repo multilib harus udah nyala).

Nouveau nggak perlu di-blacklist manual. `nvidia-utils` udah bawa file `/usr/lib/modprobe.d/nvidia-utils.conf` yang isinya `blacklist nouveau`, dan langsung kepake setelah reboot. File di `/usr/lib` jangan diedit, soalnya bakal ketimpa tiap update.

## 3. Jadiin NVIDIA GPU utama

Bikin file `/etc/X11/xorg.conf.d/10-nvidia-drm-outputclass.conf`:

```text
Section "OutputClass"
    Identifier "intel"
    MatchDriver "i915"
    Driver "modesetting"
EndSection

Section "OutputClass"
    Identifier "nvidia"
    MatchDriver "nvidia-drm"
    Driver "nvidia"
    Option "AllowEmptyInitialConfiguration"
    Option "PrimaryGPU" "yes"
    ModulePath "/usr/lib/nvidia/xorg"
    ModulePath "/usr/lib/xorg/modules"
EndSection
```

Bagian pertama bikin GPU Intel pakai driver `modesetting`. Bagian kedua bikin NVIDIA jadi GPU utama (`PrimaryGPU`). Xorg bakal ngegabungin file ini sama file bawaan paket di `/usr/share/X11/xorg.conf.d/`.

## 4. Atur LightDM

Bikin script `/etc/lightdm/display_setup.sh`:

```sh
#!/bin/sh
xrandr --setprovideroutputsource modesetting NVIDIA-0
xrandr --auto
```

Baris pertama nyuruh Intel (`modesetting`) nampilin gambar dari NVIDIA. Baris kedua nyalain layar pakai resolusi yang pas.

Bikin script-nya bisa dieksekusi:

```bash
sudo chmod +x /etc/lightdm/display_setup.sh
```

Terus buka `/etc/lightdm/lightdm.conf`. Di bagian `[Seat:*]` biasanya udah ada baris `#display-setup-script=`. Hapus `#`-nya dan isi path script tadi:

```ini
[Seat:*]
display-setup-script=/etc/lightdm/display_setup.sh
```

LightDM bakal jalanin script ini sebagai root tiap kali layar login muncul.

![Tiga file yang diubah: 10-nvidia-drm-outputclass.conf bikin NVIDIA jadi GPU utama, display_setup.sh ngoper gambar ke layar, lightdm.conf jalanin script itu](berkas.png "Tiga file yang kamu bikin atau ubah di langkah 3 dan 4.")

## 5. Reboot, terus cek modeset

```bash
sudo reboot
```

Modeset (DRM kernel mode setting) harus nyala biar PRIME sync jalan dan layar nggak tearing. Sejak `nvidia-utils` 560.35.03-5, modeset udah nyala otomatis, jadi nggak perlu bikin file `modprobe.d` sendiri kayak di tutorial lama. Cek aja:

```bash
cat /sys/module/nvidia_drm/parameters/modeset
```

Kalau hasilnya `Y`, aman. Kalau `N` (biasanya di driver lama kayak `nvidia-470xx-dkms`), bikin file `/etc/modprobe.d/nvidia-drm.conf`:

```text
options nvidia_drm modeset=1
```

Terus bikin ulang initramfs dan reboot lagi:

```bash
sudo mkinitcpio -P
sudo reboot
```

## 6. Pastiin NVIDIA udah kepake

```bash
sudo pacman -S mesa-utils
glxinfo | grep NVIDIA
```

![Ilustrasi output glxinfo: OpenGL vendor string NVIDIA Corporation dan renderer NVIDIA GeForce GTX 1650](glxinfo.png "Ilustrasi hasil glxinfo kalau NVIDIA udah jadi GPU utama.")

Kalau muncul `OpenGL vendor string: NVIDIA Corporation` plus nama GPU kamu, berarti NVIDIA udah jadi GPU utama. Kalau yang muncul malah Intel atau Mesa, cek lagi langkah 3 dan 4.

## Kalau ada masalah

- LightDM nggak muncul atau layarnya hitam: pindah ke TTY pakai Ctrl+Alt+F2, login, terus cek `display_setup.sh` udah executable dan path di `lightdm.conf` udah bener. Mau balik ke kondisi awal, hapus `10-nvidia-drm-outputclass.conf`, kasih `#` lagi di baris `display-setup-script`, terus reboot.
- Resolusi atau ukuran layar ngaco: di beberapa laptop, setup ini bikin driver NVIDIA gagal baca EDID layar. Solusinya ada di [Arch Wiki](https://wiki.archlinux.org/title/NVIDIA_Optimus#Resolution,_screen_scan_wrong._EDID_errors_in_Xorg.log).
- Teks kegedean atau kekecilan: tambahin `xrandr --dpi 96` di baris terakhir `display_setup.sh`.
- Layar masih tearing: pastiin hasil cek modeset di langkah 5 udah `Y`.
