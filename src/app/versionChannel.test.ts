import { afterEach, describe, expect, test, vi } from 'vitest';
import { watchForNewerBuild } from './versionChannel';

const stops: (() => void)[] = [];
function openTab(build: number) {
  const onOutdated = vi.fn();
  stops.push(watchForNewerBuild(build, onOutdated));
  return onOutdated;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.unstubAllGlobals();
});

describe('comparing builds between tabs', () => {
  test('an old tab hears about a newer one that opens later', async () => {
    const older = openTab(1);
    await settle();
    const newer = openTab(2);
    await settle();
    expect(older).toHaveBeenCalled();
    expect(newer).not.toHaveBeenCalled();
  });

  test('an old build that opens after a newer one hears about it too', async () => {
    const newer = openTab(2);
    await settle();
    const older = openTab(1);
    await settle();
    expect(older).toHaveBeenCalled();
    expect(newer).not.toHaveBeenCalled();
  });

  test('tabs of the same build stay quiet', async () => {
    const tabs = [openTab(5), openTab(5)];
    await settle();
    for (const tab of tabs) expect(tab).not.toHaveBeenCalled();
  });

  test('a closed tab no longer listens', async () => {
    const older = openTab(1);
    stops.splice(0).forEach((stop) => { stop(); });
    openTab(2);
    await settle();
    expect(older).not.toHaveBeenCalled();
  });

  test('works without BroadcastChannel', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    expect(() => { openTab(1); }).not.toThrow();
  });
});
