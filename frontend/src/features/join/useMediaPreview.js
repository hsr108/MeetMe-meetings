import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { openUserMedia, stopStream } from "../meeting/media/mediaStreams.js";
import {
  isMediaCaptureSupported,
  getMediaErrorMessage,
  getMediaUnsupportedMessage,
} from "../meeting/media/mediaSupport.js";

const removeTracksOfKind = (stream, kind) => {
  stream.getTracks().forEach((track) => {
    if (track.kind !== kind) return;
    track.stop();
    stream.removeTrack(track);
  });
};

// Camera/mic preview for the pre-join lobby. Tracks are stopped, not muted, when toggled off.
export const useMediaPreview = () => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [mediaSupported] = useState(isMediaCaptureSupported);
  const [videoOn, setVideoOn] = useState(mediaSupported);
  const [audioOn, setAudioOn] = useState(mediaSupported);
  const [micTrack, setMicTrack] = useState(null);

  const showStream = (stream) => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  };

  const updateMicTrack = () => setMicTrack(streamRef.current?.getAudioTracks()[0] ?? null);

  const setDeviceOn = { video: setVideoOn, audio: setAudioOn };
  const reportErrors = (errors) =>
    Object.entries(errors).forEach(([kind, error]) => {
      setDeviceOn[kind](false);
      toast.error(getMediaErrorMessage(kind, error), { toastId: `media-${kind}`, autoClose: 8000 });
    });

  useEffect(() => {
    if (!mediaSupported) return undefined;
    let cancelled = false;
    openUserMedia({ video: true, audio: true }).then(({ stream, errors }) => {
      if (cancelled) return stopStream(stream);
      streamRef.current = stream ?? new MediaStream();
      showStream(stream);
      updateMicTrack();
      reportErrors(errors);
    });

    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
    // Only on mount: the helpers above just call state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaSupported]);

  const toggle = async (kind, isOn) => {
    // Ignored while the first request is still open.
    if (!mediaSupported || !streamRef.current) return;
    removeTracksOfKind(streamRef.current, kind);
    if (!isOn) {
      const { stream, errors } = await openUserMedia({ [kind]: true });
      if (!streamRef.current) return stopStream(stream); // left the lobby meanwhile
      stream?.getTracks().forEach((track) => streamRef.current.addTrack(track));
      if (stream) setDeviceOn[kind](true);
      reportErrors(errors);
    } else {
      setDeviceOn[kind](false);
    }
    if (kind === "video") showStream(isOn ? null : streamRef.current);
    else updateMicTrack();
  };

  const toggleVideo = () => toggle("video", videoOn);
  const toggleAudio = () => toggle("audio", audioOn);

  const stopPreview = useCallback(() => stopStream(streamRef.current), []);

  const mediaError = mediaSupported ? null : getMediaUnsupportedMessage();

  return {
    videoRef,
    videoOn,
    audioOn,
    micTrack,
    mediaError,
    toggleVideo,
    toggleAudio,
    stopPreview,
  };
};
