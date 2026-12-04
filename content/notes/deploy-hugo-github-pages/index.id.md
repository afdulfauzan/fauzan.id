---
title: "Deploy Hugo ke GitHub Pages dengan GitHub Actions"
date: 2026-12-05T05:00:00+07:00
description: "Cara online-kan situs Hugo di GitHub Pages secara gratis. Setiap git push, GitHub Actions build dan deploy otomatis."
tags: ["hugo", "github", "panduan"]
cover: "cover.png"
---

GitHub Pages bisa meng-host situs statis secara gratis, dan hasil build Hugo memang situs statis. Tinggal build-nya yang perlu diatur. Di panduan ini GitHub Actions yang menjalankan `hugo build` setiap kali kamu push ke branch `main`, lalu meng-upload hasilnya ke GitHub Pages. Blog ini juga di-deploy dengan cara yang sama.

![Alur deploy: git push ke branch main, GitHub Actions menjalankan hugo build, folder public di-upload, lalu situs live di username.github.io](alur.png "Dari git push sampai situs live.")

## Yang perlu disiapkan

- Akun GitHub. Untuk akun gratis, repo-nya harus public supaya bisa memakai GitHub Pages.
- Git dan Hugo terpasang di komputer. Cek dengan `git --version` dan `hugo version`.

## 1. Buat project Hugo

```bash
hugo new project blogku
cd blogku
git init -b main
git submodule add https://github.com/theNewDynamic/gohugo-theme-ananke.git themes/ananke
echo "theme = 'ananke'" >> hugo.toml
```

Contoh ini pakai tema Ananke. Tema dipasang sebagai git submodule supaya GitHub Actions bisa ikut mengambilnya saat build. Di tutorial lama perintahnya `hugo new site`, dan itu masih bisa dipakai.

Buat tulisan pertama:

```bash
hugo new content posts/halo.md
```

File baru berstatus draft (`draft = true`). Ganti jadi `draft = false`, karena draft tidak ikut di-build saat deploy.

Cek tampilannya di komputer sendiri:

```bash
hugo server
```

![Terminal menjalankan hugo server: 11 halaman di-build dalam 71 ms, web server tersedia di http://localhost:1313/](hugo-server.png "Buka alamat yang muncul di baris terakhir.")

Buka http://localhost:1313. Tekan Ctrl+C kalau sudah selesai.

Terakhir, buat file `.gitignore` supaya hasil build tidak ikut di-commit:

```text
public/
resources/_gen/
.hugo_build.lock
```

## 2. Buat repo di GitHub dan push

Buat repo baru di [github.com/new](https://github.com/new). Jangan centang README atau .gitignore, supaya push pertama tidak bentrok.

Nama repo menentukan alamat situs:

- Repo bernama `username.github.io` tampil di `https://username.github.io/`.
- Nama lain, misalnya `blogku`, tampil di `https://username.github.io/blogku/`.

Ganti `username` dengan username GitHub kamu, lalu push:

```bash
git add .
git commit -m "Situs Hugo pertama"
git remote add origin https://github.com/username/blogku.git
git push -u origin main
```

## 3. Ganti sumber GitHub Pages

Di repo, buka **Settings** → **Pages**. Di bagian **Build and deployment**, ganti **Source** jadi **GitHub Actions**. Pilihan ini langsung tersimpan, tidak ada tombol Save.

![Ilustrasi halaman Settings → Pages: Source diganti dari Deploy from a branch ke GitHub Actions](pages-source.png "Ilustrasi menu Source di Settings → Pages.")

## 4. Tambahkan workflow

Buat file `.github/workflows/hugo.yml`:

```yaml
name: Deploy Hugo ke GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    env:
      HUGO_VERSION: 0.171.0
      TZ: Asia/Jakarta
    steps:
      - name: Checkout
        uses: actions/checkout@v7
        with:
          submodules: recursive
          fetch-depth: 0

      - name: Setup Pages
        id: pages
        uses: actions/configure-pages@v6

      - name: Install Hugo
        run: |
          curl -sfL --output-dir "${{ runner.temp }}" -O "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}/hugo_${HUGO_VERSION}_linux-amd64.tar.gz"
          mkdir -p "${HOME}/.local/hugo"
          tar -C "${HOME}/.local/hugo" -xf "${{ runner.temp }}/hugo_${HUGO_VERSION}_linux-amd64.tar.gz"
          echo "${HOME}/.local/hugo" >> "${GITHUB_PATH}"

      - name: Build
        run: hugo build --gc --minify --baseURL "${{ steps.pages.outputs.base_url }}/"

      - name: Upload artifact
        uses: actions/upload-pages-artifact@v5
        with:
          path: ./public

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v5
```

Workflow ini punya dua job. `build` mengambil kode beserta submodule tema, memasang Hugo, menjalankan `hugo build`, lalu meng-upload folder `public`. `deploy` memindahkan hasilnya ke GitHub Pages.

`baseURL` di `hugo.toml` tidak perlu diubah. Workflow mengisinya sendiri lewat `--baseURL`, dari alamat yang diberikan `configure-pages`. Karena itu link dan CSS tetap benar walaupun situsnya ada di subfolder seperti `/blogku/`.

Ganti `HUGO_VERSION` kalau ada versi baru di [halaman rilis Hugo](https://github.com/gohugoio/hugo/releases). Kalau temamu butuh Dart Sass atau Node.js, pakai workflow lengkap dari [dokumentasi Hugo](https://gohugo.io/host-and-deploy/host-on-github-pages/).

## 5. Push dan cek hasilnya

```bash
git add .github/workflows/hugo.yml
git commit -m "Tambah workflow deploy"
git push
```

Buka tab **Actions** di repo. Workflow langsung jalan: `build` dulu, lalu `deploy`. Kalau keduanya sudah centang hijau, klik run-nya. Link situs ada di kotak `deploy`.

![Ilustrasi run GitHub Actions yang berhasil: job build dan deploy centang, dengan link https://username.github.io/blogku/](actions-run.png "Ilustrasi run yang berhasil di tab Actions.")

Mulai sekarang, setiap push ke `main` otomatis build dan deploy ulang. Untuk deploy ulang tanpa ada perubahan, buka **Actions** → **Deploy Hugo ke GitHub Pages** → **Run workflow**.

## Pakai domain sendiri

Isi domainnya di **Settings** → **Pages** → **Custom domain**, lalu atur DNS di tempat kamu membeli domain:

- Subdomain seperti `blog.domainkamu.com`: buat record `CNAME` ke `username.github.io`.
- Domain utama seperti `domainkamu.com`: buat empat record `A` ke `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, dan `185.199.111.153`.

Tunggu sampai DNS aktif dan sertifikatnya jadi, lalu centang **Enforce HTTPS**. Jalankan ulang workflow supaya link di situs ikut pindah ke domain baru. Panduan lengkapnya ada di [dokumentasi GitHub](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site).

## Kalau ada masalah

- Situs tampil tanpa CSS atau link-nya mengarah ke alamat yang salah: pastikan perintah build memakai `--baseURL` seperti di workflow di atas.
- Halaman 404: cek **Source** di Settings → Pages sudah **GitHub Actions**, dan run terakhir di tab Actions hijau.
- Build gagal karena tema tidak ditemukan: tema harus dipasang dengan `git submodule add`, dan langkah Checkout harus punya `submodules: recursive`.
- Tulisan baru tidak muncul: cek `draft = false` dan tanggalnya bukan di masa depan. Hugo melewatkan tulisan bertanggal masa depan saat build.
