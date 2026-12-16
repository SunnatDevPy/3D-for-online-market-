import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { OnlineClient } from '../online/OnlineClient';
import { Icon } from './Icon';
import { Key } from './Key';

const QUICK_REACTIONS = ['👋 Salom!', '🔥 Zo\'r!', '💨 Drift!', '🏁 Poyga?', '🛒 Kassaga', '😂'];

/** Ultra-compact quick emoji & short chat bar + subtle auto-fading live chat feed. */
export const QuickChat: React.FC<{
  online: OnlineClient;
  open: boolean;
  onToggle: () => void;
}> = ({ online, open, onToggle }) => {
  const { feed } = useSyncExternalStore(online.subscribe, () => online.state);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  const send = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    online.sendChat(clean);
    setDraft('');
    onToggle();
  };

  return (
    <>
      <button
        type="button"
        className="hud-chip chat-chip-btn"
        id="chat-toggle-btn"
        aria-expanded={open}
        aria-label="Tezkor chat va emoji (C)"
        title="Tezkor chat / emoji (C)"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <Icon name="chat" size={17} />
        <Key>C</Key>
      </button>

      {feed.length > 0 && (
        <div className="chat-feed" aria-live="polite">
          {feed.slice(-3).map((item) => (
            <div key={item.id} className={`chat-feed-line${item.self ? ' is-self' : ''}`}>
              <b>{item.sender}:</b> <span>{item.text}</span>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="quick-chat-bar" id="quick-chat-bar" onClick={(e) => e.stopPropagation()}>
          <div className="quick-chat-emojis">
            {QUICK_REACTIONS.map((rx) => (
              <button key={rx} type="button" className="quick-emoji-btn" onClick={() => send(rx)}>
                {rx}
              </button>
            ))}
          </div>
          <form
            className="quick-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <input
              ref={inputRef}
              id="quick-chat-input"
              type="text"
              maxLength={36}
              placeholder="Qisqa xabar yozing..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') onToggle();
              }}
            />
            <button type="submit" className="quick-chat-send" disabled={!draft.trim()}>
              Yuborish
            </button>
          </form>
        </div>
      )}
    </>
  );
};
