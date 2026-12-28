import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { getInitialMediaPreferences } from "../../../utils/sessionPreferences.js";
import { openUserMedia, stopStream } from "../media/mediaStreams.js";
import { getMediaErrorMessage } from "../media/mediaSupport.js";

// Camera + microphone on/off state. Each change re-acquires the devices and swaps tracks.
export const useUserMedia = ({ mesh, showLocal, shareRef }) => {
  const [video, setVideo] = useState(() => getInitialMediaPreferences().video);
  const [audio, setAudio] = useState(() => getInitialMediaPreferences().audio);
  const [micTrack, setMicTrack] = useState(null);
  const wantedRef = useRef({ video: false, audio: false });
  const requestIdRef = useRef(0);

  // Uses wantedRef so callers outside this hook (screen share) get the current toggles.
  const acquireUserMedia = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    // While sharing, the screen takes the camera's place and only the mic is needed.
    const share = shareRef.current;
    const wanted = { video: !share && wantedRef.current.video, audio: wantedRef.current.audio };
    const { stream, errors } =
      wanted.video || wanted.audio ? await openUserMedia(wanted) : { stream: null, errors: {} };

    // A newer toggle superseded this request.
    if (requestId !== requestIdRef.current) return stopStream(stream);
    if (share) {
      share.setMic(stream);
    } else {
      mesh.setLocalStream(stream);
      showLocal(stream);
    }
    setMicTrack(stream?.getAudioTracks()[0] ?? null);

    // The buttons must never show a device as on while the others get nothing from it.
    const setters = { video: setVideo, audio: setAudio };
    Object.entries(errors).forEach(([kind, error]) => {
      setters[kind](false);
      toast.error(getMediaErrorMessage(kind, error), { toastId: `media-${kind}`, autoClose: 8000 });
    });
    // A device was unplugged or its permission revoked.
    stream?.getTracks().forEach((track) => {
      track.onended = () => setters[track.kind](false);
    });
  }, [mesh, showLocal, shareRef]);

  useEffect(() => {
    wantedRef.current = { video, audio };
    acquireUserMedia();
  }, [video, audio, acquireUserMedia]);

  // Leaving the page while a request is pending must not leave the camera on.
  useEffect(() => () => void requestIdRef.current++, []);

  return {
    video,
    audio,
    micTrack,
    toggleVideo: () => setVideo((on) => !on),
    toggleAudio: () => setAudio((on) => !on),
    acquireUserMedia,
  };
};
