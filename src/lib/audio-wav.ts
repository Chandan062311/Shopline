export async function encodeWav(
  blob: Blob,
  maxSeconds = 15
): Promise<{ blob: Blob; duration: number }> {
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) throw new Error("Audio conversion is not supported in this browser.");
  const ctx = new AudioCtor();
  try {
    const buffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const sampleRate = decoded.sampleRate;
    const channels = decoded.numberOfChannels;
    const frames = Math.max(
      0,
      Math.min(decoded.length, Math.floor(maxSeconds * sampleRate))
    );
    if (frames <= 0) throw new Error("The recording is empty.");
    const view = new DataView(new ArrayBuffer(44 + frames * 2));
    const writeStr = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + frames * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, frames * 2, true);

    const channelData: Float32Array[] = [];
    for (let c = 0; c < channels; c += 1) channelData.push(decoded.getChannelData(c));
    for (let i = 0; i < frames; i += 1) {
      let sum = 0;
      for (let c = 0; c < channels; c += 1) sum += channelData[c][i] || 0;
      const sample = Math.max(-1, Math.min(1, sum / channels));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    return {
      blob: new Blob([view.buffer], { type: "audio/wav" }),
      duration: frames / sampleRate,
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
