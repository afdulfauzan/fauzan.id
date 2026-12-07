---
title: "Setup QEMU/KVM dan virt-manager di Arch Linux"
date: 2026-12-07T22:20:00+07:00
description: "Install QEMU, KVM, libvirt, dan virt-manager di Arch Linux, nyalain network default, terus bikin VM pertama lewat GUI."
tags: ["linux", "arch-linux", "kvm", "panduan"]
cover: "cover.png"
---

KVM itu hypervisor yang udah nempel di kernel Linux. QEMU yang jalanin VM-nya, libvirt yang ngatur VM, network, sama storage, terus virt-manager jadi GUI-nya. Hasilnya VM yang kencang karena langsung pakai fitur virtualisasi CPU, tanpa VirtualBox atau VMware.

![Lapisan virtualisasi: virt-manager, libvirt, dan QEMU di atas, KVM di kernel, dan CPU dengan Intel VT-x atau AMD-V paling bawah](lapisan.png "virt-manager ngomong ke libvirt, libvirt jalanin QEMU, QEMU pakai KVM.")

## 1. Cek dukungan virtualisasi

```bash
LC_ALL=C.UTF-8 lscpu | grep Virtualization
lsmod | grep kvm
```

![Output lscpu nampilin Virtualization AMD-V, lsmod nampilin modul kvm_amd dan kvm](cek-cpu.png "CPU dukung virtualisasi dan modul KVM udah ke-load.")

Perintah pertama harus nampilin `VT-x` (Intel) atau `AMD-V` (AMD). Perintah kedua harus ada `kvm_intel` atau `kvm_amd`. Kalau kosong, nyalain dulu virtualisasi di BIOS. Namanya beda-beda tiap vendor, biasanya Intel Virtualization Technology, VT-x, SVM Mode, atau AMD-V. Kernel bawaan Arch udah bawa modul KVM, jadi nggak perlu install apa-apa lagi.

## 2. Install paket

```bash
sudo pacman -S qemu-full libvirt virt-manager dnsmasq iptables-nft
```

- `qemu-full` bisa diganti `qemu-desktop` kalau cuma butuh VM x86_64. Ukurannya lebih kecil.
- `dnsmasq` sama `iptables-nft` dibutuhin buat network NAT bawaan libvirt.
- Kalau pacman nanya mau ganti `iptables` jadi `iptables-nft`, jawab `y`.

Mau install Windows 11? Tambahin `edk2-ovmf` buat UEFI sama `swtpm` buat TPM 2.0:

```bash
sudo pacman -S edk2-ovmf swtpm
```

## 3. Nyalain libvirt

```bash
sudo systemctl enable --now libvirtd.service
```

Pakai `libvirtd.service` (bukan socket aja) biar fitur autostart VM pas boot bisa dipakai.

## 4. Masukin user ke grup libvirt

```bash
sudo usermod -aG libvirt $USER
```

Logout terus login lagi biar grupnya kepake. Anggota grup `libvirt` bisa ngatur VM tanpa diminta password tiap buka virt-manager. Cek pakai `groups`, harus ada `libvirt` di situ.

## 5. Nyalain network default

Habis install, network `default` (NAT, `virbr0`) udah ada tapi belum jalan. Nyalain sekarang dan set biar auto nyala tiap boot:

```bash
sudo virsh net-start default
sudo virsh net-autostart default
sudo virsh net-list --all
```

![Output virsh: network default started, marked as autostarted, dan net-list nampilin default active dengan autostart yes](net-list.png "Network default udah active dan autostart.")

Kalau langkah ini dilewatin, VM bakal gagal start dengan error network `default` nggak aktif.

## 6. Bikin VM pertama

1. Buka **Virtual Machine Manager** (atau jalanin `virt-manager`).
2. Klik **File** > **New Virtual Machine**.
3. Pilih **Local install media (ISO image or CDROM)**, terus **Forward**.
4. Klik **Browse** > **Browse Local**, pilih file ISO. OS-nya biasanya kedeteksi otomatis.
5. Atur RAM sama jumlah CPU. Buat Linux desktop, 4096 MB dan 2 CPU udah enak.
6. Atur ukuran disk, misalnya 30 GB.
7. Kasih nama VM. Di **Network selection**, pastiin pilih **Virtual network 'default': NAT**. Klik **Finish**.

![Jendela New VM di virt-manager langkah 1 dari 5, opsi Local install media dipilih](wizard.png "Langkah pertama bikin VM: pilih install dari ISO.")

VM langsung boot dari ISO, tinggal install OS kayak biasa. Disk VM disimpan di `/var/lib/libvirt/images/`.

Buat Windows 11, centang **Customize configuration before install** di langkah 7. Di tab **Overview**, set **Firmware** ke UEFI, terus **Add Hardware** > **TPM** (model CRB, versi 2.0).

## Kalau ada masalah

- Muncul peringatan KVM nggak tersedia dan VM lemot banget: virtualisasi di BIOS belum nyala, cek lagi langkah 1.
- `Requested operation is not valid: network 'default' is not active`: jalanin lagi `sudo virsh net-start default`.
- virt-manager nanya soal izin akses folder ISO (search permissions): klik **Yes**, atau pindahin ISO-nya ke `/var/lib/libvirt/images/`.
- virt-manager minta password terus: user belum masuk grup `libvirt`, atau belum logout-login setelah langkah 4.
