// Integrate each output sample across its fractional input window. Keep
// phase across render quanta (not all devices run at an integer multiple).
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.width = sampleRate / 16000;
    this.remaining = this.width;
    this.sum = 0;
    this.frame = new Int16Array(800); // 50 ms
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      let left = 1;
      while (left > 1e-8) {
        const take = Math.min(left, this.remaining);
        this.sum += sample * take;
        this.remaining -= take;
        left -= take;
        if (this.remaining < 1e-8) {
          this.frame[this.offset++] = Math.round(
            Math.max(-1, Math.min(1, this.sum / this.width)) * 32767,
          );
          this.remaining = this.width;
          this.sum = 0;
          if (this.offset === this.frame.length) {
            this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
            this.frame = new Int16Array(800);
            this.offset = 0;
          }
        }
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
