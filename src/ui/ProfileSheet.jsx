import { useEffect, useState } from 'react';
import { account } from '../session/account.js';
import { DOGS } from '../config/dogs.js';
import { MAPS } from '../../shared/maps.js';
import { GRAND_PRIX } from '../../shared/grandPrix.js';
import { MASTERY, masteryOf } from '../../shared/progress.js';

// The player's profile (shared/progress.js, kept by the server): level, the day's and week's challenges, achievements,
// how well they know each dog, their trophies and their numbers.  Signed-in players only: a guest is told so.
const TABS = [['challenges', 'Challenges'], ['achievements', 'Achievements'], ['dogs', 'Dogs'], ['stats', 'Stats']];
const TROPHY = { 1: 'Gold', 2: 'Silver', 3: 'Bronze' };
const number = n => Number(n ?? 0).toLocaleString('en-GB');

function Bar({ have, need, done = false }) {
  return <span className={`zr-bar${done ? ' zr-bar--done' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={need} aria-valuenow={have}><i style={{ width: `${Math.min(100, (have / need) * 100)}%` }} /></span>;
}

function endsIn(at) {
  const hours = Math.max(0, (at - Date.now()) / 3600000);
  return hours >= 24 ? `${Math.ceil(hours / 24)} days left` : hours >= 1 ? `${Math.ceil(hours)} h left` : 'under an hour left';
}

export function ProfileSheet({ close, user, openAccount }) {
  const [progress, setProgress] = useState(null), [problem, setProblem] = useState(''), [tab, setTab] = useState('challenges');
  useEffect(() => {
    if (!user) return undefined;
    let on = true;
    account.progress().then(got => { if (on) setProgress(got); }).catch(error => { if (on) setProblem(error.message); });
    return () => { on = false; };
  }, [user]);
  const p = progress;
  return (
    <div className="zr-sheet" onClick={close}>
      <div className="zr-card zr-profile" role="dialog" aria-label="Profile" onClick={event => event.stopPropagation()}>
        <h2>{user ? user.username : 'Profile'}</h2>
        {!user && <p>Sign in to earn experience, achievements and the daily challenges. Guests race for fun: nothing is kept.</p>}
        {user && problem && <p role="alert">{problem}</p>}
        {user && !p && !problem && <p>Fetching…</p>}
        {p && (
          <>
            <div className="zr-profile__level">
              <b>Level {p.level}</b><Bar have={p.into} need={p.need} /><small>{number(p.into)} / {number(p.need)} XP</small>
            </div>
            <div className="zr-profile__tabs" role="tablist">
              {TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={`zr-btn zr-btn--small${tab === id ? ' zr-btn--yellow' : ' zr-btn--quiet'}`} onClick={() => setTab(id)}>{name}</button>)}
            </div>
            <div className="zr-profile__body">
              {tab === 'challenges' && ['daily', 'weekly'].map(kind => (
                <section key={kind}>
                  <h3>{kind === 'daily' ? 'Today' : 'This week'} <small>{endsIn(p.challenges.find(each => each.kind === kind)?.endsAt ?? 0)}</small></h3>
                  {p.challenges.filter(each => each.kind === kind).map(each => (
                    <div key={each.id} className={`zr-profile__row${each.done ? ' zr-profile__row--done' : ''}`}>
                      <span><b>{each.done ? '✓ ' : ''}{each.name}</b><small>{number(each.coins)} coins · {each.xp} XP</small></span>
                      <Bar have={each.have} need={each.need} done={each.done} /><em>{number(each.have)} / {number(each.need)}</em>
                    </div>
                  ))}
                </section>
              ))}
              {tab === 'achievements' && (
                <section>
                  <h3>{p.achievements.filter(each => each.earned).length} of {p.achievements.length} earned</h3>
                  {[...p.achievements].sort((a, b) => Number(b.earned) - Number(a.earned)).map(each => (
                    <div key={each.id} className={`zr-profile__row${each.earned ? ' zr-profile__row--done' : ''}`}>
                      <span><b>{each.earned ? '✓ ' : ''}{each.name}</b><small>{each.blurb} · {number(each.coins)} coins</small></span>
                      <Bar have={each.have} need={each.need} done={each.earned} /><em>{number(each.have)} / {number(each.need)}</em>
                    </div>
                  ))}
                </section>
              )}
              {tab === 'dogs' && (
                <section>
                  <h3>Mastery <small>{MASTERY.map(step => `${step.name} ${number(step.xp)}`).join(' · ')} XP</small></h3>
                  {Object.entries(p.mastery).sort((a, b) => b[1] - a[1]).map(([dog, xp]) => {
                    const m = masteryOf(xp);
                    return (
                      <div key={dog} className="zr-profile__row">
                        <span><b>{DOGS[dog]?.displayName ?? dog}</b><small>{m.tier ? `${m.tier.name} mastery` : 'No mastery yet'}</small></span>
                        <Bar have={m.next ? xp : 1} need={m.next ? m.next.xp : 1} done={!m.next} /><em>{number(xp)}{m.next ? ` / ${number(m.next.xp)}` : ''} XP</em>
                      </div>
                    );
                  })}
                  {!Object.keys(p.mastery).length && <p>Race a dog to start its mastery.</p>}
                </section>
              )}
              {tab === 'stats' && (
                <section>
                  <table><tbody>
                    <tr><td>Races</td><td>{number(p.stats.races)}</td></tr>
                    <tr><td>Wins</td><td>{number(p.stats.wins)}{p.stats.races ? ` (${Math.round((p.stats.wins / p.stats.races) * 100)}%)` : ''}</td></tr>
                    <tr><td>Top-three finishes</td><td>{number(p.stats.podiums)}</td></tr>
                    <tr><td>Distance raced</td><td>{(p.stats.metres / 1000).toFixed(1)} km</td></tr>
                    <tr><td>Favourite dog</td><td>{DOGS[p.favouriteDog]?.displayName ?? '—'}</td></tr>
                    <tr><td>Favourite course</td><td>{MAPS[p.favouriteMap]?.name ?? '—'}</td></tr>
                    <tr><td>Drift boosts</td><td>{number(p.stats.driftBoosts)}</td></tr>
                    <tr><td>Items used</td><td>{number(p.stats.itemsUsed)}</td></tr>
                    <tr><td>Specials used</td><td>{number(p.stats.specialsUsed)}</td></tr>
                    <tr><td>Dogs knocked over</td><td>{number(p.stats.hitsGiven)}</td></tr>
                    <tr><td>Coins earned</td><td>{number(p.stats.coinsEarned)}</td></tr>
                    <tr><td>Cups completed</td><td>{number(p.stats.grandPrix)}</td></tr>
                    {Object.entries(GRAND_PRIX).map(([id, cup]) => <tr key={id}><td>{cup.name}</td><td>{TROPHY[p.trophies[id]] ? `${TROPHY[p.trophies[id]]} trophy` : 'No trophy yet'}</td></tr>)}
                  </tbody></table>
                  <p><small>Counted from 8 December 2026: races before then are on the Leaderboards.</small></p>
                </section>
              )}
            </div>
          </>
        )}
        <button className="zr-btn zr-btn--yellow" data-pad-first="" data-pad-back="" onClick={close}>Done</button>
        {/* the account box: email, Sign Out, Delete account */}
        {user && openAccount && <button className="zr-btn zr-btn--quiet zr-btn--small" onClick={openAccount}>Account · Sign Out</button>}
      </div>
    </div>
  );
}
