import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Phone,
  PhoneOff,
  Send,
  Square,
  X,
} from 'lucide-react';
import { ChatAttachment, ChatMessage, Sklad2Counterparty } from '../types';
import { buildTelegramShareUrl, buildWhatsAppUrl, formatDateTimeFull } from '../utils/qrAndSync';

interface Sklad2ChatsProps {
  counterparties: Sklad2Counterparty[];
  messages: ChatMessage[];
  onSendMessage: (
    counterpartyId: string,
    text: string,
    attachment?: string,
    media?: ChatAttachment
  ) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const TEMPLATES = [
  'Здравствуйте! Подскажите актуальное наличие и цену на сегодня.',
  'Отгрузили заказ, документ подготовлен. Можно забирать со склада.',
  'Напоминаем об оплате по накладной. Спасибо!',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

async function compressImageFile(file: File): Promise<{
  dataUrl: string;
  sizeText: string;
  originalSizeText: string;
}> {
  const originalSizeText = formatBytes(file.size);
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read error'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('img load error'));
    el.src = rawUrl;
  });

  const MAX_DIM = 640;
  let targetW = img.width;
  let targetH = img.height;
  if (targetW > MAX_DIM || targetH > MAX_DIM) {
    if (targetW >= targetH) {
      targetH = Math.round((targetH * MAX_DIM) / targetW);
      targetW = MAX_DIM;
    } else {
      targetW = Math.round((targetW * MAX_DIM) / targetH);
      targetH = MAX_DIM;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: rawUrl, sizeText: originalSizeText, originalSizeText };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let compressed = canvas.toDataURL('image/jpeg', 0.55);
  let byteApprox = Math.round((compressed.length * 3) / 4);
  if (byteApprox > 95 * 1024) {
    compressed = canvas.toDataURL('image/jpeg', 0.42);
    byteApprox = Math.round((compressed.length * 3) / 4);
  }

  return {
    dataUrl: compressed,
    sizeText: formatBytes(byteApprox),
    originalSizeText,
  };
}

export function Sklad2Chats({
  counterparties,
  messages,
  onSendMessage,
  onNotify,
}: Sklad2ChatsProps) {
  const [selectedId, setSelectedId] = useState(counterparties[0]?.id || '');
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [pendingMedia, setPendingMedia] = useState<ChatAttachment | undefined>(undefined);
  const [compressing, setCompressing] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  // WebRTC Audio Call state
  const [callActive, setCallActive] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callStatus, setCallStatus] = useState('Соединение...');
  const [micMuted, setMicMuted] = useState(false);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const signalChannelRef = useRef<BroadcastChannel | null>(null);
  const callTimerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  const activePartner = useMemo(
    () => counterparties.find((c) => c.id === selectedId) || counterparties[0],
    [counterparties, selectedId]
  );

  const threadMessages = useMemo(
    () => messages.filter((m) => m.counterpartyId === activePartner?.id),
    [messages, activePartner]
  );

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  useEffect(() => {
    return () => {
      endCall();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    };
  }, []);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type.startsWith('image/')) {
      setCompressing(true);
      try {
        const res = await compressImageFile(file);
        setPendingMedia({
          kind: 'image',
          name: file.name,
          sizeText: res.sizeText,
          originalSizeText: res.originalSizeText,
          dataUrl: res.dataUrl,
        });
        onNotify('success', `Фото сжато: ${res.originalSizeText} → ${res.sizeText}`);
      } catch {
        onNotify('error', 'Не удалось сжать изображение');
      } finally {
        setCompressing(false);
      }
      return;
    }

    if (file.size > 2.5 * 1024 * 1024) {
      onNotify('error', 'Файл больше 2.5 МБ. Для быстрого обмена выберите файл поменьше.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPendingMedia({
        kind: 'file',
        name: file.name,
        sizeText: formatBytes(file.size),
        dataUrl: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  const toggleVoiceRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        onNotify('error', 'Запись голоса недоступна в текущем браузере');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      recChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          if (activePartner) {
            onSendMessage(activePartner.id, `Голосовое сообщение (${recSeconds} сек)`, undefined, {
              kind: 'audio',
              name: `voice_${recSeconds}s.webm`,
              sizeText: formatBytes(blob.size),
              dataUrl: String(reader.result || ''),
            });
          }
        };
        reader.readAsDataURL(blob);
        setRecSeconds(0);
      };
      recorderRef.current = mr;
      mr.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onNotify('error', 'Разрешите доступ к микрофону для записи голосового сообщения');
    }
  };

  const endCall = () => {
    if (callTimerRef.current) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (signalChannelRef.current) {
      signalChannelRef.current.postMessage({ type: 'HANGUP' });
      signalChannelRef.current.close();
      signalChannelRef.current = null;
    }
    setCallActive(false);
    setCallSeconds(0);
  };

  const startAudioCall = async () => {
    if (!activePartner) return;
    setCallActive(true);
    setCallSeconds(0);
    setMicMuted(false);
    setCallStatus(`Аудиовызов: ${activePartner.name}...`);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;

      if (typeof RTCPeerConnection !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
        const pc = new RTCPeerConnection();
        peerRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (ev) => {
          if (remoteAudioRef.current && ev.streams[0]) {
            remoteAudioRef.current.srcObject = ev.streams[0];
          }
          setCallStatus('Собеседник на линии (WebRTC)');
        };

        const ch = new BroadcastChannel(`atlassklad_call_${activePartner.id}`);
        signalChannelRef.current = ch;

        pc.onicecandidate = (ev) => {
          if (ev.candidate) ch.postMessage({ type: 'ICE', candidate: ev.candidate.toJSON() });
        };

        ch.onmessage = async (ev) => {
          const msg = ev.data;
          if (!msg || !peerRef.current) return;
          if (msg.type === 'ANSWER') {
            await peerRef.current.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            setCallStatus('Соединение установлено');
          } else if (msg.type === 'ICE') {
            await peerRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else if (msg.type === 'HANGUP') {
            endCall();
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ch.postMessage({ type: 'OFFER', sdp: offer });
      }

      setCallStatus('Аудиозвонок активен');
      callTimerRef.current = window.setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setCallStatus('Локальный тест звонка (микрофон недоступен в этом окне)');
      callTimerRef.current = window.setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
    }
  };

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartner || (!draft.trim() && !pendingMedia)) return;
    onSendMessage(activePartner.id, draft, undefined, pendingMedia);
    setDraft('');
    setPendingMedia(undefined);
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
      {/* Partner List (hidden on mobile when thread is open) */}
      <div
        className={`md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto ${
          mobileThreadOpen ? 'hidden md:block' : 'block'
        }`}
      >
        <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold text-slate-500">
          Контакты и диалоги ({counterparties.length})
        </div>
        {counterparties.map((cp) => {
          const isSelected = cp.id === activePartner?.id;
          const cpMsgs = messages.filter((m) => m.counterpartyId === cp.id);
          const lastMsg = cpMsgs[cpMsgs.length - 1];
          return (
            <button
              key={cp.id}
              type="button"
              onClick={() => {
                setSelectedId(cp.id);
                setMobileThreadOpen(true);
              }}
              className={`w-full text-left p-4 transition-colors min-h-[68px] ${
                isSelected
                  ? 'bg-blue-50/70 dark:bg-blue-950/40'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {cp.name}
                </span>
                {cpMsgs.length > 0 && (
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {cpMsgs.length}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {lastMsg
                  ? lastMsg.text
                  : cp.role === 'seller'
                    ? 'Поставщик'
                    : cp.role === 'buyer'
                      ? 'Покупатель'
                      : 'Поставщик / Покупатель'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Chat Thread */}
      <div
        className={`md:col-span-8 flex flex-col justify-between min-h-[560px] ${
          mobileThreadOpen ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activePartner ? (
          <>
            {/* Header with Audio / Video Call + External Messenger Links */}
            <div className="px-3 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileThreadOpen(false)}
                  className="md:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 min-w-[44px] min-h-[44px] flex items-center justify-center"
                  aria-label="Назад к списку"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activePartner.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">
                    {activePartner.phone}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={startAudioCall}
                  title="Аудиозвонок"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
                >
                  <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline">Аудиозвонок</span>
                </button>
                <a
                  href={buildTelegramShareUrl(draft || 'Здравствуйте!', activePartner.telegram)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] inline-flex items-center"
                >
                  TG
                </a>
                <a
                  href={buildWhatsAppUrl(draft || 'Здравствуйте!', activePartner.whatsapp || activePartner.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] inline-flex items-center"
                >
                  WA
                </a>
              </div>
            </div>

            {/* Channel Clarity Note */}
            <div className="px-3 sm:px-5 py-1.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              Переписка в окне сохраняется локально на устройстве. Для отправки реальному человеку на другой телефон используйте кнопки <strong>TG</strong> или <strong>WA</strong> справа вверху.
            </div>

            {/* Message Feed */}
            <div className="flex-1 p-3 sm:p-5 space-y-3 overflow-y-auto max-h-[400px] bg-slate-50/50 dark:bg-slate-950/40">
              {threadMessages.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400 space-y-2">
                  <MessageSquare className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                  <p>Сообщений пока нет. Отправьте текст, сжатое фото, файл или голосовое.</p>
                </div>
              ) : (
                threadMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col max-w-[88%] sm:max-w-[78%] ${
                      m.sender === 'me' ? 'ml-auto items-end' : 'mr-auto items-start'
                    }`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-xl text-sm space-y-2 ${
                        m.sender === 'me'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.media?.kind === 'image' && m.media.dataUrl && (
                        <div className="space-y-1">
                          <img
                            src={m.media.dataUrl}
                            alt={m.media.name}
                            onClick={() => setZoomImageUrl(m.media?.dataUrl || null)}
                            className="max-h-52 rounded-lg object-cover cursor-pointer"
                          />
                          <div className="text-[10px] font-mono opacity-85">
                            {m.media.originalSizeText
                              ? `Сжато: ${m.media.originalSizeText} → ${m.media.sizeText}`
                              : m.media.sizeText}
                          </div>
                        </div>
                      )}

                      {m.media?.kind === 'audio' && m.media.dataUrl && (
                        <audio controls src={m.media.dataUrl} className="max-w-full h-9" />
                      )}

                      {(m.media?.kind === 'file' || m.media?.kind === 'doc') && (
                        <a
                          href={m.media.dataUrl || '#'}
                          download={m.media.name}
                          className={`flex items-center gap-2 p-2 rounded-lg text-xs ${
                            m.sender === 'me'
                              ? 'bg-white/15 hover:bg-white/20 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <FileText className="w-4 h-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{m.media.name}</div>
                            <div className="font-mono text-[10px] opacity-80">{m.media.sizeText}</div>
                          </div>
                          <Download className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      )}

                      {m.text && <p className="break-words">{m.text}</p>}

                      {m.attachment && (
                        <div className="mt-1.5 pt-1.5 border-t border-white/20 text-[11px] font-mono opacity-90">
                          {m.attachment}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 mt-1">
                      {formatDateTimeFull(m.timestamp)}
                    </span>
                  </div>
                ))
              )}
              <div ref={endOfMessagesRef} />
            </div>

            {/* Composer */}
            <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setDraft(tpl)}
                    className="px-2.5 py-1 text-[11px] rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 truncate max-w-full"
                  >
                    {tpl}
                  </button>
                ))}
              </div>

              {pendingMedia && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {pendingMedia.kind === 'image' && pendingMedia.dataUrl ? (
                      <img
                        src={pendingMedia.dataUrl}
                        alt=""
                        className="w-8 h-8 rounded object-cover shrink-0"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium truncate">{pendingMedia.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {pendingMedia.originalSizeText
                          ? `Сжато: ${pendingMedia.originalSizeText} → ${pendingMedia.sizeText}`
                          : pendingMedia.sizeText}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingMedia(undefined)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleFilePick}
                className="hidden"
              />
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFilePick}
                className="hidden"
              />

              <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={compressing}
                  title="Фото (легкое сжатие до 640px, ~30–70 КБ)"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Прикрепить любой файл"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceRecord}
                  title={recording ? 'Остановить запись' : 'Голосовое сообщение'}
                  className={`p-2.5 rounded-lg border min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 ${
                    recording
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    recording
                      ? `Запись голоса: ${formatTimer(recSeconds)}...`
                      : compressing
                        ? 'Сжатие фото...'
                        : 'Сообщение...'
                  }
                  className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[44px]"
                />

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[44px] shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Отправить</span>
                </button>
              </form>
            </div>
          </>
        ) : null}
      </div>

      {/* Image Zoom Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <img
            src={zoomImageUrl}
            alt="Просмотр фото"
            className="max-w-full max-h-[88vh] rounded-xl shadow-2xl"
          />
        </div>
      )}

      {/* WebRTC Audio Call Overlay */}
      {callActive && activePartner && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl text-white">
            <div className="p-5 text-center space-y-1 border-b border-slate-800">
              <div className="text-xs font-mono text-emerald-400">
                Аудиозвонок · {formatTimer(callSeconds)}
              </div>
              <div className="text-base font-semibold">{activePartner.name}</div>
              <div className="text-xs text-slate-400">{callStatus}</div>
            </div>

            <div className="py-10 bg-slate-950 flex flex-col items-center justify-center text-slate-400 gap-3">
              <audio ref={remoteAudioRef} autoPlay className="hidden" />
              <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center text-2xl font-bold text-white border border-slate-700">
                {activePartner.name.slice(0, 1).toUpperCase()}
              </div>
              <span className="text-xs font-mono">{activePartner.phone}</span>
            </div>

            <div className="p-5 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={toggleMic}
                className={`p-3.5 rounded-full min-w-[52px] min-h-[52px] flex items-center justify-center ${
                  micMuted ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={micMuted ? 'Включить микрофон' : 'Выключить микрофон'}
              >
                {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={endCall}
                className="p-3.5 rounded-full bg-red-600 hover:bg-red-700 text-white min-w-[56px] min-h-[52px] flex items-center justify-center"
                title="Завершить звонок"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
