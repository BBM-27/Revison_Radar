/**
 * Calm Web Audio API generative study music engine.
 * Synthesizes 4 warm, loopable ambient/lo-fi tracks locally with zero external URLs.
 */

export interface StudyTrack {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
}

export const STUDY_TRACKS: StudyTrack[] = [
  { id: "lofi", title: "Orbital Lo-Fi", subtitle: "Warm electric piano chords", bpm: 70 },
  { id: "rain", title: "Celestial Rain", subtitle: "Soft rain & harmonic pad", bpm: 56 },
  { id: "piano", title: "Midnight Piano", subtitle: "Gentle pentatonic notes", bpm: 62 },
  { id: "drone", title: "Deep Focus", subtitle: "Calm 432 Hz ambient drift", bpm: 48 },
];

class StudyMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private step = 0;
  private volume = 0.38;
  private playing = false;
  private trackId = STUDY_TRACKS[0].id;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public getVolume() {
    return this.volume;
  }

  public isPlaying() {
    return this.playing;
  }

  public getTrackId() {
    return this.trackId;
  }

  public async start(trackId?: string) {
    if (trackId) this.trackId = trackId;
    this.playing = false;
    this.stopNodesOnly();
    const context = this.ensureContext();
    if (context.state !== "running") {
      await context.resume();
    }
    if (context.state !== "running") {
      throw new Error("The audio context is not running.");
    }
    this.playing = true;
    this.step = 0;
    this.launchTrack();
  }

  public switchTrack(trackId: string) {
    this.trackId = trackId;
    if (this.playing) {
      this.stopNodesOnly();
      this.step = 0;
      this.launchTrack();
    }
  }

  public stop() {
    this.playing = false;
    this.stopNodesOnly();
  }

  private stopNodesOnly() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.noiseNode) {
      try {
        this.noiseNode.stop();
        this.noiseNode.disconnect();
      } catch {
        /* ignore */
      }
      this.noiseNode = null;
    }
    for (const osc of this.droneOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.droneOscs = [];
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delaySec = 0) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1100, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private startSoftNoise(cutoffHz: number, level: number) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.2;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoffHz;

    const gain = this.ctx.createGain();
    gain.gain.value = level;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();
    this.noiseNode = source;
  }

  private launchTrack() {
    if (!this.ctx || !this.masterGain) return;

    if (this.trackId === "lofi") {
      // Warm Rhodes chord progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
      this.startSoftNoise(650, 0.06);
      const chords = [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [130.81, 164.81, 196.0, 246.94], // Cmaj7
      ];
      const playBar = () => {
        if (!this.playing) return;
        const chord = chords[this.step % chords.length];
        chord.forEach((f, idx) => {
          this.playTone(f, 3.2, "triangle", 0.09, idx * 0.06);
        });
        // Subtle bass root
        this.playTone(chord[0] / 2, 3.4, "sine", 0.12, 0);
        this.step += 1;
      };
      playBar();
      this.timerId = window.setInterval(playBar, 3400);
      return;
    }

    if (this.trackId === "rain") {
      this.startSoftNoise(900, 0.22);
      const padNotes = [220.0, 261.63, 329.63, 392.0]; // Am7
      const playPad = () => {
        if (!this.playing) return;
        const f1 = padNotes[this.step % padNotes.length];
        const f2 = padNotes[(this.step + 2) % padNotes.length];
        this.playTone(f1, 4.8, "sine", 0.08, 0);
        this.playTone(f2, 4.8, "sine", 0.06, 0.4);
        this.step += 1;
      };
      playPad();
      this.timerId = window.setInterval(playPad, 4000);
      return;
    }

    if (this.trackId === "piano") {
      // Gentle C major pentatonic felt-piano melody
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      const playNote = () => {
        if (!this.playing) return;
        const idx = (this.step * 2 + (this.step % 3)) % scale.length;
        const note = scale[idx];
        this.playTone(note, 2.4, "sine", 0.13, 0);
        this.playTone(note / 2, 2.8, "triangle", 0.05, 0.05);
        this.step += 1;
      };
      playNote();
      this.timerId = window.setInterval(playNote, 1300);
      return;
    }

    // "drone": Deep Focus 432 Hz warm harmonic drone
    const freqs = [108, 162, 216, 324];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      gain.gain.value = idx === 0 ? 0.12 : 0.045;
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.droneOscs.push(osc);
    });
  }
}

export const studyMusic = new StudyMusicEngine();
