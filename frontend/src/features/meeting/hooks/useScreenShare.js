import { useCallback, useEffect, useState } from "react";
import { createScreenShare, requestDisplayStream } from "../media/mediaStreams.js";
import { isScreenShareSupported } from "../media/mediaSupport.js";

// Screen sharing replaces the camera; the mic keeps working, mixed with the screen's sound.
// `screen` turns true only once the screen stream has arrived, so the UI (mirroring, button
// state) never changes while the picker is open or after it is cancelled.
// shareRef tells useUserMedia to send the mic into the share instead of the camera to peers.
export const useScreenShare = ({ mesh, showLocal, restoreUserMedia, shareRef }) => {
  const [screen, setScreen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => () => shareRef.current?.stop(), [shareRef]);

  const stopSharing = useCallback(() => {
    const share = shareRef.current;
    if (!share) return;
    shareRef.current = null;
    share.stop();
    setScreen(false);

    // Peers get black/silence until the camera and mic come back.
    mesh.setLocalStream(null);
    showLocal(null);
    restoreUserMedia();
  }, [mesh, showLocal, restoreUserMedia, shareRef]);

  // Runs directly inside the button's click handler (no effect in between), which keeps the
  // browser's user-gesture requirement for getDisplayMedia satisfied.
  const startSharing = async () => {
    if (isStarting || !isScreenShareSupported()) return;
    setIsStarting(true);
    try {
      const share = createScreenShare(await requestDisplayStream());
      const { stream } = share;
      shareRef.current = share;
      mesh.setLocalStream(stream); // also stops the camera and the old mic track
      showLocal(stream);
      restoreUserMedia(); // brings the mic back, into the share
      setScreen(true);
      // The browser's own "Stop sharing" bar ends the video track.
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (shareRef.current === share) stopSharing();
      });
    } catch (e) {
      console.log("Screen share was not started:", e.name, e.message);
    } finally {
      setIsStarting(false);
    }
  };

  const toggleScreen = () => (screen ? stopSharing() : startSharing());

  return { screen, isStarting, toggleScreen };
};
