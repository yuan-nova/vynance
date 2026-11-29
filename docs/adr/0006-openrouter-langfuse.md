# ADR 0006 — LLM lewat OpenRouter, dipantau dengan Langfuse

- Status: diterima
- Tanggal: 2026-11-28
- Menggantikan: [ADR 0005](0005-llm-provider.md) (bagian penyedia saja; aturan persetujuan, data yang dikirim, dan keluaran tidak tepercaya tetap berlaku)

## Konteks
Pemilik produk ingin bebas berganti model tanpa mengganti kode, dan ingin melihat latensi, token, dan biaya tiap panggilan AI.

## Keputusan
- **Penyedia**: OpenRouter (`https://openrouter.ai/api/v1/chat/completions`), dipanggil dengan `fetch` dan di-stream (SSE format OpenAI). Tidak ada SDK tambahan; `@anthropic-ai/sdk` dihapus.
  - Model dipilih lewat `LLM_MODEL` (bawaan `anthropic/claude-opus-5.5`).
  - `max_tokens` 2000. `finish_reason` `length` menambahkan "…", `content_filter` menambahkan pesan penolakan.
  - `LLM_API_KEY` kosong = endpoint 503 `AI_UNAVAILABLE`, sama seperti sebelumnya.
- **Observabilitas**: Langfuse lewat Ingestion API (`/api/public/ingestion`), satu trace + satu generation per pertanyaan, berisi model, waktu, token, biaya, dan status.
  - Fire-and-forget: Langfuse yang gagal hanya dicatat di log.
  - **Isi prompt dan jawaban bawaannya tidak direkam** (`LANGFUSE_CAPTURE_CONTENT=0`), karena berisi angka keuangan pengguna (NFR-02, UU PDP). Persetujuan AI pengguna mencakup penyedia model, bukan alat pemantauan.
  - Tidak ada id pengguna, id buku, atau email yang dikirim ke Langfuse.

## Akibat
- OpenRouter menjadi pemroses data tambahan; layar persetujuan AI sudah menyebut OpenRouter sebagai perantara.
- Menyalakan `LANGFUSE_CAPTURE_CONTENT` di produksi memerlukan dasar hukum dan pembaruan kebijakan privasi; disarankan hanya di development atau dengan Langfuse self-host.

## Environment observabilitas

Setiap trace dan generation menyertakan `environment`: `dev`, `prod`, atau `test`.
`LANGFUSE_ENVIRONMENT` dapat mengaturnya secara eksplisit. Bila kosong, API mengikuti
`NODE_ENV` (development = dev, production = prod, test = test).
Compose lokal memakai dev; deployment produksi harus memakai prod bila memberi override.
Kunci OpenRouter memakai `LLM_API_KEY`, sedangkan Langfuse memakai pasangan
`LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` beserta `LANGFUSE_BASE_URL` sesuai region proyek.
Simpan di `.env` lokal atau secret environment deployment; jangan gunakan prefix `VITE_`.

## Pemulihan kapasitas dan transport observabilitas

Jika model `:free` ditolak dengan HTTP 429 sebelum streaming dimulai, API mencoba
`openrouter/free` satu kali. Tidak ada fallback ke model berbayar atau pengulangan setelah
jawaban mulai diterima. Kuota habis dan penolakan key ditampilkan dengan pesan khusus.
Model aktual dalam respons dicatat untuk observabilitas.

Langfuse Cloud mengembalikan 410 pada endpoint trace ingestion lama.
Trace sekarang dikirim sebagai completed generation span melalui OTLP HTTP JSON ke
`/api/public/otel/v1/traces`, dengan header `x-langfuse-ingestion-version: 4`.
Environment dan pengaturan capture content tetap berlaku.

## Perluasan chat persisten dan aksi (2026-11-28)

Riwayat dan usulan aksi disimpan dalam `advisor_turns` / `advisor_actions`, difilter pasangan
userId-bookId di setiap operasi. `ai_chat_consent_at` memisahkan izin data chat yang lebih luas
dari izin ringkasan lama. Aksi hanya berasal dari registry service dan skema input aplikasi.
Model mengusulkan JSON yang dipisahkan dari jawaban Markdown; server memvalidasi lalu menyimpan
argumen dan pratinjau. Tidak ada pemanggilan URL/SQL arbitrer. Konfirmasi memakai atomic claim
pending → running; aksi tidak otomatis diulang setelah status tidak pasti.

Untuk pencarian tambahan, hanya nama registry `read.*` yang dijalankan otomatis, maksimal tiga
putaran dengan tiga pembacaan per putaran. Mutasi mengikuti pengaturan eksekusi pengguna; default tetap konfirmasi (ADR 0007).

Lampiran teks diparsing lokal dengan pdf.js, Mammoth dan ExcelJS; format tidak didukung ditolak.
Gambar selalu diproses dengan model `LLM_VISION_MODEL` setelah persetujuan AI; Tesseract hanya legacy (ADR 0007).
Pembacaan vision melewati jalur OpenRouter yang sama, dengan input multimodal dan observabilitas
`advisor.ocr`. Tidak ada model berbayar sebagai fallback otomatis model gratis.

## Kelanjutan percakapan (2026-11-29)

Riwayat dikirim sebagai pesan OpenRouter `user`/`assistant` berurutan, bukan sebagai
objek history dalam satu pesan user. Pesan terakhir tetap berisi pertanyaan terbaru
dan data referensi. Fallback mempertahankan urutan pesan yang sama. Jawaban singkat
seperti tunai melengkapi pertanyaan terakhir tanpa menghapus nominal/tanggal struk.
Uji model asli mempertahankan Rp12.000, 2026-07-04 dan Dompet Tunai sebagai draft;
eksekusi pada mode default tetap membutuhkan tombol konfirmasi; mode langsung mengikuti ADR 0007.
