export type Locale = 'en' | 'si' | 'ta';

export interface Messages {
  brand: string;
  searchPlaceholder: string;
  navHome: string;
  navExplore: string;
  navPost: string;
  navSaved: string;
  navProfile: string;
  logIn: string;
  postProperty: string;
  composerPrompt: string;
  typeAll: string;
  typeRent: string;
  typeBuy: string;
  typeLease: string;
  typeSharing: string;
  catAllTypes: string;
  catHouse: string;
  catApartment: string;
  catLand: string;
  catRoom: string;
  catCommercial: string;
  catAnnex: string;
  catAllRooms: string;
  catBedSpace: string;
  catPrivateRoom: string;
  catBoardingHouse: string;
  verifiedOwner: string;
  verifiedAgent: string;
  verifiedProperty: string;
  callOwner: string;
  whatsapp: string;
  like: string;
  save: string;
  saved: string;
  share: string;
  seeMore: string;
  filters: string;
  clearAll: string;
  popularLocations: string;
  safetyTitle: string;
  safetyBody: string;
  readTips: string;
  neverPayNotice: string;
  reportListing: string;
  noResultsTitle: string;
  noResultsBody: string;
  resetFilters: string;
  freeLimitReached: string;
  deleteAccount: string;
  weUnderstood: string;
}

const en: Messages = {
  brand: 'Property Book',
  searchPlaceholder: 'Search district, city or area',
  navHome: 'Home',
  navExplore: 'Explore',
  navPost: 'Post property',
  navSaved: 'Saved',
  navProfile: 'Profile',
  logIn: 'Log in',
  postProperty: 'Post property',
  composerPrompt: 'Post a property to rent, sell or share',
  typeAll: 'All',
  typeRent: 'Rent',
  typeBuy: 'Buy',
  typeLease: 'Lease',
  typeSharing: 'Sharing',
  catAllTypes: 'All types',
  catHouse: 'House',
  catApartment: 'Apartment',
  catLand: 'Land',
  catRoom: 'Room',
  catCommercial: 'Commercial',
  catAnnex: 'Annex',
  catAllRooms: 'All rooms',
  catBedSpace: 'Bed space',
  catPrivateRoom: 'Private room',
  catBoardingHouse: 'Boarding house',
  verifiedOwner: 'Verified owner',
  verifiedAgent: 'Verified agent',
  verifiedProperty: 'Verified property',
  callOwner: 'Call owner',
  whatsapp: 'WhatsApp',
  like: 'Like',
  save: 'Save',
  saved: 'Saved',
  share: 'Share',
  seeMore: 'See more',
  filters: 'Filters',
  clearAll: 'Clear all',
  popularLocations: 'Popular locations',
  safetyTitle: 'Safety guidelines',
  safetyBody: 'Visit the property first. Never pay in advance. Ask to see the deed. Report anything that looks wrong.',
  readTips: 'Read all tips',
  neverPayNotice: 'Never pay money before you have visited the property and met the owner.',
  reportListing: 'Report this listing',
  noResultsTitle: 'No properties match these filters',
  noResultsBody: 'Try clearing a filter or exploring Colombo and Kandy.',
  resetFilters: 'Reset filters',
  freeLimitReached: 'Active listing limit reached. Manage your existing listings or contact support.',
  deleteAccount: 'Delete account',
  weUnderstood: 'We understood',
};

const si: Messages = {
  brand: 'Property Book',
  searchPlaceholder: 'දිස්ත්‍රික්කය, නගරය හෝ ප්‍රදේශය සොයන්න',
  navHome: 'මුල් පිටුව',
  navExplore: 'සිතියම',
  navPost: 'දැන්වීම්',
  navSaved: 'සුරැකි',
  navProfile: 'ගිණුම',
  logIn: 'පිවිසෙන්න',
  postProperty: 'දැන්වීමක් දමන්න',
  composerPrompt: 'කුලියට, විකිණීමට හෝ බෙදාගැනීමට දේපළක් පළ කරන්න',
  typeAll: 'සියල්ල',
  typeRent: 'කුලී',
  typeBuy: 'මිලදී',
  typeLease: 'බදු',
  typeSharing: 'හවුල්',
  catAllTypes: 'සියලු වර්ග',
  catHouse: 'නිවස',
  catApartment: 'මහල් නිවාස',
  catLand: 'ඉඩම',
  catRoom: 'කාමරය',
  catCommercial: 'ව්‍යාපාරික',
  catAnnex: 'ඇනෙක්ස්',
  catAllRooms: 'සියලු කාමර',
  catBedSpace: 'ඇඳ ඉඩක්',
  catPrivateRoom: 'තනි කාමරය',
  catBoardingHouse: 'බෝඩිං නිවස',
  verifiedOwner: 'තහවුරු කළ හිමිකරු',
  verifiedAgent: 'තහවුරු කළ නියෝජිත',
  verifiedProperty: 'තහවුරු කළ දේපළ',
  callOwner: 'ඇමතුමක්',
  whatsapp: 'WhatsApp',
  like: 'කැමතියි',
  save: 'සුරකින්න',
  saved: 'සුරැකි',
  share: 'බෙදාගන්න',
  seeMore: 'තවත් බලන්න',
  filters: 'පෙරහන්',
  clearAll: 'සියල්ල ඉවත් කරන්න',
  popularLocations: 'ජනප්‍රිය ප්‍රදේශ',
  safetyTitle: 'ආරක්ෂක උපදෙස්',
  safetyBody: 'පළමුව දේපළ නරඹන්න. කිසිවිටෙක පෙර ගෙවීම් නොකරන්න. ඔප්පුව පරීක්ෂා කරන්න.',
  readTips: 'සියලු උපදෙස් කියවන්න',
  neverPayNotice: 'දේපළ නරඹා හිමිකරු හමුවීමට පෙර කිසිම මුදලක් ගෙවන්න එපා.',
  reportListing: 'මෙම දැන්වීම වාර්තා කරන්න',
  noResultsTitle: 'මෙම පෙරහන් වලට ගැලපෙන දේපළ නැත',
  noResultsBody: 'පෙරහන් ඉවත් කර කොළඹ සහ මහනුවර බලන්න.',
  resetFilters: 'පෙරහන් යළි පිහිටුවන්න',
  freeLimitReached: 'සක්‍රිය දැන්වීම් සීමාවට ළඟා විය. ඔබගේ දැන්වීම් කළමනාකරණය කරන්න.',
  deleteAccount: 'ගිණුම මකන්න',
  weUnderstood: 'අපි තේරුම් ගත්තා',
};

const ta: Messages = {
  brand: 'Property Book',
  searchPlaceholder: 'மாவட்டம், நகரம் அல்லது பகுதியைத் தேடுங்கள்',
  navHome: 'முகப்பு',
  navExplore: 'வரைபடம்',
  navPost: 'விளம்பரம்',
  navSaved: 'சேமித்தவை',
  navProfile: 'சுயவிவரம்',
  logIn: 'உள்நுழைக',
  postProperty: 'விளம்பரம் இடவும்',
  composerPrompt: 'வாடகை, விற்பனை அல்லது பகிர்வுக்கு சொத்து பதிவிடவும்',
  typeAll: 'அனைத்தும்',
  typeRent: 'வாடகை',
  typeBuy: 'வாங்க',
  typeLease: 'குத்தகை',
  typeSharing: 'பகிர்வு',
  catAllTypes: 'அனைத்து வகை',
  catHouse: 'வீடு',
  catApartment: 'அடுக்குமாடி',
  catLand: 'காணி',
  catRoom: 'அறை',
  catCommercial: 'வணிகம்',
  catAnnex: 'இணைப்பு',
  catAllRooms: 'அனைத்து அறை',
  catBedSpace: 'படுக்கை இடம்',
  catPrivateRoom: 'தனி அறை',
  catBoardingHouse: 'தங்குமிடம்',
  verifiedOwner: 'உறுதிப்படுத்தப்பட்ட உரிமையாளர்',
  verifiedAgent: 'உறுதிப்படுத்தப்பட்ட முகவர்',
  verifiedProperty: 'உறுதிப்படுத்தப்பட்ட சொத்து',
  callOwner: 'அழைக்க',
  whatsapp: 'WhatsApp',
  like: 'விருப்பம்',
  save: 'சேமி',
  saved: 'சேமித்தவை',
  share: 'பகிர்',
  seeMore: 'மேலும்',
  filters: 'வடிகட்டி',
  clearAll: 'அனைத்தும் நீக்கு',
  popularLocations: 'பிரபல இடங்கள்',
  safetyTitle: 'பாதுகாப்பு வழிகாட்டி',
  safetyBody: 'முதலில் சொத்தை நேரில் பாருங்கள். முன்பணம் செலுத்த வேண்டாம். உறுதிப் பத்திரத்தைப் பாருங்கள்.',
  readTips: 'அனைத்து குறிப்புகள்',
  neverPayNotice: 'சொத்தை நேரில் பார்த்து உரிமையாளரை சந்திக்கும் முன் பணம் செலுத்த வேண்டாம்.',
  reportListing: 'இந்த விளம்பரத்தைப் புகாரளிக்க',
  noResultsTitle: 'இந்த வடிகட்டிகளுக்கு பொருந்தும் சொத்துகள் இல்லை',
  noResultsBody: 'வடிகட்டிகளை நீக்கி கொழும்பு, கண்டியைப் பாருங்கள்.',
  resetFilters: 'வடிகட்டிகளை மீட்டமை',
  freeLimitReached: 'செயலில் உள்ள விளம்பர வரம்பை எட்டிவிட்டது. உங்கள் விளம்பரங்களை நிர்வகிக்கவும்.',
  deleteAccount: 'கணக்கை நீக்கு',
  weUnderstood: 'புரிந்துகொண்டோம்',
};

export const MESSAGES: Record<Locale, Messages> = { en, si, ta };

export function getMessages(locale: Locale = 'en'): Messages {
  return MESSAGES[locale] || en;
}
