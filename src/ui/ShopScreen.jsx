import { useEffect, useState } from 'react';
import { DOGS } from '../config/dogs.js';
import { SHOP_ITEMS, RARITY, PLACE_COINS } from '../../shared/shop.js';
import { account } from '../session/account.js';
import { sfx } from '../audio/sfx.js';
import { useAccount } from './useAccount.js';
import { Coins, ItemArt, ShopSwitch } from './shopArt.jsx';
import { DogPreview } from './DogPreview.jsx';

// The Shop (Tom, 2026-11-26): spend the coins races pay on characters and things to wear.  What is bought is put on in
// the Garage.  The prices and what a race pays are in shared/shop.js; the server does the buying (server/db.js `buy`).
// One shelf at a time (Tom, 2026-12-02: "fill the game with content"): there are too many things now for one page.
const SHELVES = [
  { id: 'character', title: 'Dogs', note: 'New dogs to race as', has: item => item.kind === 'character' },
  { id: 'skin', title: 'Skins', note: 'A dog’s own coat in another colour', has: item => item.slot === 'skin' },
  { id: 'head', title: 'Hats', note: 'On the head', has: item => item.slot === 'head' },
  { id: 'neck', title: 'Neck', note: 'Collars, bandanas and bows', has: item => item.slot === 'neck' },
  { id: 'back', title: 'Back', note: 'Capes, wings and things to carry: you see these most in a race', has: item => item.slot === 'back' },
  { id: 'body', title: 'Coats', note: 'Coats and jumpers', has: item => item.slot === 'body' },
  { id: 'ride', title: 'Rides', note: 'What your dog hops on to for a drift', has: item => item.slot === 'ride' },
  { id: 'trail', title: 'Trails', note: 'The look of your drift sparks and boost trail', has: item => item.slot === 'trail' },
];
const RARITY_ORDER = Object.keys(RARITY);
// The Shop's model (Tom, 2026-12-02: "you should be able to try things on a dog before buying them... a dummy dog that lets you
// try on"): Poppy's model in a golden coat, who wears whatever is picked.  (Pippa models what only Pippa can wear)
const MODEL = { dog: 'black_lab', coat: '/models/model_dog_coat.jpg', name: 'Biscuit' };
const names = dogs => dogs.map(dog => DOGS[dog]?.displayName ?? dog).join(', ');
// (who cannot wear a thing is not said on every card: the Garage only offers a dog what it can wear)
const fits = item => (item.kind === 'accessory' && item.dogs ? `Only for ${names(item.dogs)}` : null);

export function ShopScreen({ session, state }) {
  const { user, wallet } = useAccount();
  const [busy, setBusy] = useState(null), [problem, setProblem] = useState(''), [bought, setBought] = useState(null), [shelf, setShelfNow] = useState(state?.shopTab ?? 'head');
  // (the Garage opens on the same kind of thing: session.state.shopTab)
  const setShelf = (id) => { setShelfNow(id); session.set({ shopTab: id }); };
  const [tried, setTried] = useState({});          // what the model has on: { slot: item id }, and `dog` for a character being looked at
  useEffect(() => { account.refresh(); }, []);          // (the purse as it is now)

  const coins = wallet?.coins ?? 0, owned = wallet?.owned ?? [];
  const buy = async (item) => {
    setBusy(item.id); setProblem(''); setBought(null);
    try { await account.buy(item.id); setBought(item); sfx.play('buy'); } catch (error) { setProblem(error.message); }
    setBusy(null);
  };
  const open = SHELVES.find(each => each.id === shelf) ?? SHELVES[0];
  const tryOn = item => setTried(now => (item.kind === 'character' ? { dog: now.dog === item.dog ? null : item.dog }
    : { ...now, dog: null, own: item.dogs?.[0] ?? null, [item.slot]: now[item.slot] === item.id ? undefined : item.id }));
  const { dog: looking, own, ...wearing } = tried;
  const worn = Object.fromEntries(Object.entries(wearing).filter(([, id]) => id));
  const stage = looking ? { dogId: looking } : own && Object.values(worn).some(id => SHOP_ITEMS.find(item => item.id === id)?.dogs) ? { dogId: own } : { dogId: MODEL.dog, coat: MODEL.coat };
  const items = SHOP_ITEMS.filter(open.has).sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || a.price - b.price);

  return (
    <div className="zr-page">
      <div className="zr-card zr-shop">
        <header className="zr-shop__head">
          <ShopSwitch session={session} at="shop" />
          {user ? <Coins amount={coins} className="zr-coins--purse" /> : null}
        </header>
        <p className="zr-shop__you">
          {user ? <>Win coins by racing: <b>{PLACE_COINS[0]}</b> for a win down to <b>{PLACE_COINS.at(-1)}</b> for last, and less against easier computer dogs.</>
            : 'Sign in on the home screen to win coins from your races and spend them here.'}
        </p>
        {problem && <p className="zr-shop__problem" role="alert">{problem}</p>}
        {bought && (
          <p className="zr-shop__bought" role="status">
            <b>{bought.name}</b> is yours!{' '}
            {bought.kind === 'character' ? 'Pick them on the dog screen.' : <button className="zr-link" onClick={() => session.openGarage(bought.dogs?.[0] ?? null)}>Put it on in the Garage →</button>}
          </p>
        )}
        <div className="zr-pills" role="tablist" aria-label="Shelves">
          {SHELVES.map((each) => {
            const all = SHOP_ITEMS.filter(each.has), mine = all.filter(item => owned.includes(item.id)).length;
            return (
              <button key={each.id} role="tab" aria-selected={each.id === open.id} className={`zr-pill${each.id === open.id ? ' zr-pill--on' : ''}`} onClick={() => setShelf(each.id)}>
                {each.title}<small>{mine}/{all.length}</small>
              </button>
            );
          })}
        </div>
        <div className="zr-shop__split">
        <aside className="zr-shop__stage" aria-label="Try it on">
          <DogPreview key={`${stage.dogId}-${stage.coat ?? ''}`} dogId={stage.dogId} coat={stage.coat ?? null} cosmetics={looking ? {} : worn} />
          <p>{looking ? DOGS[looking]?.displayName : stage.coat ? <>{MODEL.name} is modelling{Object.keys(worn).length ? '' : ': pick something'}</> : `${DOGS[stage.dogId]?.displayName} is modelling`}</p>
          {Object.keys(worn).length > 0 && !looking && <button className="zr-link" onClick={() => setTried({})}>Take it all off</button>}
        </aside>
        <div className="zr-shop__body">
          <section className="zr-shelf" aria-label={open.title}>
            <p className="zr-shelf__note">{open.note}</p>
            <div className={`zr-shelf__items${open.id === 'character' ? ' zr-shelf__items--wide' : ''}`}>
              {items.map((item) => {
                const mine = owned.includes(item.id), short = item.price - coins;
                return (
                  <article key={item.id} className={`zr-item${mine ? ' zr-item--owned' : ''}${item.rarity ? ` zr-item--${item.rarity}` : ''}${(item.slot ? worn[item.slot] === item.id : looking === item.dog) ? ' zr-item--trying' : ''}`}>
                    <button className="zr-item__try" onClick={() => tryOn(item)} aria-label={item.kind === 'character' ? `Look at ${item.name}` : `Try on ${item.name}`} title={item.kind === 'character' ? 'Have a look' : 'Try it on'}><ItemArt id={item.id} /></button>
                    {item.rarity && <span className={`zr-rarity zr-rarity--${item.rarity}`}>{RARITY[item.rarity].name}</span>}
                    <h3>{item.name}</h3>
                    <p>{item.blurb}</p>
                    {fits(item) && <p className="zr-item__fits">{fits(item)}</p>}
                    {mine ? <span className="zr-item__owned">Owned ✓</span> : (
                      <button className="zr-btn zr-btn--yellow zr-btn--small" disabled={!user || busy !== null || short > 0} onClick={() => buy(item)}
                        aria-label={`Buy ${item.name} for ${item.price} coins`}>
                        <Coins amount={item.price} />
                      </button>
                    )}
                    {!mine && user && short > 0 && <small className="zr-item__short">{short.toLocaleString('en-GB')} more to go</small>}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
        </div>
        <footer className="zr-shop__foot">
          <button className="zr-btn zr-btn--quiet" data-pad-back="" data-pad-first="" onClick={session.backToMenu}>← Back</button>
        </footer>
      </div>
    </div>
  );
}
