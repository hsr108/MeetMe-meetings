import { useEffect } from "react";

// Keeps the screen on during a call: a phone that locks itself stops its camera and drops out.
// The browser releases the lock whenever the page is hidden, so it is taken again on return.
export const useWakeLock = () => {
  useEffect(() => {
    let lock = null;
    let ended = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (ended) lock?.release();
      } catch (e) {
        console.log("Keeping the screen on failed:", e.message); // e.g. battery saver
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release();
    };
  }, []);
};
