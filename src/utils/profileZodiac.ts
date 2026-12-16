import { LIMITS } from '../lib/validation';

export interface ZodiacSignInfo {
  id: string;
  name: string;
  symbol: string;
  dates: string;
  element: 'Fire' | 'Earth' | 'Air' | 'Water';
  soundVibe: string;
}

export const ZODIAC_SIGNS: ZodiacSignInfo[] = [
  { id: 'aries', name: 'Aries', symbol: '♈', dates: 'Mar 21 – Apr 19', element: 'Fire', soundVibe: 'High-octane anthems & bold hooks' },
  { id: 'taurus', name: 'Taurus', symbol: '♉', dates: 'Apr 20 – May 20', element: 'Earth', soundVibe: 'Warm velvet R&B & vinyl grooves' },
  { id: 'gemini', name: 'Gemini', symbol: '♊', dates: 'May 21 – Jun 20', element: 'Air', soundVibe: 'Electric pop switches & crisp synths' },
  { id: 'cancer', name: 'Cancer', symbol: '♋', dates: 'Jun 21 – Jul 22', element: 'Water', soundVibe: 'Nostalgic midnight ballads & soul' },
  { id: 'leo', name: 'Leo', symbol: '♌', dates: 'Jul 23 – Aug 22', element: 'Fire', soundVibe: 'Stage-ready euphoria & golden brass' },
  { id: 'virgo', name: 'Virgo', symbol: '♍', dates: 'Aug 23 – Sep 22', element: 'Earth', soundVibe: 'Precise acoustic layers & studio lo-fi' },
  { id: 'libra', name: 'Libra', symbol: '♎', dates: 'Sep 23 – Oct 22', element: 'Air', soundVibe: 'Harmonious duets & dreamy indie pop' },
  { id: 'scorpio', name: 'Scorpio', symbol: '♏', dates: 'Oct 23 – Nov 21', element: 'Water', soundVibe: 'Deep sub-bass & hypnotic nocturnal R&B' },
  { id: 'sagittarius', name: 'Sagittarius', symbol: '♐', dates: 'Nov 22 – Dec 21', element: 'Fire', soundVibe: 'Global rhythms & horizon-chasing beats' },
  { id: 'capricorn', name: 'Capricorn', symbol: '♑', dates: 'Dec 22 – Jan 19', element: 'Earth', soundVibe: 'Timeless classics & orchestral focus' },
  { id: 'aquarius', name: 'Aquarius', symbol: '♒', dates: 'Jan 20 – Feb 18', element: 'Air', soundVibe: 'Futuristic electronic & left-field waves' },
  { id: 'pisces', name: 'Pisces', symbol: '♓', dates: 'Feb 19 – Mar 20', element: 'Water', soundVibe: 'Reverb-drenched shoegaze & jazz whispers' },
];

export function getZodiacInfo(sign?: string | null): ZodiacSignInfo | null {
  if (!sign || !sign.trim()) return null;
  const clean = sign.trim().toLowerCase();
  return ZODIAC_SIGNS.find((z) => z.id === clean || z.name.toLowerCase() === clean) || null;
}

export interface EditableProfileInput {
  displayName: string;
  ageInput: string;
  zodiacSign: string;
  bio: string;
}

export interface SanitizedProfileResult {
  valid: boolean;
  error?: string;
  displayName: string;
  age?: number;
  zodiacSign: string;
  bio: string;
}

export function sanitizeUserProfileInput(input: EditableProfileInput): SanitizedProfileResult {
  const displayName = input.displayName.trim().slice(0, LIMITS.displayNameMax);
  if (displayName.length < 1) {
    return {
      valid: false,
      error: 'Please enter a display name.',
      displayName: '',
      zodiacSign: '',
      bio: '',
    };
  }

  let age: number | undefined;
  const ageTrimmed = input.ageInput.trim();
  if (ageTrimmed.length > 0) {
    const parsed = Number(ageTrimmed);
    if (!Number.isInteger(parsed) || parsed < LIMITS.ageMin || parsed > LIMITS.ageMax) {
      return {
        valid: false,
        error: `Age must be a whole number between ${LIMITS.ageMin} and ${LIMITS.ageMax}, or left blank.`,
        displayName,
        zodiacSign: '',
        bio: '',
      };
    }
    age = parsed;
  }

  const zodiacMatch = getZodiacInfo(input.zodiacSign);
  const zodiacSign = zodiacMatch ? zodiacMatch.id : '';
  const bio = input.bio.trim().slice(0, LIMITS.bioMax);

  return {
    valid: true,
    displayName,
    age,
    zodiacSign,
    bio,
  };
}
