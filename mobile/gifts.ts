// 500 gifts: 4 screens x 25 pictures x 5 editions, plus the 3 royal gifts. Prices match src/gifts.rs.
export type Gift = { id: number; icon: string; name: string; price: number; tab: number; image?: number };
export const TABS = ['Basic', 'Luxury', 'Premium', 'Couple', 'Royal'];
const ICONS = [
  '🌹,🌷,🌻,🌸,🍫,🍭,🍦,🧁,☕,🍕,🍔,🍉,🎈,🎀,🧸,⚽,🏏,🎸,🎤,🫏,🩴,🐱,🐰,🦋,🌙',
  '⌚,👜,👠,🕶️,💄,👗,🎩,📱,💻,📷,🎧,🎮,🏍️,🚗,🚙,🛵,🚤,🏎️,🎹,🏆,🥇,💰,💵,🛍️,🍾',
  '💎,👑,🦁,🐯,🐉,🦅,🦄,🐎,🐘,🦚,🚀,🛸,✈️,🚁,🛥️,🚢,🏰,🏯,🕌,🗼,🌋,🌌,☄️,🔱,⚜️',
  '❤️,💖,💘,💝,💞,💕,💍,💐,💌,😘,🥰,😍,💑,👩‍❤️‍👨,💏,🕊️,🦢,🎠,🎡,🌈,🌅,🏝️,🕯️,🫶,🤝',
].map((x) => x.split(','));
const EDITIONS = ['', 'Silver ', 'Gold ', 'Diamond ', 'Legend '];
const STEP = [100, 2000, 100000, 5000];

export const GIFTS: Gift[] = ICONS.flatMap((icons, tab) => Array.from({ length: 125 }, (_, n) => ({
  id: tab * 125 + n, tab, icon: icons[n % 25], name: `${EDITIONS[Math.floor(n / 25)]}${icons[n % 25]}`, price: STEP[tab] * (n + 1),
})));
GIFTS.push(
  { id: 500, tab: 4, icon: '💑', name: 'Royal Love', price: 100000000, image: require('./assets/gifts/love.jpg') },
  { id: 501, tab: 4, icon: '🏎️', name: 'Royal Car', price: 500000000, image: require('./assets/gifts/car.jpg') },
  { id: 502, tab: 4, icon: '🏰', name: 'Royal Castle', price: 2000000000, image: require('./assets/gifts/castle.jpg') },
);
const short = (n: number) => Math.floor(n * 100) / 100;
export const coins = (n: number) => (n >= 1e12 ? `${short(n / 1e12)}T` : n >= 1e9 ? `${short(n / 1e9)}B` : n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}K` : `${n}`);
