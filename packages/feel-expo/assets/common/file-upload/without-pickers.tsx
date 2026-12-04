import { Text, View } from 'react-native';
import type { PickedFile } from '../../sections/section-types';

export interface FileUploadProps {
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  accept?: string;
  maxSize?: number;
  multiple?: boolean;
  upload?: (file: PickedFile, onProgress: (fraction: number) => void) => Promise<string>;
  invalid?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * A file field. The design has none, so the app ships without the pickers (expo-document-picker,
 * expo-image-picker): when it gets one, `feel-expo build --refresh` adds them and this control picks files.
 */
export function FileUpload({ value, 'aria-label': label }: FileUploadProps) {
  return (
    <View aria-label={label}>
      <Text className="text-sm text-base-content">{typeof value === 'string' ? value : ''}</Text>
    </View>
  );
}
