import { useEffect, useState } from 'react';
import { DOGS } from '../config/dogs.js';
import { SHOP_ITEMS, SLOTS, RARITY, dogUnlocked, fitsDog, cosmeticsFor } from '../../shared/shop.js';
import { account } from '../session/account.js';
import { sfx } from '../audio/sfx.js';
import { useAccount } from './useAccount.js';
import { Coins, ItemArt, ShopSwitch } from './shopArt.jsx';
import { DogPreview } from './DogPreview.jsx';

// The Garage (Tom, 2026-11-26: "a dog garage or something where you can equip what you've just bought"): pick a dog, see it,
// and put on it what has been bought in the Shop.  One thing in each place (head, neck, back, coat, ride, trail) at a time;
// what a dog wears is kept with the account, and every player sees it in a race.
// Anything not yet bought can be tried on here first (2026-12-02): the dog wears it in the Garage, and it can be bought there.
const DOG_IDS = Object.keys(DOGS).sort((a, b) => DOGS[a].displayName.localeCompare(DOGS[b].displayName));
const portrait = dogId => DOGS[dogId]?.portrait.replace(/\.png.*$/, '.webp');
const RARITY_ORDER = Object.keys(RARITY);

export function GarageScreen({ session, state }) {
  const { user, wallet } = useAccount();
  const owned = wallet?.owned ?? [], equipped = wallet?.equipped ?? {}, coins = wallet?.coins ?? 0;
  const dogs = DOG_IDS.filter(id => dogUnlocked(id, owned));
  const [dog, setDog] = useState(() => (dogs.includes(state.garageDog) ? state.garageDog : dogs.includes('gsp') ? 'gsp' : dogs[0]));
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [slot, setSlotNow] = useState(SLOTS[state.shopTab] ? state.shopTab : 'head'), [trying, setTrying] = useState(null);
  // (the Shop opens on the same kind of thing: session.state.shopTab)
  const setSlot = (id) => { setSlotNow(id); session.set({ shopTab: id }); };
  useEffect(() => { account.refresh(); }, []);

  const wearing = cosmeticsFor(dog, owned, equipped);
  const tried = trying && fitsDog(trying, dog) && !owned.includes(trying.id) ? trying : null;
  const shown = tried ? { ...wearing, [tried.slot]: tried.id } : wearing;
  const put = async (where, itemId) => {
    setBusy(true); setProblem(''); setTrying(null);
    try { await account.equip(dog, where, itemId); } catch (error) { setProblem(error.message); }
    setBusy(false);
  };
  const buy = async (item) => {
    setBusy(true); setProblem('');
    try { await account.buy(item.id); sfx.play('buy'); await account.equip(dog, item.slot, item.id); setTrying(null); } catch (error) { setProblem(error.message); }
    setBusy(false);
  };
  const forSlot = SHOP_ITEMS.filter(item => fitsDog(item, dog) && item.slot === slot).sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || a.price - b.price);
  const mine = forSlot.filter(item => owned.includes(item.id)), others = forSlot.filter(item => !owned.includes(item.id));

  return (
    <div className="zr-page">
      <div className="zr-card zr-garage">
        <header className="zr-shop__head">
          <ShopSwitch session={session} at="garage" />
          {user ? <Coins amount={coins} className="zr-coins--purse" /> : null}
        </header>
        {problem && <p className="zr-shop__problem" role="alert">{problem}</p>}
        <div className="zr-garage__body">
          <div className="zr-garage__dogs" role="group" aria-label="Choose a dog">
            {dogs.map(id => (
              <button key={id} className={`zr-garage__dog${id === dog ? ' zr-garage__dog--on' : ''}`} aria-pressed={id === dog} onClick={() => { setDog(id); setProblem(''); session.set({ garageDog: id }); }} title={DOGS[id].displayName}>
                <img src={portrait(id)} alt={DOGS[id].displayName} draggable="false" />
              </button>
            ))}
          </div>
          <div className="zr-garage__stage">
            <DogPreview key={dog} dogId={dog} cosmetics={shown} />
            <h2>{DOGS[dog].displayName}</h2>
            {tried && (
              <div className="zr-garage__try" role="status">
                <span>Trying on <b>{tried.name}</b></span>
                <button className="zr-btn zr-btn--yellow zr-btn--small" disabled={!user || busy || tried.price > coins} onClick={() => buy(tried)} aria-label={`Buy ${tried.name} for ${tried.price} coins`}>
                  Buy <Coins amount={tried.price} />
                </button>
                {user && tried.price > coins && <small>{(tried.price - coins).toLocaleString('en-GB')} more to go</small>}
              </div>
            )}
          </div>
          <div className="zr-garage__slots">
            <div className="zr-pills zr-pills--small" role="tablist" aria-label="Where it is worn">
              {Object.entries(SLOTS).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={id === slot} className={`zr-pill${id === slot ? ' zr-pill--on' : ''}${wearing[id] ? ' zr-pill--worn' : ''}`} onClick={() => { setSlot(id); setTrying(null); }}>{label}</button>
              ))}
            </div>
            <section className="zr-slot" aria-label={SLOTS[slot]}>
              <div className="zr-slot__items">
                <button className={`zr-wear${!wearing[slot] && !tried ? ' zr-wear--on' : ''}`} aria-pressed={!wearing[slot]} disabled={busy || !user} onClick={() => put(slot, null)}>
                  <span className="zr-item__art zr-item__art--none" aria-hidden="true">∅</span><span>Nothing</span>
                </button>
                {mine.map(item => (
                  <button key={item.id} className={`zr-wear${wearing[slot] === item.id && !tried ? ' zr-wear--on' : ''}`} aria-pressed={wearing[slot] === item.id} disabled={busy} onClick={() => put(slot, item.id)}>
                    <ItemArt id={item.id} /><span>{item.name}</span>
                  </button>
                ))}
                {others.map(item => (
                  <button key={item.id} className={`zr-wear zr-wear--shop${tried?.id === item.id ? ' zr-wear--trying' : ''}`} onClick={() => setTrying(tried?.id === item.id ? null : item)} title="Try it on">
                    <ItemArt id={item.id} /><span>{item.name}<small className={`zr-rarity zr-rarity--${item.rarity}`}>{RARITY[item.rarity]?.name}</small></span><Coins amount={item.price} />
                  </button>
                ))}
                {forSlot.length === 0 && <p className="zr-shop__you">{DOGS[dog].displayName} has no use for one of these.</p>}
              </div>
            </section>
            {!user && <p className="zr-shop__you">Sign in on the home screen to buy things and dress your dogs.</p>}
          </div>
        </div>
        <footer className="zr-shop__foot">
          <button className="zr-btn zr-btn--quiet" data-pad-back="" data-pad-first="" onClick={session.backToMenu}>← Back</button>
        </footer>
      </div>
    </div>
  );
}
