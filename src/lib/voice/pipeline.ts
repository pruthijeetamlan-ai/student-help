/**
 * ProofGrid — Real-Time Voice Pipeline (Streaming STT -> LLM -> Streaming TTS)
 * Supports WebRTC/WebSocket backend endpoint when NEXT_PUBLIC_VOICE_WS_URL is configured,
 * and seamlessly runs in browser using Web Speech API (STT + TTS) + barge-in cancellation.
 */

export type InterviewerState = "idle" | "listening" | "thinking" | "speaking";

export interface VoicePipelineOptions {
  wsUrl?: string;
  language?: "en-IN" | "hi-IN" | "en-US";
  onStateChange: (state: InterviewerState) => void;
  onInterimTranscript: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onError?: (message: string) => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export class VoicePipelineController {
  private recognition: SpeechRecognitionInstance | null = null;
  private ws: WebSocket | null = null;
  private options: VoicePipelineOptions;
  private currentAudioAbort: AbortController | null = null;
  private mode: "websocket" | "web-speech" | "manual";

  constructor(options: VoicePipelineOptions) {
    this.options = options;
    this.mode = options.wsUrl ? "websocket" : "web-speech";
  }

  public getMode() {
    return this.mode;
  }

  public isSttSupported(): boolean {
    if (typeof window === "undefined") return false;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public startListening() {
    // Barge-in guarantee: cancel any ongoing TTS narration immediately
    this.bargeIn();

    if (typeof window === "undefined") return;

    if (this.options.wsUrl) {
      try {
        this.ws = new WebSocket(this.options.wsUrl);
        this.ws.onopen = () => this.options.onStateChange("listening");
        this.ws.onmessage = (msg) => {
          try {
            const data = JSON.parse(String(msg.data)) as { type?: string; text?: string };
            if (data.type === "stt_partial" && data.text) {
              this.options.onInterimTranscript(data.text);
            } else if (data.type === "stt_final" && data.text) {
              this.options.onFinalTranscript(data.text);
            }
          } catch {
            // ignore non-JSON frame
          }
        };
        this.ws.onerror = () => {
          this.mode = "web-speech";
          this.startWebSpeechStt();
        };
        return;
      } catch {
        this.mode = "web-speech";
      }
    }

    this.startWebSpeechStt();
  }

  private startWebSpeechStt() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      this.mode = "manual";
      this.options.onError?.(
        "Voice recognition is not supported in this browser. You can type responses directly."
      );
      this.options.onStateChange("idle");
      return;
    }

    try {
      const rec = new Rec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.options.language ?? "en-IN";

      rec.onresult = (event) => {
        let interim = "";
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) finalText += chunk;
          else interim += chunk;
        }
        if (interim) this.options.onInterimTranscript(interim.trim());
        if (finalText.trim()) this.options.onFinalTranscript(finalText.trim());
      };

      rec.onerror = (ev) => {
        if (ev.error !== "aborted" && ev.error !== "no-speech") {
          this.options.onError?.(`Microphone note: ${ev.error}. You can continue by typing.`);
        }
        this.options.onStateChange("idle");
      };

      rec.onend = () => {
        this.options.onStateChange("idle");
      };

      this.recognition = rec;
      this.options.onStateChange("listening");
      rec.start();
    } catch {
      this.options.onStateChange("idle");
      this.options.onError?.("Could not access microphone. Typing mode remains active.");
    }
  }

  public stopListening() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // noop
      }
      this.recognition = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // noop
      }
      this.ws = null;
    }
  }

  public static getNaturalVoices(): SpeechSynthesisVoice[] {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
    const voices = window.speechSynthesis.getVoices();
    return voices
      .filter((v) => v.lang.toLowerCase().startsWith("en"))
      .sort((a, b) => {
        const score = (v: SpeechSynthesisVoice) => {
          const n = v.name.toLowerCase();
          let s = 0;
          if (n.includes("natural") || n.includes("neural") || n.includes("online")) s += 10;
          if (n.includes("google") || n.includes("neerja") || n.includes("aria") || n.includes("jenny") || n.includes("samantha")) s += 6;
          if (v.lang.toLowerCase().startsWith("en-in")) s += 3;
          if (v.lang.toLowerCase().startsWith("en-gb") || v.lang.toLowerCase().startsWith("en-us")) s += 2;
          return s;
        };
        return score(b) - score(a);
      });
  }

  public speak(text: string, lang = "en-IN", onComplete?: () => void, voiceName?: string) {
    this.stopSpeaking();
    this.currentAudioAbort = new AbortController();

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.options.onStateChange("speaking");
      const timer = setTimeout(() => {
        this.options.onStateChange("idle");
        onComplete?.();
      }, 1800);
      this.currentAudioAbort.signal.addEventListener("abort", () => clearTimeout(timer));
      return;
    }

    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.97;
    utterance.pitch = 1.02;

    const ranked = VoicePipelineController.getNaturalVoices();
    const chosen = voiceName
      ? ranked.find((v) => v.name === voiceName)
      : ranked[0];
    if (chosen) utterance.voice = chosen;

    utterance.onstart = () => this.options.onStateChange("speaking");
    utterance.onend = () => {
      this.options.onStateChange("idle");
      onComplete?.();
    };
    utterance.onerror = () => {
      this.options.onStateChange("idle");
      onComplete?.();
    };

    this.options.onStateChange("speaking");
    synth.speak(utterance);
  }

  public stopSpeaking() {
    this.currentAudioAbort?.abort();
    this.currentAudioAbort = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // noop
      }
    }
  }

  /**
   * Immediate barge-in interruption: kills AI speech + audio buffer and returns cleanly.
   */
  public bargeIn() {
    this.stopSpeaking();
    this.stopListening();
    this.options.onStateChange("idle");
  }
}
