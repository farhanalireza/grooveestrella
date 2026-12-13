import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, Square } from "lucide-react";

const subscribe = () => () => {};
const supportsSpeech = () => Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

export default function ReadAloud({ text }) {
  const supported = useSyncExternalStore(subscribe, supportsSpeech, () => false);
  const [playing, setPlaying] = useState(false);
  const current = useRef(null);

  useEffect(() => {
    return () => {
      if (current.current) window.speechSynthesis.cancel();
    };
  }, []);

  if (!supported) return null;

  function toggle() {
    const speech = window.speechSynthesis;
    speech.cancel();
    if (playing) {
      current.current = null;
      setPlaying(false);
      return;
    }
    const line = new SpeechSynthesisUtterance(text);
    current.current = line;
    line.lang = "en";
    line.rate = 0.96;
    line.onend = line.onerror = () => {
      if (current.current === line) {
        current.current = null;
        setPlaying(false);
      }
    };
    setPlaying(true);
    speech.speak(line);
  }

  return (
    <button type="button" onClick={toggle} className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-[var(--theme-accent)] py-2 cursor-pointer">
      {playing ? <Square size={14} /> : <Volume2 size={16} />}
      {playing ? "Stop reading" : "Read aloud"}
    </button>
  );
}
