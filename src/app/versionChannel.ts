const CHANNEL_NAME = 'crossword-game.version';

/**
 * Compares builds with the game's other open tabs. `onOutdated` runs as soon as a newer
 * build shows up, whichever tab was opened first. Returns a function that stops watching.
 */
export function watchForNewerBuild(build: number, onOutdated: () => void): () => void {
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return () => undefined;
  }
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (typeof data !== 'number') return;
    if (data > build) onOutdated();
    else if (data < build) channel.postMessage(build);
  };
  channel.postMessage(build);
  return () => { channel.close(); };
}
