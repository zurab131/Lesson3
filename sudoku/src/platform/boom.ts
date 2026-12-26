/** Объёмный взрыв: удар, гул, осыпающиеся крошки и отзвук вокруг. Собран кодом, без файлов. */

interface Material {
  noise: AudioBuffer;
  room: AudioBuffer;
}

const cache = new WeakMap<BaseAudioContext, Material>();

/** Левый и правый каналы разные: от этого звук кажется широким. */
function noise(context: BaseAudioContext, seconds: number, shape: (progress: number) => number): AudioBuffer {
  const length = Math.round(seconds * context.sampleRate);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / length);
  }
  return buffer;
}

function material(context: BaseAudioContext): Material {
  let ready = cache.get(context);
  if (!ready) {
    ready = { noise: noise(context, 2.6, () => 1), room: noise(context, 2, (p) => (1 - p) ** 2.4) };
    cache.set(context, ready);
  }
  return ready;
}

/** Готовит шум заранее, чтобы картинка не дёрнулась в момент первого взрыва. */
export function prepareBoom(context: BaseAudioContext): void {
  material(context);
}

export function playBoom(context: BaseAudioContext, start = context.currentTime + 0.01): void {
  const { noise: grain, room } = material(context);

  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  const volume = context.createGain();
  volume.gain.value = 0.55;
  limiter.connect(volume).connect(context.destination);

  const echo = context.createConvolver();
  echo.buffer = room;
  const wet = context.createGain();
  wet.gain.value = 0.8;
  echo.connect(wet).connect(limiter);

  // Насыщение добавляет басу обертоны: иначе маленький динамик телефона его не сыграет.
  const drive = context.createWaveShaper();
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i - 128) / 128) * 2.6);
  drive.curve = curve;
  drive.connect(limiter);
  drive.connect(echo);

  const envelope = (peak: number, at: number, attack: number, decay: number) => {
    const node = context.createGain();
    node.gain.setValueAtTime(0.0001, at);
    node.gain.exponentialRampToValueAtTime(peak, at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    return node;
  };
  const burst = (at: number, length: number, offset: number) => {
    const source = context.createBufferSource();
    source.buffer = grain;
    source.start(at, offset, length);
    return source;
  };
  const filter = (type: BiquadFilterType, from: number, to: number, at: number, seconds: number, q = 0.7) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.Q.value = q;
    node.frequency.setValueAtTime(from, at);
    node.frequency.exponentialRampToValueAtTime(to, at + seconds);
    return node;
  };
  const drop = (type: OscillatorType, from: number, to: number, seconds: number, peak: number, decay: number) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    oscillator.connect(envelope(peak, start, 0.008, decay)).connect(drive);
    oscillator.start(start);
    oscillator.stop(start + decay + 0.1);
  };

  // Удар.
  drop('sine', 150, 38, 0.6, 0.7, 1.5);
  drop('triangle', 300, 80, 0.45, 0.34, 0.9);
  // Волна воздуха: сначала ярче, потом всё глуше.
  burst(start, 2.1, 0)
    .connect(filter('lowpass', 2600, 260, start, 1.1))
    .connect(envelope(0.6, start, 0.012, 2))
    .connect(drive);
  // Дальний раскат.
  burst(start + 0.08, 2.5, 0.1)
    .connect(filter('lowpass', 700, 160, start + 0.08, 2.2))
    .connect(envelope(0.5, start + 0.08, 0.2, 2.9))
    .connect(limiter);
  // Крошки летят в стороны и осыпаются.
  for (let i = 0; i < 16; i++) {
    const at = start + 0.22 + (i / 16) ** 1.3 * 1.25 + Math.random() * 0.05;
    const pitch = 700 + Math.random() * 1500;
    const panner = context.createStereoPanner();
    panner.pan.value = (i % 2 ? 1 : -1) * (0.3 + Math.random() * 0.6);
    burst(at, 0.12, Math.random() * 2)
      .connect(filter('bandpass', pitch, pitch * 0.6, at, 0.09, 5))
      .connect(envelope(0.7 * (1 - i / 20), at, 0.003, 0.09))
      .connect(panner);
    panner.connect(limiter);
    panner.connect(echo);
  }
  // Когда всё отзвучало, узлы больше не нужны.
  if (context instanceof AudioContext) window.setTimeout(() => volume.disconnect(), 6000);
}
