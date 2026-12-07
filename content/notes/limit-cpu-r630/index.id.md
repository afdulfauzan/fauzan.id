---
title: "Limit CPU di Dell PowerEdge R630: Matiin Logical Processor, Server Jadi Kalem"
date: 2026-12-08T00:00:00+07:00
description: "R630 gen 13 pakai iDRAC8: cara matiin logical processor (SMT) lewat racadm tanpa ke ruang server, plus cara batasi jatah CPU per service dan per VM tanpa reboot."
tags: ["dell", "server", "linux", "panduan"]
cover: "cover.png"
---

Dell R630 itu server generasi ke-13 dengan iDRAC8. Dua Xeon E5-2600 v3/v4, 24 slot RAM, dan kalau pakai E5-2699 v4 bisa nyampe 44 core / 88 thread. Jumlah segitu biasanya kelebihan buat workload rumahan, dan SMT-nya sendiri punya jejak bug side-channel yang panjang.

Makanya dua hal ini sering dicari: **matiin logical processor** dan **batasi jatah CPU**. Sayangnya dua-duanya sering ketuker, padahal beda total.

## Dua hal yang beda

**Matiin logical processor** itu matiin hyper-threading di level BIOS. Satu core fisik jadi punya satu thread. Butuh reboot, dan efeknya permanen sampai lo idupin lagi.

**Limit CPU** itu ngasih jatah ke sebuah service atau VM, misal "proses ini maksimal 1,5 core". Ini di level OS (cgroup), jalan tanpa reboot, dan bisa dicabut kapan aja.

![Dua panel: logical processor enabled satu core dua thread, logical processor disabled satu core satu thread](core.png "Beda keduanya: yang satu ngubah topologi hardware, yang satu cuma atur jatah.")

Satu catatan yang sering salah kaprah: **matiin SMT nggak otomatis bikin lisensi turun**. Microsoft dan Oracle sama-sama ngitung core fisik, bukan thread. Yang beneran nurunin angka tagihan itu ngurangin core fisik atau jumlah socket. Jadi kalau alasan lo cuma "biar lisensi murah", lebih baik nggak usah.

Alasan yang beneran valid buat matiin logical processor:

- Mitigasi bug SMT kayak MDS, TAA, dan L1TF. Kernel Linux punya param `nosmt` buat ini, tapi matiin di BIOS lebih bersih karena thread-nya nggak pernah di-online-in.
- Power dan suhu turun. Dua thread yang rebutan satu core nggak selalu ngasih throughput dua kali lipat, tapi pasti nambah panas.
- Workload lo kebanyakan single-thread dan VM-nya cuma butuh 4 vCPU, bukan 80.

## Yang perlu disiapin

- IP iDRAC plus kredensial admin (default `root` / `calvin`, jangan lupa diganti).
- Akses SSH ke iDRAC. `racadm` versi lokal juga bisa dipakai dari OS server, nggak wajib SSH ke iDRAC.
- Jadwal downtime. Langkah BIOS wajib satu reboot, jangan dilakuin pas jam produksi.
- Root di OS-nya, buat bagian limit CPU.

## 1. Cek kondisi sekarang

Jalanin di OS server dulu biar ada pembanding:

```bash
lscpu | grep -E "Thread|Core|Socket"
nproc
```

Kalau `Thread(s) per core` masih `2`, SMT nyala. Angka `nproc` bakal dua kali lipat jumlah core fisik.

## 2. Matiin logical processor

Masuk ke iDRAC lewat SSH lalu baca nilai atributnya:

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
[Key=BIOS.Setup.1-1#ProcSettings]
RAC1017: Successfully modified the object value and the change is in pending state.
```

Nilainya belum kepasang di BIOS, cuma nyangkut di pending. Buktinya:

```bash
racadm get BIOS.ProcSettings.LogicalProc
```

```text
[Key=BIOS.Setup.1-1#ProcSettings]
LogicalProc=Enabled (Pending Value=Disabled)
```

Buat nge-commit sekaligus reboot:

```bash
racadm jobqueue create BIOS.Setup.1-1 -r pwrcycle -s TIME_NOW -e TIME_NA
```

```text
RAC1024: Successfully scheduled a job.
Commit JID = JID_013472598840
Reboot JID = RID_013472599617
```

Pantau job-nya, jangan ditutup SSH-nya sebelum `Completed`:

```bash
racadm jobqueue view -i JID_013472598840
```

![Lima langkah: cek atribut, set value, commit job, reboot, verifikasi](alur.png "Langkah 1-3 aman kapan aja. Efeknya baru kerasa setelah reboot.")

Kalau lagi nggak bisa SSH, jalurnya langsung di server:

1. Reboot server, tekan **F2** pas muncul logo Dell buat masuk **System Setup**.
2. Pilih **System BIOS** > **Processor Settings**.
3. Ada **Logical Processor**, ubah ke **Disabled**.
4. **Back** > **Finish** > **Yes** buat simpan, terus biarin server restart.

Bisa juga lewat **F10** Lifecycle Controller > **Hardware Configuration** > **Configuration Wizards** > **BIOS**. Atau lewat Virtual Console di web iDRAC, jadi nggak perlu colok monitor.

## 3. Verifikasi

Setelah server naik lagi, cek dari OS:

```bash
lscpu | grep -E "Thread|Core|Socket"
nproc
```

Yang lo tunggu: `Thread(s) per core: 1`. Contoh di R630 dua socket E5-2699 v4, angkanya jadi `Socket(s): 2`, `Core(s) per socket: 22`, `CPU(s): 44` — turun dari `88`.

Kalau masih `88`, berarti job-nya belum jalan. Cek `racadm jobqueue view`, pastiin statusnya `Completed`, bukan `Scheduled`.

## 4. Limit jatah CPU tanpa reboot

Buat service systemd, bikin drop-in:

```bash
systemctl edit nginx.service
```

```ini
[Service]
CPUQuota=150%
AllowedCPUs=0-3
```

`CPUQuota=150%` artinya 1,5 core. `AllowedCPUs=0-3` nge-pin prosesnya cuma boleh jalan di core 0 sampai 3. Yang terakhir butuh systemd 242 ke atas.

Terus apply dan cek hasilnya:

```bash
systemctl daemon-reload
systemctl restart nginx.service
systemctl show nginx.service -p CPUQuotaPerSecUSec
```

```text
CPUQuotaPerSecUSec=1.5s
```

Kalau nggak mau lewat systemd, cgroup v2 bisa langsung ditulis. Cek dulu:

```bash
stat -fc %T /sys/fs/cgroup
```

`cgroup2fs` berarti udah cgroup v2. Terus lihat formatnya:

```bash
cat /sys/fs/cgroup/user.slice/cpu.max
```

```text
max 100000
```

Formatnya `quota period`, satuannya mikrodetik. `max` artinya nggak dibatasi.

![Bar period 100 ms: quota 50000 dari period 100000, setengah core](kuota.png "50000 dibagi 100000 sama dengan 0,5 core.")

Buat ngasih jatah setengah core:

```bash
echo "50000 100000" > /sys/fs/cgroup/user.slice/cpu.max
```

Nilai ini ilang setelah reboot, jadi buat yang permanen tetap pakai `CPUQuota` di unit systemd.

## 5. Limit VM di libvirt

Buat VM yang udah jalan, ubahnya live:

```bash
virsh schedinfo vm1 --live vcpu_quota=50000
```

Buat yang permanen, matiin VM-nya dulu terus tambahin ke bagian `<domain>`:

```xml
<cputune>
  <vcpupin vcpu='0' cpuset='0-3'/>
  <vcpuquota>50000</vcpuquota>
  <vcpuperiod>100000</vcpuperiod>
</cputune>
```

`virsh edit vm1` buat ngedit XML-nya, terus `virsh define vm1` kalau file-nya diedit terpisah. `virsh vcpupin vm1 0 0` juga bisa buat pin vCPU ke core tertentu tanpa ngedit XML.

## 6. SMT mati tanpa nyentuh BIOS

Kalau cuma butuh mitigasi bug SMT dan males reboot masuk BIOS, pakai kernel parameter. Edit `/etc/default/grub`, tambahin `nosmt` ke `GRUB_CMDLINE_LINUX`:

```bash
GRUB_CMDLINE_LINUX="nosmt"
```

Terus regenerate konfigurasi GRUB dan reboot:

```bash
sudo update-grub                      # Debian / Ubuntu
sudo grub-mkconfig -o /boot/grub/grub.cfg   # Arch dan distro lain
```

Bedanya sama cara BIOS: `nosmt` cuma matiin thread di level kernel, sementara BIOS tetap ngelaporin 88 thread. Jadi kalau lo butuh angka core di firmware ikut turun, tetap lewat BIOS.

## Cara balikin

Kembaliin logical processor kalau ternyata butuh thread-nya lagi:

```bash
racadm set BIOS.ProcSettings.LogicalProc Enabled
racadm jobqueue create BIOS.Setup.1-1 -r pwrcycle -s TIME_NOW -e TIME_NA
```

Buat yang lain, tinggal dicabut:

- Limit systemd: `rm /etc/systemd/system/nginx.service.d/50-cpu.conf` terus `systemctl daemon-reload`.
- Limit VM: `virsh schedinfo vm1 --live vcpu_quota=-1`. Nilai `-1` artinya tanpa batas.
- `nosmt`: hapus dari `GRUB_CMDLINE_LINUX`, regenerate GRUB, reboot.

## Kalau ada masalah

- **`racadm set` ditolak** — atributnya nggak didukung BIOS yang kepasang. Cek `racadm get BIOS.ProcSettings` buat lihat nama atribut yang bener di server lo.
- **Muncul "another job already exists"** — masih ada job lain yang nyangkut. Lihat `racadm jobqueue view`, terus hapus yang nggak perlu pakai `racadm jobqueue delete -i JID_xxxxxxxxxxxxx`.
- **`lscpu` masih nunjukin `Thread(s) per core: 2`** — job BIOS belum `Completed`, atau server-nya belum beneran reboot. `-r pwrcycle` yang ngejalanin reboot-nya.
- **Performa malah turun setelah SMT dimatiin** — normal kalau workload-nya paralel. SMT nambah throughput kira-kira 20-30% di beban multi-thread, jadi kalau ternyata butuh, balikin aja.
- **`CPUQuota` nggak ngefek** — cek dulu `systemctl show <unit> -p CPUQuotaPerSecUSec`. Kalau hasilnya `infinity`, berarti drop-in-nya nggak kebaca; jalanin `systemctl daemon-reload`.
- **iDRAC8 jangan dibuka ke internet.** 13G udah lewat masa pengembangan aktifnya, jadi taruh iDRAC di VLAN manajemen atau akses lewat VPN. Ini bukan soal versi, tapi soal nggak ada alasan buat ngekspos panel manajemen server ke publik.
