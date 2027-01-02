import { useState } from 'react';
import { Search } from 'lucide-react';
import type { Language, LeagueState, Player, Team } from '../../types/game';
import { t, TRADE_DEADLINE_ROUND } from '../../i18n';
import { evaluateTrade, executeTrade } from '../../engine/leagueEngine';
import { evaluateCandidateFit } from '../../engine/chemistry';
import { findTradeOffers, type TradeFinderOffer } from '../../engine/tradeFinder';
import { calcTeamPayroll, formatMoney, getTeamRoster } from '../../engine/playerUtils';
import { TeamLogo } from '../TeamLogo';
import { PlayerAvatar } from '../PlayerAvatar';
import { TraitBadge } from '../TraitBadge';

interface TradeTabProps {
  league: LeagueState;
  userTeam: Team;
  userRoster: Player[];
  userPayroll: number;
  language: Language;
  onMutate: (fn: (draft: LeagueState) => void) => void;
  onSelectPlayer: (p: Player) => void;
  onToast: (msg: string) => void;
}

export function TradeTab({
  league,
  userTeam,
  userRoster,
  userPayroll,
  language,
  onMutate,
  onSelectPlayer,
  onToast,
}: TradeTabProps) {
  const tr = t(language);
  const [tradePartnerId, setTradePartnerId] = useState<string>('');
  const [fromPlayerIds, setFromPlayerIds] = useState<string[]>([]);
  const [toPlayerIds, setToPlayerIds] = useState<string[]>([]);
  const [fromPickIds, setFromPickIds] = useState<string[]>([]);
  const [toPickIds, setToPickIds] = useState<string[]>([]);
  const [protectTop4PickIds, setProtectTop4PickIds] = useState<string[]>([]);
  const [finderOffers, setFinderOffers] = useState<TradeFinderOffer[]>([]);
  const [finderPlayerName, setFinderPlayerName] = useState<string>('');

  const effectivePartnerId =
    tradePartnerId && tradePartnerId !== league.userTeamId
      ? tradePartnerId
      : league.teams.find((tm) => tm.id !== league.userTeamId)?.id ?? '';

  const partnerTeam = league.teams.find((tm) => tm.id === effectivePartnerId);
  if (!partnerTeam) return null;

  const partnerRoster = getTeamRoster(league.players, partnerTeam.id);
  const userPicks = league.picks.filter((pk) => pk.ownerTeamId === league.userTeamId);
  const partnerPicks = league.picks.filter((pk) => pk.ownerTeamId === partnerTeam.id);

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const tradePreview = evaluateTrade(league, {
    fromTeamId: league.userTeamId,
    toTeamId: partnerTeam.id,
    fromPlayerIds,
    toPlayerIds,
    fromPickIds,
    toPickIds,
    protectTop4PickIds,
  });

  const isOpen =
    (league.phase === 'REGULAR' && league.round <= TRADE_DEADLINE_ROUND) ||
    league.phase === 'FREE_AGENCY';

  const handleFindOffers = (p: Player) => {
    const offers = findTradeOffers(league, p.id);
    setFinderPlayerName(p.name);
    setFinderOffers(offers);
    if (offers.length === 0) {
      onToast(language === 'pt-BR' ? `Nenhuma oferta válida encontrada para ${p.name}.` : `No valid offers found for ${p.name}.`);
    }
  };

  return (
    <div className="space-y-4">
      {/* Trade Deadline Banner */}
      <div className={`rounded-xl px-4 py-2 border text-xs flex flex-wrap items-center justify-between gap-2 ${
        isOpen ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200' : 'bg-red-500/10 border-red-500/35 text-red-300'
      }`}>
        <span className="font-semibold">
          {isOpen
            ? (language === 'pt-BR'
              ? `Janela ABERTA ${league.phase === 'REGULAR' ? `(fecha após Rodada ${TRADE_DEADLINE_ROUND} — faltam ${TRADE_DEADLINE_ROUND - league.round + 1}r)` : '(Free Agency)'}`
              : `Trade Window OPEN ${league.phase === 'REGULAR' ? `(closes after Round ${TRADE_DEADLINE_ROUND} — ${TRADE_DEADLINE_ROUND - league.round + 1}r left)` : '(Free Agency)'}`)
            : tr.tradeMsg.rejectedDeadline}
        </span>
        <span className="font-mono text-[10px] opacity-80">Stepien • NTC • Cooldown 5r • Cap ±25%</span>
      </div>

      {/* Trade Finder Results */}
      {finderOffers.length > 0 && (
        <div className="led-panel rounded-2xl p-4 border-amber-500/40 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-mono uppercase text-amber-400">
              {language === 'pt-BR' ? `Ofertas da IA por ${finderPlayerName}` : `AI Offers for ${finderPlayerName}`}
            </div>
            <button onClick={() => setFinderOffers([])} className="text-[11px] text-zinc-400 hover:text-white">
              {tr.actions.close}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {finderOffers.map((offer) => (
              <div key={offer.id} className="bg-[#10141c] border border-[#232a38] rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-200 truncate">{offer.summary}</span>
                <button
                  onClick={() => onMutate((draft) => {
                    const res = executeTrade(draft, offer.package);
                    onToast(tr.tradeMsg[res.reasonKey]);
                    if (res.accepted) setFinderOffers([]);
                  })}
                  className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold shrink-0"
                >
                  {language === 'pt-BR' ? 'Aceitar' : 'Accept'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Partner & Propose Bar */}
      <div className="led-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-400">Partner:</span>
          <select
            value={effectivePartnerId}
            onChange={(e) => {
              setTradePartnerId(e.target.value);
              setToPlayerIds([]);
              setToPickIds([]);
            }}
            className="bg-[#151a24] border border-[#232a38] rounded-lg px-3 py-2 text-xs text-white font-semibold"
          >
            {league.teams
              .filter((tm) => tm.id !== userTeam.id)
              .map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.city} {tm.name} ({tr.board[tm.boardProfile]})
                </option>
              ))}
          </select>
        </div>
        <div className={`text-xs font-semibold ${tradePreview.accepted ? 'text-emerald-400' : 'text-amber-300'}`}>
          {tr.tradeMsg[tradePreview.reasonKey]}
        </div>
        <button
          onClick={() => onMutate((draft) => {
            const res = executeTrade(draft, {
              fromTeamId: draft.userTeamId,
              toTeamId: partnerTeam.id,
              fromPlayerIds,
              toPlayerIds,
              fromPickIds,
              toPickIds,
              protectTop4PickIds,
            });
            onToast(tr.tradeMsg[res.reasonKey]);
            if (res.accepted) {
              setFromPlayerIds([]);
              setToPlayerIds([]);
              setFromPickIds([]);
              setToPickIds([]);
              setProtectTop4PickIds([]);
            }
          })}
          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
        >
          {tr.actions.proposeTrade}
        </button>
      </div>

      {/* Two-Side Trade Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* User Side */}
        <div className="led-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <TeamLogo team={userTeam} size="sm" />
              <span>{userTeam.city} {userTeam.name}</span>
            </div>
            <div className="font-mono text-xs text-zinc-400">{formatMoney(userPayroll)}</div>
          </div>
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {userRoster.map((p) => {
              const selected = fromPlayerIds.includes(p.id);
              const onCooldown = league.phase === 'REGULAR' && (p.tradeCooldownUntilRound ?? 0) > league.round;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                    selected ? 'bg-amber-500/20 border-amber-500 text-amber-100' : 'bg-[#10141c] border-[#232a38] text-zinc-200'
                  }`}
                >
                  <button onClick={() => toggleId(fromPlayerIds, p.id, setFromPlayerIds)} className="flex-1 min-w-0 text-left flex items-center gap-2">
                    <PlayerAvatar player={p} team={userTeam} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-amber-400">{p.pos}</span>
                        <span className="font-semibold truncate">{p.name}</span>
                        <span className="text-[10px] text-zinc-400">({p.age}y)</span>
                        {p.noTradeClause && <span className="px-1 py-0.5 rounded bg-red-500/20 text-red-300 font-mono text-[9px] font-bold">NTC</span>}
                        {onCooldown && <span className="px-1 py-0.5 rounded bg-zinc-700/60 text-zinc-300 font-mono text-[9px]">CD R{p.tradeCooldownUntilRound}</span>}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>OVR <b className="text-white">{p.ovr}</b> / POT <b className="text-emerald-300">{p.potential}</b> • {formatMoney(p.salary)}</span>
                        <TraitBadge trait={p.trait} language={language} compact />
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onSelectPlayer(p)}
                      className="px-2 py-1 rounded bg-[#1a2230] hover:bg-[#243044] border border-[#2d384d] text-[10px] font-semibold text-amber-300"
                    >
                      {language === 'pt-BR' ? 'Ver' : 'Info'}
                    </button>
                    <button
                      onClick={() => handleFindOffers(p)}
                      className="p-1.5 rounded bg-[#1a2230] hover:bg-[#243044] border border-[#2d384d] text-amber-300"
                      title={language === 'pt-BR' ? 'Ouvir ofertas da IA' : 'Find AI offers'}
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {userPicks.map((pk) => {
              const selected = fromPickIds.includes(pk.id);
              const isProtected = protectTop4PickIds.includes(pk.id);
              return (
                <div key={pk.id} className="inline-flex items-center gap-1">
                  <button
                    onClick={() => {
                      toggleId(fromPickIds, pk.id, setFromPickIds);
                      if (selected) setProtectTop4PickIds((prev) => prev.filter((x) => x !== pk.id));
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-mono border ${
                      selected ? 'bg-amber-500/20 border-amber-500 text-amber-300' : 'bg-[#10141c] border-[#232a38] text-zinc-400'
                    }`}
                  >
                    S{pk.season} R{pk.round}
                  </button>
                  {selected && pk.round === 1 && (
                    <button
                      onClick={() => toggleId(protectTop4PickIds, pk.id, setProtectTop4PickIds)}
                      className={`px-1.5 py-1 rounded text-[9px] font-mono border ${
                        isProtected ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-[#151a24] border-[#2a3345] text-zinc-500'
                      }`}
                    >
                      {isProtected ? 'Top-4 ✓' : '+Top-4'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Partner Side */}
        <div className="led-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <TeamLogo team={partnerTeam} size="sm" />
              <span>{partnerTeam.city} {partnerTeam.name}</span>
            </div>
            <div className="font-mono text-xs text-zinc-400">
              {tr.board[partnerTeam.boardProfile]} • {formatMoney(calcTeamPayroll(league.players, partnerTeam.id))}
            </div>
          </div>
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {partnerRoster.map((p) => {
              const selected = toPlayerIds.includes(p.id);
              const fit = evaluateCandidateFit(p, userRoster, userTeam.tactics, language);
              const onCooldown = league.phase === 'REGULAR' && (p.tradeCooldownUntilRound ?? 0) > league.round;
              const fitClass =
                fit.color === 'emerald'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : fit.color === 'amber'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#1a202d] border-[#2d384d] text-zinc-400';
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                    selected ? 'bg-emerald-500/20 border-emerald-500 text-emerald-100' : 'bg-[#10141c] border-[#232a38] text-zinc-200'
                  }`}
                >
                  <button onClick={() => toggleId(toPlayerIds, p.id, setToPlayerIds)} className="flex-1 min-w-0 text-left flex items-center gap-2">
                    <PlayerAvatar player={p} team={partnerTeam} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-emerald-400">{p.pos}</span>
                        <span className="font-semibold truncate">{p.name}</span>
                        <span className="text-[10px] text-zinc-400">({p.age}y)</span>
                        {p.noTradeClause && <span className="px-1 py-0.5 rounded bg-red-500/20 text-red-300 font-mono text-[9px] font-bold">NTC</span>}
                        {onCooldown && <span className="px-1 py-0.5 rounded bg-zinc-700/60 text-zinc-300 font-mono text-[9px]">CD R{p.tradeCooldownUntilRound}</span>}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>OVR <b className="text-white">{p.ovr}</b> / POT <b className="text-emerald-300">{p.potential}</b></span>
                        <span>{formatMoney(p.salary)}</span>
                        <TraitBadge trait={p.trait} language={language} compact />
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold ${fitClass}`}>{fit.score}%</span>
                    <button
                      onClick={() => onSelectPlayer(p)}
                      className="px-2 py-1 rounded bg-[#1a2230] hover:bg-[#243044] border border-[#2d384d] text-[10px] font-semibold text-amber-300"
                    >
                      {language === 'pt-BR' ? 'Ver' : 'Info'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {partnerPicks.map((pk) => {
              const selected = toPickIds.includes(pk.id);
              return (
                <button
                  key={pk.id}
                  onClick={() => toggleId(toPickIds, pk.id, setToPickIds)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border ${
                    selected ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-[#10141c] border-[#232a38] text-zinc-400'
                  }`}
                >
                  S{pk.season} R{pk.round}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
