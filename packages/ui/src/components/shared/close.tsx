import { buttonClass, Glyph } from '../button/Button';
import { CloseIcon } from './icons';

/** Header close control chrome for Dialog, Drawer, and Toast; modal popups need one for touch screen readers. */
export const closeButtonClass = buttonClass('ghost', 'sm', true);

export function CloseGlyph() {
  return (
    <Glyph>
      <CloseIcon />
    </Glyph>
  );
}
