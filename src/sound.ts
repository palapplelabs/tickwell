let context: AudioContext | undefined;

/** Two short rising notes, synthesised so no audio file is needed. */
export function chime(): void {
  context ??= new AudioContext();
  [660, 990].forEach((frequency, i) => {
    const osc = context!.createOscillator();
    const gain = context!.createGain();
    const start = context!.currentTime + i * 0.09;
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    osc.connect(gain).connect(context!.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}
