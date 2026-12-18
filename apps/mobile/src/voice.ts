type Rec = {
  lang: string;
  onresult: (event: { results: { 0?: { 0?: { transcript: string } } } }) => void;
  onerror: () => void;
  start: () => void;
};

/** Uses the device speech recognizer when the runtime provides one. */
export function captureSpeech(onText: (text: string) => void, onError: (message: string) => void) {
  const root = globalThis as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const Ctor = root.SpeechRecognition || root.webkitSpeechRecognition;
  if (!Ctor) {
    onError("This build has no on-device speech recognizer. Type the request. The web app can listen in the browser.");
    return;
  }
  const rec = new Ctor();
  rec.lang = "en-GB";
  rec.onresult = (event) => {
    const text = event.results[0]?.[0]?.transcript ?? "";
    if (text.trim()) onText(text.trim());
    else onError("No words came through. Try again.");
  };
  rec.onerror = () => onError("Could not hear that. Try again or type it.");
  try {
    rec.start();
  } catch {
    onError("Speech capture did not start. Type the request.");
  }
}
