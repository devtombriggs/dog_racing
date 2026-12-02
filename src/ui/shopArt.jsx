import { useEffect, useState } from 'react';
import { DOGS } from '../config/dogs.js';
import { SHOP_ITEM } from '../../shared/shop.js';
import { thumb, makeThumb } from '../cosmetics/thumbs.js';
import { SKINS } from '../cosmetics/skins.js';

// Pictures for the Shop and the Garage: the coin, and each thing that can be bought.
export const Coin = ({ className = '' }) => <img className={`zr-coin ${className}`} src="/ui/coin.webp" alt="" draggable="false" />;
/** An amount of coins, with the coin beside it */
export const Coins = ({ amount, className = '' }) => (
  <span className={`zr-coins ${className}`}><Coin /><b>{Number(amount ?? 0).toLocaleString('en-GB')}</b><span className="zr-sr"> coins</span></span>
);

/** The switch at the top of the Shop and the Garage: the same place on both, so going between them is one press (at: 'shop' | 'garage') */
export const ShopSwitch = ({ session, at }) => (
  <div className="zr-switch" role="group" aria-label="Shop or Garage">
    <button className={`zr-switch__side${at === 'shop' ? ' zr-switch__side--on' : ''}`} aria-pressed={at === 'shop'} onClick={() => { if (at !== 'shop') session.openShop(); }}>Shop<small>Buy</small></button>
    <button className={`zr-switch__side${at === 'garage' ? ' zr-switch__side--on' : ''}`} aria-pressed={at === 'garage'} onClick={() => { if (at !== 'garage') session.openGarage(); }}>Garage<small>Dress your dogs</small></button>
  </div>
);

const portrait = dogId => DOGS[dogId]?.portrait.replace(/\.png.*$/, '.webp');

/** The picture of something from the shop: a dog's portrait for a character; for anything worn, the thing itself (cosmetics/thumbs.js) */
export function ItemArt({ id }) {
  const item = SHOP_ITEM[id];
  const [made, setMade] = useState(null);
  useEffect(() => {
    if (!item || item.kind === 'character' || item.slot === 'skin') return undefined;
    let wanted = true;
    makeThumb(id, item.slot).then((picture) => { if (wanted) setMade({ id, picture }); });
    return () => { wanted = false; };
  }, [id, item]);
  const picture = made?.id === id ? made.picture : thumb(id);
  // (a skin: a patch of its fur)
  if (item?.slot === 'skin') return <span className={`zr-item__art zr-item__art--${item.rarity}`}><img className="zr-item__fur" src={SKINS[id]?.coat} alt="" draggable="false" /></span>;
  if (item?.kind === 'character') return <img className="zr-item__art zr-item__art--dog" src={portrait(item.dog)} alt="" draggable="false" />;
  return <span className={`zr-item__art zr-item__art--${item?.rarity ?? 'common'}`}>{picture ? <img src={picture} alt="" draggable="false" /> : <span className="zr-item__wait" aria-hidden="true" />}</span>;
}
