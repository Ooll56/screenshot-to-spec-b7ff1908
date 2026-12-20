import { describe, expect, it } from 'vitest';
import { nextDemoStatus, devices } from '../lib/system-store';
import { canRestoreDesktop } from '../../electron/restoration';
import { ArmingSequence } from '../../electron/sequence';
import { motionDetected, signature } from '../../electron/tuya';
describe('System Armed rules', () => {
  it('requires Windows unlock before restoring desktop state', () => { expect(canRestoreDesktop(true)).toBe(false); expect(canRestoreDesktop(false)).toBe(true); });
  it('only triggers motion when armed', () => { expect(nextDemoStatus('DISARMED','motion')).toBe('DISARMED'); expect(nextDemoStatus('ARMED','motion')).toBe('PRIVACY MODE'); });
  it('restores privacy to armed and disarms any state', () => { expect(nextDemoStatus('PRIVACY MODE','restore')).toBe('ARMED'); expect(nextDemoStatus('PRIVACY MODE','disarm')).toBe('DISARMED'); });
  it('contains the five specified Tuya devices', () => { expect(devices.map(d => d.id)).toEqual(['bf9a2f5833e76cf80aqihe','bfe7ef2038ffdfbf92usck','bfae2426e8f0478da6ur18','bffd58fb88e7fbbd092iny','bfe8982b88d1ff1a0ek3d9']); });
  it('requires 1, 2, 3, Enter in order', () => { const s = new ArmingSequence(); expect(s.press('1',0)).toBe(false); expect(s.press('2',100)).toBe(false); expect(s.press('3',200)).toBe(false); expect(s.press('Enter',300)).toBe(true); expect(s.press('Enter',400)).toBe(false); });
  it('rejects an interrupted or expired keyboard sequence', () => { const s = new ArmingSequence(); s.press('1',0); s.press('3',100); expect(s.press('Enter',200)).toBe(false); s.press('1',300); s.press('2',400); s.press('3',3000); expect(s.press('Enter',3100)).toBe(false); });
  it('does not treat idle or false sensor values as motion', () => { expect(motionDetected([{code:'pir',value:'none'}],'pir')).toBe(false); expect(motionDetected([{code:'pir',value:false}],'pir')).toBe(false); expect(motionDetected([{code:'pir',value:'pir'}],'pir')).toBe(true); expect(motionDetected([{code:'other',value:true}],'pir')).toBe(false); });
  it('signs a fixed Tuya business request with the token, timestamp, nonce and body hash', () => { expect(signature('client','secret','token','1700000000000','nonce','POST','/v1.0/devices/device/commands','{"commands":[]}')).toBe('ED7E6379B44AF7B9C35C5251B951566D328FF603FF1900680FCA22F29BF8E73F'); });
});
