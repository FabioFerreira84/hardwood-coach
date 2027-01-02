import { useEffect, useRef, useState } from 'react';
import type { Language } from '../types/game';
import type { LiveMatchSession } from '../engine/matchEngine';
import { getTeamPlaybook } from '../engine/match/playbook';
import { computeCourtFrame, toSvgSpot } from './live/courtChoreography';
import { CourtPlayerNode } from './live/CourtPlayerNode';
import { renderTeamEmblem } from './visuals/teamEmblems';

interface LiveCourtViewProps {
  session: LiveMatchSession;
  userSide: 'home' | 'away';
  language: Language;
  stepDurationMs?: number;
}

export function LiveCourtView({
  session,
  userSide,
  language,
  stepDurationMs = 960,
}: LiveCourtViewProps) {
  const [progress, setProgress] = useState(1);
  const seqRef = useRef<number>(session.lastPossession?.seq ?? 0);

  const lp = session.lastPossession;
  const lastEvent = session.events[session.events.length - 1];
  const isDeadBall =
    session.finished ||
    session.lastPlayKind === 'idle' ||
    session.lastPlayKind === 'end' ||
    session.lastPlayKind === 'timeout' ||
    !lp;

  useEffect(() => {
    const curSeq = lp?.seq ?? 0;
    if (curSeq === 0 || isDeadBall) {
      setProgress(1);
      seqRef.current = curSeq;
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setProgress(1);
      seqRef.current = curSeq;
      return;
    }
    seqRef.current = curSeq;
    const start = performance.now();
    const dur = Math.max(300, stepDurationMs * 0.92);
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      setProgress(p);
      if (p < 1) raf = window.requestAnimationFrame(tick);
    };
    setProgress(0);
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [lp?.seq, isDeadBall, stepDurationMs]);

  const homeOn = session.home.players.filter((p) => p.onCourt).slice(0, 5);
  const awayOn = session.away.players.filter((p) => p.onCourt).slice(0, 5);
  const offSide = lp?.offSide ?? session.possessionSide;
  const homeHasBall = offSide === 'home';

  const frame = computeCourtFrame(session, homeOn, awayOn, progress, isDeadBall);
  const { playerSpots, ballGround, ballLift, ballRenderY, carrierId, passLine, hoopX, hoopY } = frame;

  const userTeamState = userSide === 'home' ? session.home : session.away;
  const userActivePlay = userTeamState.atoPlay
    ? { name: userTeamState.atoPlay.name, isAto: true }
    : userTeamState.activePlayId
    ? {
        name: getTeamPlaybook(userTeamState.team).find((pl) => pl.id === userTeamState.activePlayId)?.name ?? null,
        isAto: false,
      }
    : null;

  const isMakeImpact =
    !isDeadBall &&
    lp &&
    progress >= 0.83 &&
    (lp.outcome === '2pt_make' || lp.outcome === '3pt_make' || (lp.outcome === 'ft' && lp.points > 0));
  const isRimClang =
    !isDeadBall &&
    lp &&
    progress >= 0.82 &&
    progress <= 0.96 &&
    (lp.outcome === '2pt_miss' || lp.outcome === '3pt_miss');

  const popBadge =
    !isDeadBall && lp
      ? isMakeImpact
        ? lp.outcome === '3pt_make'
          ? lp.isAto ? 'ATO +3!' : '+3'
          : lp.outcome === '2pt_make'
          ? lp.isAto ? 'ATO +2!' : '+2'
          : `+${lp.points} LL`
        : lp.outcome === 'block' && progress >= 0.62
        ? language === 'pt-BR' ? 'TOCO!' : 'BLOCK!'
        : lp.outcome === 'steal' && progress >= 0.5
        ? language === 'pt-BR' ? 'ROUBO!' : 'STEAL!'
        : null
      : null;

  const activeQ4Closer = [...homeOn, ...awayOn].find(
    (p) => session.quarter >= 4 && p.player.trait === 'Q4Closer' && !p.startedGame,
  );
  const captionText = lp?.caption[language] ?? lastEvent?.text[language] ?? null;

  const momDelta = Math.max(-100, Math.min(100, ((session.home.momentum - session.away.momentum) / 8) * 100));
  const homeBarWidth = (50 + momDelta * 0.45) * 2;
  const shotTargetSvg = !isDeadBall && lp ? toSvgSpot(lp.shotSpot) : null;
  const screenTargetSvg = !isDeadBall && lp?.screenSpot ? toSvgSpot(lp.screenSpot) : null;

  return (
    <div
      className="space-y-2"
      role="region"
      aria-label={
        language === 'pt-BR'
          ? `Quadra ao vivo: ${session.home.team.abbr} ${session.home.score} a ${session.away.score} ${session.away.team.abbr}. Posse: ${homeHasBall ? session.home.team.abbr : session.away.team.abbr}.${captionText ? ` Último lance: ${captionText}` : ''}`
          : `Live court: ${session.home.team.abbr} ${session.home.score} to ${session.away.score} ${session.away.team.abbr}. Possession: ${homeHasBall ? session.home.team.abbr : session.away.team.abbr}.${captionText ? ` Last play: ${captionText}` : ''}`
      }
    >
      <div className="relative w-full aspect-[2.12/1] rounded-xl overflow-hidden border border-[#2a3345] bg-[#14100b] shadow-inner">
        <svg viewBox="0 0 200 94" className="w-full h-full block select-none">
          <defs>
            <radialGradient id="hc-ball-grad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="38%" stopColor="#fb923c" />
              <stop offset="82%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#9a3412" />
            </radialGradient>
            <radialGradient id="hc-wood-glow" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="rgba(245, 158, 11, 0.09)" />
              <stop offset="100%" stopColor="rgba(15, 12, 8, 0)" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width="200" height="94" fill="#17130d" />
          <rect x="0" y="0" width="200" height="94" fill="url(#hc-wood-glow)" />
          {[12, 24, 36, 48, 60, 72, 84].map((y) => (
            <line key={y} x1="0" y1={y} x2="200" y2={y} stroke="rgba(217,119,6,0.07)" strokeWidth="0.45" />
          ))}

          <rect x="4" y="4" width="192" height="86" fill="none" stroke="rgba(245,158,11,0.42)" strokeWidth="0.9" />
          <line x1="100" y1="4" x2="100" y2="90" stroke="rgba(245,158,11,0.34)" strokeWidth="0.8" />

          {/* Home Franchise Center-Court Medallion & Logo Watermark */}
          <circle cx="100" cy="47" r="13.2" fill={session.home.team.color} fillOpacity="0.22" stroke={session.home.team.accent} strokeOpacity="0.45" strokeWidth="0.9" />
          <circle cx="100" cy="47" r="11" fill="#120f0b" fillOpacity="0.65" stroke="rgba(245,158,11,0.28)" strokeWidth="0.55" />
          <g transform="translate(86.4, 34.4) scale(0.425)" opacity="0.46">
            {renderTeamEmblem(session.home.team.abbr, session.home.team.accent)}
          </g>

          {/* Home Team Branded Paint Keys */}
          <rect x="4" y="31" width="28" height="32" fill={session.home.team.color} fillOpacity="0.24" stroke={session.home.team.accent} strokeOpacity="0.5" strokeWidth="0.85" />
          <circle cx="32" cy="47" r="9.5" fill="none" stroke="rgba(245,158,11,0.25)" strokeWidth="0.65" strokeDasharray="2 1.5" />
          <path d="M 4 13 L 20 13 A 36 33 0 0 1 20 81 L 4 81" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="0.85" />
          <line x1="6.8" y1="41.2" x2="6.8" y2="52.8" stroke="#e2e8f0" strokeWidth="1.1" />

          <rect x="168" y="31" width="28" height="32" fill={session.home.team.color} fillOpacity="0.24" stroke={session.home.team.accent} strokeOpacity="0.5" strokeWidth="0.85" />
          <circle cx="168" cy="47" r="9.5" fill="none" stroke="rgba(245,158,11,0.25)" strokeWidth="0.65" strokeDasharray="2 1.5" />
          <path d="M 196 13 L 180 13 A 36 33 0 0 0 180 81 L 196 81" fill="none" stroke="rgba(245,158,11,0.45)" strokeWidth="0.85" />
          <line x1="193.2" y1="41.2" x2="193.2" y2="52.8" stroke="#e2e8f0" strokeWidth="1.1" />

          {!isDeadBall && lp?.playName && shotTargetSvg && progress < 0.72 && (
            <g opacity="0.72">
              {screenTargetSvg && (
                <g>
                  <circle cx={screenTargetSvg.x} cy={screenTargetSvg.y} r="3.8" fill="rgba(251, 191, 36, 0.12)" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="1.5 1" />
                  <line x1={screenTargetSvg.x} y1={screenTargetSvg.y - 3.2} x2={screenTargetSvg.x} y2={screenTargetSvg.y + 3.2} stroke="#fbbf24" strokeWidth="1.1" />
                </g>
              )}
              <circle cx={shotTargetSvg.x} cy={shotTargetSvg.y} r="4.8" fill="rgba(56, 189, 248, 0.10)" stroke="#38bdf8" strokeWidth="0.65" strokeDasharray="2 1.2" />
            </g>
          )}

          {passLine && (
            <line x1={passLine.from.x} y1={passLine.from.y} x2={passLine.to.x} y2={passLine.to.y} stroke="#7dd3fc" strokeWidth="1.05" strokeDasharray="2.4 1.4" opacity="0.9" />
          )}

          {!isDeadBall &&
            lp &&
            progress >= 0.56 &&
            (lp.outcome === '2pt_make' || lp.outcome === '3pt_make' || lp.outcome === '2pt_miss' || lp.outcome === '3pt_miss') &&
            shotTargetSvg && (
              <path
                d={`M ${shotTargetSvg.x} ${shotTargetSvg.y} Q ${(shotTargetSvg.x + hoopX) / 2} ${Math.max(7, Math.min(shotTargetSvg.y, hoopY) - (lp.outcome.startsWith('3pt') ? 22 : 15))} ${ballGround.x} ${ballRenderY}`}
                fill="none"
                stroke={lp.outcome.endsWith('make') ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 146, 60, 0.65)'}
                strokeWidth="1.1"
                strokeDasharray="2.6 1.5"
              />
            )}

          {homeOn.map((p) => (
            <CourtPlayerNode
              key={p.player.id}
              playerState={p}
              spot={playerSpots.get(p.player.id) ?? { x: 100, y: 47 }}
              teamColor={session.home.team.color}
              teamAccent={session.home.team.accent}
              isAway={false}
              isCarrier={carrierId === p.player.id}
              isShooter={lp?.shooterId === p.player.id}
              isDoubleTeamed={lp?.doubleTeamedId === p.player.id}
              quarter={session.quarter}
            />
          ))}
          {awayOn.map((p) => (
            <CourtPlayerNode
              key={p.player.id}
              playerState={p}
              spot={playerSpots.get(p.player.id) ?? { x: 100, y: 47 }}
              teamColor={session.away.team.color}
              teamAccent="#f8fafc"
              isAway={true}
              isCarrier={carrierId === p.player.id}
              isShooter={lp?.shooterId === p.player.id}
              isDoubleTeamed={lp?.doubleTeamedId === p.player.id}
              quarter={session.quarter}
            />
          ))}

          <circle
            cx="10.4"
            cy="47"
            r={isMakeImpact && !homeHasBall ? 4.3 : 3.6}
            fill={isMakeImpact && !homeHasBall ? 'rgba(253,224,71,0.32)' : isRimClang && !homeHasBall ? 'rgba(239,68,68,0.28)' : 'none'}
            stroke={isMakeImpact && !homeHasBall ? '#fef08a' : 'rgba(248,250,252,0.5)'}
            strokeWidth="0.65"
            strokeDasharray="1.3 0.9"
          />
          <circle cx="10.4" cy="47" r="2.3" fill="none" stroke={isRimClang && !homeHasBall ? '#ef4444' : '#f59e0b'} strokeWidth="1.1" />

          <circle
            cx="189.6"
            cy="47"
            r={isMakeImpact && homeHasBall ? 4.3 : 3.6}
            fill={isMakeImpact && homeHasBall ? 'rgba(253,224,71,0.32)' : isRimClang && homeHasBall ? 'rgba(239,68,68,0.28)' : 'none'}
            stroke={isMakeImpact && homeHasBall ? '#fef08a' : 'rgba(248,250,252,0.5)'}
            strokeWidth="0.65"
            strokeDasharray="1.3 0.9"
          />
          <circle cx="189.6" cy="47" r="2.3" fill="none" stroke={isRimClang && homeHasBall ? '#ef4444' : '#f59e0b'} strokeWidth="1.1" />

          {/* 3D Ground Shadow + High-Contrast Basketball */}
          <ellipse
            cx={ballGround.x}
            cy={ballGround.y + 2.4}
            rx={Math.max(1.5, 3.3 - ballLift * 0.08)}
            ry={Math.max(0.7, 1.35 - ballLift * 0.03)}
            fill="rgba(0, 0, 0, 0.72)"
          />
          <g>
            <circle cx={ballGround.x} cy={ballRenderY} r="4.1" fill="#05070c" opacity="0.95" />
            <circle cx={ballGround.x} cy={ballRenderY} r="3.45" fill="url(#hc-ball-grad)" stroke="#fef9c3" strokeWidth="0.6" />
            <line x1={ballGround.x - 3.1} y1={ballRenderY} x2={ballGround.x + 3.1} y2={ballRenderY} stroke="#431407" strokeWidth="0.48" />
            <line x1={ballGround.x} y1={ballRenderY - 3.1} x2={ballGround.x} y2={ballRenderY + 3.1} stroke="#431407" strokeWidth="0.48" />
            <path d={`M ${ballGround.x - 2.2} ${ballRenderY - 2.2} Q ${ballGround.x} ${ballRenderY} ${ballGround.x - 2.2} ${ballRenderY + 2.2}`} fill="none" stroke="#431407" strokeWidth="0.42" />
            <path d={`M ${ballGround.x + 2.2} ${ballRenderY - 2.2} Q ${ballGround.x} ${ballRenderY} ${ballGround.x + 2.2} ${ballRenderY + 2.2}`} fill="none" stroke="#431407" strokeWidth="0.42" />
          </g>

          {popBadge && (
            <g>
              <rect x={ballGround.x - 9.5} y={Math.max(3, ballRenderY - 11.5)} width="19" height="5.6" rx="1.6" fill={popBadge.includes('+') ? '#fbbf24' : '#38bdf8'} stroke="#090b10" strokeWidth="0.6" />
              <text x={ballGround.x} y={Math.max(6.9, ballRenderY - 7.6)} textAnchor="middle" fill="#090b10" fontSize="3.4" fontFamily="JetBrains Mono, monospace" fontWeight="900">
                {popBadge}
              </text>
            </g>
          )}
        </svg>

        {!session.finished && (
          <div className="absolute top-1.5 left-2 flex items-center gap-1.5 pointer-events-none z-20">
            <span className="px-2 py-0.5 rounded-full bg-black/85 border border-sky-400/50 text-[9px] font-mono font-bold text-sky-300 shadow">
              {language === 'pt-BR' ? 'POSSE' : 'BALL'}: {homeHasBall ? session.home.team.abbr : session.away.team.abbr}
            </span>
            {userActivePlay?.name && (
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[9px] font-extrabold shadow border ${
                  userActivePlay.isAto ? 'bg-amber-400 text-black border-amber-200 animate-pulse' : 'bg-black/85 text-amber-300 border-amber-500/50'
                }`}
              >
                {userActivePlay.isAto ? `ATO: ${userActivePlay.name}` : userActivePlay.name}
              </span>
            )}
          </div>
        )}

        {activeQ4Closer && !session.finished && (
          <div className="absolute top-1.5 right-2 px-2 py-0.5 rounded-full bg-amber-500/90 text-black font-mono text-[9px] font-extrabold shadow z-20 pointer-events-none">
            {language === 'pt-BR' ? `4ºQ: ${activeQ4Closer.player.name.split(' ').slice(-1)[0]}` : `Q4: ${activeQ4Closer.player.name.split(' ').slice(-1)[0]}`}
          </div>
        )}

        {captionText && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 max-w-[94%] px-3 py-0.5 rounded-full bg-black/90 border border-amber-500/45 text-[10px] text-amber-100 truncate z-20 pointer-events-none shadow">
            {captionText}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-[10px] font-mono">
        <span className="text-zinc-400 w-9">{session.home.team.abbr}</span>
        <svg viewBox="0 0 200 4" className="flex-1 h-1.5 rounded-full overflow-hidden block" preserveAspectRatio="none">
          <rect x="0" y="0" width="200" height="4" fill={session.away.team.color} />
          <rect x="0" y="0" width={homeBarWidth} height="4" fill={session.home.team.color} />
          <line x1="100" y1="0" x2="100" y2="4" stroke="#090b10" strokeWidth="1.2" />
        </svg>
        <span className="text-zinc-400 w-9 text-right">{session.away.team.abbr}</span>
      </div>
    </div>
  );
}
