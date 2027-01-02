import { useEffect, useRef, useState } from 'react';
import {
  Gift,
  Heart,
  MessageCircle,
  PauseCircle,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { getRaceDefinition } from '@/data/definitions/races';
import { useWorldStore } from '@/app/store/useWorldStore';

export function DialogueModalContent() {
  const [showGiftTray, setShowGiftTray] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const session = useWorldStore((s) => s.dialogueSession);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const getNpcDetail = useWorldStore((s) => s.getNpcDetail);
  const getNpcPlayerRelationship = useWorldStore((s) => s.getNpcPlayerRelationship);
  const getGrandMasterByNpcId = useWorldStore((s) => s.getGrandMasterByNpcId);
  const openModal = useWorldStore((s) => s.openModal);
  const chooseDialogueTopic = useWorldStore((s) => s.chooseDialogueTopic);
  const giveGiftInDialogue = useWorldStore((s) => s.giveGiftInDialogue);
  const openNpcProfile = useWorldStore((s) => s.openNpcProfile);
  const closeModal = useWorldStore((s) => s.closeModal);

  void populationRevision;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [session?.history.length]);

  if (session === null) {
    return null;
  }

  const npc = getNpcDetail(session.npcId);
  if (npc === undefined) {
    return null;
  }

  const raceDef = getRaceDefinition(npc.raceId);
  const rel = getNpcPlayerRelationship(npc.id);
  const grandMaster = getGrandMasterByNpcId(npc.id);
  const latest = session.latestTurn;

  // Curated 4-item gift sample tray (Loved, Liked, Neutral, Disliked) to test real taste & memory responses
  const sampleGifts = [
    { item: npc.tastes.lovedItems[0] ?? 'Wildflower Honey', hint: 'Loved' },
    { item: npc.tastes.likedItems[0] ?? 'Warm Honeyed Loaf', hint: 'Liked' },
    { item: 'Sun-Ripened Orchard Apple', hint: 'Everyday' },
    { item: npc.tastes.dislikedItems[0] ?? 'Soggy River Boot', hint: 'Disliked' },
  ].filter((entry, idx, arr) => arr.findIndex((x) => x.item === entry.item) === idx);

  return (
    <div className="flex flex-col gap-3.5" data-testid="dialogue-modal-content">
      {/* Speaker Identity & Auto-Pause Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-[#141020] p-3">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-400/45 bg-[#201933]"
          >
            <span
              className="h-3.5 w-5 rounded-t-sm"
              style={{ backgroundColor: npc.appearance.hairColor }}
            />
            <span
              className="h-3 w-4"
              style={{ backgroundColor: npc.appearance.skinTone }}
            />
            <span
              className="h-4 w-7 rounded-b-sm"
              style={{
                backgroundColor: npc.appearance.outfitPrimary,
                borderTop: `2px solid ${npc.appearance.outfitAccent}`,
              }}
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-amber-100" data-testid="dialogue-speaker-name">
                {npc.fullName}
              </span>
              {grandMaster !== undefined && (
                <span className="rounded bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  Grand Master · {grandMaster.disciplineName}
                </span>
              )}
              <span className="rounded bg-violet-950 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                {latest.voiceLabel}
              </span>
              <span className="rounded bg-rose-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200">
                <Heart className="mr-0.5 inline h-3 w-3 fill-rose-400 text-rose-400" aria-hidden="true" />
                {rel.heartTier}/10
              </span>
            </div>
            <p className="mt-0.5 text-xs text-amber-200/80">
              {raceDef.displayName} · {npc.settlementRoleTitle} · Mood:{' '}
              <span className="capitalize text-emerald-300">{npc.emotions.dominant}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-950/55 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
            data-testid="dialogue-auto-pause-badge"
          >
            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Time Paused
          </span>
          {grandMaster !== undefined && (
            <button
              type="button"
              onClick={() => openModal('magic_grimoire')}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/55 bg-emerald-950/65 px-3 py-1.5 text-xs font-bold text-emerald-100 transition hover:bg-emerald-900/70"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Apprenticeship</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openNpcProfile(npc.id)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/40 bg-[#1a1428] px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/20"
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Profile</span>
          </button>
        </div>
      </div>

      {/* Multi-Turn Conversation Transcript */}
      <div
        role="log"
        aria-live="polite"
        className="flex max-h-[34dvh] flex-col gap-2.5 overflow-y-auto rounded-xl border border-amber-800/45 bg-[#100c1a] p-3.5"
        data-testid="dialogue-transcript"
      >
        {session.history.map((turn, idx) => (
          <div
            key={`${turn.dialogueId}-${idx}`}
            className={`rounded-xl border p-3 ${
              idx === session.history.length - 1
                ? 'border-amber-400/55 bg-[#1b152c]'
                : 'border-amber-900/35 bg-[#141021]/80 opacity-85'
            }`}
          >
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                {turn.speakerName}
              </span>
              {turn.contextTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-amber-700/40 bg-[#110d1b] px-1.5 py-0.5 text-[10px] text-amber-200/80"
                >
                  {tag}
                </span>
              ))}
            </div>
            <p className="text-sm leading-relaxed text-amber-50" data-testid="dialogue-line">
              &ldquo;{turn.text}&rdquo;
            </p>
          </div>
        ))}
        <div ref={transcriptEndRef} />
      </div>

      {/* Optional Sample Gift Drawer */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-200 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Conversation Topics (Multi-Turn)
          </span>
          <button
            type="button"
            onClick={() => setShowGiftTray((v) => !v)}
            aria-expanded={showGiftTray}
            data-testid="toggle-gift-tray-btn"
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-950/45 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/50"
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showGiftTray ? 'Hide Gift Satchel' : 'Offer Gift'}</span>
          </button>
        </div>

        {showGiftTray && (
          <div
            className="grid grid-cols-2 gap-2 rounded-xl border border-rose-500/35 bg-[#191122] p-2.5 sm:grid-cols-4"
            data-testid="dialogue-gift-tray"
          >
            {sampleGifts.map((g) => (
              <button
                key={g.item}
                type="button"
                onClick={() => {
                  giveGiftInDialogue(g.item);
                  setShowGiftTray(false);
                }}
                className="flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-lg border border-rose-400/35 bg-[#231730] px-2.5 py-2 text-left transition hover:border-rose-300/70 hover:bg-rose-900/40"
              >
                <span className="text-xs font-semibold text-amber-100">{g.item}</span>
                <span className="text-[10px] text-rose-200/75">Taste test · {g.hint}</span>
              </button>
            ))}
          </div>
        )}

        {/* 6 Topic Tree Choices + Farewell */}
        {session.ended ? (
          <button
            type="button"
            onClick={closeModal}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/25 px-4 py-2.5 text-sm font-bold text-amber-100 transition hover:bg-amber-500/35"
          >
            Return to World (Resume Time)
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {latest.choices.map((choice) => (
              <button
                key={choice.topic}
                type="button"
                onClick={() => {
                  if (choice.topic === 'farewell') {
                    chooseDialogueTopic('farewell');
                  } else {
                    chooseDialogueTopic(choice.topic);
                  }
                }}
                data-testid={`dialogue-topic-${choice.topic}`}
                className={`flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition active:scale-[0.99] ${
                  choice.topic === 'farewell'
                    ? 'border-slate-500/45 bg-slate-900/60 text-slate-200 hover:bg-slate-800/70 sm:col-span-2'
                    : 'border-amber-500/40 bg-[#1a1429] text-amber-100 hover:border-amber-300/70 hover:bg-amber-500/15'
                }`}
              >
                <span className="text-xs font-bold">{choice.label}</span>
                <span className="text-[11px] text-amber-200/70">{choice.subtitle}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default DialogueModalContent;
