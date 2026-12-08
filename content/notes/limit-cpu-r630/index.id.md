---
title: "Cara Limit CPU dan Matikan Logical Processor di Dell PowerEdge R630"
date: 2026-12-08T00:00:00+07:00
description: "Matikan logical processor (SMT) di Dell R630 lewat racadm atau BIOS, plus cara batasi jatah CPU per service dan per VM tanpa reboot."
tags: ["dell", "server", "linux", "panduan"]
cover: "cover.png"
---

Dell R630 itu server generasi ke-13 dengan iDRAC8. Dua slot prosesornya bisa diisi Xeon E5-2600 v3 atau v4, dan 24 slot RAM support sampai 1536 GB. Kalau isinya dua E5-2699 v4, totalnya 44 core dan 88 thread.

Ada dua cara ngatur CPU di server ini dan dua-duanya beda. Matikan logical processor itu ngutak-atik BIOS, butuh reboot. Batasi jatah CPU itu ngatur dari OS, nggak butuh reboot.

Satu hal yang perlu diklarifikasi duluan, matikan SMT nggak bikin lisensi per-core turun. Microsoft dan Oracle ngitung core fisik, bukan thread. Yang nurunin tagihan itu ngurangin core fisik atau jumlah socket. Yang lo dapet dari matiin SMT itu mitigasi bug side-channel kayak MDS dan TAA, plus power dan suhu turun.

![Dua panel: logical processor enabled satu core berisi dua thread, logical processor disabled satu core berisi satu thread](core.png "Satu core dua thread kalau SMT nyala, satu thread kalau dimatiin.")

## Yang perlu disiapin

- IP iDRAC plus user dengan hak admin.
- Akses SSH ke iDRAC, atau racadm yang udah kepasang di OS server.
- Jadwal downtime. Matikan logical processor butuh satu reboot.
- Root di OS server.

## 1. Cek versi sekarang

```bash
lscpu | grep -E "Thread|Core|Socket"
nproc
```

`Thread(s) per core` angkanya `2` kalau SMT nyala. `nproc` juga jadi dua kali jumlah core fisik.

## 2. Matikan logical processor

Masuk SSH ke IP iDRAC, terus cek nilai atributnya:

```bash
ssh root@IP_IDRAC
racadm get BIOS.ProcSettings.LogicalProc
```

```text
[Key=BIOS.Setup.1-1#ProcSettings]
LogicalProc=Enabled
```

Ubah jadi `Disabled`:

```bash
racadm set BIOS.ProcSettings.LogicalProc Disabled
```

```text
RAC1017: Successfully modified the object value and the change is in pending state.
```

Nilainya belum masuk BIOS, cuma nyangkut di pending. Cek lagi:

```bash
racadm get BIOS.ProcSettings.LogicalProc
```

```text
LogicalProc=Enabled (Pending Value=Disabled)
```

Buat masang nilainya sekaligus reboot:

```bash
racadm jobqueue create BIOS.Setup.1-1 -r pwrcycle -s TIME_NOW -e TIME_NA
```

```text
RAC1024: Successfully scheduled a job.
Commit JID = JID_013472598840
Reboot JID = RID_013472599617
```

JID-nya beda tiap server, pakai yang keluar di layar. Pantau job-nya sampai `Completed`:

```bash
racadm jobqueue view -i JID_013472598840
```

![Lima kotak berurutan: cek atribut, set value, commit job, reboot, verifikasi](alur.png "Set nilainya dulu, reboot belakangan.")

Kalau nggak bisa SSH, jalurnya lewat layar server. Reboot terus tekan **F2**, masuk **System Setup** > **System BIOS** > **Processor Settings**, ubah **Logical Processor** ke **Disabled**, terus **Back** > **Finish** > **Yes**. Bisa juga lewat **F10** Lifecycle Controller atau Virtual Console di web iDRAC kalau nggak mau colok monitor.

## 3. Cek hasilnya

```bash
lscpu | grep -E "Thread|Core|Socket"
nproc
```

`Thread(s) per core` harusnya udah `1`. Di R630 yang isinya dua E5-2699 v4, `CPU(s)` turun dari 88 jadi 44.

Kalau masih 88, cek `racadm jobqueue view`. Statusnya harus `Completed`, bukan `Scheduled`.

## 4. Batasi jatah CPU tanpa reboot

Buat service systemd, bikin file override:

```bash
systemctl edit nginx.service
```

```ini
[Service]
CPUQuota=150%
AllowedCPUs=0-3
```

`CPUQuota=150%` artinya 1,5 core. `AllowedCPUs=0-3` ngebatesin prosesnya cuma boleh jalan di core 0 sampai 3, dan butuh systemd 242 ke atas.

Terus apply dan cek hasilnya:

```bash
systemctl daemon-reload
systemctl restart nginx.service
systemctl show nginx.service -p CPUQuotaPerSecUSec
```

```text
CPUQuotaPerSecUSec=1.5s
```

Kalau nggak pakai systemd, cgroup v2 bisa ditulis langsung. Cek dulu tipenya:

```bash
stat -fc %T /sys/fs/cgroup
```

`cgroup2fs` artinya udah cgroup v2. Lihat nilai sekarang:

```bash
cat /sys/fs/cgroup/user.slice/cpu.max
```

```text
max 100000
```

Formatnya `quota period` dalam mikrodetik, dan `max` artinya nggak dibatasi.

![Bar period 100 ms dengan quota 50000 dari 100000](kuota.png "Setengah core dari period 100 ms.")

Buat ngasih jatah setengah core:

```bash
echo "50000 100000" > /sys/fs/cgroup/user.slice/cpu.max
```

Nilai ini balik ke `max` setelah reboot. Buat yang permanen tetap pakai `CPUQuota` di unit systemd.

## 5. Batasi VM di libvirt

Buat VM yang udah jalan, ubahnya live:

```bash
virsh schedinfo vm1 --live vcpu_quota=50000
```

Buat permanen, tambahin ke bagian `<domain>`:

```xml
<cputune>
  <vcpupin vcpu='0' cpuset='0-3'/>
  <vcpuquota>50000</vcpuquota>
  <vcpuperiod>100000</vcpuperiod>
</cputune>
```

`virsh edit vm1` buat ngedit XML-nya. `virsh vcpupin vm1 0 0` juga bisa buat nempelin vCPU ke core tertentu tanpa ngedit XML.

## 6. Matikan SMT lewat kernel

Kalau cuma butuh SMT mati dan males masuk BIOS, pakai kernel parameter. Edit `/etc/default/grub` dan tambahin `nosmt`:

```bash
GRUB_CMDLINE_LINUX="nosmt"
```

```bash
sudo update-grub                            # Debian / Ubuntu
sudo grub-mkconfig -o /boot/grub/grub.cfg   # Arch dan distro lain
```

Bedanya sama cara BIOS, `nosmt` cuma matiin thread di level kernel. BIOS tetap ngelaporin 88 thread.

## Balikin lagi

Kalau ternyata butuh thread-nya lagi:

```bash
racadm set BIOS.ProcSettings.LogicalProc Enabled
racadm jobqueue create BIOS.Setup.1-1 -r pwrcycle -s TIME_NOW -e TIME_NA
```

Yang lain tinggal dicabut:

- Limit systemd: `rm /etc/systemd/system/nginx.service.d/50-cpu.conf`, terus `systemctl daemon-reload`.
- Limit VM: `virsh schedinfo vm1 --live vcpu_quota=-1`. Nilai `-1` artinya tanpa batas.
- `nosmt`: hapus dari `GRUB_CMDLINE_LINUX`, regenerate GRUB, reboot.

## Kalau ada masalah

- `racadm set` ditolak: cek `racadm get BIOS.ProcSettings` buat lihat nama atribut yang didukung BIOS server itu.
- Muncul "another job already exists": masih ada job lain yang nyangkut. Lihat `racadm jobqueue view`, terus hapus yang nggak perlu pakai `racadm jobqueue delete -i JID_xxxxxxxxxxxxx`.
- `lscpu` masih nunjukin 2 thread per core: job BIOS belum `Completed`, atau servernya belum beneran reboot. `-r pwrcycle` yang nge-reboot.
- Performa malah turun setelah SMT dimatiin: normal buat workload paralel. SMT nambah sekitar 20-30% di beban multi-thread, jadi kalau ternyata butuh, balikin aja.
- `CPUQuota` nggak ngefek: cek `systemctl show <unit> -p CPUQuotaPerSecUSec`. Kalau hasilnya `infinity`, drop-in-nya nggak kebaca, jalanin `systemctl daemon-reload`.
