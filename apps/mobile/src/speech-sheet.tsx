import { Modal, Pressable, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { useTheme } from "./theme";

function listeningPage(lang: string): string {
  const safe = lang.replace(/[^a-zA-Z-]/g, "") || "en-GB";
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family: sans-serif; padding: 24px; background: #FFF9F4; color: #321B35;">
<p id="status">Listening…</p>
<script>
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
function send(payload) { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); }
if (!Rec) send({ error: "unsupported" });
else {
  const rec = new Rec();
  rec.lang = ${JSON.stringify(safe)};
  rec.onresult = (event) => {
    const text = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : "";
    if (text && text.trim()) send({ text: text.trim() });
    else send({ error: "empty" });
  };
  rec.onerror = () => send({ error: "hear" });
  try { rec.start(); } catch (error) { send({ error: "hear" }); }
}
</script>
</body></html>`;
}

/** Listens in a page when the phone has no native recognizer. */
export function SpeechSheet({
  lang,
  onText,
  onClose,
}: {
  lang: string;
  onText: (text: string) => void;
  onClose: (message?: string) => void;
}) {
  const { styles } = useTheme();
  return (
    <Modal animationType="slide" onRequestClose={() => onClose()} visible>
      <View style={[styles.screen, { padding: 16, gap: 12 }]}>
        <Pressable onPress={() => onClose()}>
          <Text style={styles.link}>Close</Text>
        </Pressable>
        <Text style={styles.h1}>Speak</Text>
        <Text style={styles.note}>Say the night you want. This page uses the microphone in the app.</Text>
        <WebView
          originWhitelist={["*"]}
          source={{ html: listeningPage(lang), baseUrl: "https://app.dineai.local" }}
          mediaCapturePermissionGrantType="grant"
          onMessage={(event) => {
            let payload: { text?: string; error?: string } = {};
            try {
              payload = JSON.parse(event.nativeEvent.data) as { text?: string; error?: string };
            } catch {
              onClose("Could not hear that. Try again or type it.");
              return;
            }
            if (payload.text?.trim()) onText(payload.text.trim());
            else if (payload.error === "unsupported") onClose("This install has no speech recognizer. Type the request.");
            else onClose("No words came through. Try again or type it.");
          }}
          onError={() => onClose("This install has no speech recognizer. Type the request.")}
          style={{ flex: 1, backgroundColor: "transparent" }}
        />
      </View>
    </Modal>
  );
}
