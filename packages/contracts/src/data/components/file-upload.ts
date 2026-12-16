import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const fileUploadContract: ComponentContract = {
  id: 'file-upload',
  displayName: 'FileUpload',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (native <input type="file">)',
  backing: { kind: 'native', element: 'input' },
  requiresLabel: true,
  summary:
    'A drag-and-drop and keyboard-accessible file picker with accept, size, and count validation, per-file Progress bars, and 44px touch remove buttons.',
  whenToUse:
    'Use for uploading attachments, invoices, CSV imports, or media with clear file constraints and visible upload progress.',
  whenNotToUse: 'Do not use for pasting plain text or URLs; use Input or Textarea.',
  compileTimeGuards: [
    'label: string is required so assistive technologies announce the dropzone purpose.',
    'files items follow the typed FileUploadItem structure with explicit progress and status fields.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible field label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    opt('description', 'string', 'Custom prompt shown inside the dropzone.'),
    opt('accept', 'string', 'Comma-separated MIME types or file extensions (e.g. ".pdf,.png").'),
    opt('multiple', 'boolean', 'Allows selecting or dropping multiple files.', 'false'),
    opt('maxSizeBytes', 'number', 'Maximum allowed size per file in bytes.'),
    opt('maxFiles', 'number', 'Maximum number of files allowed.'),
    opt(
      'files',
      'readonly FileUploadItem[]',
      'Controlled list of uploaded or uploading file items.',
    ),
    opt(
      'onFilesAdded',
      '(files: readonly File[]) => void',
      'Called with valid files added via drop or file picker.',
    ),
    opt('onFileRemove', '(id: string) => void', 'Called when the user removes a listed file.'),
    opt(
      'onValidationError',
      '(errors: readonly FileUploadRejection[]) => void',
      'Called when one or more files fail accept, maxSizeBytes, or maxFiles checks.',
    ),
    opt(
      'required',
      'boolean',
      'Marks the upload field required. An enclosing Field with required sets it too.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables drag-and-drop, browsing, and file removal.', 'false'),
    opt('name', 'string', 'Form field name for the underlying file input.'),
  ],
  keyboardMap: [
    key('Tab', 'Moves focus to the Choose file button and each file remove button.'),
    key('Enter / Space', 'Opens the native system file picker from the Choose file button.'),
  ],
  guidance: [
    {
      doText:
        'Declare explicit accept and maxSizeBytes limits so users see constraints before choosing a file.',
      dontText: 'Hide upload errors silently; pass item.error or listen to onValidationError.',
    },
  ],
  usageExample: `import { FileUpload } from '@boundui/ui';

export function InvoiceUpload({ onFiles }: { onFiles: (files: readonly File[]) => void }) {
  return (
    <FileUpload
      label="Receipt PDF"
      accept=".pdf,.png"
      maxSizeBytes={5 * 1024 * 1024}
      onFilesAdded={onFiles}
    />
  );
}`,
};
