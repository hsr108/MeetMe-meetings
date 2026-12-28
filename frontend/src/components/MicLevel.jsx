import { useEffect, useRef } from "react";
import "../styles/micLevel.css";

// Small bar that moves with the microphone's real signal: if it stays flat while someone
// speaks, the phone or PC delivers no sound, so nobody else can hear anything either.
function MicLevel({ track }) {
  const barRef = useRef(null);

  useEffect(() => {
    if (!track) return undefined;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    context.resume();
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
      // Square root, so normal speech already fills a good part of the bar.
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, Math.sqrt(peak))})`;
    }, 100);
    return () => {
      clearInterval(timer);
      context.close();
    };
  }, [track]);

  if (!track) return null;
  return (
    <span className="mic-level" title="Microphone level">
      <span ref={barRef} />
    </span>
  );
}

export default MicLevel;
