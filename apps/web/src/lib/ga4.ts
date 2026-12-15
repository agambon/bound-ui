import { resolveGa4Id } from '../../../../site.config';

/** The GA4 measurement id this build ships, or an empty string when analytics are off. */
export const GA4_ID = resolveGa4Id(import.meta.env.PUBLIC_GA4_ID);
