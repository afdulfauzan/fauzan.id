---
title: "Cara Merilis Paket ke AUR"
aliases: ["/notes/ship-to-aur/", "/id/catatan/rilis-ke-aur/"]  # alamat lama (EN dan /id/)
date: 2026-11-28T12:00:00+07:00
description: "Langkah upload paket ke AUR, dari bikin SSH key sampai git push ke aur.archlinux.org."
tags: ["linux", "arch-linux", "aur", "panduan"]
cover: "cover.png"
---

Paket di AUR (Arch User Repository) sebenarnya repo git kecil. Isinya dua file utama: `PKGBUILD`, resep yang dipakai `makepkg` untuk build paket di komputer pengguna, dan `.SRCINFO`, ringkasan PKGBUILD yang dibaca situs AUR.

Contoh di sini pakai aplikasi CLI kecil bernama `halo` yang rilisnya ada di GitHub. Ganti nama, URL, dan isi `package()` sesuai aplikasimu.

## Sebelum mulai

- Cek dulu aplikasinya belum ada di [repo resmi](https://archlinux.org/packages/) atau di [AUR](https://aur.archlinux.org/packages). Aplikasi yang sudah ada di repo resmi tidak boleh masuk AUR, dan paket dobel bisa dihapus tanpa pemberitahuan.
- Nama paket pakai huruf kecil. Tambahkan akhiran `-git` kalau paketnya build dari commit terbaru, atau `-bin` kalau isinya file biner yang sudah jadi.
- Install tool yang dibutuhkan:

```bash
sudo pacman -S --needed base-devel git openssh pacman-contrib namcap
```

`openssh` untuk SSH key dan push, `pacman-contrib` berisi `updpkgsums`, dan `namcap` mengecek kesalahan umum di paket.

## Buat akun dan SSH key

Daftar di [aur.archlinux.org/register](https://aur.archlinux.org/register). Push ke AUR lewat SSH, jadi buat key khusus:

```bash
ssh-keygen -f ~/.ssh/aur
```

Tambahkan ini ke `~/.ssh/config` supaya key tadi otomatis dipakai:

```text
Host aur.archlinux.org
  IdentityFile ~/.ssh/aur
  User aur
```

Tempel isi `~/.ssh/aur.pub` di halaman My Account di situs AUR. Cek dengan `ssh aur@aur.archlinux.org help`. Kalau muncul daftar perintah, key-nya sudah diterima.

## Clone repo paket

Repo untuk paket baru bisa langsung di-clone walaupun masih kosong. Paketnya baru muncul di situs AUR setelah push pertama.

```bash
git -c init.defaultBranch=master clone ssh://aur@aur.archlinux.org/halo.git
cd halo
```

Untuk paket baru, git menampilkan `warning: You appear to have cloned an empty repository.` Itu normal. Opsi `init.defaultBranch=master` dipakai karena AUR cuma menerima push ke branch `master`.

## Tulis PKGBUILD

Buat file `PKGBUILD` di folder itu:

```bash
# Maintainer: Nama Kamu <nama at domain dot com>
pkgname=halo
pkgver=1.0.0
pkgrel=1
pkgdesc="A small example CLI app that greets the user"
arch=('any')
url="https://github.com/username/halo"
license=('MIT')
depends=('bash')
source=("$pkgname-$pkgver.tar.gz::$url/archive/refs/tags/v$pkgver.tar.gz")
sha256sums=('SKIP')

package() {
  cd "$pkgname-$pkgver"
  install -Dm755 halo "$pkgdir/usr/bin/halo"
  install -Dm644 LICENSE "$pkgdir/usr/share/licenses/$pkgname/LICENSE"
}
```

Yang perlu disesuaikan:

- `pkgver` itu versi aplikasi. `pkgrel` mulai dari 1. Naikkan kalau paketnya perlu di-build ulang di versi aplikasi yang sama, misalnya setelah dependensi dibetulkan.
- `arch=('any')` untuk script. Aplikasi yang dikompilasi pakai `arch=('x86_64')`.
- `license` pakai kode SPDX, misalnya `MIT` atau `GPL-3.0-or-later`.
- `source` mengunduh arsip tag `v1.0.0` dari GitHub dan menyimpannya sebagai `halo-1.0.0.tar.gz`. Isinya ada di folder `halo-1.0.0`, makanya `package()` masuk ke `$pkgname-$pkgver` dulu.
- Kalau aplikasinya perlu dikompilasi, tambahkan fungsi `build()` sebelum `package()`, misalnya untuk menjalankan `make`.

Baris `# Maintainer` bisa dilihat publik. Tulis emailnya seperti `nama at domain dot com` supaya tidak gampang diambil bot spam.

## Isi checksum dan tes build

```bash
updpkgsums
makepkg -si
namcap PKGBUILD *.pkg.tar.zst
```

`updpkgsums` mengunduh source dan mengganti `SKIP` dengan checksum yang benar. `makepkg -si` build paket lalu langsung meng-install-nya, jadi perintah `halo` bisa dicoba. Kalau `namcap` tidak menampilkan apa-apa, berarti tidak ada masalah.

## Buat .SRCINFO

Situs AUR mengambil info paket (versi, deskripsi, dependensi) dari `.SRCINFO`:

```bash
makepkg --printsrcinfo > .SRCINFO
```

Jalankan lagi setiap PKGBUILD diubah. Push bakal ditolak kalau `.SRCINFO` tidak ikut di commit terakhir.

## Commit dan push

Folder ini sekarang juga berisi hasil build (`src/`, `pkg/`, arsip source, file `.pkg.tar.zst`) yang tidak perlu di-upload. Buat `.gitignore` yang cuma meloloskan file paket:

```text
*
!.gitignore
!PKGBUILD
!.SRCINFO
!LICENSE
```

`*` mengabaikan semua file, dan baris yang diawali `!` jadi pengecualian. Kalau ada file lain seperti patch, tambahkan juga di sini.

Aturan AUR juga minta lisensi untuk file paketnya sendiri (bukan lisensi aplikasinya), dan yang disarankan 0BSD. Ambil teksnya dari repo devtools Arch:

```bash
curl -o LICENSE https://gitlab.archlinux.org/archlinux/devtools/-/raw/master/data/LICENSE
```

Nama dan email dari `git config` global ikut tercatat di commit dan bisa dilihat publik di AUR. Kalau mau pakai identitas lain khusus repo ini, jalankan `git config user.name "..."` dan `git config user.email "..."` dulu. Setelah itu:

```bash
git add .
git commit -m "Initial upload: halo 1.0.0"
git push
```

Kalau push berhasil, paketnya muncul di `https://aur.archlinux.org/packages/halo` dan bisa di-install pakai AUR helper, misalnya `yay -S halo`.

## Update ke versi baru

Kalau aplikasinya rilis versi baru, misalnya 1.0.1, ubah `pkgver=1.0.1` dan set `pkgrel=1` lagi. Lalu:

```bash
updpkgsums
makepkg -si
makepkg --printsrcinfo > .SRCINFO
git commit -am "Update to 1.0.1"
git push
```

Kalau versi aplikasinya sama dan yang berubah cuma PKGBUILD (misalnya ada dependensi yang kurang), cukup naikkan `pkgrel`. Salah ketik kecil yang tidak mengubah hasil build tidak perlu menaikkan `pkgrel`.
