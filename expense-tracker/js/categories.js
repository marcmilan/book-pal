// categories.js — Category definitions and merchant-based category guesser

const CATEGORIES = [
  {
    name: 'Food & Dining',
    icon: '🍽️',
    keywords: [
      'restaurant', 'cafe', 'bistro', 'diner', 'eatery', 'grill', 'kitchen',
      'pizza', 'burger', 'sushi', 'taco', 'ramen', 'noodle', 'bbq', 'wings',
      'sandwich', 'bagel', 'deli', 'burritos', 'thai', 'chinese', 'indian',
      'mexican', 'italian', 'steakhouse', 'seafood',
      // Chains
      'mcdonalds', 'mcdonald\'s', 'subway', 'chipotle', 'panera', 'chick-fil-a',
      'chickfila', 'olive garden', 'chilis', "chili's", 'applebees', "applebee's",
      'wendys', "wendy's", 'burger king', 'taco bell', 'dominos', "domino's",
      'papa johns', "papa john's", 'pizza hut', 'five guys', 'shake shack',
      'in-n-out', 'wingstop', 'panda express', 'popeyes', 'kfc', 'arby\'s',
      'arbys', 'jersey mikes', "jersey mike's", 'firehouse subs', 'jimmy johns',
      "jimmy john's", 'potbelly', 'qdoba', 'moes', "moe's",
    ],
  },
  {
    name: 'Groceries',
    icon: '🛒',
    keywords: [
      'grocery', 'supermarket', 'market', 'foods', 'fresh', 'organic',
      'whole foods', 'trader joes', "trader joe's", 'safeway', 'kroger',
      'publix', 'wegmans', 'heb', 'albertsons', 'vons', 'ralphs', 'fred meyer',
      'giant', 'stop & shop', 'hannaford', 'meijer', 'winco', 'aldi',
      'lidl', 'sprouts', 'natural grocers', 'freshthyme', 'earthfare',
      'costco', "sam's club", 'bjs', 'bj\'s', 'food lion', 'harris teeter',
      'winn-dixie', 'piggly wiggly', 'fareway', 'hy-vee',
    ],
  },
  {
    name: 'Coffee & Drinks',
    icon: '☕',
    keywords: [
      'coffee', 'cafe', 'roast', 'espresso', 'brew', 'boba', 'tea', 'smoothie',
      'juice', 'beverage',
      'starbucks', 'dunkin', "dunkin'", 'peets', "peet's", 'dutch bros',
      'tim hortons', 'caribou', 'philz', 'blue bottle', 'intelligentsia',
      'biggby', 'scooters', "scooter's", 'coffee bean', 'second cup',
      'jamba', 'smoothie king', 'tropical smoothie', 'planet smoothie',
    ],
  },
  {
    name: 'Transportation',
    icon: '🚗',
    keywords: [
      'gas', 'fuel', 'station', 'parking', 'toll', 'transit', 'metro',
      'subway station', 'bus', 'rail', 'transport',
      'uber', 'lyft', 'taxi', 'cab',
      'shell', 'chevron', 'exxon', 'mobil', 'bp', '76 station', 'arco',
      'marathon', 'sunoco', 'circle k', 'speedway', 'wawa', 'sheetz',
      'casey\'s', 'caseys', 'kwik trip', 'pilot', 'flying j',
    ],
  },
  {
    name: 'Shopping',
    icon: '🛍️',
    keywords: [
      'amazon', 'target', 'walmart', 'bestbuy', 'best buy', 'apple store',
      'macys', "macy's", 'nordstrom', 'tj maxx', 'tjmaxx', 'marshalls',
      'ross', 'zara', 'h&m', 'gap', 'old navy', 'banana republic',
      'nike', 'adidas', 'under armour', 'lululemon', 'athleta',
      'home depot', 'lowes', "lowe's", 'ikea', 'bed bath', 'crate barrel',
      'williams sonoma', 'pottery barn', 'wayfair', 'overstock',
      'kohls', "kohl's", 'jcpenney', 'sears', 'dollar tree', 'dollar general',
      'five below', 'michaels', "michael's", 'hobby lobby', 'joann',
      'staples', 'office depot', 'officemax',
    ],
  },
  {
    name: 'Health & Pharmacy',
    icon: '💊',
    keywords: [
      'pharmacy', 'medical', 'clinic', 'hospital', 'health', 'dental',
      'vision', 'optical', 'doctor', 'urgent care', 'lab', 'labs',
      'vitamin', 'supplement', 'wellness',
      'cvs', 'walgreens', 'rite aid', 'duane reade', 'bartell', 'brooks',
      'genoa', 'express scripts',
    ],
  },
  {
    name: 'Entertainment',
    icon: '🎬',
    keywords: [
      'cinema', 'theater', 'theatre', 'movie', 'concert', 'event', 'show',
      'museum', 'zoo', 'aquarium', 'park', 'bowling', 'arcade', 'golf',
      'mini golf', 'escape room', 'trampoline', 'laser tag', 'topgolf',
      'netflix', 'spotify', 'hulu', 'disney', 'apple tv', 'youtube',
      'hbo', 'max', 'paramount', 'peacock', 'amazon prime',
      'ticketmaster', 'eventbrite', 'stubhub', 'amc', 'regal', 'cinemark',
    ],
  },
  {
    name: 'Utilities & Bills',
    icon: '🧾',
    keywords: [
      'electric', 'electricity', 'water', 'sewer', 'gas utility', 'natural gas',
      'internet', 'cable', 'phone bill', 'wireless', 'insurance',
      'att', 'at&t', 'verizon', 't-mobile', 'tmobile', 'sprint',
      'comcast', 'xfinity', 'spectrum', 'cox', 'century link', 'centurylink',
      'pg&e', 'con ed', 'coned', 'duke energy', 'dominion', 'dte',
      'geico', 'progressive', 'state farm', 'allstate', 'usaa',
    ],
  },
  {
    name: 'Travel & Hotels',
    icon: '✈️',
    keywords: [
      'hotel', 'motel', 'inn', 'resort', 'lodge', 'suites', 'airbnb',
      'airline', 'airlines', 'airport', 'flight', 'rental car',
      'marriott', 'hilton', 'hyatt', 'ihg', 'wyndham', 'best western',
      'holiday inn', 'hampton inn', 'courtyard', 'sheraton', 'westin',
      'delta', 'united', 'southwest', 'american airlines', 'jetblue',
      'spirit', 'frontier', 'alaska', 'hertz', 'enterprise', 'avis',
      'expedia', 'booking.com', 'priceline', 'kayak', 'vrbo',
    ],
  },
  {
    name: 'Other',
    icon: '📦',
    keywords: [],
  },
];

/**
 * Guess a category based on a merchant name.
 * Returns the category name string.
 */
function guessCategory(merchantName) {
  if (!merchantName) return 'Other';
  const lower = merchantName.toLowerCase();

  for (const cat of CATEGORIES) {
    if (cat.name === 'Other') continue;
    if (cat.keywords.some(kw => lower.includes(kw))) {
      return cat.name;
    }
  }
  return 'Other';
}

/**
 * Get the icon for a category name.
 */
function getCategoryIcon(categoryName) {
  const cat = CATEGORIES.find(c => c.name === categoryName);
  return cat ? cat.icon : '📦';
}
