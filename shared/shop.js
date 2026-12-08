// Coins, the Shop and the Garage (Tom, 2026-11-26): "the coins for currency, you gain these for coming in different positions.
// You have a shop where you can purchase new skins, characters for this currency, skins and characters should be harder and cost
// more, silly stuff like santa hat and a dog coat should be cheaper... a dog garage where you can equip what you've just bought."
//
// Pure JavaScript, no dependencies: the SAME file runs in the game and on the server.  The server decides everything that
// matters (what a race pays, what is owned, what is worn); the game only shows it.
//
// What things cost, against what a race pays.  A race pays 15 to 100 coins (about 55 for a middling result), so:
//   a common accessory             300 to 500     five to ten races
//   a rare one                     700            about a dozen
//   an epic one                    1,500          about thirty
//   a legendary one                3,000          about fifty-five
//   a character                    5,000 to 10,000   ninety races and up (DOG_PRICE: three tiers)
// That is the shape other racing games use: Mario Kart Tour sold ordinary pieces at 500 to 800 coins and its best at 10,000 to
// 12,000, with a few hundred coins to be had from a good race.  The numbers are all here, to be changed in one place.

/** Coins for each finishing place, 1st to 6th.  A dog that had not finished when the race ended gets DID_NOT_FINISH. */
export const PLACE_COINS = [100, 70, 50, 35, 25, 15];
export const DID_NOT_FINISH = 5;
/** Against the computer's dogs alone a race pays this share, by how good they are (so that Easy is not the way to get rich);
 *  a race between two or more people always pays in full. */
export const BOT_LEVEL_SHARE = { easy: 0.5, medium: 0.75, hard: 1, expert: 1 };
/** ...and winning a whole Grand Prix pays this on top */
export const GRAND_PRIX_COINS = [150, 75, 40];

/**
 * What one race pays one player.  place: 1 for the winner.  finished: it crossed the line.  racers: how many dogs were in it
 * (computer dogs counted).  humans: how many people.  botLevel: how good the computer dogs were ('easy' | 'medium' | 'hard').
 */
export function coinsForRace({ place, finished, racers = 6, humans = 1, botLevel = 'hard' }) {
  if (!finished) return DID_NOT_FINISH;
  if (!(place >= 1)) return 0;
  // (a race with nobody to beat pays as last place: alone on the road is not a win)
  const base = racers < 2 ? PLACE_COINS.at(-1) : PLACE_COINS[Math.min(place, PLACE_COINS.length) - 1];
  const share = humans >= 2 ? 1 : BOT_LEVEL_SHARE[botLevel] ?? 1;
  return Math.max(DID_NOT_FINISH, Math.round(base * share / 5) * 5);
}
export const coinsForGrandPrix = place => GRAND_PRIX_COINS[place - 1] ?? 0;

/** Where on a dog something is worn: one thing in each place at a time */
export const SLOTS = { skin: 'Skin', head: 'Head', neck: 'Neck', back: 'Back', body: 'Coat', ride: 'Drift ride', trail: 'Boost trail' };

/** How special a thing is, and so what it costs: the price of each is RARITY[rarity].price unless it has one of its own */
export const RARITY = {
  common: { name: 'Common', price: 300 },
  rare: { name: 'Rare', price: 700 },
  epic: { name: 'Epic', price: 1500 },
  legendary: { name: 'Legendary', price: 3000 },
};

// Who cannot wear what (Blackbeard and Revenant wear their own on head and back, which a thing from the Shop takes the place
// of: src/config/dogs.js `gear`): Merlin has a hat and a robe of his own; Jimmy wears his suit and pulls his cart; Enzo slides on his
// belly, the twins ride each other and Jimmy has his wheels, so none of those three has any use for something to skid on
const NO_HAT = ['merlin'], NO_COAT = ['merlin', 'jimmy', 'revenant', 'leo', 'grim', 'aztec', 'sarge'], NO_RIDE = ['enzo', 'baz_naz', 'jimmy'];
const worn = (slot, rarity, notDogs) => (id, name, blurb, extra = {}) => ({ id, kind: 'accessory', slot, rarity, name, blurb, price: RARITY[rarity].price, ...(notDogs ? { notDogs } : {}), ...extra });
/** What a dog costs, by its tier */
export const DOG_PRICE = { standard: 5000, rare: 7500, legend: 10000 };
const DOG_TITLE = { ziggy: 'Ziggy', nacho: 'Nacho', merlin: 'Merlin', blackbeard: 'Blackbeard', revenant: 'Revenant', aztec: 'Aztec', leo: 'Leo', grim: 'Grim' };
const dogItem = (dog, tier, blurb) => ({ id: `dog_${dog}`, kind: 'character', dog, tier, name: DOG_TITLE[dog], blurb, price: DOG_PRICE[tier] });
const hat = rarity => worn('head', rarity, NO_HAT), neck = rarity => worn('neck', rarity), back = rarity => worn('back', rarity);
const coat = rarity => worn('body', rarity, NO_COAT), ride = rarity => worn('ride', rarity, NO_RIDE), trail = rarity => worn('trail', rarity);

/**
 * Everything in the shop.
 *   kind       'accessory' (worn: it has a `slot`), 'skin' (none yet) or 'character' (a dog to race as: `dog`)
 *   rarity     a key of RARITY (accessories)
 *   dogs       the dogs that can wear it (left out: every dog), and notDogs: the dogs that cannot
 *   price      in coins
 * How each thing looks is in src/cosmetics/ (hats.js, neckwear.js, backpieces.js, coats.js, rides.js, trails.js), by its id.
 */
export const SHOP_ITEMS = [
  // ---- skins: a dog's own coat in another colour (src/cosmetics/skins.js).  Poppy's first: a Labrador comes in three
  { id: 'skin_lab_golden', kind: 'accessory', slot: 'skin', rarity: 'epic', dogs: ['black_lab'], name: 'Golden Poppy', blurb: 'Poppy as a yellow Labrador.', price: 2000 },
  { id: 'skin_lab_chocolate', kind: 'accessory', slot: 'skin', rarity: 'epic', dogs: ['black_lab'], name: 'Chocolate Poppy', blurb: 'Poppy as a chocolate Labrador.', price: 2000 },
  { id: 'skin_lab_snow', kind: 'accessory', slot: 'skin', rarity: 'epic', dogs: ['black_lab'], name: 'Snowy Poppy', blurb: 'Poppy in a coat as white as Frostpeak.', price: 2000 },
  // ---- hats
  hat('common')('hat_santa', 'Santa Hat', 'Red velvet, white fur, and it stays on round every corner.', { price: 300 }),
  hat('common')('hat_party', 'Party Hat', 'Every race is somebody’s birthday.'),
  hat('common')('hat_cone', 'Traffic Cone', 'Borrowed from the Bypass. They will not miss it.'),
  hat('common')('hat_bobble', 'Bobble Hat', 'Hand-knitted, with a pompom the size of a tennis ball.'),
  hat('common')('hat_chef', 'Chef’s Hat', 'For the dog who is only here for the treats.'),
  hat('common')('hat_horns', 'Little Devil Horns', 'For dogs who chew the furniture and are not sorry.'),
  hat('common')('hat_bunny', 'Bunny Ears', 'They flop about when you run.'),
  hat('common')('hat_flowers', 'Flower Crown', 'Fresh from the Dales.'),
  hat('rare')('hat_cowboy', 'Cowboy Hat', 'This track ain’t big enough for the six of us.'),
  hat('rare')('hat_top', 'Top Hat', 'Silk. Terribly smart.'),
  hat('rare')('hat_propeller', 'Propeller Cap', 'The faster you go, the faster it spins.'),
  hat('rare')('hat_pirate', 'Pirate Hat', 'Arrr. Chase the treasure, bury the bones.'),
  hat('rare')('hat_wizard', 'Wizard Hat', 'Stars, moons and a crooked point.'),
  hat('rare')('hat_sombrero', 'Sombrero', 'Woven straw and a brim as wide as the road.'),
  hat('rare')('hat_jockey', 'Jockey Cap', 'Racing silks and goggles. You are the horse now.'),
  hat('epic')('hat_viking', 'Viking Helmet', 'Steel, bronze and two enormous horns.'),
  hat('epic')('hat_unicorn', 'Unicorn Horn', 'Pearly, twisted, and it glows a little.'),
  hat('epic')('hat_halo', 'Halo', 'For very, very good dogs. It floats.'),
  hat('legendary')('hat_crown', 'Royal Crown', 'Gold, jewels, velvet and ermine. Top dog.'),
  // ---- round the neck
  neck('common')('neck_bandana', 'Red Bandana', 'A spotted neckerchief. The classic.'),
  neck('common')('neck_bandana_blue', 'Blue Bandana', 'The same, in blue with gold spots.'),
  neck('common')('neck_bowtie', 'Bow Tie', 'Black tie. For podiums.'),
  neck('common')('neck_bowtie_spots', 'Spotty Bow Tie', 'Red with white spots, and very large.'),
  neck('common')('neck_bell', 'Bell Collar', 'They will hear you coming.'),
  neck('rare')('neck_spiked', 'Spiked Collar', 'Looks tough. Is a softie.'),
  neck('rare')('neck_scarf', 'Woolly Scarf', 'One end flies out behind you when you run.'),
  neck('rare')('neck_lei', 'Flower Garland', 'Aloha from the Water Park.'),
  neck('rare')('neck_medal', 'Gold Medal', 'First place, worn at all times.'),
  neck('epic')('neck_ruff', 'Ruff', 'Pleated, starched and four hundred years out of fashion.'),
  neck('epic')('neck_mane', 'Lion’s Mane', 'Be the king of Monkey Jungle.'),
  neck('legendary')('neck_bling', 'Bone Bling', 'A fat gold chain with a solid gold bone.'),
  // ---- on the back
  back('common')('back_backpack', 'Backpack', 'Packed lunch: one bone.'),
  back('common')('back_fin', 'Shark Fin', 'Everybody out of the water.'),
  back('rare')('back_cape', 'Hero Cape', 'Lies on your back until you run, then it flies.'),
  back('rare')('back_balloons', 'Balloons', 'Three of them, bobbing along behind.'),
  back('rare')('back_dino', 'Dino Spikes', 'Rawr.'),
  back('rare')('back_flag', 'Chequered Flag', 'Bring your own finish line.'),
  back('rare')('back_shell', 'Turtle Shell', 'Slow and steady. Well, steady.'),
  back('rare')('back_surfboard', 'Surfboard', 'Strapped on, ready for Modbury.'),
  back('epic')('back_cape_royal', 'Royal Cape', 'Purple, silver-lined, fit for a champion.'),
  back('epic')('back_wings_bat', 'Bat Wings', 'They flap. Spooky.'),
  back('epic')('back_wings_butterfly', 'Butterfly Wings', 'They flutter. Fabulous.'),
  back('epic')('back_jetpack', 'Jetpack', 'Twin tanks. The flames roar when you are flat out.'),
  back('epic')('back_rocket', 'Rocket', 'Strapped to a firework. What could go wrong.'),
  back('legendary')('back_wings_angel', 'Angel Wings', 'Feathered and white, and they beat as you run.'),
  // ---- coats
  coat('common')('coat_pippa', 'Pippa’s Winter Coat', 'A quilted red coat, made to measure for Pippa.', { dogs: ['gsp'], notDogs: undefined, price: 500 }),
  coat('common')('coat_rain', 'Raincoat', 'Shiny yellow. For Mud Run days.'),
  coat('common')('coat_dots', 'Polka Dot Coat', 'Pink with white spots.'),
  coat('common')('coat_hivis', 'Hi-Vis Vest', 'Safety first. Speed second.'),
  coat('rare')('coat_puffer', 'Puffer Jacket', 'Padded blue with a gold trim.'),
  coat('rare')('coat_tartan', 'Tartan Jacket', 'Proper country wear.'),
  coat('rare')('coat_bee', 'Bee Jumper', 'Bzzz. Black and yellow stripes.'),
  coat('rare')('coat_xmas', 'Christmas Jumper', 'Knitted by a grandmother, worn with pride.'),
  coat('rare')('coat_camo', 'Camo Jacket', 'They will never see you coming.'),
  coat('epic')('coat_rainbow', 'Rainbow Knit', 'Every colour, one after the other.'),
  coat('epic')('coat_hero', 'Star Suit', 'Blue with white stars and a red trim.'),
  coat('epic')('coat_tux', 'Tuxedo', 'Black with a white trim. Very formal.'),
  // ---- to drift on
  ride('common')('ride_lid', 'Bin Lid', 'It spins. It scrapes. It works.'),
  ride('common')('ride_leaf', 'Autumn Leaf', 'A very big leaf.'),
  ride('rare')('ride_skate', 'Skateboard', 'Green deck, grip tape, four wheels.'),
  ride('rare')('ride_surf', 'Surfboard', 'Hang twenty.'),
  ride('rare')('ride_sled', 'Wooden Sled', 'Red runners, straight from Frostpeak.'),
  ride('rare')('ride_bone', 'Giant Bone', 'Why bury it when you can ride it.'),
  ride('rare')('ride_pizza', 'Pizza Slice', 'Pepperoni. Still warm.'),
  ride('epic')('ride_hover', 'Hoverboard', 'No wheels. Neon underneath.'),
  ride('epic')('ride_cloud', 'Cloud', 'Soft, fluffy, and it floats.'),
  ride('legendary')('ride_carpet', 'Magic Carpet', 'It ripples as it flies.'),
  ride('legendary')('ride_ufo', 'Flying Saucer', 'Take me to your treats.'),
  // ---- boost trails
  trail('common')('trail_pink', 'Pink Sparks', 'Your drift sparks and boost trail, in pink.'),
  trail('common')('trail_green', 'Green Sparks', 'Your drift sparks and boost trail, in toxic green.'),
  trail('common')('trail_gold', 'Gold Sparks', 'Your drift sparks and boost trail, in gold.'),
  trail('rare')('trail_stars', 'Star Trail', 'A trail of stars.'),
  trail('rare')('trail_hearts', 'Heart Trail', 'A trail of hearts that float away.'),
  trail('rare')('trail_paws', 'Paw Print Trail', 'A trail of paw prints.'),
  trail('rare')('trail_bubbles', 'Bubble Trail', 'A trail of bubbles.'),
  trail('rare')('trail_snow', 'Snowflake Trail', 'A trail of snowflakes.'),
  trail('epic')('trail_bones', 'Bone Trail', 'A trail of little bones.'),
  trail('epic')('trail_fire', 'Fire Trail', 'A trail of flames.'),
  trail('epic')('trail_notes', 'Music Trail', 'A trail of notes.'),
  trail('epic')('trail_confetti', 'Confetti Trail', 'A party wherever you skid.'),
  trail('legendary')('trail_rainbow', 'Rainbow Sparks', 'Every colour at once.'),
  // The dogs to unlock (Tom, 2026-11-26; the tiers, 2026-12-02).  Tom, 2026-12-08: "The most high quality dogs should be grim,
  // ridgeback, revenant and merlin... with aztec, blackbeard etc... below", and Berri, Barney, Roxy and Sarge are free.  So:
  // Ziggy and Nacho at the first price, Blackbeard and Aztec at the second, Merlin, Leo, Grim and Revenant at the top one
  // (Merlin going up a tier is my reading of that).  DOG_PRICE above has the three prices
  dogItem('ziggy', 'standard', 'The whippet. Lightning Run: for a few seconds she is faster than anything on four legs.'),
  dogItem('nacho', 'standard', 'The chihuahua. Gigante Mode: he grows as big as a horse and flattens whoever is in his way. Fits down Ralph’s burrows.'),
  dogItem('merlin', 'legend', 'The Brussels griffon wizard. Every special he is given is that of a dog in the race with him, or his own Hocus Croakus.'),
  dogItem('blackbeard', 'rare', 'The pirate Schipperke. Broadside: he sails his ship up the road, faster, firing a cannon at every dog that comes in range.'),
  dogItem('aztec', 'rare', 'The Xolo. Call of the Ancestors: the spirits of his ancestors run with him, and every dog that comes near gets an arrow or a spear.'),
  dogItem('leo', 'legend', 'The lion ridgeback. Lion’s Pride: he becomes a golden lion, much faster, and any dog in his way is knocked flying.'),
  dogItem('grim', 'legend', 'The reaper’s hound. Reaper’s Toll: a burst of spectral speed, then his scythe sends the dog nearest him to the very back of the race.'),
  dogItem('revenant', 'legend', 'The cyber Dobermann. Death Grip: every dog he can see ahead is lifted into the air and hit with a laser, and he steps out of a puff of smoke in 2nd. Never from 1st or 2nd.'),
];
for (const item of SHOP_ITEMS) if (item.notDogs === undefined) delete item.notDogs;
// Dogs that were sold once and are free now (Tom, 2026-12-08: "make Berri, the Basset hound, Roxy the boxer and the army dog
// free"): what each cost.  A player who bought one is given that back the next time their wallet is read (server/db.js)
export const FREED_DOGS = { dog_barney: 5000, dog_berri: 5000, dog_roxy: 5000 };
export const SHOP_ITEM = Object.fromEntries(SHOP_ITEMS.map(item => [item.id, item]));

/** The dogs that have to be bought before they can be raced: { dog: item id } */
export const LOCKED_DOGS = Object.fromEntries(SHOP_ITEMS.filter(item => item.kind === 'character').map(item => [item.dog, item.id]));
/** May a player who owns these item ids race as this dog? */
export const dogUnlocked = (dog, owned = []) => !LOCKED_DOGS[dog] || owned.includes(LOCKED_DOGS[dog]);
/** Can this dog wear this thing? */
export const fitsDog = (item, dog) => item?.kind === 'accessory' && (!item.dogs || item.dogs.includes(dog)) && !item.notDogs?.includes(dog);

/**
 * What a dog is wearing, from what its player has put on it: { head: 'hat_santa', ... } with nothing in it that is not owned,
 * does not exist or does not fit.  equipped: { dog: { slot: item id } }
 */
export function cosmeticsFor(dog, owned = [], equipped = {}) {
  const out = {};
  for (const [slot, id] of Object.entries(equipped?.[dog] ?? {})) {
    const item = SHOP_ITEM[id];
    if (item && item.slot === slot && SLOTS[slot] && owned.includes(id) && fitsDog(item, dog)) out[slot] = id;
  }
  return out;
}
