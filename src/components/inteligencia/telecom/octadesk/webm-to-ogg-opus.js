/**
 * Remuxador leve em JavaScript puro (sem dependências externas) de WebM/Opus -> OGG/Opus (RFC 3533 + RFC 7845).
 * Permite gravar Opus no Chrome/Edge (que gravam Opus em container WebM) e enviar em container OGG/Opus
 * compatível com notas de voz do Octadesk e WhatsApp.
 */

// Tabela CRC32 específica do formato Ogg (polinômio 0x04C11DB7, MSB-first, sem reflexão)
const OGG_CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let r = i << 24;
  for (let j = 0; j < 8; j += 1) {
    r = (r & 0x80000000) !== 0 ? (r << 1) ^ 0x04c11db7 : r << 1;
  }
  OGG_CRC_TABLE[i] = r >>> 0;
}

function oggCrc32(bytes) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = ((crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  }
  return crc >>> 0;
}

const TOP_LEVEL_IDS = new Set([
  0x1a45dfa3, // EBML
  0x18538067, // Segment
  0x114d9b74, // SeekHead
  0x1549a966, // Info
  0x1654ae6b, // Tracks
  0x1f43b675, // Cluster
  0x1c53bb6b, // Cues
  0x1941a469, // Attachments
  0x1043a770, // Chapters
  0x1254c367, // Tags
]);

function readElementId(bytes, pos, end) {
  if (pos >= end) return null;
  const first = bytes[pos];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 4 || pos + length > end) return null;

  let id = 0;
  for (let i = 0; i < length; i += 1) {
    id = id * 256 + bytes[pos + i];
  }
  return { id, length };
}

function readVintSize(bytes, pos, end) {
  if (pos >= end) return null;
  const first = bytes[pos];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || pos + length > end) return null;

  const firstData = first & (mask - 1);
  let value = firstData;
  let allOnes = firstData === mask - 1;

  for (let i = 1; i < length; i += 1) {
    const b = bytes[pos + i];
    if (b !== 0xff) allOnes = false;
    value = value * 256 + b;
  }

  return {
    value: allOnes ? -1 : value, // -1 indica tamanho desconhecido (comum no MediaRecorder)
    length,
  };
}

function readUintBigEndian(bytes, start, length) {
  let val = 0;
  for (let i = 0; i < length; i += 1) {
    val = val * 256 + bytes[start + i];
  }
  return val;
}

function readFloatBigEndian(bytes, start, length) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, length);
  if (length === 4) return view.getFloat32(0, false);
  if (length === 8) return view.getFloat64(0, false);
  return 48000;
}

function readAscii(bytes, start, length) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function extractFramesFromBlock(blockBytes, audioTrackNumber) {
  const len = blockBytes.length;
  if (len < 4) return [];

  const trackVint = readVintSize(blockBytes, 0, len);
  if (!trackVint || trackVint.value < 0) return [];
  if (audioTrackNumber !== null && trackVint.value !== audioTrackNumber) {
    return [];
  }

  let offset = trackVint.length;
  if (offset + 3 > len) return [];

  // 2 bytes de timecode relativo + 1 byte de flags
  const flags = blockBytes[offset + 2];
  offset += 3;

  const lacing = (flags >> 1) & 0x03;

  // Sem lacing: 1 pacote Opus completo
  if (lacing === 0) {
    return offset < len ? [blockBytes.subarray(offset, len)] : [];
  }

  if (offset >= len) return [];
  const frameCount = blockBytes[offset] + 1;
  offset += 1;

  const frameSizes = [];

  if (lacing === 1) {
    // Xiph lacing
    let totalSpecified = 0;
    for (let i = 0; i < frameCount - 1; i += 1) {
      let size = 0;
      while (offset < len) {
        const b = blockBytes[offset];
        offset += 1;
        size += b;
        if (b < 255) break;
      }
      frameSizes.push(size);
      totalSpecified += size;
    }
    const lastSize = len - offset - totalSpecified;
    if (lastSize < 0) return [];
    frameSizes.push(lastSize);
  } else if (lacing === 2) {
    // Fixed-size lacing
    const remaining = len - offset;
    const eachSize = Math.floor(remaining / frameCount);
    if (eachSize <= 0) return [];
    for (let i = 0; i < frameCount; i += 1) {
      frameSizes.push(eachSize);
    }
  } else if (lacing === 3) {
    // EBML lacing
    const firstSize = readVintSize(blockBytes, offset, len);
    if (!firstSize || firstSize.value < 0) return [];
    offset += firstSize.length;
    let prevSize = firstSize.value;
    frameSizes.push(prevSize);
    let totalSpecified = prevSize;

    for (let i = 1; i < frameCount - 1; i += 1) {
      const deltaVint = readVintSize(blockBytes, offset, len);
      if (!deltaVint || deltaVint.value < 0) return [];
      offset += deltaVint.length;
      const bias = Math.pow(2, 7 * deltaVint.length - 1) - 1;
      prevSize += deltaVint.value - bias;
      if (prevSize < 0) return [];
      frameSizes.push(prevSize);
      totalSpecified += prevSize;
    }

    const lastSize = len - offset - totalSpecified;
    if (lastSize < 0) return [];
    frameSizes.push(lastSize);
  }

  const frames = [];
  for (const size of frameSizes) {
    if (offset + size > len) break;
    if (size > 0) {
      frames.push(blockBytes.subarray(offset, offset + size));
    }
    offset += size;
  }
  return frames;
}

function parseTracks(bytes, start, end) {
  let pos = start;
  let audioTrackNumber = null;
  let channels = 1;
  let sampleRate = 48000;
  let codecPrivate = null;
  let codecDelayNs = 0;
  let codecId = "";

  while (pos < end) {
    const elId = readElementId(bytes, pos, end);
    if (!elId) break;
    const elSize = readVintSize(bytes, pos + elId.length, end);
    if (!elSize) break;
    const dataStart = pos + elId.length + elSize.length;
    const dataEnd =
      elSize.value < 0 ? end : Math.min(end, dataStart + elSize.value);

    if (elId.id === 0xae) {
      // TrackEntry
      let tPos = dataStart;
      let tNum = null;
      let tType = null;
      let tCodec = "";
      let tPriv = null;
      let tChannels = 1;
      let tRate = 48000;
      let tDelay = 0;

      while (tPos < dataEnd) {
        const subId = readElementId(bytes, tPos, dataEnd);
        if (!subId) break;
        const subSize = readVintSize(bytes, tPos + subId.length, dataEnd);
        if (!subSize) break;
        const sStart = tPos + subId.length + subSize.length;
        const sEnd =
          subSize.value < 0
            ? dataEnd
            : Math.min(dataEnd, sStart + subSize.value);
        const sLen = sEnd - sStart;

        if (subId.id === 0xd7) {
          tNum = readUintBigEndian(bytes, sStart, sLen);
        } else if (subId.id === 0x83) {
          tType = readUintBigEndian(bytes, sStart, sLen);
        } else if (subId.id === 0x86) {
          tCodec = readAscii(bytes, sStart, sLen);
        } else if (subId.id === 0x63a2) {
          tPriv = bytes.slice(sStart, sEnd);
        } else if (subId.id === 0x56aa) {
          tDelay = readUintBigEndian(bytes, sStart, sLen);
        } else if (subId.id === 0xe1) {
          // Audio settings
          let aPos = sStart;
          while (aPos < sEnd) {
            const aId = readElementId(bytes, aPos, sEnd);
            if (!aId) break;
            const aSize = readVintSize(bytes, aPos + aId.length, sEnd);
            if (!aSize) break;
            const aStart = aPos + aId.length + aSize.length;
            const aEnd =
              aSize.value < 0 ? sEnd : Math.min(sEnd, aStart + aSize.value);
            if (aId.id === 0x9f) {
              tChannels = readUintBigEndian(bytes, aStart, aEnd - aStart) || 1;
            } else if (aId.id === 0xb5) {
              tRate = Math.round(
                readFloatBigEndian(bytes, aStart, aEnd - aStart) || 48000
              );
            }
            aPos = aEnd;
          }
        }

        tPos = sEnd;
      }

      if (tCodec === "A_OPUS" || tType === 2) {
        audioTrackNumber = tNum;
        channels = tChannels;
        sampleRate = tRate;
        codecPrivate = tPriv;
        codecDelayNs = tDelay;
        codecId = tCodec;
        if (tCodec === "A_OPUS") break;
      }
    }

    pos = dataEnd;
  }

  return {
    audioTrackNumber,
    channels,
    sampleRate,
    codecPrivate,
    codecDelayNs,
    codecId,
  };
}

function parseCluster(bytes, start, end, audioTrackNumber, packetsOut) {
  let pos = start;

  while (pos < end) {
    const elId = readElementId(bytes, pos, end);
    if (!elId) break;

    // Quando Cluster tem tamanho desconhecido (-1), interrompe ao encontrar próximo elemento de nível superior
    if (TOP_LEVEL_IDS.has(elId.id)) {
      return pos;
    }

    const elSize = readVintSize(bytes, pos + elId.length, end);
    if (!elSize) break;
    const dataStart = pos + elId.length + elSize.length;
    const dataEnd =
      elSize.value < 0 ? end : Math.min(end, dataStart + elSize.value);

    if (elId.id === 0xa3) {
      // SimpleBlock
      const frames = extractFramesFromBlock(
        bytes.subarray(dataStart, dataEnd),
        audioTrackNumber
      );
      for (const frame of frames) packetsOut.push(frame);
    } else if (elId.id === 0xa0) {
      // BlockGroup -> busca filho Block (0xA1)
      let gPos = dataStart;
      while (gPos < dataEnd) {
        const gId = readElementId(bytes, gPos, dataEnd);
        if (!gId) break;
        const gSize = readVintSize(bytes, gPos + gId.length, dataEnd);
        if (!gSize) break;
        const gStart = gPos + gId.length + gSize.length;
        const gEnd =
          gSize.value < 0 ? dataEnd : Math.min(dataEnd, gStart + gSize.value);
        if (gId.id === 0xa1) {
          const frames = extractFramesFromBlock(
            bytes.subarray(gStart, gEnd),
            audioTrackNumber
          );
          for (const frame of frames) packetsOut.push(frame);
        }
        gPos = gEnd;
      }
    }

    if (dataEnd <= pos) break;
    pos = dataEnd;
  }

  return pos;
}

function parseWebmOpus(bytes) {
  const end = bytes.length;
  let pos = 0;

  let trackInfo = {
    audioTrackNumber: null,
    channels: 1,
    sampleRate: 48000,
    codecPrivate: null,
    codecDelayNs: 0,
    codecId: "",
  };
  const packets = [];

  while (pos < end) {
    const elId = readElementId(bytes, pos, end);
    if (!elId) break;
    const elSize = readVintSize(bytes, pos + elId.length, end);
    if (!elSize) break;
    const dataStart = pos + elId.length + elSize.length;
    const dataEnd =
      elSize.value < 0 ? end : Math.min(end, dataStart + elSize.value);

    if (elId.id === 0x18538067) {
      // Segment: percorre filhos internos
      let sPos = dataStart;
      while (sPos < dataEnd) {
        const subId = readElementId(bytes, sPos, dataEnd);
        if (!subId) break;
        const subSize = readVintSize(bytes, sPos + subId.length, dataEnd);
        if (!subSize) break;
        const subStart = sPos + subId.length + subSize.length;
        const subEnd =
          subSize.value < 0
            ? dataEnd
            : Math.min(dataEnd, subStart + subSize.value);

        if (subId.id === 0x1654ae6b) {
          trackInfo = parseTracks(bytes, subStart, subEnd);
          sPos = subEnd;
        } else if (subId.id === 0x1f43b675) {
          if (subSize.value < 0) {
            const nextPos = parseCluster(
              bytes,
              subStart,
              dataEnd,
              trackInfo.audioTrackNumber,
              packets
            );
            if (nextPos <= sPos) break;
            sPos = nextPos;
          } else {
            parseCluster(
              bytes,
              subStart,
              subEnd,
              trackInfo.audioTrackNumber,
              packets
            );
            sPos = subEnd;
          }
        } else {
          if (subEnd <= sPos) break;
          sPos = subEnd;
        }
      }
      pos = dataEnd;
    } else {
      if (dataEnd <= pos) break;
      pos = dataEnd;
    }
  }

  return { trackInfo, packets };
}

/**
 * Calcula exatamente quantas amostras (em 48 kHz) um pacote Opus contém conforme RFC 6716.
 */
function getOpusPacketSamples48k(packet) {
  if (!packet || packet.length === 0) return 960;
  const toc = packet[0];
  const config = (toc >> 3) & 0x1f;

  let samplesPerFrame;
  if (config <= 11) {
    const silkDurations = [480, 960, 1920, 2880]; // 10, 20, 40, 60 ms
    samplesPerFrame = silkDurations[config % 4];
  } else if (config <= 15) {
    samplesPerFrame = config % 2 === 0 ? 480 : 960; // 10, 20 ms
  } else {
    const celtDurations = [120, 240, 480, 960]; // 2.5, 5, 10, 20 ms
    samplesPerFrame = celtDurations[config % 4];
  }

  const code = toc & 0x03;
  let frameCount = 1;
  if (code === 1 || code === 2) {
    frameCount = 2;
  } else if (code === 3 && packet.length >= 2) {
    frameCount = packet[1] & 0x3f;
    if (frameCount <= 0) frameCount = 1;
  }

  return samplesPerFrame * frameCount;
}

function buildOpusHeadPacket(trackInfo) {
  const priv = trackInfo?.codecPrivate;
  if (
    priv &&
    priv.length >= 19 &&
    readAscii(priv, 0, 8) === "OpusHead"
  ) {
    const copy = new Uint8Array(priv);
    copy[8] = 1; // versão RFC 7845
    return copy;
  }

  const header = new Uint8Array(19);
  const magic = "OpusHead";
  for (let i = 0; i < magic.length; i += 1) {
    header[i] = magic.charCodeAt(i);
  }
  const view = new DataView(header.buffer);
  const channels = Math.max(1, Math.min(2, Number(trackInfo?.channels) || 1));
  const preSkip =
    trackInfo?.codecDelayNs > 0
      ? Math.round((trackInfo.codecDelayNs * 48000) / 1e9)
      : 312;
  const inputSampleRate = Number(trackInfo?.sampleRate) || 48000;

  header[8] = 1; // version
  header[9] = channels;
  view.setUint16(10, preSkip, true);
  view.setUint32(12, inputSampleRate, true);
  view.setInt16(16, 0, true); // output gain
  header[18] = 0; // channel mapping family 0

  return header;
}

function buildOpusTagsPacket(vendor = "AESIR") {
  const vendorBytes = new TextEncoder().encode(vendor);
  const packet = new Uint8Array(8 + 4 + vendorBytes.length + 4);
  const magic = "OpusTags";
  for (let i = 0; i < magic.length; i += 1) {
    packet[i] = magic.charCodeAt(i);
  }
  const view = new DataView(packet.buffer);
  view.setUint32(8, vendorBytes.length, true);
  packet.set(vendorBytes, 12);
  view.setUint32(12 + vendorBytes.length, 0, true); // 0 user comments
  return packet;
}

function createOggPage({
  packets,
  headerType,
  granulePosition,
  serialNumber,
  pageSequence,
}) {
  const lacingValues = [];
  let payloadLength = 0;

  for (const pkt of packets) {
    payloadLength += pkt.length;
    let remaining = pkt.length;
    while (remaining >= 255) {
      lacingValues.push(255);
      remaining -= 255;
    }
    lacingValues.push(remaining);
  }

  const headerSize = 27 + lacingValues.length;
  const page = new Uint8Array(headerSize + payloadLength);
  const view = new DataView(page.buffer);

  // "OggS"
  page[0] = 0x4f;
  page[1] = 0x67;
  page[2] = 0x67;
  page[3] = 0x53;
  page[4] = 0x00; // version 0
  page[5] = headerType & 0xff;

  // Granule position (64-bit little-endian)
  const granLo = granulePosition % 0x100000000;
  const granHi = Math.floor(granulePosition / 0x100000000);
  view.setUint32(6, granLo >>> 0, true);
  view.setUint32(10, granHi >>> 0, true);

  view.setUint32(14, serialNumber >>> 0, true);
  view.setUint32(18, pageSequence >>> 0, true);
  view.setUint32(22, 0, true); // CRC placeholder
  page[26] = lacingValues.length;

  for (let i = 0; i < lacingValues.length; i += 1) {
    page[27 + i] = lacingValues[i];
  }

  let bodyOffset = headerSize;
  for (const pkt of packets) {
    page.set(pkt, bodyOffset);
    bodyOffset += pkt.length;
  }

  const crc = oggCrc32(page);
  view.setUint32(22, crc, true);
  return page;
}

/**
 * Converte um ArrayBuffer/Uint8Array de WebM/Opus em Uint8Array OGG/Opus válido (RFC 7845).
 */
export function remuxWebmOpusBufferToOgg(inputBuffer) {
  const bytes =
    inputBuffer instanceof Uint8Array
      ? inputBuffer
      : new Uint8Array(inputBuffer);

  const { trackInfo, packets } = parseWebmOpus(bytes);
  if (trackInfo.codecId && trackInfo.codecId !== "A_OPUS") {
    throw new Error(
      `Codec de gravação inesperado (${trackInfo.codecId}); esperado Opus.`
    );
  }
  if (packets.length === 0) {
    throw new Error("Nenhum pacote de áudio Opus encontrado na gravação.");
  }

  const serialNumber = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const pages = [];
  let pageSequence = 0;

  // Página 0: OpusHead (BOS = 0x02)
  pages.push(
    createOggPage({
      packets: [buildOpusHeadPacket(trackInfo)],
      headerType: 0x02,
      granulePosition: 0,
      serialNumber,
      pageSequence: pageSequence++,
    })
  );

  // Página 1: OpusTags
  pages.push(
    createOggPage({
      packets: [buildOpusTagsPacket("AESIR")],
      headerType: 0x00,
      granulePosition: 0,
      serialNumber,
      pageSequence: pageSequence++,
    })
  );

  // Páginas de áudio: agrupa até ~20 pacotes (~400ms) ou 240 segmentos por página Ogg
  let granulePos = 0;
  let currentBatch = [];
  let currentSegments = 0;

  const flushBatch = (isLastPage) => {
    if (currentBatch.length === 0) return;
    pages.push(
      createOggPage({
        packets: currentBatch,
        headerType: isLastPage ? 0x04 : 0x00, // EOS na última página
        granulePosition: granulePos,
        serialNumber,
        pageSequence: pageSequence++,
      })
    );
    currentBatch = [];
    currentSegments = 0;
  };

  for (let i = 0; i < packets.length; i += 1) {
    const pkt = packets[i];
    const segs = Math.floor(pkt.length / 255) + 1;

    // Se exceder o limite de 255 segmentos de uma página Ogg ou ~20 pacotes, finaliza página atual
    if (
      currentBatch.length > 0 &&
      (currentSegments + segs > 250 || currentBatch.length >= 20)
    ) {
      flushBatch(false);
    }

    granulePos += getOpusPacketSamples48k(pkt);
    currentBatch.push(pkt);
    currentSegments += segs;
  }

  flushBatch(true);

  const totalLength = pages.reduce((acc, p) => acc + p.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const page of pages) {
    output.set(page, offset);
    offset += page.length;
  }

  return output;
}

/**
 * Converte um Blob WebM/Opus em Blob OGG/Opus (`audio/ogg`).
 */
export async function remuxWebmOpusBlobToOgg(webmBlob) {
  const buffer = await webmBlob.arrayBuffer();
  const oggBytes = remuxWebmOpusBufferToOgg(buffer);
  return new Blob([oggBytes], { type: "audio/ogg" });
}
