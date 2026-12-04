---
title: "Server Mati, VM Jalan Lagi: High Availability Proxmox dengan 3 Node"
date: 2026-12-05T03:00:00+07:00
description: "Cluster tiga node Proxmox VE 9.3 dengan Ceph dan HA. Kalau satu server mati, VM-nya dinyalakan ulang di node lain dalam sekitar dua menit."
tags: ["linux", "proxmox", "ceph", "panduan"]
cover: "cover.png"
---

Dengan high availability (HA), Proxmox VE menyalakan ulang VM di server lain kalau server yang menjalankannya mati. Menurut dokumentasi Proxmox, dari server mati sampai VM jalan lagi biasanya butuh sekitar 2 menit.

HA butuh minimal tiga node dalam satu cluster dan storage bersama yang bisa dibaca semua node. Di catatan ini storage bersamanya Ceph, yang menyimpan salinan disk VM di ketiga node. Perintahnya untuk Proxmox VE 9.3 dengan Ceph 20.2 (Tentacle).

## Yang perlu disiapkan

- Tiga server dengan Proxmox VE 9.3, di sini pve1, pve2, dan pve3. Pasang dengan hostname dan IP final, karena keduanya tidak bisa diganti setelah cluster dibuat. pve2 dan pve3 harus masih kosong, tanpa VM atau container, karena konfigurasinya ditimpa saat bergabung ke cluster.
- Satu disk kosong di setiap node untuk Ceph, di contoh ini `/dev/sdb`, tersambung lewat HBA, bukan RAID controller. Dokumentasi Proxmox menyarankan minimal 12 disk Ceph yang dibagi rata, misalnya 4 per node. Contoh ini memakai satu per node supaya perintahnya pendek.
- CPU dari vendor yang sama di semua node (semua Intel atau semua AMD) supaya live migration bisa jalan.
- Repo paket. Tanpa langganan, buka Node → Updates → Repositories, tambahkan repo No-Subscription, lalu nonaktifkan repo enterprise. Dokumentasi Proxmox tidak menyarankan repo ini untuk server produksi.

Angka tiga itu soal quorum. Cluster baru boleh bertindak kalau lebih dari separuh suaranya hadir, jadi saat satu dari tiga node mati, dua sisanya masih bisa memindahkan VM. Di cluster dua node, node yang tersisa cuma punya separuh suara, sehingga butuh QDevice sebagai suara ketiga.

## Siapkan jaringan

Corosync, layanan yang menjaga komunikasi antar node, butuh latensi di bawah 5 ms dan gampang terganggu kalau jaringannya dipakai trafik berat. Ceph justru butuh bandwidth besar, dan dokumentasinya menyarankan minimal 10 Gbps khusus untuk Ceph. Karena itu contoh ini memakai tiga jaringan terpisah:

| Jaringan       | Subnet         | Untuk                                |
| -------------- | -------------- | ------------------------------------ |
| Manajemen + VM | 192.168.1.0/24 | web UI, SSH, trafik VM               |
| Cluster        | 10.10.10.0/24  | corosync, cukup 1 Gbit               |
| Ceph           | 10.10.20.0/24  | replikasi data Ceph, 10 Gbit ke atas |

![Diagram tiga node pve1, pve2, dan pve3, masing-masing dengan disk sda untuk Proxmox VE dan sdb untuk Ceph, tersambung ke jaringan manajemen 192.168.1.0/24, jaringan cluster 10.10.10.0/24, dan jaringan Ceph 10.10.20.0/24](topology-id.png "Setiap node tersambung ke tiga jaringan, dengan alamat berakhiran .11, .12, dan .13.")

Jaringan manajemen sudah terpasang saat instalasi, di bridge `vmbr0`. Untuk dua jaringan lainnya, buka Node → System → Network, pilih kartu jaringannya, klik Edit, isi IPv4/CIDR (misalnya `10.10.10.11/24` di pve1), centang Autostart, lalu klik Apply Configuration. Setelah itu pastikan setiap node bisa ping dua node lainnya di ketiga subnet.

## Buat cluster

Di pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

`link0` adalah jaringan cluster. `link1` jalur cadangan lewat jaringan manajemen, yang baru dipakai kalau `link0` putus. Nama cluster tidak bisa diganti nanti, jadi pilih nama yang mau kamu pakai seterusnya.

Di pve2:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

`pvecm add` meminta password root pve1 dan konfirmasi fingerprint sertifikatnya. Ulangi di pve3 dengan alamat berakhiran .13, lalu cek dari node mana saja:

```bash
pvecm status
```

Cluster siap kalau baris `Quorate` berisi `Yes` dan `Total votes` berisi 3.

## Pasang Ceph

Jalankan di ketiga node:

```bash
pveceph install --repository no-subscription
```

Di pve1, buat konfigurasi awal untuk jaringan Ceph, lalu monitor pertama. Monitor pertama sekaligus membuat manager:

```bash
pveceph init --network 10.10.20.0/24
pveceph mon create
```

Di pve2 dan pve3, tambahkan monitor dan manager. Dengan tiga monitor, Ceph masih punya quorum saat satu node mati:

```bash
pveceph mon create
pveceph mgr create
```

Lalu di ketiga node, jadikan disk kosong tadi OSD. Cek nama disknya dengan `lsblk` dulu, karena isinya akan dihapus. Disk bekas ZFS atau OSD lama perlu dibersihkan dulu dengan `ceph-volume lvm zap /dev/sdb --destroy`.

```bash
pveceph osd create /dev/sdb
```

Terakhir, buat pool di pve1 dan cek kondisinya:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
ceph -s
```

Pool ini menyimpan setiap data 3 kali (size 3), satu salinan di tiap node, dan tetap melayani baca-tulis selama 2 salinan masih ada (min_size 2). Kapasitas yang bisa dipakai jadi sekitar sepertiga total disk. `--add_storages` langsung mendaftarkan pool sebagai storage `vm-pool` di semua node, dan `--pg_autoscale_mode on` membiarkan Ceph mengatur sendiri jumlah placement group. Di hasil `ceph -s`, `HEALTH_OK` berarti sehat. Kalau yang muncul `HEALTH_WARN`, baris di bawahnya menyebut penyebabnya.

![Halaman Ceph → Status di web UI Proxmox: HEALTH_OK, 6 OSD up dan in, semua placement group active+clean, monitor dan manager di pve1, pve2, dan pve3](ceph-status.png "Ceph → Status, cluster contoh dari dokumentasi Proxmox VE dengan 6 OSD (GFDL 1.3).")

## Aktifkan HA untuk VM

Buat VM di pve1 seperti biasa, tapi taruh disknya di storage `vm-pool`. Disk di `local-lvm` hanya ada di satu node, jadi node lain tidak bisa menyalakan VM itu. ISO di storage `local` juga hanya ada di satu node, jadi setelah instalasi selesai, ubah CD/DVD drive VM ke Do not use any media. Misalnya VM-nya ber-ID 100:

```bash
ha-manager add vm:100
ha-manager status
```

`ha-manager add` mendaftarkan VM 100 ke HA dan menyalakannya kalau belum jalan. Di web UI, caranya lewat Datacenter → HA, tombol Add di bagian Resources. `ha-manager status` menampilkan `quorum OK` dan baris `service vm:100 (pve1, started)`.

Setelah VM masuk HA, tombol Stop di web UI dan `qm stop 100` mengubah status yang diminta jadi stopped. HA membiarkan VM itu mati sampai kamu klik Start.

![Halaman Datacenter → HA di web UI Proxmox: quorum OK, fencing armed, master pve1, LRM pve1 dan pve2 active, pve3 idle, lalu vm:100 started di pve1 dan vm:101 started di pve2](ha-status.png "Datacenter → HA, contoh dari dokumentasi Proxmox VE (GFDL 1.3).")

## Saat satu node mati

![Diagram empat tahap: pve1 mati dan VM 100 ikut mati; fence, menunggu sampai pve1 pasti mati; recovery, memilih node yang VM aktifnya paling sedikit; started, VM 100 jalan di pve2. Seluruhnya sekitar 2 menit](failover-id.png "Urutan status vm:100 di ha-manager status setelah pve1 mati.")

Misalnya pve1 mati saat menjalankan VM 100:

1. `fence`: pve2 dan pve3 masih memegang 2 dari 3 suara, jadi cluster tetap quorum. HA menunggu sampai pve1 pasti mati. Node yang kehilangan quorum padahal masih menjalankan VM HA akan me-reset dirinya sendiri lewat watchdog setelah 60 detik.
2. `recovery`: HA memilih node pengganti. Dengan mode penjadwalan bawaan (basic), yang terpilih adalah node dengan VM aktif paling sedikit.
3. `started`: VM 100 dinyalakan di node baru, memakai disk yang sama di Ceph.

VM-nya boot dari awal seperti habis mati listrik, karena isi RAM-nya ikut hilang bersama pve1. Tahap fence mencegah VM jalan di dua node sekaligus. Kalau pve1 ternyata cuma putus jaringan dan VM-nya masih menulis ke disk, salinan kedua di node lain bisa merusak disk VM itu.

Untuk mengetes, matikan paksa pve1 (cabut kabel listriknya, atau power off lewat IPMI), lalu pantau dari pve2:

```bash
watch ha-manager status
```

Status vm:100 berganti dari `fence` ke `recovery`, lalu `started` di node lain. Jangan mengetes dengan `shutdown` atau `reboot`. Keduanya diatur shutdown policy (lihat bagian berikutnya), jadi tidak meniru server yang mati mendadak.

Setelah pve1 hidup lagi, VM 100 tetap di node barunya. Kalau VM itu mau dikembalikan ke pve1, buat node affinity rule:

```bash
ha-manager rules add node-affinity ha-rule-vm100 --resources vm:100 --nodes pve1
```

Dengan rule ini, vm:100 lebih memilih pve1 dan dipindahkan balik begitu pve1 online (opsi `failback`, aktif secara bawaan). Rule-nya tidak ketat, jadi saat pve1 mati VM tetap boleh jalan di node lain. Sejak Proxmox VE 9.0, rule seperti ini menggantikan HA group.

## Maintenance tanpa mematikan VM

Sebelum update atau ganti hardware di pve2, kosongkan dulu node itu:

```bash
ha-manager crm-command node-maintenance enable pve2
```

Semua VM HA di pve2 di-live-migrate ke node lain. Selesai maintenance:

```bash
ha-manager crm-command node-maintenance disable pve2
```

VM yang tadi pindah kembali ke pve2. Tanpa maintenance mode, `reboot` dengan shutdown policy bawaan (Conditional) membekukan VM HA di node itu: VM ikut mati selama reboot, lalu dinyalakan lagi di node yang sama. Supaya VM selalu dipindahkan setiap kali node dimatikan atau di-reboot, ganti policy-nya ke Migrate di Datacenter → Options → HA Settings.

Screenshot web UI di catatan ini berasal dari [dokumentasi Proxmox VE](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, berlisensi [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), lalu dipotong dan diubah ke hitam putih.
