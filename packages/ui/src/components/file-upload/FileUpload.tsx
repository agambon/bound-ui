import { useId, useRef, useState, type DragEvent } from 'react';
import { Button, IconButton } from '../button/Button';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import { Progress } from '../progress/Progress';
import { CloseIcon, UploadIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import styles from './FileUpload.module.css';

export type FileUploadStatus = 'idle' | 'uploading' | 'complete' | 'error';

export interface FileUploadItem {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly progress?: number | undefined;
  readonly status?: FileUploadStatus | undefined;
  readonly error?: string | undefined;
}

export interface FileUploadRejection {
  readonly fileName: string;
  readonly reason: 'type' | 'size' | 'count';
  readonly message: string;
}

export interface FileUploadProps {
  label: string;
  labelHidden?: boolean | undefined;
  description?: string | undefined;
  accept?: string | undefined;
  multiple?: boolean | undefined;
  maxSizeBytes?: number | undefined;
  maxFiles?: number | undefined;
  files?: readonly FileUploadItem[] | undefined;
  onFilesAdded?: ((files: readonly File[]) => void) | undefined;
  onFileRemove?: ((id: string) => void) | undefined;
  onValidationError?: ((errors: readonly FileUploadRejection[]) => void) | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${Number.isInteger(kb) ? kb : kb.toFixed(1)} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

function formatAcceptDisplay(accept: string): string {
  return accept
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part.startsWith('.') ? part.slice(1).toUpperCase() : part))
    .join(', ');
}

function matchesAccept(file: File, accept: string | undefined): boolean {
  if (!accept) return true;
  const rules = accept
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const nameLower = file.name.toLowerCase();
  const typeLower = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return nameLower.endsWith(rule);
    if (rule.endsWith('/*')) return typeLower.startsWith(rule.slice(0, -1));
    return typeLower === rule;
  });
}

/**
 * Drag-and-drop and keyboard-accessible file upload with client-side accept, size, and count
 * validation, per-file Progress bars, Field wiring, and 44px coarse-touch remove actions.
 */
export function FileUpload({
  label,
  labelHidden = false,
  description,
  accept,
  multiple = false,
  maxSizeBytes,
  maxFiles,
  files,
  onFilesAdded,
  onFileRemove,
  onValidationError,
  required = false,
  disabled = false,
  name,
}: FileUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);
  const [dragging, setDragging] = useState(false);
  const [localFiles, setLocalFiles] = useState<readonly FileUploadItem[]>([]);
  const [rejections, setRejections] = useState<readonly FileUploadRejection[]>([]);

  const displayedFiles = files ?? localFiles;

  const processCandidateFiles = (incoming: readonly File[]) => {
    if (disabled || incoming.length === 0) return;
    const accepted: File[] = [];
    const errors: FileUploadRejection[] = [];
    const limit = maxFiles ?? (multiple ? Infinity : 1);
    const baseCount = multiple ? displayedFiles.length : 0;

    for (const file of incoming) {
      if (!matchesAccept(file, accept)) {
        errors.push({
          fileName: file.name,
          reason: 'type',
          message: `${file.name}: unsupported file type.`,
        });
        continue;
      }
      if (maxSizeBytes !== undefined && file.size > maxSizeBytes) {
        errors.push({
          fileName: file.name,
          reason: 'size',
          message: `${file.name}: exceeds ${formatBytes(maxSizeBytes)} limit.`,
        });
        continue;
      }
      if (baseCount + accepted.length >= limit) {
        errors.push({
          fileName: file.name,
          reason: 'count',
          message: `${file.name}: maximum ${limit} file${limit === 1 ? '' : 's'} allowed.`,
        });
        continue;
      }
      accepted.push(file);
    }

    setRejections(errors);
    if (errors.length > 0) onValidationError?.(errors);
    if (accepted.length > 0) {
      if (files === undefined) {
        const nextItems: FileUploadItem[] = accepted.map((file, idx) => ({
          id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
          name: file.name,
          size: file.size,
          status: 'complete',
        }));
        setLocalFiles((prev) => (multiple ? [...prev, ...nextItems] : nextItems));
      }
      onFilesAdded?.(accepted);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    processCandidateFiles(Array.from(event.dataTransfer.files));
  };

  const handleRemove = (id: string) => {
    if (files === undefined) {
      setLocalFiles((prev) => prev.filter((item) => item.id !== id));
    }
    onFileRemove?.(id);
  };

  const limitNotes = [
    maxSizeBytes !== undefined ? `max ${formatBytes(maxSizeBytes)}` : undefined,
    maxFiles !== undefined ? `up to ${maxFiles} file${maxFiles === 1 ? '' : 's'}` : undefined,
  ].filter(Boolean);
  const acceptText = accept ? `Accepted: ${formatAcceptDisplay(accept)}` : undefined;
  const constraints = acceptText
    ? limitNotes.length > 0
      ? `${acceptText} (${limitNotes.join(', ')})`
      : acceptText
    : limitNotes.length > 0
      ? limitNotes.join(', ').replace(/^[a-z]/, (c) => c.toUpperCase())
      : '';

  return (
    <div className={styles.root}>
      <label htmlFor={inputId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
        {isRequired ? <RequiredMark /> : null}
      </label>

      <div
        className={styles.dropzone}
        data-dragging={dragging ? 'true' : undefined}
        data-invalid={field.invalid || rejections.length > 0 ? 'true' : undefined}
        data-disabled={disabled ? 'true' : undefined}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          name={name}
          accept={accept}
          multiple={multiple}
          required={isRequired && displayedFiles.length === 0 ? true : undefined}
          disabled={disabled}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || rejections.length > 0 || undefined}
          className={a11y.srOnly}
          onChange={(event) => {
            const list = event.target.files ? Array.from(event.target.files) : [];
            processCandidateFiles(list);
            event.target.value = '';
          }}
        />
        <span className={styles.dropIcon} aria-hidden="true">
          <UploadIcon />
        </span>
        <p className={styles.dropPrompt}>
          {description ?? 'Drop files here or choose from your device.'}
        </p>
        {constraints ? <p className={styles.dropHint}>{constraints}</p> : null}
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {multiple ? 'Choose files' : 'Choose file'}
        </Button>
      </div>

      {rejections.length > 0 ? (
        <ul className={styles.errorList} role="alert">
          {rejections.map((err) => (
            <li key={`${err.fileName}-${err.reason}`}>{err.message}</li>
          ))}
        </ul>
      ) : null}

      {displayedFiles.length > 0 ? (
        <ul className={styles.fileList} aria-label={`${label} files`}>
          {displayedFiles.map((item) => (
            <li key={item.id} className={styles.fileRow}>
              <div className={styles.fileMeta}>
                <div className={styles.fileHead}>
                  <span className={styles.fileName}>{item.name}</span>
                  <span className={styles.fileSize}>{formatBytes(item.size)}</span>
                </div>
                {item.progress !== undefined || item.status === 'uploading' ? (
                  <Progress
                    label={`Upload progress for ${item.name}`}
                    labelHidden
                    value={item.progress ?? null}
                    tone={
                      item.status === 'error'
                        ? 'danger'
                        : item.status === 'complete'
                          ? 'success'
                          : 'default'
                    }
                  />
                ) : null}
                {item.error ? <p className={styles.fileError}>{item.error}</p> : null}
              </div>
              <IconButton
                label={`Remove ${item.name}`}
                icon={<CloseIcon />}
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => handleRemove(item.id)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
