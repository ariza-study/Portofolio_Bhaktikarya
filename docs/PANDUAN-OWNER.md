# Panduan Pemilik Toko

Panduan ini untuk pemilik Warung Grosir Bhakti Karya. Tidak perlu paham
komputer. Ikuti langkahnya satu per satu.

## 1. Membuka konsol pemilik

1. Buka `admin.html` di browser.
2. Masukkan PIN pemilik. PIN awal **1234**.
3. Tekan **Masuk ke Konsol**.

Setelah masuk, Anda melihat menu di sebelah kiri (di HP: tekan tombol menu di
kiri atas). Bagian atas selalu menampilkan nama halaman, tombol buka/tutup toko,
tombol huruf besar, tombol segarkan, dan tombol bantuan.

> Ganti PIN sebelum toko dipakai sungguhan. Jangan berikan PIN kepada pembeli.

## 2. Hari Ini — pekerjaan utama

Ini halaman pertama yang terbuka. Di sini ada empat angka penting:

1. **Omset hari ini** — uang masuk dari pesanan hari ini.
2. **Pesanan hari ini** — jumlah pesanan hari ini.
3. **Perlu diproses** — pesanan berstatus Diterima atau Dikemas.
4. **Stok kritis** — barang yang hampir habis.

Gunakan pilihan **Hari ini / 7 hari / 30 hari** di kanan atas untuk melihat
omset dan jumlah pesanan pada rentang tersebut. Setiap kartu angka punya
tombol cepat: **Rincian pesanan**, **Lihat pesanan**, **Proses sekarang**, dan
**Lihat stok**.

Di HP, lima menu utama tersedia di bar bawah: Dashboard, Pesanan, Kasir, Stok,
dan Lainnya. Tombol **Lainnya** membuka seluruh menu seperti di komputer.

Di bawahnya ada tiga tombol besar:

- **Buat Pesanan (Kasir)** — untuk pembeli yang datang langsung ke toko.
- **Lihat Pesanan** — untuk pesanan dari aplikasi.
- **Tambah Stok** — untuk mencatat barang masuk.

Ada juga daftar pesanan terbaru dan peringatan stok. Tekan salah satu pesanan
untuk melihat rinciannya.

## 3. Stok Live — melihat stok saat ini

Buka menu **Stok Live**.

- Setiap barang menampilkan **Sisa**, **Masuk hari ini**, dan **Keluar hari
  ini**.
- Warna membantu: hijau aman, kuning menipis, merah habis.
- Halaman ini memperbarui sendiri saat dibuka. Bila koneksi putus, muncul
  tanda merah dan data terakhir tetap terlihat.
- Tekan tombol **Segarkan** bila ingin memperbarui sekarang.

Gunakan kotak pencarian dan pilihan status untuk menemukan barang cepat.

Bila stok berubah di kasir atau dari pesanan pelanggan, angka di sini ikut
berubah tanpa perlu menutup halaman.

## 4. Pesanan — memproses pesanan pelanggan

Buka menu **Pesanan**.

1. Cari nomor nota atau nama pelanggan.
2. Persempit daftar dengan filter status, pembayaran (belum dibayar, sudah
   dibayar, COD, QRIS, transfer), dan rentang tanggal.
3. Tekan pesanan untuk melihat barang, alamat, ongkir, dan total.
4. Tekan tombol status berikutnya:
   **Diterima → Dikemas → Dalam Kurir → Tiba di Lokasi**.
5. Saat pesanan **Tiba di Lokasi**, poin pelanggan otomatis diberikan dan
   sistem meminta konfirmasi lebih dulu.

Untuk banyak pesanan sekaligus centang pesanan, pilih status tujuan, lalu tekan
**Terapkan**. Aksi massal hanya memproses pesanan yang tepat satu langkah di
bawah status tujuan. Tombol **Pick-list** mencetak daftar barang untuk disiapkan
gudang; bila belum ada yang dicentang, semua hasil filter yang dicetak.

Di HP, daftar pesanan tampil sebagai kartu agar mudah dibaca tanpa menggeser
tabel ke samping.

Status tidak bisa dimundurkan. Bila perlu membatalkan, gunakan **Batalkan** dan
tulis alasannya. Bila barang dikembalikan, gunakan **Kembalikan**.

Membatalkan atau mengembalikan pesanan akan:

- mengembalikan stok barang,
- mengambil kembali poin yang sudah diberikan,
- mengembalikan voucher pelanggan agar bisa dipakai lagi.

Aksi ini meminta konfirmasi. Baca pesannya sebelum menekan **Ya**.

### Menghubungi pelanggan

Di rincian pesanan ada tombol **WhatsApp**. Pesan sudah terisi nomor nota dan
status. Anda hanya perlu menekan kirim di WhatsApp.

## 5. Kasir — pembeli langsung di toko

Buka menu **Kasir**.

1. Cari barang, lalu tekan **Tambah**.
2. Atur jumlah dengan tombol **+** dan **−**.
3. Isi nama pelanggan. Nomor WhatsApp boleh dikosongkan.
4. Pilih cara bayar: **Tunai/COD** atau **QRIS**.
5. Periksa total, lalu tekan **Simpan & Selesaikan**.

Pesanan kasir langsung dianggap **Tiba di Lokasi**, jadi poin langsung masuk.
Struk dapat dicetak dari browser bila diperlukan.

Bila pelanggan membeli banyak barang yang sama, gunakan jumlah, bukan menambah
baris berulang kali.

## 6. Inventori — menambah atau mengurangi stok

Buka menu **Inventori**.

- **Tambah stok** untuk barang datang.
- **Kurangi stok** untuk barang rusak, hilang, atau dipakai sendiri.
- Isi jumlah dan keterangan singkat, misalnya “Kiriman supplier” atau “Rusak”.

Setiap perubahan tercatat di **Stok & Log** dan tidak bisa dihapus diam-diam.
Bila stok pelanggan menunggu tersedia, sistem menandainya **tersedia** saat
barang masuk.

## 7. Promo — memberi diskon

Buka menu **Promo**.

### Diskon satu barang

1. Tekan **Tambah Promo**.
2. Pilih barang.
3. Pilih diskon **Persen** atau **Nominal**.
4. Isi nilai, tanggal mulai, dan tanggal selesai.
5. Tekan **Simpan**.

### Diskon banyak barang sekaligus

1. Tekan **Atur Diskon Massal**.
2. Pilih beberapa barang.
3. Isi diskon yang sama.
4. Simpan.

Promo yang sedang berjalan muncul di halaman **Promo** pelanggan dan di
Beranda. Anda dapat **Hentikan** promo kapan saja tanpa menghapusnya.

Harga pelanggan selalu dihitung ulang oleh server. Harga promo tidak bisa
ditumpuk dengan harga reseller; pelanggan mendapat yang paling murah.

## 8. Voucher & Kode — hadiah dan kode diskon

Buka menu **Voucher & Kode**. Ada tiga bagian:

### Katalog voucher

Voucher yang dapat ditukar pelanggan dengan poin. Isi:

- nama voucher, misalnya “Potongan Rp10.000”,
- poin yang dibutuhkan,
- nilai potongan,
- minimum belanja,
- masa berlaku dalam hari.

Pelanggan menukar poin di halaman **Poin Saya**. Voucher hanya berlaku untuk
pelanggan yang menukarnya dan hanya bisa dipakai satu kali.

### Voucher pelanggan

Daftar voucher yang sudah ditukar. Anda dapat melihat siapa pemiliknya dan
statusnya: **tersedia**, **terpakai**, atau kedaluwarsa.

### Kode promo

Kode yang diketik pelanggan saat checkout, misalnya `HEMAT10`. Isi kode, nilai,
minimum belanja, masa berlaku, dan kuota. Satu pesanan boleh memakai satu
voucher dan satu kode promo.

## 9. Bon — utang pelanggan

Buka menu **Bon**.

1. Tekan **Buat Bon**.
2. Pilih pelanggan.
3. Isi nilai bon, jatuh tempo, dan keterangan.
4. Simpan.

Saat pelanggan membayar, tekan **Bayar**, lalu isi jumlah yang dibayar. Bon
boleh dibayar sebagian. Status berubah menjadi **sebagian** atau **lunas**.

Sisa bon muncul sebagai piutang di dashboard.

## 10. Pelanggan — data dan harga warung

Buka menu **Pelanggan**.

- Cari pelanggan dengan nama atau nomor.
- Lihat poin, total belanja, dan jumlah pesanan.
- Ubah tipe menjadi **Warung/Reseller** bila pelanggan berhak harga grosir.

Pelanggan warung otomatis mendapat harga reseller yang Anda isi di katalog.
Bila sedang ada promo yang lebih murah, pelanggan mendapat harga promo.

## 11. Alert Stok — pelanggan menunggu barang

Buka menu **Alert Stok**.

Daftar ini berisi pelanggan yang meminta dikabari saat barang habis tersedia
lagi.

1. Saat stok masuk, status berubah menjadi **tersedia**.
2. Tekan **Kabari**.
3. WhatsApp terbuka dengan pesan yang sudah terisi.
4. Tekan kirim.

Setelah diberitahu, status menjadi **diberitahu**. Anda dapat menghapus alert
bila pelanggan sudah membeli atau tidak jadi menunggu.

## 12. Katalog Produk — menambah dan mengubah barang

Buka menu **Katalog Produk**.

1. Tekan **Tambah Produk**.
2. Isi nama, kategori, harga jual, harga beli, harga reseller, dan stok.
3. Isi satuan, misalnya `pcs`, `kg`, `karung`, atau `botol`.
4. Isi **alias** dengan kata lain yang mungkin diketik pelanggan, misalnya
   “beras brs premium”. Pencarian menjadi lebih mudah.
5. Tempel alamat gambar bila ada.
6. Simpan.

Produk yang sudah pernah terjual tidak dihapus permanen; produk hanya
dinonaktifkan agar riwayat pesanan tetap utuh.

## 13. Stok & Log — memeriksa catatan

Buka menu **Stok & Log**.

Bagian atas adalah **Rekonsiliasi hari ini**:

> Awal hari + Masuk − Keluar = Sisa

Bila ada selisih, periksa catatan mutasi di bawahnya. Kolom **Hitung ulang**
menunjukkan apakah angka cocok. Selisih biasanya berasal dari stok awal yang
salah atau mutasi yang belum dicatat.

Gunakan pencarian dan filter **Masuk/Keluar** untuk menemukan catatan tertentu.

## 14. Pengaturan — ongkir, jam, poin, cadangan

Buka menu **Pengaturan**.

### Informasi toko

- **Latitude/Longitude toko** — titik toko untuk menghitung jarak.
- **Radius gratis ongkir** — default 2 km.
- **Minimum belanja gratis ongkir** — default Rp100.000.
- **Faktor jalan** — default 1,3 (jarak jalan 30% lebih jauh dari garis lurus).
- **Maksimal jarak antar** — default 5 km. Di atas ini, pelanggan harus ambil
  di toko.
- **Tarif dalam radius** — ongkir bila jarak ≤ radius tetapi belanja belum
  mencapai minimum.
- **Tarif per km** — tambahan untuk jarak di luar radius bila tidak ada zona.
- **Jam buka/tutup** — dipakai untuk peringatan toko tutup.
- **Rupiah per 1 poin** — default Rp10.000.
- **Batas stok kritis** — default 10.

Tekan **Simpan Pengaturan** setelah mengubah.

### Zona ongkir

Dipakai bila pelanggan tidak memberi izin lokasi. Isi kelurahan, jarak, dan
tarif. Pelanggan memilih kelurahan saat checkout.

### Buka/tutup toko

Tombol di bagian atas atau di Pengaturan. Saat toko tutup, pelanggan melihat
peringatan tetapi tetap boleh memesan. Pesanan ditandai agar diproses saat toko
buka.

### Huruf lebih besar

Pilih **Biasa**, **Besar**, atau **Sangat Besar** (100%, 125%, 150%). Pilihan
disimpan di perangkat ini.

### Cadangan data

Tekan **Buat Cadangan Sekarang**. Di mode live, file spreadsheet disalin ke
Google Drive. Waktu cadangan terakhir terlihat di kartu ini.

Lakukan cadangan secara rutin, misalnya setiap malam atau sebelum mengubah
banyak harga.

### Ringkasan harian

- **Lihat Ringkasan** menampilkan omset, jumlah pesanan, barang terlaris, dan
  daftar restok.
- **Kirim WhatsApp** membuka WhatsApp dengan ringkasan siap kirim.
- Email opsional diatur di Apps Script. Pemicu harian mengirim pukul 21.00.

## 15. Daftar Harga — untuk ditempel di toko

Buka menu **Daftar Harga** (terbuka di tab baru).

- Cari barang atau pilih kategori.
- Harga promo ditampilkan.
- Tekan **Cetak / PDF** untuk mencetak.
- Tekan **Bagikan WhatsApp** untuk mengirim daftar ke pelanggan.
- Ukuran huruf dapat diperbesar.

## 16. Bantuan dan tur

Tekan tombol tanda tanya di kanan atas untuk membuka **Panduan Singkat** tiga
langkah:

1. Lihat pekerjaan hari ini.
2. Proses pesanan pelanggan.
3. Jaga stok dan harga.

Pelanggan juga mendapat tur tiga langkah saat pertama kali membuka toko.

## 17. Tanda dan pesan yang perlu diketahui

| Tanda | Arti | Yang dilakukan |
| --- | --- | --- |
| Titik hijau **Stok live** | Data terhubung | Tidak perlu apa-apa |
| Titik merah **Offline** | Koneksi terputus | Tunggu, lalu tekan Segarkan |
| **Habis** | Stok 0 | Tambah stok atau nonaktifkan barang |
| **Menipis** | Stok ≤ batas kritis | Segera restok |
| **Toko Tutup** | Di luar jam buka | Pesanan tetap masuk, diproses nanti |
| **Coba Lagi** | Permintaan gagal | Tekan untuk mengulang |
| **Demo** | Belum tersambung ke server | Data hanya di browser ini |

## 18. Hal yang sebaiknya tidak dilakukan

- Jangan menutup browser saat sedang menyimpan.
- Jangan menekan tombol simpan berkali-kali. Sistem sudah mencegah pesanan
  ganda, tetapi satu tekanan cukup.
- Jangan mengubah stok langsung di spreadsheet tanpa mencatat alasan. Gunakan
  menu Inventori agar log tetap rapi.
- Jangan menghapus baris di spreadsheet. Nonaktifkan produk lewat katalog.
- Jangan membagikan PIN atau kunci admin.
- Jangan menganggap QRIS di aplikasi sebagai pembayaran nyata; QRIS masih
  simulasi sampai penyedia pembayaran dipasang.

## 19. Bila ada masalah

1. Tekan **Segarkan** di kanan atas.
2. Periksa koneksi internet.
3. Bila muncul **Offline**, tunggu sebentar lalu coba lagi.
4. Bila masih gagal, tutup dan buka kembali halaman.
5. Bila data terlihat aneh, buka **Stok & Log** dan periksa rekonsiliasi.
6. Bila perlu bantuan teknis, siapkan: nama halaman, waktu kejadian, pesan
   error, dan nomor nota (bila ada).

## 20. Alur pelanggan (untuk diketahui)

Pelanggan hanya perlu tiga langkah:

1. **Pilih barang** di Beranda atau Promo, lalu buka Keranjang.
2. **Isi data penerima** dan pilih antar/ambil serta cara bayar.
3. **Periksa dan buat pesanan**.

Setelah itu pelanggan dapat melacak pesanan di menu **Pesanan**, melihat poin
dan voucher di **Poin Saya**, serta menyimpan belanja rutin di **Akun**.

Nomor WhatsApp menjadi kunci data pelanggan. Pastikan pelanggan memakai nomor
yang sama setiap kali memesan agar poin dan voucher tidak hilang.
