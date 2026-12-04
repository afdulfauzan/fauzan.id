---
title: "Setup High Availability Proxmox VE dengan 3 Node dan Ceph"
date: 2026-12-05T03:00:00+07:00
description: "Langkah membuat cluster Proxmox VE 9.3 tiga node dengan Ceph dan HA, supaya VM otomatis jalan lagi di node lain kalau satu server mati."
tags: ["linux", "proxmox", "ceph", "panduan"]
cover: "cover.png"
---

Kalau satu server Proxmox mati, VM yang jalan di server itu ikut mati. High availability (HA) otomatis menyalakan VM itu lagi di server lain dalam cluster. Menurut dokumentasi Proxmox, prosesnya biasanya sekitar 2 menit.

Contoh di sini memakai tiga server Proxmox VE 9.3, yaitu pve1, pve2, dan pve3, dengan Ceph sebagai storage bersama. Minimal harus tiga node, karena cluster hanya mengambil alih VM selama lebih dari separuh node masih hidup (quorum). Dari tiga node, boleh mati satu.

## Yang perlu disiapkan

- Proxmox VE 9.3 di ketiga server. Hostname dan IP diisi saat instalasi dan harus sudah final, karena tidak bisa diganti setelah server masuk cluster.
- pve2 dan pve3 masih kosong, tanpa VM atau container.
- Satu disk kosong per server untuk Ceph, di sini `/dev/sdb`, tersambung lewat HBA (jangan RAID controller). Dokumentasi Proxmox menyarankan minimal 12 disk Ceph, tapi satu per server cukup untuk contoh ini.
- Tiga port jaringan per server: manajemen, cluster, dan Ceph.
- CPU satu merek di semua server, Intel semua atau AMD semua, supaya live migration jalan.

## Atur repository dan update

Tanpa subscription, repo enterprise bawaan Proxmox bakal error saat `apt update`. Di tiap server, buka Node → Updates → Repositories, disable repo enterprise, klik Add, lalu pilih No-Subscription. Setelah itu update:

```bash
apt update
apt full-upgrade
```

Proxmox tidak menyarankan repo no-subscription untuk server produksi.

## Siapkan jaringan

Corosync, yang dipakai node untuk saling berkomunikasi, butuh latensi di bawah 5 ms. Ceph butuh bandwidth besar, minimal 10 Gbps menurut dokumentasi Proxmox. Karena itu jaringannya dipisah:

| Jaringan       | Subnet         | Dipakai untuk              |
| -------------- | -------------- | -------------------------- |
| Manajemen + VM | 192.168.1.0/24 | web UI, SSH, trafik VM     |
| Cluster        | 10.10.10.0/24  | corosync, cukup 1 Gbit     |
| Ceph           | 10.10.20.0/24  | data Ceph, 10 Gbit ke atas |

![Diagram tiga node pve1, pve2, dan pve3, masing-masing dengan disk sda untuk Proxmox VE dan sdb untuk Ceph, tersambung ke jaringan manajemen 192.168.1.0/24, jaringan cluster 10.10.10.0/24, dan jaringan Ceph 10.10.20.0/24](topology-id.png "Alamat tiap node berakhiran .11, .12, dan .13 di ketiga jaringan.")

Jaringan manajemen sudah diatur saat instalasi, di bridge `vmbr0`. Untuk jaringan cluster dan Ceph, buka Node → System → Network, pilih port-nya (misalnya `eno2`), klik Edit, isi IPv4/CIDR seperti `10.10.10.11/24`, centang Autostart, lalu OK. Setelah kedua port terisi, klik Apply Configuration. Lakukan di ketiga server, lalu cek dengan `ping` antar node.

## Buat cluster

Di pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

`link1` jadi jalur cadangan lewat jaringan manajemen kalau jaringan cluster putus. Nama cluster tidak bisa diganti nanti.

Di pve2, lalu di pve3 dengan alamat .13:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

Masukkan password root pve1 dan konfirmasi fingerprint-nya. Setelah itu cek dengan `pvecm status`: baris `Quorate` harus `Yes` dan `Total votes` harus 3. Di web UI, langkah ini ada di Datacenter → Cluster.

## Pasang Ceph

Di ketiga node:

```bash
pveceph install --repository no-subscription
```

Di pve1 (monitor pertama ini sekalian membuat manager):

```bash
pveceph init --network 10.10.20.0/24
pveceph mon create
```

Di pve2 dan pve3:

```bash
pveceph mon create
pveceph mgr create
```

Di ketiga node, jadikan disk kosong tadi OSD. Cek dulu nama disknya dengan `lsblk`, karena isinya akan dihapus. Disk bekas ZFS atau OSD lama perlu dibersihkan dulu dengan `ceph-volume lvm zap /dev/sdb --destroy`.

```bash
pveceph osd create /dev/sdb
```

Terakhir di pve1:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
ceph -s
```

Pool ini menyimpan tiap data tiga kali, satu di tiap node, dan tetap bisa dipakai selama dua salinan masih ada. Kapasitas yang bisa dipakai jadi kira-kira sepertiga total disk. `--add_storages` langsung menjadikan pool ini storage `vm-pool` di semua node. Ceph sehat kalau `ceph -s` menunjukkan `HEALTH_OK`.

![Halaman Ceph → Status di web UI Proxmox: HEALTH_OK, semua OSD up dan in, monitor dan manager di pve1, pve2, dan pve3](ceph-status.png "Ceph → Status di web UI, contoh dari dokumentasi Proxmox VE (GFDL 1.3).")

## Buat VM di storage Ceph

Saat membuat VM, pilih storage `vm-pool` di tab Disks. Disk di `local-lvm` cuma ada di satu node, jadi VM-nya tidak bisa dinyalakan di node lain. Setelah OS terpasang, kosongkan juga CD/DVD drive (pilih Do not use any media), karena ISO di storage `local` juga cuma ada di satu node.

## Aktifkan HA

Misalnya VM-nya ber-ID 100 dan jalan di pve1:

```bash
ha-manager add vm:100
ha-manager status
```

Status yang benar berisi `quorum OK` dan `service vm:100 (pve1, started)`. Di web UI, VM ditambahkan lewat Datacenter → HA, tombol Add di bagian Resources.

![Halaman Datacenter → HA di web UI Proxmox: quorum OK, fencing armed, master pve1, lalu vm:100 started di pve1 dan vm:101 started di pve2](ha-status.png "Datacenter → HA di web UI, contoh dari dokumentasi Proxmox VE (GFDL 1.3).")

Sebelum tes failover, coba live migration ke pve2:

```bash
ha-manager migrate vm:100 pve2
```

Kalau VM pindah tanpa mati, storage bersamanya sudah benar. Pindahkan lagi ke pve1 dengan perintah yang sama.

## Tes failover

![Diagram empat tahap: pve1 mati dan VM 100 ikut mati; fence, menunggu sampai pve1 pasti mati; recovery, memilih node yang VM aktifnya paling sedikit; started, VM 100 jalan di pve2. Seluruhnya sekitar 2 menit](failover-id.png "Tahap yang dilewati vm:100 setelah pve1 mati.")

Matikan paksa pve1, misalnya cabut kabel listriknya atau power off lewat IPMI, lalu pantau dari pve2:

```bash
watch ha-manager status
```

Status vm:100 berubah dalam tiga tahap:

1. `fence`: cluster menunggu sampai pve1 pasti mati. Node yang kehilangan quorum dan masih menjalankan VM HA me-reset dirinya lewat watchdog setelah 60 detik, jadi VM tidak jalan di dua node sekaligus.
2. `recovery`: cluster memilih node dengan VM aktif paling sedikit.
3. `started`: VM menyala di node itu dari disk yang sama di Ceph. VM-nya boot dari awal, seperti habis mati listrik.

Jangan tes pakai `shutdown` atau `reboot`, karena perilakunya beda dengan server yang mati mendadak.

Setelah pve1 hidup lagi, VM tetap di node barunya. Supaya otomatis balik ke pve1, buat node affinity rule (pengganti HA group sejak Proxmox VE 9):

```bash
ha-manager rules add node-affinity ha-rule-vm100 --resources vm:100 --nodes pve1
```

Rule ini tidak ketat, jadi saat pve1 mati VM tetap bisa pindah ke node lain.

## Maintenance tanpa mematikan VM

Sebelum update atau ganti hardware di pve2, nyalakan maintenance mode. Semua VM HA di pve2 akan di-live-migrate ke node lain:

```bash
ha-manager crm-command node-maintenance enable pve2
```

Selesai maintenance, matikan lagi, dan VM-nya kembali ke pve2:

```bash
ha-manager crm-command node-maintenance disable pve2
```

Tanpa maintenance mode, VM HA di node yang di-reboot ikut mati, lalu nyala lagi di node yang sama. Supaya VM selalu dipindah dulu, ganti shutdown policy ke Migrate di Datacenter → Options → HA Settings.

Screenshot web UI diambil dari [dokumentasi Proxmox VE](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, lisensi [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), lalu dipotong dan diubah ke hitam putih.
