/**
 * 48 kHz 16-bit Stereo PCM WAV Encoder, Decoder & Linear/Cubic Resampler.
 */

export interface DecodedWavStereo {
  sampleRate: number;
  left: Float32Array;
  right: Float32Array;
}

export function encodeStereoPcm16Wav(
  left: Float32Array,
  right: Float32Array,
  sampleRate = 48000
): Buffer {
  const numFrames = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buf = Buffer.allocUnsafe(44 + dataSize);

  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(l < 0 ? Math.round(l * 32768) : Math.round(l * 32767), offset);
    buf.writeInt16LE(r < 0 ? Math.round(r * 32768) : Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  return buf;
}

export function decodeWavBufferToStereo(wavBuf: Buffer): DecodedWavStereo | null {
  if (wavBuf.length < 44) return null;
  if (wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (bodyStart + chunkSize > wavBuf.length && chunkId !== 'data') break;

    if (chunkId === 'fmt ') {
      audioFormat = wavBuf.readUInt16LE(bodyStart);
      numChannels = wavBuf.readUInt16LE(bodyStart + 2);
      sampleRate = wavBuf.readUInt32LE(bodyStart + 4);
      bitsPerSample = wavBuf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, wavBuf.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0 || numChannels < 1) return null;

  const bytesPerSample = bitsPerSample / 8;
  const frameBytes = numChannels * bytesPerSample;
  if (frameBytes <= 0) return null;
  const totalFrames = Math.floor(dataSize / frameBytes);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);

  for (let i = 0; i < totalFrames; i++) {
    const base = dataOffset + i * frameBytes;
    const readChannel = (ch: number): number => {
      const pos = base + ch * bytesPerSample;
      if (audioFormat === 3 && bitsPerSample === 32) {
        return wavBuf.readFloatLE(pos);
      }
      if (bitsPerSample === 16) {
        return wavBuf.readInt16LE(pos) / 32768;
      }
      if (bitsPerSample === 24) {
        const b0 = wavBuf[pos];
        const b1 = wavBuf[pos + 1];
        const b2 = wavBuf[pos + 2];
        let v = b0 | (b1 << 8) | (b2 << 16);
        if (v & 0x800000) v |= 0xff000000;
        return v / 8388608;
      }
      if (bitsPerSample === 8) {
        return (wavBuf[pos] - 128) / 128;
      }
      return 0;
    };

    const l = readChannel(0);
    const r = numChannels > 1 ? readChannel(1) : l;
    left[i] = l;
    right[i] = r;
  }

  return { sampleRate, left, right };
}

export function resampleStereo(
  src: DecodedWavStereo,
  targetSampleRate = 48000,
  pitchRatio = 1.0
): DecodedWavStereo {
  const effectiveRatio = (src.sampleRate / targetSampleRate) * Math.max(0.25, Math.min(4.0, pitchRatio));
  if (Math.abs(effectiveRatio - 1.0) < 1e-6) {
    return {
      sampleRate: targetSampleRate,
      left: new Float32Array(src.left),
      right: new Float32Array(src.right),
    };
  }
  const srcLen = src.left.length;
  const dstLen = Math.max(1, Math.floor(srcLen / effectiveRatio));
  const outL = new Float32Array(dstLen);
  const outR = new Float32Array(dstLen);

  for (let i = 0; i < dstLen; i++) {
    const pos = i * effectiveRatio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const idx1 = Math.min(srcLen - 1, idx + 1);
    outL[i] = src.left[idx] * (1 - frac) + src.left[idx1] * frac;
    outR[i] = src.right[idx] * (1 - frac) + src.right[idx1] * frac;
  }

  return { sampleRate: targetSampleRate, left: outL, right: outR };
}
