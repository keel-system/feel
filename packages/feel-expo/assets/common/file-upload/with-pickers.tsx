import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { messages } from '../../messages';
import type { PickedFile } from '../../sections/section-types';
import { Button } from '../button/button';

export interface FileUploadProps {
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  /** The types it takes (image/*, application/pdf…): images open the photo library, anything else the files. */
  accept?: string;
  maxSize?: number;
  multiple?: boolean;
  /** Uploads one file on its own (upload.operation) and resolves the reference the form keeps. */
  upload?: (file: PickedFile, onProgress: (fraction: number) => void) => Promise<string>;
  invalid?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
}

/** Opens the picker that fits `accept`; resolves the chosen files (none if cancelled). */
async function pick(accept: string | undefined, multiple: boolean): Promise<PickedFile[]> {
  if (accept?.split(',').every((type) => type.trim().startsWith('image/'))) {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple });
    if (result.canceled) return [];
    return result.assets.map((asset) => ({
      uri: asset.uri,
      name: asset.fileName ?? asset.uri.split('/').pop() ?? 'image',
      mimeType: asset.mimeType,
      size: asset.fileSize,
    }));
  }
  const result = await DocumentPicker.getDocumentAsync({ type: accept?.split(',').map((type) => type.trim()) ?? '*/*', multiple });
  if (result.canceled) return [];
  return result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size }));
}

/**
 * A file field: a button that opens the photo library or the files of the phone, checks the size and, when the
 * design uploads on its own, uploads with a progress bar; then shows the name.
 */
export function FileUpload({ value, onChange, onBlur, accept, maxSize, multiple = false, upload, invalid, disabled, 'aria-label': label }: FileUploadProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async () => {
    setProblem(null);
    const files = await pick(accept, multiple);
    onBlur?.();
    if (!files.length) return;
    if (maxSize !== undefined && files.some((file) => (file.size ?? 0) > maxSize)) {
      setProblem(messages.tooLarge);
      return;
    }
    if (!upload) {
      setNames(files.map((file) => file.name));
      onChange(multiple ? files : files[0]);
      return;
    }
    setProgress(0);
    try {
      const references: string[] = [];
      for (const file of files) references.push(await upload(file, setProgress));
      setNames(files.map((file) => file.name));
      onChange(multiple ? references : references[0]);
    } catch {
      setProblem(messages.uploadFailed);
    } finally {
      setProgress(null);
    }
  };
  const shown = names.length ? names.join(', ') : typeof value === 'string' ? value : '';
  return (
    <View className="gap-2">
      <Button
        appearance="outline"
        aria-label={label}
        disabled={disabled}
        loading={progress !== null}
        className={invalid || problem !== null ? 'border-error' : undefined}
        onPress={() => void choose()}
      >
        {messages.choose}
      </Button>
      {progress !== null ? (
        <View role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-base-300">
          <View className="h-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} />
        </View>
      ) : null}
      {progress === null && shown ? <Text className="text-sm text-base-content">{shown}</Text> : null}
      {problem ? <Text className="text-sm text-error">{problem}</Text> : null}
    </View>
  );
}
