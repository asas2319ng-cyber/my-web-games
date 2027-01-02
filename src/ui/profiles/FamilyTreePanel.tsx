import { useState } from 'react';
import {
  BookOpen,
  Building2,
  Coins,
  Crown,
  Flame,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  ScrollText,
  Shield,
  Sparkles,
  Trees,
  Users,
} from 'lucide-react';
import { NpcId } from '@/core';
import { getRaceDefinition } from '@/data/definitions/races';
import {
  BLOODLINE_TRAIT_LABELS,
  FamilyTreeMemberView,
  PLAYER_PROPOSAL_THRESHOLDS,
  isMarriageableLifeStage,
} from '@/simulation';
import { useWorldStore } from '@/app/store/useWorldStore';

export interface FamilyTreePanelProps {
  readonly npcId: NpcId;
}

function formatYearLabel(year: number): string {
  return year >= 1 ? `Year ${year}` : `${Math.abs(year) + 1} yrs before Era`;
}

function MemberPedigreeCard(props: {
  readonly memberView: FamilyTreeMemberView;
  readonly isSubject: boolean;
  readonly isHeadOfHouse: boolean;
  readonly onSelectNpc: (id: NpcId) => void;
}) {
  const { memberView, isSubject, isHeadOfHouse, onSelectNpc } = props;
  const { record } = memberView;
  const raceDef = getRaceDefinition(record.raceId);
  const isAlive = record.status === 'alive';
  const attrs = record.inheritedTraits.attributes;

  return (
    <article
      data-testid={`family-member-card-${record.npcId}`}
      className={`flex flex-col gap-2 rounded-xl border p-3 text-xs transition ${
        isSubject
          ? 'border-amber-400/80 bg-[#1e1730] shadow-md shadow-amber-950/30'
          : isAlive
            ? 'border-amber-900/45 bg-[#161224]'
            : 'border-slate-700/60 bg-[#12111b]/85 opacity-85'
      }`}
    >
      {/* Top Row: Portrait Swatch + Identity + Relation Badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            aria-hidden="true"
            className={`relative flex h-10 w-10 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border ${
              isAlive
                ? 'border-amber-500/40 bg-[#211a33]'
                : 'border-slate-600/50 bg-slate-900 grayscale'
            }`}
          >
            <span
              className="h-3 w-4.5 rounded-t-xs"
              style={{ backgroundColor: record.appearance.hairColor }}
            />
            <span
              className="h-2.5 w-3.5"
              style={{ backgroundColor: record.appearance.skinTone }}
            />
            <span
              className="h-3.5 w-6 rounded-b-xs"
              style={{
                backgroundColor: record.appearance.outfitPrimary,
                borderTop: `1.5px solid ${record.appearance.outfitAccent}`,
              }}
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1">
              <span className="truncate font-bold text-amber-100">{record.fullName}</span>
              {isHeadOfHouse && (
                <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/55 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                  Head
                </span>
              )}
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  isAlive
                    ? 'bg-emerald-950/80 text-emerald-200'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {isAlive
                  ? `Living · ${record.ageYears}y (${record.lifeStage})`
                  : `† Passed Y${record.deathYear ?? '?'} (Age ${record.ageYears})`}
              </span>
            </div>

            <div className="mt-0.5 text-[11px] text-amber-200/80">
              {raceDef.displayName} · <strong className="text-amber-100">{memberView.occupationDisplayName}</strong> · Tier {record.socialClass}
            </div>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
            memberView.relationToSubject === 'Self'
              ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
              : memberView.relationToSubject === 'Spouse'
                ? 'border-rose-400/55 bg-rose-950/70 text-rose-200'
                : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
          }`}
        >
          {memberView.relationToSubject}
        </span>
      </div>

      {/* Kinship Links (Parents / Spouse / Home) */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-amber-900/35 pt-1.5 text-[10px] text-amber-200/75">
        {memberView.parentNames.length > 0 && (
          <span>Parents: {memberView.parentNames.join(' & ')}</span>
        )}
        {memberView.spouseName !== null && (
          <span className="text-rose-200">Spouse: {memberView.spouseName}</span>
        )}
        <span>
          Home: {memberView.homeLocationName} ({memberView.homeSettlementName})
        </span>
      </div>

      {/* Inherited Attributes & Arcane Affinity */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="rounded bg-[#1f1932] px-1.5 py-0.5 font-mono text-amber-100/90">
          STR {attrs.strength} · DEX {attrs.dexterity} · INT {attrs.intelligence} · VIT {attrs.vitality} · CHA {attrs.charisma} · CRF {attrs.craftsmanship}
        </span>
        <span className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-950/55 px-1.5 py-0.5 font-semibold text-violet-200">
          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
          Magic {record.inheritedTraits.magicAffinity.score} ({record.inheritedTraits.magicAffinity.primarySchool})
        </span>
      </div>

      {/* Bloodline Traits */}
      {record.inheritedTraits.bloodlineTraits.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {record.inheritedTraits.bloodlineTraits.map((trait) => (
            <span
              key={trait}
              className="rounded border border-fuchsia-400/45 bg-fuchsia-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-200"
              title={BLOODLINE_TRAIT_LABELS[trait].effect}
            >
              {BLOODLINE_TRAIT_LABELS[trait].title}
            </span>
          ))}
        </div>
      )}

      {/* Education / Apprenticeship Status (for Infant / Child / Youth) */}
      {isAlive && !record.education.graduated && (
        <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/35 px-2 py-1.5 text-[10px] text-cyan-100">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-semibold">
              <GraduationCap className="h-3 w-3 text-cyan-300" aria-hidden="true" />
              {record.education.curriculum.replace(/_/g, ' ')}
            </span>
            <span className="font-mono text-cyan-200">
              {Math.round(record.education.progress01 * 100)}% ({record.education.lessonsCompleted} lessons)
            </span>
          </div>
          {record.education.mentorName !== null && (
            <div className="mt-0.5 text-cyan-200/80">
              Mentor: {record.education.mentorName}
            </div>
          )}
        </div>
      )}

      {/* Inheritance Record */}
      {record.inheritedEstateSummary !== undefined && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-950/35 px-2 py-1 text-[10px] text-amber-200">
          {record.inheritedEstateSummary}
        </div>
      )}

      {/* Click to Inspect Living Kin */}
      {isAlive && !isSubject && (
        <button
          type="button"
          onClick={() => onSelectNpc(record.npcId)}
          className="mt-0.5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-500/25 active:scale-[0.98]"
        >
          Inspect {record.givenName}&apos;s Profile
        </button>
      )}
    </article>
  );
}

export function FamilyTreePanel({ npcId }: FamilyTreePanelProps) {
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const familyRevision = useWorldStore((s) => s.familyRevision);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const getFamilyTreeSnapshot = useWorldStore((s) => s.getFamilyTreeSnapshot);
  const getNpcPlayerRelationship = useWorldStore((s) => s.getNpcPlayerRelationship);
  const getPlayerCourtshipState = useWorldStore((s) => s.getPlayerCourtshipState);
  const selectNpc = useWorldStore((s) => s.selectNpc);
  const beginCourtshipWithNpc = useWorldStore((s) => s.beginCourtshipWithNpc);
  const proposeMarriageToNpc = useWorldStore((s) => s.proposeMarriageToNpc);

  void familyRevision;
  void populationRevision;

  const snapshot = getFamilyTreeSnapshot(npcId);
  if (snapshot === null) {
    return (
      <div
        data-testid="family-tree-panel"
        className="rounded-xl border border-amber-900/40 bg-[#141020] p-4 text-xs text-amber-200/75"
      >
        No dynasty archive recorded for this villager yet.
      </div>
    );
  }

  const { dynasty, household, assets, generationRows, recentChronicles } = snapshot;
  const subjectMember = generationRows
    .flatMap((r) => r.members)
    .find((m) => m.record.npcId === npcId)?.record;
  const playerRel = getNpcPlayerRelationship(npcId);
  const playerCourtship = getPlayerCourtshipState();
  const isCourting = playerCourtship.courtingNpcIds.includes(npcId);
  const isPlayerSpouse = playerCourtship.spouseNpcId === npcId;
  const canCourt =
    subjectMember !== undefined &&
    isMarriageableLifeStage(subjectMember) &&
    subjectMember.spouseId === null &&
    playerCourtship.spouseNpcId === null;

  const handleCourtship = () => {
    const res = beginCourtshipWithNpc(npcId);
    setActionFeedback(res.reason);
  };

  const handleProposal = () => {
    const res = proposeMarriageToNpc(npcId);
    setActionFeedback(res.reason);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="family-tree-panel">
      {/* 1. Dynasty Header Banner */}
      <section
        aria-label={`House ${dynasty.surname} summary`}
        className="rounded-xl border border-amber-500/45 bg-[#151123] p-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                data-testid="family-tree-dynasty-name"
                className="flex items-center gap-1.5 text-sm font-bold text-amber-100"
              >
                <Trees className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                House {dynasty.surname}
              </h3>
              <span className="rounded-md border border-violet-400/50 bg-violet-950/60 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                Tier {dynasty.socialClass} · {snapshot.socialClassTitle}
              </span>
              <span className="rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-200">
                {dynasty.generationCount} Gen{dynasty.generationCount > 1 ? 's' : ''} · {snapshot.livingMemberCount} Living / {snapshot.deceasedMemberCount} Ancestors
              </span>
            </div>
            <p className="mt-1 text-[11px] text-amber-200/80">
              Origin: <strong className="text-amber-100">{snapshot.originSettlementName}</strong> ({formatYearLabel(dynasty.foundedYear)}) · Head of House:{' '}
              <strong className="text-amber-100">{snapshot.headOfHouseName}</strong> · Tradition:{' '}
              <strong className="text-emerald-200">{snapshot.traditionOccupationName}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg border border-yellow-500/40 bg-yellow-950/45 px-2.5 py-1 font-mono font-bold text-yellow-200">
              <Coins className="h-3.5 w-3.5 text-yellow-300" aria-hidden="true" />
              {assets.dynastyWealthGold.toLocaleString()}g
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-950/45 px-2.5 py-1 font-mono font-semibold text-sky-200">
              <Shield className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              Rep {dynasty.reputation}
            </span>
          </div>
        </div>

        {/* Dynasty Bloodline Traits */}
        {dynasty.bloodlineTraits.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-amber-900/40 pt-2">
            {dynasty.bloodlineTraits.map((trait) => (
              <span
                key={trait}
                className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/45 bg-fuchsia-950/45 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-200"
              >
                <Sparkles className="h-3 w-3 text-fuchsia-300" aria-hidden="true" />
                {BLOODLINE_TRAIT_LABELS[trait].title}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 2. Multi-Generation Family Tree Diagram */}
      <section
        aria-label="Multi-generation family tree"
        className="rounded-xl border border-amber-900/45 bg-[#130f1e] p-3"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
            <Users className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Generational Pedigree ({generationRows.length} Generation{generationRows.length > 1 ? 's' : ''})
          </h4>
          <span className="text-[10px] text-amber-200/65">
            Tap any living kin card to inspect their profile
          </span>
        </div>

        <ol role="list" className="flex flex-col gap-3">
          {generationRows.map((row, rowIdx) => (
            <li key={row.generationIndex} className="relative flex flex-col gap-2">
              {rowIdx > 0 && (
                <div
                  aria-hidden="true"
                  className="ml-5 h-3 w-0.5 bg-gradient-to-b from-amber-400/60 to-amber-500/20"
                />
              )}
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  GEN {row.generationIndex}
                </span>
                <span className="text-[11px] font-semibold text-amber-100/85">
                  {row.label}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {row.members.map((memberView) => (
                  <MemberPedigreeCard
                    key={memberView.record.npcId}
                    memberView={memberView}
                    isSubject={memberView.record.npcId === npcId}
                    isHeadOfHouse={dynasty.headOfHouseId === memberView.record.npcId}
                    onSelectNpc={selectNpc}
                  />
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. Household Resources & Inheritable Family Assets */}
      <section
        aria-label="Household resources and dynasty estates"
        className="grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        {/* Shared Household */}
        <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs">
          <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-sky-200 uppercase">
            <Home className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            Shared Household & Hearth
          </h4>
          {household === null ? (
            <p className="text-amber-200/65">No active domestic household assigned.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="text-[10px] text-amber-200/65">Shared Gold</div>
                  <div className="font-mono font-bold text-yellow-200">
                    {household.sharedGold.toLocaleString()}g
                  </div>
                </div>
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="text-[10px] text-amber-200/65">Pantry Food</div>
                  <div className="font-mono font-bold text-emerald-200">
                    {household.pantryFoodUnits}u
                  </div>
                </div>
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="inline-flex items-center gap-0.5 text-[10px] text-amber-200/65">
                    <Flame className="h-3 w-3 text-orange-300" aria-hidden="true" />
                    Firewood
                  </div>
                  <div className="font-mono font-bold text-orange-200">
                    {household.firewoodUnits}u
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-amber-200/80">
                Co-dwellers: <strong>{household.memberIds.length + (household.includesPlayer ? 1 : 0)}</strong>{' '}
                {household.includesPlayer ? '(Includes Player)' : ''}
              </div>

              {assets.heirloomItems.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {assets.heirloomItems.map((item) => (
                    <span
                      key={item}
                      className="rounded border border-amber-500/40 bg-amber-950/45 px-2 py-0.5 text-[10px] text-amber-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dynasty Estates: Houses, Businesses, Land Deeds, Grimoires, Noble Titles */}
        <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs">
          <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
            <Landmark className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Inheritable Estates, Grimoires & Titles
          </h4>
          <div className="flex flex-col gap-1.5 text-[11px]">
            <div className="flex items-start justify-between gap-2 rounded-lg bg-[#191429] px-2.5 py-1.5">
              <span className="text-amber-200/70">Houses ({assets.houses.length})</span>
              <span className="text-right font-medium text-amber-100">
                {assets.houses.map((h) => `${h.name} (${h.settlementName})`).join(', ') || 'None'}
              </span>
            </div>

            {assets.businesses.length > 0 && (
              <div className="flex flex-col gap-1 rounded-lg bg-[#191429] px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-200">
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  Family Businesses ({assets.businesses.length})
                </span>
                {assets.businesses.map((b) => (
                  <div key={b.businessId} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="truncate text-amber-100">{b.name} ({b.settlementName})</span>
                    <span className="shrink-0 font-mono text-yellow-200">{b.capitalGold}g cap</span>
                  </div>
                ))}
              </div>
            )}

            {assets.landDeeds.length > 0 && (
              <div className="flex flex-col gap-0.5 rounded-lg bg-[#191429] px-2.5 py-1.5">
                <span className="font-semibold text-amber-200">
                  Land Deeds ({assets.landDeeds.length})
                </span>
                {assets.landDeeds.map((d) => (
                  <div key={d.deedId} className="flex justify-between text-[10px] text-amber-100/85">
                    <span>{d.plotName}</span>
                    <span className="font-mono">{d.acres} ac · {d.estimatedValueGold}g</span>
                  </div>
                ))}
              </div>
            )}

            {assets.familyGrimoires.length > 0 && (
              <div className="flex flex-col gap-0.5 rounded-lg border border-violet-500/35 bg-violet-950/35 px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-violet-200">
                  <BookOpen className="h-3 w-3" aria-hidden="true" />
                  Family Grimoires ({assets.familyGrimoires.length})
                </span>
                {assets.familyGrimoires.map((g) => (
                  <div key={g.grimoireId} className="flex justify-between gap-2 text-[10px] text-violet-100">
                    <span className="truncate">{g.title}</span>
                    <span className="shrink-0 font-mono">{g.school} · {g.tier}</span>
                  </div>
                ))}
              </div>
            )}

            {assets.nobleTitles.length > 0 && (
              <div className="flex flex-col gap-0.5 rounded-lg border border-amber-400/45 bg-amber-950/40 px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                  <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  Hereditary Titles
                </span>
                {assets.nobleTitles.map((t) => (
                  <div key={t.titleId} className="text-[10px] font-medium text-amber-100">
                    {t.titleName} (Tier {t.tier})
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Phase 10 Foundation: Player Courtship & Marriage Proposal Box */}
      {subjectMember !== undefined && subjectMember.status === 'alive' && (
        <section
          aria-label="Player courtship and marriage"
          className="rounded-xl border border-rose-500/35 bg-[#151022] p-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-rose-200 uppercase">
                <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                Courtship & Marriage (Phase 10 Foundation)
              </h4>
              <p className="mt-0.5 text-[11px] text-amber-200/75">
                {isPlayerSpouse
                  ? `You are happily married to ${subjectMember.fullName} under House ${dynasty.surname}.`
                  : subjectMember.spouseId !== null
                    ? `${subjectMember.givenName} is currently wed within House ${dynasty.surname}.`
                    : !isMarriageableLifeStage(subjectMember)
                      ? `${subjectMember.givenName} is currently a ${subjectMember.lifeStage} and not of marriageable age.`
                      : `Heart ${playerRel.heartTier}/10 · Romance ${playerRel.romance} · Trust ${playerRel.trust} · Friendship ${playerRel.friendship} (Courtship: ♥${PLAYER_PROPOSAL_THRESHOLDS.minCourtshipHeartTier}+, Proposal: ♥${PLAYER_PROPOSAL_THRESHOLDS.minMarriageHeartTier}+ & Romance ${PLAYER_PROPOSAL_THRESHOLDS.minMarriageRomance}+).`}
              </p>
            </div>

            {canCourt && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleCourtship}
                  data-testid="family-courtship-btn"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/55 px-3 py-1.5 text-[11px] font-bold text-rose-100 transition hover:bg-rose-900/60"
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                  {isCourting ? 'Courting' : 'Begin Courtship'}
                </button>
                <button
                  type="button"
                  onClick={handleProposal}
                  data-testid="family-propose-btn"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-500/35"
                >
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  Propose Marriage
                </button>
              </div>
            )}
          </div>

          {actionFeedback !== null && (
            <p
              role="status"
              aria-live="polite"
              className="mt-2 rounded-lg border border-rose-500/35 bg-rose-950/35 px-2.5 py-1.5 text-[11px] text-rose-100"
            >
              {actionFeedback}
            </p>
          )}
        </section>
      )}

      {/* 5. Dynasty Chronicle */}
      <section
        aria-label="Dynasty chronicle"
        className="rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs"
      >
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
          <ScrollText className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          Dynasty Chronicle ({recentChronicles.length})
        </h4>
        {recentChronicles.length === 0 ? (
          <p className="text-amber-200/65">No recorded house annals yet.</p>
        ) : (
          <ul role="list" className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
            {recentChronicles.map((entry) => (
              <li
                key={entry.id}
                className="rounded-lg border border-amber-900/35 bg-[#191429] px-2.5 py-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-amber-300">
                  <span className="font-semibold uppercase">{entry.category.replace('_', ' ')}</span>
                  <span className="font-mono">
                    Y{entry.year} · {entry.season} D{entry.day}
                  </span>
                </div>
                <p className="mt-0.5 text-amber-100/90">{entry.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default FamilyTreePanel;
