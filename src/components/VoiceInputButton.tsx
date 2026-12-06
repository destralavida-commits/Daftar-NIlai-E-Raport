import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

// Ensure only one field listens at a time across the page
let stopCurrentlyActiveRecognition: (() => void) | null = null;

interface VoiceInputButtonProps {
  currentValue: string;
  onTranscriptChange: (nextValue: string) => void;
  onError?: (message: string) => void;
  label?: string;
  disabled?: boolean;
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  currentValue,
  onTranscriptChange,
  onError,
  label = 'Isi dengan suara',
  disabled = false,
}) => {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseValueRef = useRef('');
  const latestOnChangeRef = useRef(onTranscriptChange);
  const latestOnErrorRef = useRef(onError);

  latestOnChangeRef.current = onTranscriptChange;
  latestOnErrorRef.current = onError;

  const stopListening = () => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore already stopped
      }
      recognitionRef.current = null;
    }
    if (stopCurrentlyActiveRecognition === stopListening) {
      stopCurrentlyActiveRecognition = null;
    }
    setListening(false);
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      if (stopCurrentlyActiveRecognition === stopListening) {
        stopCurrentlyActiveRecognition = null;
      }
    };
  }, []);

  const handleToggle = () => {
    if (disabled) return;

    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      latestOnErrorRef.current?.(
        'Voice typing tidak didukung di browser ini. Gunakan Google Chrome atau Microsoft Edge terbaru.'
      );
      return;
    }

    if (stopCurrentlyActiveRecognition && stopCurrentlyActiveRecognition !== stopListening) {
      stopCurrentlyActiveRecognition();
    }

    const recognition = new Ctor();
    recognition.lang = 'id-ID';
    recognition.continuous = true;
    recognition.interimResults = true;

    baseValueRef.current = currentValue.trim();
    let finalAccumulated = '';

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let rebuiltFinal = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          rebuiltFinal += (rebuiltFinal ? ' ' : '') + text.trim();
        } else {
          interim += (interim ? ' ' : '') + text.trim();
        }
      }
      finalAccumulated = rebuiltFinal;
      const spoken = [finalAccumulated, interim].filter(Boolean).join(' ').trim();
      const combined = [baseValueRef.current, spoken].filter(Boolean).join(' ').trim();
      latestOnChangeRef.current(combined);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'aborted') return;
      let message = 'Gagal menangkap suara. Silakan coba lagi.';
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        message =
          'Izin mikrofon ditolak. Aktifkan akses mikrofon pada pengaturan browser untuk menggunakan voice typing.';
      } else if (event.error === 'no-speech') {
        message = 'Tidak ada suara terdeteksi. Dekatkan mikrofon lalu coba ucapkan kembali.';
      } else if (event.error === 'audio-capture') {
        message = 'Mikrofon tidak ditemukan pada perangkat Anda.';
      }
      latestOnErrorRef.current?.(message);
      stopListening();
    };

    recognition.onend = () => {
      if (stopCurrentlyActiveRecognition === stopListening) {
        stopCurrentlyActiveRecognition = null;
      }
      recognitionRef.current = null;
      setListening(false);
    };

    try {
      recognitionRef.current = recognition;
      stopCurrentlyActiveRecognition = stopListening;
      setListening(true);
      latestOnErrorRef.current?.('');
      recognition.start();
    } catch {
      stopListening();
      latestOnErrorRef.current?.('Tidak dapat memulai mikrofon saat ini.');
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={disabled}
      title={listening ? 'Hentikan rekam suara' : `${label} (Bahasa Indonesia)`}
      aria-label={listening ? `Hentikan ${label}` : label}
      aria-pressed={listening}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors shrink-0 ${
        listening
          ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-emerald-700'
      } disabled:opacity-40`}
    >
      {listening ? (
        <>
          <Square className="h-3.5 w-3.5 fill-current" />
          <span className="hidden sm:inline whitespace-nowrap">Stop</span>
        </>
      ) : (
        <Mic className="h-4 w-4" />
      )}
    </button>
  );
};
