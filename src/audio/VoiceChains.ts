/**
 * What a voice goes through when it is not on the radio.
 *
 * `RadioChain` is the headset. These are the other two: the commentary box, and a room
 * with nothing between you and the person talking.
 */

/**
 * The commentary box: two close microphones and a small padded room. Compressed the way
 * television does it, which is most of what makes a voice sound like it is broadcasting.
 */
export class BroadcastChain {
  readonly voice: AudioNode;

  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 95;
    const near = ctx.createBiquadFilter();
    near.type = 'peaking';
    near.frequency.value = 3200;
    near.Q.value = 0.7;
    near.gain.value = 3;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -27;
    comp.ratio.value = 4;
    comp.knee.value = 10;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;
    const out = ctx.createGain();
    out.gain.value = 1.15;
    low.connect(near).connect(comp).connect(out).connect(destination);

    const room = ctx.createConvolver();
    room.buffer = roomEcho(ctx, 0.16);
    const send = ctx.createGain();
    send.gain.value = 0.09;
    out.connect(send).connect(room).connect(destination);
    this.voice = low;
  }
}

/** Somebody standing in front of you. */
export class RoomChain {
  readonly voice: AudioNode;

  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 70;
    low.connect(destination);
    const room = ctx.createConvolver();
    room.buffer = roomEcho(ctx, 0.34);
    const send = ctx.createGain();
    send.gain.value = 0.07;
    low.connect(send).connect(room).connect(destination);
    this.voice = low;
  }
}

function roomEcho(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const x = buf.getChannelData(0);
  let seed = 20011;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    x[i] = (seed / 0x3fffffff - 1) * Math.exp((-6 * i) / n);
  }
  return buf;
}
