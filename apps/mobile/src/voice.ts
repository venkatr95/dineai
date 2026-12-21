import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionOptions,
  ExpoSpeechRecognitionResultEvent,
} from "expo-speech-recognition";

type SpeechSubscription = { remove: () => void };

type SpeechModule = {
  start: (options: ExpoSpeechRecognitionOptions) => void;
  stop: () => void;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  isRecognitionAvailable: () => boolean;
  supportsOnDeviceRecognition: () => boolean;
  getSupportedLocales: (options: { androidRecognitionServicePackage?: string }) => Promise<{ installedLocales: string[] }>;
  addListener(event: "result", listener: (event: ExpoSpeechRecognitionResultEvent) => void): SpeechSubscription;
  addListener(event: "error", listener: (event: ExpoSpeechRecognitionErrorEvent) => void): SpeechSubscription;
  addListener(event: "end", listener: () => void): SpeechSubscription;
};

type Rec = {
  lang: string;
  onresult: (event: { results: { 0?: { 0?: { transcript: string } } } }) => void;
  onerror: () => void;
  start: () => void;
};

function speechError(code: string): string {
  if (code === "not-allowed") return "Microphone access is off. You can type the request.";
  if (code === "no-speech" || code === "speech-timeout" || code === "aborted") return "No words came through. Try again or type it.";
  if (code === "language-not-supported") return "This phone cannot hear that language. Type the request.";
  return "Could not hear that. Try again or type it.";
}

async function loadNative(): Promise<SpeechModule | null> {
  try {
    const loaded = (await import("expo-speech-recognition")) as { ExpoSpeechRecognitionModule?: SpeechModule };
    const module = loaded.ExpoSpeechRecognitionModule;
    if (!module || typeof module.start !== "function") return null;
    return module;
  } catch {
    return null;
  }
}

function recognitionAvailable(native: SpeechModule): boolean {
  try {
    return native.isRecognitionAvailable();
  } catch {
    return false;
  }
}

async function prefersOnDevice(native: SpeechModule, lang: string): Promise<boolean> {
  try {
    if (!native.supportsOnDeviceRecognition()) return false;
    const supported = await native.getSupportedLocales({});
    const prefix = lang.slice(0, 2).toLowerCase();
    return supported.installedLocales.some((item) => {
      const value = item.toLowerCase();
      return value === lang.toLowerCase() || value.startsWith(`${prefix}-`);
    });
  } catch {
    return false;
  }
}

function listenOnce(native: SpeechModule, lang: string, onDevice: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    let transcript = "";
    let settled = false;
    const resultSub = native.addListener("result", (event) => {
      const text = event.results[0]?.transcript ?? "";
      if (text) transcript = text;
      if (event.isFinal && text.trim()) finish();
    });
    const errorSub = native.addListener("error", (event) => finish(event.error));
    const endSub = native.addListener("end", () => finish());
    const stopTimer = setTimeout(() => {
      try {
        native.stop();
      } catch {
        finish("no-speech");
      }
    }, 12000);
    const hardTimer = setTimeout(() => finish("no-speech"), 14000);

    function finish(code?: string) {
      if (settled) return;
      settled = true;
      clearTimeout(stopTimer);
      clearTimeout(hardTimer);
      resultSub.remove();
      errorSub.remove();
      endSub.remove();
      if (transcript.trim()) resolve(transcript.trim());
      else reject(new Error(code || "no-speech"));
    }

    try {
      native.start({
        lang,
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
        requiresOnDeviceRecognition: onDevice,
      });
    } catch {
      finish("start");
    }
  });
}

function captureWeb(onText: (text: string) => void, onError: (message: string) => void, lang: string) {
  const root = globalThis as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const Ctor = root.SpeechRecognition || root.webkitSpeechRecognition;
  if (!Ctor) {
    onError(SPEECH_PAGE);
    return;
  }
  const rec = new Ctor();
  rec.lang = lang;
  rec.onresult = (event) => {
    const text = event.results[0]?.[0]?.transcript ?? "";
    if (text.trim()) onText(text.trim());
    else onError(speechError("no-speech"));
  };
  rec.onerror = () => onError(speechError("unknown"));
  try {
    rec.start();
  } catch {
    onError("Speech capture did not start. Type the request.");
  }
}

/** Spoken request needs the in-app listening page. The phone recognizer and the browser recognizer are both missing. */
export const SPEECH_PAGE = "speech-page";

/** Uses the phone recognizer in a development build, then the browser recognizer, then the in-app page. */
export function captureSpeech(onText: (text: string) => void, onError: (message: string) => void, lang = "en-GB") {
  void (async () => {
    const native = await loadNative();
    if (!native || !recognitionAvailable(native)) {
      captureWeb(onText, onError, lang);
      return;
    }
    try {
      const permission = await native.requestPermissionsAsync();
      if (!permission.granted) {
        onError(speechError("not-allowed"));
        return;
      }
      const onDevice = await prefersOnDevice(native, lang);
      try {
        onText(await listenOnce(native, lang, onDevice));
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (onDevice && (code === "language-not-supported" || code === "service-not-allowed")) {
          try {
            onText(await listenOnce(native, lang, false));
            return;
          } catch (retry) {
            onError(speechError(retry instanceof Error ? retry.message : ""));
            return;
          }
        }
        onError(speechError(code));
      }
    } catch {
      captureWeb(onText, onError, lang);
    }
  })();
}
