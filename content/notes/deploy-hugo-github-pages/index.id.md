---
title: "Cara Deploy Hugo ke GitHub Pages Pakai GitHub Actions"
date: 2026-12-05T05:00:00+07:00
description: "Bikin situs Hugo online gratis di GitHub Pages. Tiap git push, GitHub Actions yang build dan deploy, kamu tinggal nulis."
tags: ["hugo", "github", "panduan"]
cover: "cover.png"
---

GitHub Pages bisa nampung situs statis gratis, jadi nggak perlu bayar hosting. Hugo emang bikin situs statis. Sisanya tinggal urusan build, dan itu bisa diserahin ke GitHub Actions. Jadi tiap kamu push ke branch `main`, GitHub yang jalanin `hugo build` terus upload hasilnya. Kamu nggak perlu build manual lagi. Blog ini juga di-deploy pakai cara yang sama.

![Alur deploy: git push ke branch main, GitHub Actions menjalankan hugo build, folder public di-upload, lalu situs live di username.github.io](alur.png "Dari git push sampai situs live.")

## Yang perlu disiapin

- Akun GitHub. Kalau pakai akun gratis, repo-nya harus public biar bisa pakai GitHub Pages.
- Git dan Hugo udah ke-install. Cek pakai `git --version` sama `hugo version`.

## 1. Bikin project Hugo

```bash
hugo new project blogku
cd blogku
git init -b main
git submodule add https://github.com/theNewDynamic/gohugo-theme-ananke.git themes/ananke
echo "theme = 'ananke'" >> hugo.toml
```

Contoh ini pakai tema Ananke. Temanya dipasang sebagai git submodule supaya GitHub Actions bisa ikut ngambil pas build. Kalau nemu tutorial lama yang pakai `hugo new site`, itu juga masih jalan.

Bikin postingan pertama:

```bash
hugo new content posts/halo.md
```

File barunya masih draft (`draft = true`). Ganti jadi `draft = false`, soalnya draft nggak ikut ke-build pas deploy.

Cek dulu tampilannya di laptop:

```bash
hugo server
```

![Terminal menjalankan hugo server: 11 halaman di-build dalam 71 ms, web server tersedia di http://localhost:1313/](hugo-server.png "Buka alamat yang muncul di baris terakhir.")

Buka http://localhost:1313. Kalau udah puas, tekan Ctrl+C.

Terakhir, bikin file `.gitignore` biar hasil build nggak ikut ke-commit:

```text
public/
resources/_gen/
.hugo_build.lock
```

## 2. Bikin repo di GitHub terus push

Bikin repo baru di [github.com/new](https://github.com/new). Jangan centang README atau .gitignore, biar push pertama nggak bentrok.

Nama repo nentuin alamat situsnya:

- Repo `username.github.io` bakal tampil di `https://username.github.io/`.
- Nama lain, misalnya `blogku`, tampil di `https://username.github.io/blogku/`.

Ganti `username` pakai username GitHub kamu, lalu push:

```bash
git add .
git commit -m "Situs Hugo pertama"
git remote add origin https://github.com/username/blogku.git
git push -u origin main
```

## 3. Ganti sumber GitHub Pages

Di repo, buka **Settings** → **Pages**. Di bagian **Build and deployment**, ganti **Source** jadi **GitHub Actions**. Langsung kesimpen, nggak ada tombol Save.

![Ilustrasi halaman Settings → Pages: Source diganti dari Deploy from a branch ke GitHub Actions](pages-source.png "Ilustrasi menu Source di Settings → Pages.")

## 4. Tambahin workflow

Bikin file `.github/workflows/hugo.yml`:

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

Isinya dua job. `build` ngambil kode plus submodule tema, install Hugo, jalanin `hugo build`, terus upload folder `public`. `deploy` mindahin hasilnya ke GitHub Pages.

`baseURL` di `hugo.toml` nggak usah diubah. Workflow ngisi sendiri lewat `--baseURL`, pakai alamat dari `configure-pages`. Makanya link dan CSS tetap aman walaupun situsnya ada di subfolder kayak `/blogku/`.

Kalau Hugo rilis versi baru, ganti `HUGO_VERSION` sesuai [halaman rilis Hugo](https://github.com/gohugoio/hugo/releases). Kalau temamu butuh Dart Sass atau Node.js, pakai workflow lengkap dari [dokumentasi Hugo](https://gohugo.io/host-and-deploy/host-on-github-pages/).

## 5. Push, terus cek hasilnya

```bash
git add .github/workflows/hugo.yml
git commit -m "Tambah workflow deploy"
git push
```

Buka tab **Actions** di repo. Workflow-nya langsung jalan: `build` dulu, baru `deploy`. Kalau dua-duanya udah centang hijau, klik run-nya. Link situsnya ada di kotak `deploy`.

![Ilustrasi run GitHub Actions yang berhasil: job build dan deploy centang, dengan link https://username.github.io/blogku/](actions-run.png "Ilustrasi run yang berhasil di tab Actions.")

Mulai sekarang, tiap push ke `main` situsnya auto build dan deploy ulang. Kalau mau deploy ulang tanpa ngubah apa-apa, buka **Actions** → **Deploy Hugo ke GitHub Pages** → **Run workflow**.

## Pakai domain sendiri

Kalau udah punya domain, isi di **Settings** → **Pages** → **Custom domain**, terus atur DNS di tempat kamu beli domain:

- Subdomain kayak `blog.domainkamu.com`: bikin record `CNAME` ke `username.github.io`.
- Domain utama kayak `domainkamu.com`: bikin empat record `A` ke `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, dan `185.199.111.153`.

Tunggu DNS-nya aktif dan sertifikatnya jadi, lalu centang **Enforce HTTPS**. Jalanin ulang workflow biar link di situs ikut pindah ke domain baru. Panduan lengkapnya ada di [dokumentasi GitHub](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site).

## Kalau ada yang error

- Situs tampil tanpa CSS atau link-nya nyasar: pastiin perintah build pakai `--baseURL` kayak di workflow di atas.
- Muncul 404: cek **Source** di Settings → Pages udah **GitHub Actions**, dan run terakhir di tab Actions hijau.
- Build gagal karena tema nggak ketemu: tema harus dipasang pakai `git submodule add`, dan langkah Checkout harus ada `submodules: recursive`.
- Postingan baru nggak muncul: cek `draft = false` dan tanggalnya bukan di masa depan. Hugo nge-skip postingan bertanggal masa depan pas build.
