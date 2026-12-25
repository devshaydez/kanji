# Books on Walrus

All 18 curated book texts uploaded to Walrus testnet on 2026-12-25 with `npm run upload-books` (publisher testnet, 53 epochs requested). Result: 18 of 18 uploaded, no failures, no retries needed. Blob ids and end epochs are in `books-walrus.json` at the repo root; the API reads that file by default and labels the page source `walrus:<blobId>` when serving from it, falling back to Project Gutenberg with a plain label when a blob is unavailable.

Each stored copy is the public domain text with a title, author and licence header. Readback spot-check after upload: Pride and Prejudice blob fetched from the aggregator, 738179 bytes, sha256 matched the uploaded bytes exactly.

| Title | Book id | Blob id | End epoch | Bytes |
|---|---|---|---|---|
| Pride and Prejudice | pride-and-prejudice | wXm7nEkZWvWSB0W1dqyeG8_V1rk0v9f-Y8-8iVQBykE | 673 | 738179 |
| Alice's Adventures in Wonderland | alice | qbZx_5TZwzZmUbZ4b7ZD5saE6SOb0agDHA4yuYUR_sA | 673 | 151375 |
| Frankenstein | frankenstein | OWmjrWfmnhq3vX03Ux5-tMBmN5HQebXJWdhWQ3ZUwBQ | 673 | 421795 |
| The Adventures of Sherlock Holmes | sherlock | 3xDXIqZySmFXhy2t2BPPHkVNVbbo7e9tYVd0_Y6vPew | 673 | 576978 |
| Dracula | dracula | 7Al4-0dgh5StLOXCPVuonCuLcfsPerHRVzj47PV3qNw | 673 | 855327 |
| Great Expectations | great-expectations | K-s-n2-GJm0pGxS7_r_gU2LUqDGkBg0G8WoOWOV_qe0 | 673 | 1018277 |
| Moby Dick | moby-dick | cURNCDF9T7S5F4vA8cQseq7E8nUAe3PuMC6wDGZHSFg | 673 | 1234801 |
| Treasure Island | treasure-island | uMXT0g_4Ht3BZA_QWOPCC8DE_ENBtbOI2PHBzkgCLLo | 673 | 372892 |
| Jane Eyre | jane-eyre | _9tha1k0ySmYDhJ7BUO6HzoHQsRMY0G6B9f8GAw1qSA | 673 | 1044223 |
| The Time Machine | time-machine | aV3bHUR_mKZ9nvaokgiTKzPKOPp1kZvGjkeafSK_E3Q | 673 | 181737 |
| The War of the Worlds | war-of-the-worlds | 45uCnLtzyRRrn-5xa4Fc0CKODgd5aYUMoI8UxZ5WquQ | 673 | 340771 |
| Meditations | meditations | qQG5EImZKEQ-xDRGO2mjvgXJc1J1XJiP1vf561ypKDI | 673 | 398982 |
| The Art of War | art-of-war | oN9ZKKpzZqpTy93fG7lNNPJJS7HcPjlwgQRz8f2S_ds | 673 | 315808 |
| The Picture of Dorian Gray | picture-of-dorian-gray | YpqAMMuLp8BLdTyi4s6I2dSu3QMpMt0qN9i2MPC2zFs | 673 | 437728 |
| Heart of Darkness | heart-of-darkness | den5G77IKOG-d1alfn6RpyKcPiNH3mG1Tg0ZaMH4QGU | 673 | 214204 |
| The Yellow Wallpaper | yellow-wallpaper | mQNwIbl06Lh7jIr-sKwyzGoTbuf3y1bum7lLKgFotcg | 673 | 32183 |
| The Metamorphosis | metamorphosis | pmyFV7Jecgft9hX7jNkd9Zo7yOPSZDRs8z41uwf0SOg | 673 | 120020 |
| Siddhartha | siddhartha | qmepfY81iZHgUtnZTA-1xXveccgvg84rhf2AL_JUQws | 673 | 219016 |

Blobs expire at end epoch 673 unless extended. Re-run `npm run upload-books` to refresh; books already in books-walrus.json are skipped unless FORCE=1.
