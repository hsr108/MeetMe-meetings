import { memo, useCallback, useEffect, useRef, useState } from "react";
import { markVideoShape } from "./videoShape.js";
import styles from "../styles/videoGrid.module.css";

// Attaches the stream only when it changes, not on every parent render. Browsers refuse to play
// sound before the first tap on a page (e.g. after a refresh), so then we ask for one.
function RemoteVideoCard({ socketId, stream, name }) {
  const videoRef = useRef(null);
  const [needsTap, setNeedsTap] = useState(false);

  const play = useCallback(() => {
    videoRef.current?.play().then(
      () => setNeedsTap(false),
      (e) => e.name === "NotAllowedError" && setNeedsTap(true)
    );
  }, []);

  useEffect(() => {
    if (!stream) return;
    videoRef.current.srcObject = stream;
    play();
  }, [stream, play]);

  // Any tap on the page will do.
  useEffect(() => {
    if (!needsTap) return undefined;
    document.addEventListener("click", play);
    return () => document.removeEventListener("click", play);
  }, [needsTap, play]);

  return (
    <div className={styles.videoCard}>
      <video
        ref={videoRef}
        data-socket={socketId}
        autoPlay
        playsInline
        onLoadedMetadata={markVideoShape}
        onResize={markVideoShape}
      />
      {needsTap && (
        <button type="button" className={styles.tapToPlay}>
          Tap to see and hear {name || "this person"}
        </button>
      )}
      <div className={styles.videoCardName}>
        <span>{name || "Participant"}</span>
      </div>
    </div>
  );
}

export default memo(RemoteVideoCard);
