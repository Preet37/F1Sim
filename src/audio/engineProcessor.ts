/**
 * The audio-thread half of `EngineSound`: every engine on the circuit that can
 * be heard, one output each, plus the mechanical noise inside the player's car.
 *
 * Bundled on its own (`?worker&url`) and loaded with `audioWorklet.addModule`,
 * so nothing here may touch the page.
 */
import { EngineBank } from './EngineBank';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; constructor(options?: unknown); }
declare function registerProcessor(name: string, ctor: unknown): void;

class EngineProcessor extends AudioWorkletProcessor {
  private readonly bank: EngineBank;

  constructor(options: { processorOptions: { voices: number } }) {
    super(options);
    this.bank = new EngineBank(sampleRate, options.processorOptions.voices);
    this.port.onmessage = (e: MessageEvent<Float32Array>) => this.bank.control(e.data);
  }

  process(_in: Float32Array[][], out: Float32Array[][]): boolean {
    this.bank.render(out.map((o) => o[0]), out[0][0].length);
    return true;
  }
}

registerProcessor('f1-engines', EngineProcessor);
