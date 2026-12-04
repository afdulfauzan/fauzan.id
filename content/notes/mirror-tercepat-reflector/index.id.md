---
title: "Mencari Mirror Arch Tercepat dengan Reflector"
aliases: ["/notes/fastest-mirror-reflector/", "/id/catatan/mirror-tercepat-reflector/"]  # alamat lama (EN dan /id/)
date: 2026-11-27T18:30:00+07:00
description: "Pakai reflector untuk mengetes mirror Arch dan menaruh yang paling cepat di urutan atas, supaya update pacman tidak lambat."
tags: ["linux", "arch-linux", "panduan"]
cover: "cover.png"
---

pacman mengambil paket dari mirror yang ada di `/etc/pacman.d/mirrorlist`, mulai dari baris paling atas. Kalau mirror teratas lambat atau belum sinkron, update ikut lambat atau malah gagal.

Reflector mengurutkan ulang daftar itu. Ia mengambil daftar mirror dari archlinux.org, membuang yang belum sinkron, mengetes kecepatan masing-masing, lalu menulis ulang file tadi dengan yang tercepat di atas.

![Diagram enam langkah: ambil daftar mirror dari archlinux.org, saring, tes kecepatan, urutkan, simpan ke /etc/pacman.d/mirrorlist, lalu pacman memakai baris teratas](diagram-id.png "Dari daftar mirror di archlinux.org sampai baris teratas yang dipakai pacman.")

Daftar bawaan pacman sekarang sudah diawali mirror CDN yang otomatis memilih server terdekat, jadi bisa jadi sudah cukup cepat. Pakai reflector kalau download masih lambat, sering gagal, atau kamu mau daftarnya diperbarui otomatis.

## Install reflector dan backup daftar lama

```bash
sudo pacman -S reflector
sudo cp /etc/pacman.d/mirrorlist /etc/pacman.d/mirrorlist.backup
```

Kalau nanti hasilnya kurang cocok, salin lagi `mirrorlist.backup` ke `mirrorlist`.

## Tes dan urutkan mirror

```bash
sudo reflector --latest 10 --protocol https --age 12 --sort rate --verbose --save /etc/pacman.d/mirrorlist
```

Perintah ini mengambil 10 mirror HTTPS yang paling baru sinkron (maksimal 12 jam lalu), mengetes kecepatannya, lalu menyimpannya urut dari yang tercepat. `--verbose` menampilkan hasil tesnya.

![Terminal menampilkan reflector mengetes 10 mirror; losangeles.mirror.pkgbuild.com paling cepat dengan 43614 KiB/s](reflector-run.png "Hasil tes di server saya, 27 November 2026.")

Di server saya prosesnya sekitar 17 detik, dan losangeles.mirror.pkgbuild.com (42,6 MiB/s) naik ke urutan pertama. Mirror yang gagal dites dapat 0,00 KiB/s dan ditaruh paling bawah, jadi baru dipakai kalau semua yang di atasnya gagal.

Hasilnya bisa berubah tiap kali dites. Tiga menit sebelumnya, yang tercepat justru fastly.mirror.pkgbuild.com.

![Isi /etc/pacman.d/mirrorlist hasil reflector, dengan losangeles.mirror.pkgbuild.com di baris Server pertama](mirrorlist.png "Bagian atas file mencatat perintah dan waktu pembuatannya.")

## Update sistem

```bash
sudo pacman -Syu
```

Kalau sebelumnya pacman error gara-gara mirror lama bermasalah, pakai `sudo pacman -Syyu` supaya daftar paket diunduh ulang.

## Perlu pilih negara?

Bisa, pakai `--country`. Daftar negaranya ada di `reflector --list-countries`. Tapi Arch Wiki tidak menyarankannya, karena mirror di satu negara jumlahnya sedikit dan yang dekat belum tentu paling cepat.

Reflector mencatat 7 server di Indonesia. Waktu saya coba `--country Indonesia --protocol https`, cuma 2 yang tersisa. Satu timeout setelah 5 detik, satunya lagi 4,4 MiB/s. Hasil di koneksimu bisa beda, jadi coba sendiri.

## Jalankan otomatis tiap minggu

Reflector punya `reflector.timer` yang jalan seminggu sekali dengan opsi dari `/etc/xdg/reflector/reflector.conf`. Bawaannya memilih 5 mirror HTTPS terbaru dan mengurutkannya berdasarkan waktu sinkron (`--sort age`), bukan kecepatan. Supaya sama dengan perintah di atas, ganti isinya jadi:

```text
--save /etc/pacman.d/mirrorlist
--protocol https
--latest 10
--age 12
--sort rate
```

Lalu aktifkan timernya:

```bash
sudo systemctl enable --now reflector.timer
```

Kalau mau memperbarui daftar sekarang tanpa menunggu jadwal, jalankan `sudo systemctl start reflector.service`.
