---
title: "Server Mati, VM Jalan Lagi: High Availability Proxmox dengan 3 Node"
date: 2026-12-05T03:00:00+07:00
description: "Cluster tiga node Proxmox VE 9.3 dengan Ceph dan HA. Kalau satu server mati, VM-nya dinyalakan ulang di node lain dalam sekitar dua menit."
tags: ["linux", "proxmox", "ceph", "panduan"]
cover: "cover.png"
---

Dengan high availability (HA), Proxmox VE menyalakan ulang VM di node lain kalau node yang menjalankannya mati. Menurut dokumentasi Proxmox, prosesnya biasanya sekitar 2 menit.

HA butuh minimal tiga node dan storage yang bisa dibaca semua node. Dengan tiga node, saat satu mati, dua sisanya masih memegang mayoritas suara (quorum) dan boleh memindahkan VM. Storage-nya di sini Ceph, dan perintahnya untuk Proxmox VE 9.3.

## Persiapan

- Tiga node Proxmox VE 9.3: pve1, pve2, dan pve3. Hostname dan IP-nya harus final, dan pve2 serta pve3 masih kosong, tanpa VM.
- Satu disk kosong per node untuk Ceph, di sini `/dev/sdb`.
- Tiga jaringan: 192.168.1.0/24 untuk manajemen dan VM, 10.10.10.0/24 untuk cluster, dan 10.10.20.0/24 untuk Ceph. Corosync butuh latensi di bawah 5 ms, dan Ceph sebaiknya punya jalur minimal 10 Gbps sendiri.

![Diagram tiga node pve1, pve2, dan pve3 yang tersambung ke jaringan manajemen 192.168.1.0/24, jaringan cluster 10.10.10.0/24, dan jaringan Ceph 10.10.20.0/24](topology-id.png "Alamat node berakhiran .11, .12, dan .13 di ketiga jaringan.")

IP untuk jaringan cluster dan Ceph diisi di Node → System → Network, lalu klik Apply Configuration.

## Buat cluster

Di pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

Di pve2, lalu di pve3 dengan alamat berakhiran .13:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

`link1` jadi jalur cadangan kalau jaringan cluster putus. Cek dengan `pvecm status`: baris `Quorate` harus berisi `Yes`.

## Pasang Ceph

Di pve1:

```bash
pveceph install --repository no-subscription
pveceph init --network 10.10.20.0/24
pveceph mon create
```

Di pve2 dan pve3:

```bash
pveceph install --repository no-subscription
pveceph mon create
pveceph mgr create
```

Di ketiga node (cek dulu nama disknya dengan `lsblk`, karena isinya akan dihapus):

```bash
pveceph osd create /dev/sdb
```

Terakhir di pve1:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
```

Pool ini menyimpan setiap data 3 kali, satu salinan di tiap node, dan langsung terdaftar sebagai storage `vm-pool`. Cek dengan `ceph -s`: `HEALTH_OK` berarti sehat.

![Halaman Ceph → Status di web UI Proxmox: HEALTH_OK, semua OSD up dan in, monitor dan manager di pve1, pve2, dan pve3](ceph-status.png "Ceph → Status, contoh dari dokumentasi Proxmox VE (GFDL 1.3).")

## Aktifkan HA

Buat VM dengan disk di `vm-pool`, bukan `local-lvm`, karena `local-lvm` hanya ada di satu node. Lalu daftarkan ke HA, misalnya VM 100:

```bash
ha-manager add vm:100
```

Statusnya bisa dilihat di Datacenter → HA atau dengan `ha-manager status`.

![Halaman Datacenter → HA di web UI Proxmox: quorum OK, fencing armed, lalu vm:100 started di pve1 dan vm:101 started di pve2](ha-status.png "Datacenter → HA, contoh dari dokumentasi Proxmox VE (GFDL 1.3).")

## Saat node mati

![Diagram empat tahap: pve1 mati; fence, menunggu sampai pve1 pasti mati; recovery, memilih node yang VM aktifnya paling sedikit; started, VM 100 jalan di pve2. Seluruhnya sekitar 2 menit](failover-id.png "Urutan status VM setelah pve1 mati.")

Kalau pve1 mati, HA menunggu dulu sampai pve1 pasti mati (`fence`). Node yang kehilangan quorum padahal masih menjalankan VM HA me-reset dirinya lewat watchdog setelah 60 detik, jadi VM tidak jalan di dua node sekaligus. Lalu HA memilih node dengan VM aktif paling sedikit (`recovery`) dan menyalakan VM di sana dari disk yang sama di Ceph (`started`). VM-nya boot ulang dari awal, seperti habis mati listrik.

Untuk mengetes, matikan paksa pve1 (cabut listriknya atau lewat IPMI) sambil menjalankan `watch ha-manager status` di pve2.

## Maintenance

Sebelum update atau ganti hardware di pve2, pindahkan VM-nya lewat live migration:

```bash
ha-manager crm-command node-maintenance enable pve2
```

Setelah selesai, jalankan perintah yang sama dengan `disable`, dan VM-nya kembali ke pve2.

Screenshot web UI: [dokumentasi Proxmox VE](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), dipotong dan diubah ke hitam putih.
