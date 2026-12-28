import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { YOUTUBE_PLAYER } from "@linkwarden/lib/embeddedVideo";

const PLAYING = 1;
const BUFFERING = 3;

// How long the player may take before the page says it might be blocked
const PATIENCE = 10_000;

export type YoutubePlayer = {
  /** YouTube's number for what went wrong, such as 150. */
  error: number | null;
  /** The player hasn't said anything for a while. */
  silent: boolean;
  /** Whole seconds. */
  time: number;
  toggle: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  /** Moves by some seconds. */
  skip: (seconds: number) => void;
  setSpeed: (speed: number) => void;
};

/**
 * Talks to YouTube's player in a frame, by the messages its own script uses.
 * That script is not loaded: it would run inside Linkwarden, with everything a
 * signed-in user can do. Without an answer the video still plays; only what
 * this hook offers is missing.
 */
export default function useYoutubePlayer(
  frame: RefObject<HTMLIFrameElement | null>,
  enabled: boolean,
  onTime?: (time: number, player: Pick<YoutubePlayer, "seekTo">) => void
): YoutubePlayer {
  const [error, setError] = useState<number | null>(null);
  const [silent, setSilent] = useState(false);
  const [time, setTime] = useState(0);
  const now = useRef({ time: 0, state: -1 });

  const send = useCallback((message: object) => {
    frame.current?.contentWindow?.postMessage(
      JSON.stringify(message),
      YOUTUBE_PLAYER
    );
  }, []);

  const command = useCallback(
    (func: string, ...args: unknown[]) =>
      send({ event: "command", func, args }),
    [send]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      now.current.time = Math.max(0, seconds);
      command("seekTo", now.current.time, true);
    },
    [command]
  );

  const timeListener = useRef(onTime);
  timeListener.current = onTime;

  useEffect(() => {
    if (!enabled) return;

    // The player answers once it is asked, and it can't be asked until it runs
    const asking = setInterval(
      () => send({ event: "listening", id: "linkwarden", channel: "widget" }),
      250
    );
    const waiting = setTimeout(() => setSilent(true), PATIENCE);

    const onMessage = (e: MessageEvent) => {
      if (
        e.origin !== YOUTUBE_PLAYER ||
        e.source !== frame.current?.contentWindow
      )
        return;

      let message: any;
      try {
        message = JSON.parse(e.data);
      } catch {
        return;
      }

      clearInterval(asking);
      clearTimeout(waiting);
      setSilent(false);

      if (message.event === "onError") setError(Number(message.info));

      const { playerState, currentTime } = message.info ?? {};
      if (typeof playerState === "number") now.current.state = playerState;
      if (typeof currentTime === "number") {
        now.current.time = currentTime;
        setTime(Math.floor(currentTime));
        timeListener.current?.(currentTime, { seekTo });
      }
    };
    window.addEventListener("message", onMessage);

    return () => {
      clearInterval(asking);
      clearTimeout(waiting);
      window.removeEventListener("message", onMessage);
    };
  }, [enabled, send, seekTo]);

  return {
    error,
    silent,
    time,
    toggle: () =>
      command(
        [PLAYING, BUFFERING].includes(now.current.state)
          ? "pauseVideo"
          : "playVideo"
      ),
    pause: () => command("pauseVideo"),
    seekTo,
    skip: (seconds) => seekTo(now.current.time + seconds),
    setSpeed: (speed) => command("setPlaybackRate", speed),
  };
}
