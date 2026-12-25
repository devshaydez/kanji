// Spike 3: Walrus testnet publisher PUT + aggregator GET readback.
// Public-domain excerpt (Pride and Prejudice, Jane Austen, 1813).
import { createHash } from 'node:crypto';
import { saveEvidence, loadEvidence } from './common.js';

const PUBLISHER = 'https://publisher.walrus-testnet.walrus.space';
const AGGREGATOR = 'https://aggregator.walrus-testnet.walrus.space';

const text = [
  'Pride and Prejudice',
  'by Jane Austen (1813)',
  '',
  'Chapter 1',
  '',
  'It is a truth universally acknowledged, that a single man in possession',
  'of a good fortune, must be in want of a wife.',
  '',
  'However little known the feelings or views of such a man may be on his',
  'first entering a neighbourhood, this truth is so well fixed in the minds',
  'of the surrounding families, that he is considered as the rightful',
  'property of some one or other of their daughters.',
  '',
  '[Kanji Walrus testnet spike sample blob]',
  '',
].join('\n');
const bytes = new TextEncoder().encode(text);
const sha256 = createHash('sha256').update(bytes).digest('hex');
console.log('bytes', bytes.length, 'sha256', sha256);

const putUrl = `${PUBLISHER}/v1/blobs?epochs=53`;
const putRes = await fetch(putUrl, { method: 'PUT', body: bytes });
const putText = await putRes.text();
console.log('PUT', putRes.status, putText.slice(0, 2000));
if (!putRes.ok) throw new Error(`publisher PUT failed ${putRes.status}: ${putText}`);
const putJson = JSON.parse(putText);

const created = putJson.newlyCreated ?? putJson.alreadyCertified;
const blobId: string =
  created?.blobObject?.blobId ?? created?.blobId ?? putJson.blobId;
const objectId: string | undefined = created?.blobObject?.id;
const endEpoch = created?.blobObject?.storage?.endEpoch ?? created?.endEpoch;
console.log({ blobId, objectId, endEpoch });
if (!blobId) throw new Error('no blobId in publisher response');

const getUrl = `${AGGREGATOR}/v1/blobs/${blobId}`;
let readback: Uint8Array | null = null;
let lastErr = '';
for (let i = 0; i < 10; i++) {
  const r = await fetch(getUrl);
  if (r.ok) {
    readback = new Uint8Array(await r.arrayBuffer());
    break;
  }
  lastErr = `${r.status} ${await r.text()}`;
  console.log('aggregator not ready', lastErr.slice(0, 200));
  await new Promise((res) => setTimeout(res, 5000));
}
if (!readback) throw new Error(`aggregator readback failed: ${lastErr}`);
const readSha = createHash('sha256').update(readback).digest('hex');
const match = readSha === sha256 && readback.length === bytes.length;
console.log('readback bytes', readback.length, 'sha256', readSha, 'match', match);

saveEvidence({
  walrus: {
    ...(loadEvidence().walrus ?? {}),
    publisher: PUBLISHER,
    aggregator: AGGREGATOR,
    putUrl,
    getUrl,
    epochsRequested: 53,
    blobId,
    blobObjectId: objectId ?? null,
    endEpoch: endEpoch ?? null,
    publisherResponse: putJson,
    sampleBytes: bytes.length,
    sampleSha256: sha256,
    readbackBytes: readback.length,
    readbackSha256: readSha,
    readbackMatches: match,
    at: new Date().toISOString(),
  },
});
if (!match) throw new Error('readback mismatch');
console.log('walrus spike OK');
