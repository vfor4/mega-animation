import { describe, expect, it } from 'vitest';
import { Player } from '../src/player/player';

describe('the player', () => {
  it('moves only while it plays, and at the chosen speed', () => {
    const p = new Player(0, 100, 20);
    p.tick(1);
    expect(p.t).toBe(0);
    p.play();
    p.tick(1);
    expect(p.t).toBe(20);
    p.speed = 0.5;
    p.tick(1);
    expect(p.t).toBe(30);
    p.pause();
    p.tick(1);
    expect(p.t).toBe(30);
  });

  it('stops at the end of its section and can play it again', () => {
    const p = new Player(0, 100, 20);
    p.section(40, 60);
    p.play();
    p.tick(5);
    expect(p.t).toBe(60);
    expect(p.playing).toBe(false);
    p.play();
    expect(p.t).toBe(40);
  });

  it('rewinds, but not out of its section', () => {
    const p = new Player(10, 100, 20);
    p.seek(50);
    expect(p.t).toBe(50);
    p.seek(-5);
    expect(p.t).toBe(10);
    p.seek(Infinity);
    expect(p.t).toBe(100);
  });
});
