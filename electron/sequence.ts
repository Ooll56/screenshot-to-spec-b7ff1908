export class ArmingSequence {
  private progress = 0;
  private last = 0;
  press(key: string, now: number) {
    if (now - this.last > 2000) this.progress = 0;
    this.last = now;
    const keys = ['1', '2', '3', 'Enter'];
    if (key === keys[this.progress]) this.progress++;
    else this.progress = key === '1' ? 1 : 0;
    if (this.progress === keys.length) { this.progress = 0; return true; }
    return false;
  }
}
