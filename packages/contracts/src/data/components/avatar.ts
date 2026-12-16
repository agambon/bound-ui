import { SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const avatarContract: ComponentContract = {
  id: 'avatar',
  displayName: 'Avatar',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/avatar',
  backing: { kind: 'base-ui', entries: ['avatar'] },
  requiresLabel: false,
  summary:
    'A circular identity badge that renders a portrait image and falls back to deterministic initials derived from a full name.',
  whenToUse:
    'Use beside a person, author, or workspace name in lists, tables, activity feeds, and account headers.',
  whenNotToUse:
    'Do not use for status icons or brand logos that require custom framing; use an icon or figure instead.',
  compileTimeGuards: [
    'name: string is required, so every avatar has deterministic fallback initials and accessible naming.',
    `size accepts only ${union(SIZES)}, mapped to the control height tokens.`,
    'There is no className or style prop, so avatar fill, ink contrast, and circular shape stay governed.',
  ],
  props: [
    req(
      'name',
      'string',
      'Full name of the person or workspace, used for alt text, fallback accessible naming, and initials.',
    ),
    opt(
      'src',
      'string',
      'Optional image URL for the portrait. Falls back to initials while loading or if the image fails.',
    ),
    opt(
      'size',
      union(SIZES),
      'Diameter and initials scale from the control height tokens.',
      `'md'`,
    ),
    opt(
      'decorative',
      'boolean',
      'Hides the avatar from assistive technology when adjacent text already names the person.',
      'false',
    ),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText:
        'Pass decorative when the avatar sits right next to the person name so screen readers do not repeat it.',
      dontText:
        'Pass precomputed initials to name; pass the full name so assistive technology announces a real name.',
    },
    {
      doText: 'Use sm in dense tables and list rows, md in cards, and lg in profile headers.',
      dontText:
        'Make an Avatar interactive by attaching click handlers directly; place it inside a Button or Link.',
    },
  ],
  usageExample: `import { Avatar } from '@boundui/ui';

export function AuthorBadge({ photoUrl }: { photoUrl?: string | undefined }) {
  return <Avatar name="Jordan Avery" src={photoUrl} size="md" />;
}`,
};
