// The Community category (approved 2027-01-01, mockup
// https://claude.ai/artifact/5LiF51vfk2LmmQDeEXS3ep): scouts, mentoring,
// leadership, cultural and LGBTQ+ groups, teen spaces. Pure and client-safe.
//
// The rule (Evan, 2027-01-01): a group for a particular community is never
// suggested for a child and never named in an email. Either could out a kid
// or assume something about a family. People find these by browsing or
// searching. Word lists miss things, so the whole category follows the rule,
// plus any other listing that says it's for a particular community.

export const COMMUNITY = 'Community';

/** Its tile stays hidden until there are this many, so it never opens nearly empty. */
export const COMMUNITY_MIN = 15;

/** The category tiles to show. `current` keeps the tile while someone is already inside it. */
export function visibleCategories(names: string[], communityCount: number, current?: string): string[] {
  return names.filter((n) => n !== COMMUNITY || communityCount >= COMMUNITY_MIN || current === COMMUNITY);
}

const IDENTITY =
  '(?:lgbt\\w*|queer|transgender|trans (?:kids|youth|teens|girls|boys)|non-?binary|enb(?:y|ies)|two[- ]spirit|gender[- ](?:expansive|diverse|queer|fluid|nonconforming|non-conforming)|affinity (?:group|space)s?|bipoc|(?:youth|kids|teens|students|girls|boys) of colou?r|(?:black|african[- ]american|latin[oaex]s?|latinx|hispanic|chicano|native(?: american)?|indigenous|asian(?:[- ]american)?|pacific islander|filipin[oax]|somali|ethiopian|eritrean|muslim|jewish|sikh|hindu|christian|catholic|immigrant|refugee)(?:\\s*(?:/|,|&|and|or)\\s*[\\w-]+)?\\s+(?:girls?|boys?|youth|teens?|kids|children|students|families|enb(?:y|ies)|young))';
const NAMED = new RegExp(`\\b${IDENTITY}`, 'i');
/** In a description, only when it says who the program is for, not merely who's welcome. */
const SAYS_FOR = new RegExp(`\\b(?:for|serv(?:es|ing)|supports?|supporting|centers?|centering)\\b[^.]{0,40}\\b${IDENTITY}`, 'i');

export interface CommunityInput {
  title?: string | null;
  provider?: string | null;
  category?: string | null;
  subcategory?: string | null;
  serves?: string | null;
  description?: string | null;
}

/** Never suggest this listing for a child, and never name it in an email. */
export function keepPrivate(a: CommunityInput): boolean {
  return (
    a.category === COMMUNITY ||
    NAMED.test([a.title, a.provider, a.subcategory, a.serves].filter(Boolean).join(' · ')) ||
    SAYS_FOR.test(a.description ?? '') ||
    /\bBIPOC\b/i.test(a.description ?? '')
  );
}
